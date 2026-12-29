//! Axum HTTP API, SelfStream Hub Discovery + Pairing v2, SSE live sync stream,
//! native Rust RAW development endpoint, strict auth/role + CORS enforcement,
//! and embedded Darkroom Desktop Companion Web PWA.

use std::collections::HashMap;
use std::convert::Infallible;
use std::fs;
use std::io::Read;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use async_stream::stream;
use axum::body::Bytes;
use axum::extract::{ConnectInfo, DefaultBodyLimit, Path, Query, Request, State};
use axum::http::{header, Extensions, HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use futures_core::Stream;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::{broadcast, Semaphore};

use selfstream_kit::discovery::{
    build_service_manifest, is_known_app_id, BuildManifestInput, PairingManifestInfo,
    ServiceManifest, DEFAULT_CLAIM_PATH, DEFAULT_HEALTH_PATH, DEFAULT_LICENSE, SCHEMA_VERSION,
    SUITE_MANIFEST_PATH, SUITE_NAME,
};
use selfstream_kit::pairing::{
    build_pairing_uri, ApproveOptions, ClaimInput, DeviceRole, PairingError, PairingServer,
    QrPayload, SlidingWindowRateLimiter, DEFAULT_CLAIM_RATE_LIMIT, DEFAULT_POLL_RATE_LIMIT,
};
use selfstream_kit::server::{
    extract_bearer, extract_client_ip, is_loopback_addr, suite_router, QrConfig,
    SuiteServerOptions,
};

use crate::analysis::{self, AnalysisContext};
use crate::bridge::{Bridge, BridgeConfigUpdate, BridgeError};
use crate::config::Config;
use crate::depth;
use crate::raw_engine::{
    decode_raster_to_rgba, develop_rgba_to_png, render_synthetic_scene_rgba, FilmRecipe,
    ProcessStats, RawAdjustments,
};
use crate::store::{AddCaptureInput, CaptureRecord, ListFilter, RichPhotoMetadata, Store};
use crate::xmp::generate_xmp_sidecar;

const EMBED_INDEX_HTML: &str = include_str!("../../web/index.html");
const EMBED_STYLES_CSS: &str = include_str!("../../web/styles.css");
const EMBED_APP_JS: &str = include_str!("../../web/app.js");
const EMBED_MANIFEST_JSON: &str = include_str!("../../web/manifest.webmanifest");
const EMBED_ICON_PNG: &[u8] = include_bytes!("../../web/assets/icon.png");
const DEMO_DEPTH_CAPTURE_ID: &str = "demo_liberdade_blue";
const DEMO_DEPTH_SOURCE: &[u8] = include_bytes!("../../web/assets/scenes/liberdade-blue.jpg");
const DEMO_DEPTH_MAP: &[u8] = include_bytes!("../../web/assets/depth/liberdade-blue.png");

pub const OBTURA_VERSION: &str = "0.1.0";
pub const DEFAULT_RAW_DEVELOP_CONCURRENCY: usize = 2;

pub fn obtura_capabilities() -> Vec<String> {
    vec![
        "camera-sync".into(),
        "raw-dng".into(),
        "raw-rust-engine".into(),
        "photo-analysis".into(),
        "depth-map-bokeh".into(),
        "film-recipes".into(),
        "dual-camera".into(),
        "learning-missions".into(),
        "google-photos-bridge".into(),
    ]
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SseMessage {
    pub event: String,
    pub payload: Value,
}

pub struct ObturaState {
    pub config: Config,
    pub store: Arc<Store>,
    pub bridge: Arc<Bridge>,
    pub pairing: Arc<PairingServer>,
    pub events_tx: broadcast::Sender<SseMessage>,
    pub manifest: ServiceManifest,
    pub web_dir: Option<PathBuf>,
    pub raw_develop_semaphore: Arc<Semaphore>,
}

impl ObturaState {
    pub fn emit(&self, event: &str, payload: Value) {
        let _ = self.events_tx.send(SseMessage {
            event: event.to_string(),
            payload,
        });
    }
}

/// Builds the canonical Obtura `ServiceManifest`.
pub fn build_obtura_manifest() -> ServiceManifest {
    let caps = obtura_capabilities();
    if is_known_app_id("obtura") {
        if let Ok(m) = build_service_manifest(BuildManifestInput {
            app: "obtura".to_string(),
            display_name: "Obtura".to_string(),
            version: OBTURA_VERSION.to_string(),
            scheme: Some("obtura://pair".to_string()),
            claim_path: Some(DEFAULT_CLAIM_PATH.to_string()),
            capabilities: caps.clone(),
            health_path: Some(DEFAULT_HEALTH_PATH.to_string()),
            license: Some(DEFAULT_LICENSE.to_string()),
            ..Default::default()
        }) {
            return m;
        }
    }

    ServiceManifest {
        suite: SUITE_NAME.to_string(),
        schema_version: SCHEMA_VERSION,
        app: "obtura".to_string(),
        display_name: "Obtura".to_string(),
        version: OBTURA_VERSION.to_string(),
        pairing: PairingManifestInfo {
            version: 2,
            scheme: "obtura://pair".to_string(),
            claim_path: DEFAULT_CLAIM_PATH.to_string(),
        },
        capabilities: caps,
        health_path: DEFAULT_HEALTH_PATH.to_string(),
        license: DEFAULT_LICENSE.to_string(),
        min_client_version: None,
        links: None,
    }
}

pub fn build_router(state: Arc<ObturaState>) -> Router {
    let public_urls = state.config.public_urls.clone();
    let bind_fallback = format!("http://{}", state.config.bind);
    let urls_fn: Arc<dyn Fn() -> Vec<String> + Send + Sync> = Arc::new(move || {
        if !public_urls.is_empty() {
            public_urls.clone()
        } else {
            vec![bind_fallback.clone()]
        }
    });

    let kit_router = if is_known_app_id("obtura") {
        let mut opts = SuiteServerOptions::new(state.manifest.clone(), Arc::clone(&state.pairing));
        opts.server_name = Some(state.config.server_name.clone());
        opts.qr = Some(QrConfig {
            scheme: Some("obtura".to_string()),
            name: Some(state.config.server_name.clone()),
            urls: Arc::clone(&urls_fn),
            fp: None,
        });
        suite_router(opts).expect("suite_router for obtura")
    } else {
        build_fallback_suite_router(
            state.manifest.clone(),
            Arc::clone(&state.pairing),
            state.config.server_name.clone(),
            urls_fn,
        )
    };

    // Public Darkroom Web PWA assets
    let web_routes = Router::new()
        .route("/", get(serve_index))
        .route("/index.html", get(serve_index))
        .route("/styles.css", get(serve_styles))
        .route("/app.js", get(serve_app_js))
        .route("/manifest.webmanifest", get(serve_webmanifest))
        .route("/assets/icon.png", get(serve_icon_png))
        .with_state(Arc::clone(&state));

    // Read & demo-accessible private routes (valid Bearer, loopback, or DEMO_MODE=1)
    let demo_readable_routes = Router::new()
        .route("/v1/captures", get(handle_list_captures))
        .route("/v1/captures/{id}", get(handle_get_capture))
        .route("/v1/captures/{id}/image", get(handle_get_capture_image))
        .route(
            "/v1/captures/{id}/secondary",
            get(handle_get_capture_secondary),
        )
        .route("/v1/captures/{id}/raw", get(handle_get_capture_raw))
        .route("/v1/captures/{id}/xmp", get(handle_get_capture_xmp))
        .route("/v1/sync/events", get(handle_sync_events))
        .route("/v1/recipes", get(handle_list_recipes))
        .route("/v1/raw/develop", post(handle_raw_develop))
        .route("/v1/captures/{id}/analyze", post(handle_capture_analyze))
        .route("/v1/captures/{id}/bokeh", post(handle_depth_bokeh))
        .route("/v1/captures/{id}/depth-example", get(handle_depth_example))
        .route("/v1/integrations/status", get(handle_bridge_status))
        .layer(DefaultBodyLimit::max(16 * 1024 * 1024))
        .layer(middleware::from_fn_with_state(
            Arc::clone(&state),
            require_auth_or_demo_read,
        ))
        .with_state(Arc::clone(&state));

    // Device-authenticated write routes (valid Bearer or loopback)
    let device_write_routes = Router::new()
        .route("/v1/sync/check", post(handle_sync_check))
        .route("/v1/sync/upload", post(handle_sync_upload))
        .route("/v1/recipes", post(handle_upsert_recipe))
        .layer(DefaultBodyLimit::max(64 * 1024 * 1024))
        .layer(middleware::from_fn_with_state(
            Arc::clone(&state),
            require_device_or_loopback,
        ))
        .with_state(Arc::clone(&state));

    // Owner/Admin-only mutating routes (Owner Bearer or loopback — never open to unauthenticated remote even in DEMO_MODE)
    let owner_admin_routes = Router::new()
        .route("/v1/recipes/{id}", delete(handle_delete_recipe))
        .route(
            "/v1/integrations/google-photos/config",
            post(handle_bridge_config),
        )
        .route(
            "/v1/integrations/google-photos/run",
            post(handle_bridge_run),
        )
        .layer(middleware::from_fn_with_state(
            Arc::clone(&state),
            require_owner_or_loopback,
        ))
        .with_state(Arc::clone(&state));

    let allowed_origins = Arc::new(build_allowed_origins(&state.config.public_urls));

    kit_router
        .merge(web_routes)
        .merge(demo_readable_routes)
        .merge(device_write_routes)
        .merge(owner_admin_routes)
        .layer(middleware::from_fn_with_state(
            allowed_origins,
            cors_middleware,
        ))
}

// --- Auth & Role Enforcement Middleware ---

struct CallerAuth {
    is_loopback: bool,
    device_role: Option<DeviceRole>,
}

fn inspect_caller(state: &ObturaState, req: &Request) -> CallerAuth {
    let remote = req
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|c| c.0);
    let has_xff = req
        .headers()
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let is_loopback = is_loopback_addr(remote) && !has_xff;
    let device_role = extract_bearer(req.headers())
        .and_then(|token| state.pairing.authenticate_token(&token))
        .map(|dev| dev.role);

    CallerAuth {
        is_loopback,
        device_role,
    }
}

fn unauthorized_response() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({
            "error": "unauthorized",
            "message": "Authentication required: provide a valid Bearer device token or access via loopback."
        })),
    )
        .into_response()
}

fn forbidden_response(msg: &str) -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({
            "error": "forbidden",
            "message": msg
        })),
    )
        .into_response()
}

async fn require_auth_or_demo_read(
    State(state): State<Arc<ObturaState>>,
    req: Request,
    next: Next,
) -> Response {
    let caller = inspect_caller(&state, &req);
    if caller.is_loopback || caller.device_role.is_some() || state.config.demo_mode {
        return next.run(req).await;
    }
    unauthorized_response()
}

async fn require_device_or_loopback(
    State(state): State<Arc<ObturaState>>,
    req: Request,
    next: Next,
) -> Response {
    let caller = inspect_caller(&state, &req);
    if caller.is_loopback || caller.device_role.is_some() {
        return next.run(req).await;
    }
    unauthorized_response()
}

async fn require_owner_or_loopback(
    State(state): State<Arc<ObturaState>>,
    req: Request,
    next: Next,
) -> Response {
    let caller = inspect_caller(&state, &req);
    if caller.is_loopback || caller.device_role == Some(DeviceRole::Owner) {
        return next.run(req).await;
    }
    if caller.device_role.is_some() {
        return forbidden_response("Owner role or loopback access required for this action.");
    }
    unauthorized_response()
}

// --- Restricted CORS Middleware ---

fn extract_origin_from_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let (scheme, rest) = trimmed.split_once("://")?;
    let scheme_lc = scheme.to_ascii_lowercase();
    if scheme_lc != "http" && scheme_lc != "https" {
        return None;
    }
    let authority = rest.split('/').next()?.trim();
    if authority.is_empty() {
        return None;
    }
    Some(format!("{scheme_lc}://{}", authority.to_ascii_lowercase()))
}

fn build_allowed_origins(public_urls: &[String]) -> Vec<String> {
    public_urls
        .iter()
        .filter_map(|u| extract_origin_from_url(u))
        .collect()
}

fn is_loopback_origin(origin: &str) -> bool {
    let lower = origin.trim().trim_end_matches('/').to_ascii_lowercase();
    let Some((scheme, authority)) = lower.split_once("://") else {
        return false;
    };
    if scheme != "http" && scheme != "https" {
        return false;
    }
    if authority.contains('/') || authority.contains('@') {
        return false;
    }
    if authority == "localhost"
        || authority == "127.0.0.1"
        || authority == "[::1]"
    {
        return true;
    }
    if let Some(port) = authority
        .strip_prefix("localhost:")
        .or_else(|| authority.strip_prefix("127.0.0.1:"))
        .or_else(|| authority.strip_prefix("[::1]:"))
    {
        return !port.is_empty() && port.chars().all(|c| c.is_ascii_digit());
    }
    false
}

fn is_allowed_cors_origin(origin: &str, allowed_public_origins: &[String]) -> bool {
    if is_loopback_origin(origin) {
        return true;
    }
    let norm = origin.trim().trim_end_matches('/').to_ascii_lowercase();
    allowed_public_origins.iter().any(|allowed| allowed == &norm)
}

async fn cors_middleware(
    State(allowed_origins): State<Arc<Vec<String>>>,
    req: Request,
    next: Next,
) -> Response {
    let matched_origin = req
        .headers()
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
        .filter(|origin| is_allowed_cors_origin(origin, &allowed_origins))
        .and_then(|origin| HeaderValue::from_str(origin).ok());

    if req.method() == Method::OPTIONS {
        let mut resp = StatusCode::NO_CONTENT.into_response();
        apply_cors_headers(resp.headers_mut(), matched_origin);
        return resp;
    }

    let mut resp = next.run(req).await;
    apply_cors_headers(resp.headers_mut(), matched_origin);
    resp
}

fn apply_cors_headers(headers: &mut HeaderMap, matched_origin: Option<HeaderValue>) {
    headers.insert(header::VARY, HeaderValue::from_static("Origin"));
    if let Some(origin) = matched_origin {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
        headers.insert(
            header::ACCESS_CONTROL_ALLOW_METHODS,
            HeaderValue::from_static("GET, POST, PUT, DELETE, OPTIONS"),
        );
        headers.insert(
            header::ACCESS_CONTROL_ALLOW_HEADERS,
            HeaderValue::from_static("Authorization, Content-Type, X-Pair-Secret"),
        );
    }
}

// --- Static / Embedded Darkroom Web PWA ---

fn load_web_asset(web_dir: &Option<PathBuf>, filename: &str, embedded: &'static str) -> String {
    if let Some(dir) = web_dir {
        let p = dir.join(filename);
        if let Ok(content) = fs::read_to_string(p) {
            return content;
        }
    }
    embedded.to_string()
}

async fn serve_index(State(state): State<Arc<ObturaState>>) -> Response {
    let body = load_web_asset(&state.web_dir, "index.html", EMBED_INDEX_HTML);
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        body,
    )
        .into_response()
}

async fn serve_styles(State(state): State<Arc<ObturaState>>) -> Response {
    let body = load_web_asset(&state.web_dir, "styles.css", EMBED_STYLES_CSS);
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
        body,
    )
        .into_response()
}

async fn serve_app_js(State(state): State<Arc<ObturaState>>) -> Response {
    let body = load_web_asset(&state.web_dir, "app.js", EMBED_APP_JS);
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/javascript; charset=utf-8")],
        body,
    )
        .into_response()
}

async fn serve_webmanifest(State(state): State<Arc<ObturaState>>) -> Response {
    let body = load_web_asset(&state.web_dir, "manifest.webmanifest", EMBED_MANIFEST_JSON);
    (
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            "application/manifest+json; charset=utf-8",
        )],
        body,
    )
        .into_response()
}

async fn serve_icon_png(State(state): State<Arc<ObturaState>>) -> Response {
    let bytes = state
        .web_dir
        .as_ref()
        .and_then(|dir| fs::read(dir.join("assets").join("icon.png")).ok())
        .unwrap_or_else(|| EMBED_ICON_PNG.to_vec());
    let mut resp = (StatusCode::OK, bytes).into_response();
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("image/png"),
    );
    resp.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=86400"),
    );
    resp
}

// --- Captures Endpoints ---

#[derive(Debug, Default, Deserialize)]
struct CapturesQuery {
    lens: Option<String>,
    format: Option<String>,
    style: Option<String>,
    dual: Option<String>,
    recipe: Option<String>,
    q: Option<String>,
}

async fn handle_list_captures(
    State(state): State<Arc<ObturaState>>,
    Query(q): Query<CapturesQuery>,
) -> impl IntoResponse {
    let dual_only = q
        .dual
        .as_deref()
        .map(|v| matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
        .unwrap_or(false);

    let filter = ListFilter {
        lens: q.lens,
        format: q.format,
        style: q.style,
        recipe: q.recipe,
        dual_only,
        query: q.q,
    };
    let captures = state.store.list(&filter);
    let depth_example_capture_id = captures
        .iter()
        .find(|capture| depth_example_matches(&state, capture))
        .map(|capture| capture.id.as_str());
    Json(json!({
        "captures": captures,
        "total": captures.len(),
        "depthExampleCaptureId": depth_example_capture_id,
    }))
}

fn depth_example_matches(state: &ObturaState, capture: &CaptureRecord) -> bool {
    state.config.demo_mode
        && capture.id == DEMO_DEPTH_CAPTURE_ID
        && capture.sha256 == crate::store::sha256_hex(DEMO_DEPTH_SOURCE)
}

async fn handle_depth_example(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    match state.store.get(&id) {
        Some(capture) if depth_example_matches(&state, &capture) => {
            ([(header::CONTENT_TYPE, "image/png")], DEMO_DEPTH_MAP).into_response()
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn handle_get_capture(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    match state.store.get(&id) {
        Some(rec) => Json(json!({ "capture": rec })).into_response(),
        None => (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response(),
    }
}

async fn serve_media_file(
    state: &ObturaState,
    rel_path: Option<&str>,
    content_type: &str,
) -> Response {
    let Some(rel) = rel_path else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Media not available" })),
        )
            .into_response();
    };
    let abs = match state.store.resolve_media_path(rel) {
        Ok(p) => p,
        Err(e) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "invalid_path", "message": e })),
            )
                .into_response();
        }
    };
    match tokio::fs::read(&abs).await {
        Ok(bytes) => {
            let mut resp = (StatusCode::OK, bytes).into_response();
            if let Ok(hv) = HeaderValue::from_str(content_type) {
                resp.headers_mut().insert(header::CONTENT_TYPE, hv);
            }
            resp.headers_mut().insert(
                header::CACHE_CONTROL,
                HeaderValue::from_static("private, max-age=3600"),
            );
            resp
        }
        Err(_) => (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Media file missing on disk" })),
        )
            .into_response(),
    }
}

async fn handle_get_capture_image(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    let Some(rec) = state.store.get(&id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response();
    };
    serve_media_file(&state, Some(&rec.image_path), &rec.image_content_type).await
}

async fn handle_get_capture_secondary(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    let Some(rec) = state.store.get(&id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response();
    };
    let ct = rec
        .secondary_path
        .as_deref()
        .map(|p| {
            if p.ends_with(".svg") {
                "image/svg+xml"
            } else if p.ends_with(".png") {
                "image/png"
            } else {
                "image/jpeg"
            }
        })
        .unwrap_or("image/jpeg");
    serve_media_file(&state, rec.secondary_path.as_deref(), ct).await
}

async fn handle_capture_analyze(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    let Some(capture) = state.store.get(&id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response();
    };
    let recipe_name = capture
        .recipe_id
        .as_deref()
        .or(capture.lut_id.as_deref())
        .and_then(|rid| state.store.get_recipe(rid))
        .map(|recipe| recipe.name);
    let context = AnalysisContext::from_capture(&capture, recipe_name.as_deref());

    let is_svg = capture.image_content_type.eq_ignore_ascii_case("image/svg+xml")
        || capture.image_path.to_ascii_lowercase().ends_with(".svg");
    let scene_id = capture.id.clone();
    let dominant_colors = capture.dominant_colors.clone();
    let demo_mode = state.config.demo_mode;
    let image_path = match state.store.resolve_media_path(&capture.image_path) {
        Ok(path) => path,
        Err(message) => {
            return (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({ "error": "invalid_media_path", "message": message })),
            )
                .into_response();
        }
    };

    // CPU-bound decode + stats run outside the async runtime and never touch the store.
    let job = tokio::task::spawn_blocking(
        move || -> Result<analysis::AnalysisReport, (StatusCode, &'static str, String)> {
            if is_svg {
                if !demo_mode {
                    return Err((
                        StatusCode::UNPROCESSABLE_ENTITY,
                        "unsupported_image_format",
                        "SVG capture cannot be analyzed outside DEMO_MODE".to_string(),
                    ));
                }
                return Ok(analysis::analyze_synthetic_scene(
                    &scene_id,
                    &dominant_colors,
                    &context,
                ));
            }
            let mut bytes = Vec::new();
            fs::File::open(&image_path)
                .and_then(|file| file.take(analysis::MAX_SOURCE_BYTES + 1).read_to_end(&mut bytes))
                .map_err(|_| {
                    (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        "media_unreadable",
                        "Não foi possível ler a imagem da captura.".to_string(),
                    )
                })?;
            if bytes.is_empty() {
                return Err((
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "invalid_image",
                    "Stored image file is empty".to_string(),
                ));
            }
            if bytes.len() as u64 > analysis::MAX_SOURCE_BYTES {
                return Err((
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "image_too_large",
                    "A imagem excede 48 MiB.".to_string(),
                ));
            }
            analysis::analyze_image_bytes(&bytes, &context).map_err(|message| {
                (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "invalid_image",
                    message,
                )
            })
        },
    );

    match job.await {
        Ok(Ok(report)) => (
            StatusCode::OK,
            [(header::CACHE_CONTROL, "no-store")],
            Json(report),
        )
            .into_response(),
        Ok(Err((status, error, message))) => {
            (status, Json(json!({ "error": error, "message": message }))).into_response()
        }
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({
                "error": "worker_failed",
                "message": "Analysis worker unavailable"
            })),
        )
            .into_response(),
    }
}

async fn handle_depth_bokeh(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
    Query(settings): Query<depth::Settings>,
    map: Bytes,
) -> Response {
    let failure = |status, error, message: String| {
        (status, Json(json!({ "error": error, "message": message }))).into_response()
    };
    if let Err(message) = settings.validate() {
        return failure(
            StatusCode::BAD_REQUEST,
            "invalid_bokeh_settings",
            message.into(),
        );
    }
    if map.is_empty() || map.len() > depth::MAX_MAP_BYTES {
        return failure(
            StatusCode::BAD_REQUEST,
            "invalid_depth_map",
            "Selecione um mapa PNG de até 16 MiB.".into(),
        );
    }
    let Some(capture) = state.store.get(&id) else {
        return failure(
            StatusCode::NOT_FOUND,
            "not_found",
            "Captura indisponível.".into(),
        );
    };
    let path = match state.store.resolve_media_path(&capture.image_path) {
        Ok(path) => path,
        Err(error) => {
            return failure(StatusCode::UNPROCESSABLE_ENTITY, "invalid_media_path", error);
        }
    };
    let Ok(permit) = state.raw_develop_semaphore.clone().try_acquire_owned() else {
        return failure(
            StatusCode::SERVICE_UNAVAILABLE,
            "engine_busy",
            "Processador ocupado. Aguarde a conclusão da revelação atual.".into(),
        );
    };
    let job = tokio::task::spawn_blocking(move || {
        // The permit outlives the HTTP request if the browser cancels a running render.
        let _permit = permit;
        let mut bytes = Vec::new();
        fs::File::open(path)
            .and_then(|file| file.take(depth::MAX_SOURCE_BYTES + 1).read_to_end(&mut bytes))
            .map_err(|_| "Não foi possível ler a imagem original.".to_string())?;
        if bytes.len() as u64 > depth::MAX_SOURCE_BYTES {
            return Err("A imagem original excede 48 MiB.".to_string());
        }
        depth::develop(&bytes, &map, &settings)
    });
    match job.await {
        Ok(Ok(png)) => (
            [
                (header::CONTENT_TYPE, "image/png"),
                (header::CACHE_CONTROL, "no-store"),
            ],
            png,
        )
            .into_response(),
        Ok(Err(message)) => failure(StatusCode::UNPROCESSABLE_ENTITY, "bokeh_input", message),
        Err(_) => failure(
            StatusCode::INTERNAL_SERVER_ERROR,
            "worker_failed",
            "Processador de desfoque indisponível.".into(),
        ),
    }
}

async fn handle_get_capture_raw(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    let Some(rec) = state.store.get(&id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response();
    };
    serve_media_file(&state, rec.raw_path.as_deref(), "image/x-adobe-dng").await
}

async fn handle_get_capture_xmp(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    let Some(rec) = state.store.get(&id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Capture not found" })),
        )
            .into_response();
    };
    let recipe = rec
        .recipe_id
        .as_deref()
        .or(rec.lut_id.as_deref())
        .and_then(|rid| state.store.get_recipe(rid));
    let xmp_xml = generate_xmp_sidecar(&rec, recipe.as_ref());
    let safe_name: String = rec
        .id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let filename = if safe_name.is_empty() {
        "obtura.xmp".to_string()
    } else {
        format!("{safe_name}.xmp")
    };

    let mut resp = (StatusCode::OK, xmp_xml).into_response();
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/rdf+xml; charset=utf-8"),
    );
    if let Ok(cd) = HeaderValue::from_str(&format!("attachment; filename=\"{filename}\"")) {
        resp.headers_mut().insert(header::CONTENT_DISPOSITION, cd);
    }
    resp
}

// --- Sync & SSE Endpoints ---

#[derive(Debug, Deserialize)]
struct SyncCheckRequest {
    #[serde(default)]
    hashes: Vec<String>,
}

async fn handle_sync_check(
    State(state): State<Arc<ObturaState>>,
    Json(req): Json<SyncCheckRequest>,
) -> impl IntoResponse {
    let (existing, missing) = state.store.check_hashes(&req.hashes);
    Json(json!({
        "existing": existing,
        "missing": missing,
    }))
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct SyncUploadRequest {
    id: Option<String>,
    captured_at: Option<String>,
    sha256: Option<String>,
    device_name: Option<String>,
    lens_id: Option<String>,
    secondary_lens_id: Option<String>,
    equiv35mm: Option<u32>,
    aperture: Option<f64>,
    iso: Option<u32>,
    shutter_speed_sec: Option<f64>,
    white_balance_kelvin: Option<u32>,
    focus_distance_meters: Option<f64>,
    ev_compensation: Option<f64>,
    format: Option<String>,
    recipe_id: Option<String>,
    lut_id: Option<String>,
    mission_id: Option<String>,
    mission_title: Option<String>,
    location_tag: Option<String>,
    style_category: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    histogram: Option<Vec<u32>>,
    dominant_colors: Option<Vec<String>>,
    critique_score: Option<u32>,
    critique_summary: Option<String>,
    image_content_type: Option<String>,
    secondary_content_type: Option<String>,
    image_base64: String,
    secondary_base64: Option<String>,
    raw_base64: Option<String>,
    metadata: Option<RichPhotoMetadata>,
}

fn decode_b64_payload(raw: &str) -> Result<Vec<u8>, String> {
    let trimmed = raw.trim();
    let b64 = match trimmed.find(',') {
        Some(idx) if trimmed[..idx].contains("base64") => &trimmed[idx + 1..],
        _ => trimmed,
    };
    BASE64
        .decode(b64)
        .map_err(|e| format!("invalid base64 payload: {e}"))
}

async fn handle_sync_upload(
    State(state): State<Arc<ObturaState>>,
    Json(req): Json<SyncUploadRequest>,
) -> Response {
    let image_bytes = match decode_b64_payload(&req.image_base64) {
        Ok(b) if !b.is_empty() => b,
        Ok(_) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "empty_image", "message": "imageBase64 is empty" })),
            )
                .into_response();
        }
        Err(e) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "invalid_base64", "message": e })),
            )
                .into_response();
        }
    };

    let secondary_bytes = match req.secondary_base64.as_deref().filter(|s| !s.trim().is_empty()) {
        Some(s) => match decode_b64_payload(s) {
            Ok(b) => Some(b),
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "invalid_secondary_base64", "message": e })),
                )
                    .into_response();
            }
        },
        None => None,
    };

    let raw_bytes = match req.raw_base64.as_deref().filter(|s| !s.trim().is_empty()) {
        Some(s) => match decode_b64_payload(s) {
            Ok(b) => Some(b),
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "invalid_raw_base64", "message": e })),
                )
                    .into_response();
            }
        },
        None => None,
    };

    let record = CaptureRecord {
        id: req.id.unwrap_or_default(),
        captured_at: req.captured_at.unwrap_or_default(),
        synced_at: String::new(),
        sha256: req.sha256.unwrap_or_default(),
        device_name: req.device_name.unwrap_or_else(|| "Galaxy S24".into()),
        lens_id: req.lens_id.unwrap_or_else(|| "wide_24mm".into()),
        secondary_lens_id: req.secondary_lens_id,
        equiv35mm: req.equiv35mm.unwrap_or(24),
        aperture: req.aperture.unwrap_or(1.8),
        iso: req.iso.unwrap_or(100),
        shutter_speed_sec: req.shutter_speed_sec.unwrap_or(1.0 / 250.0),
        white_balance_kelvin: req.white_balance_kelvin.unwrap_or(5500),
        focus_distance_meters: req.focus_distance_meters.unwrap_or(3.0),
        ev_compensation: req.ev_compensation.unwrap_or(0.0),
        format: req.format.unwrap_or_default(),
        has_raw: raw_bytes.is_some(),
        has_secondary: secondary_bytes.is_some(),
        recipe_id: req.recipe_id.or(req.lut_id.clone()),
        lut_id: req.lut_id,
        mission_id: req.mission_id,
        mission_title: req.mission_title,
        location_tag: req.location_tag,
        style_category: req.style_category.unwrap_or_else(|| "street".into()),
        width: req.width.unwrap_or(4000),
        height: req.height.unwrap_or(2667),
        file_size_bytes: 0,
        histogram: req.histogram.unwrap_or_default(),
        dominant_colors: req.dominant_colors.unwrap_or_default(),
        critique_score: req.critique_score.unwrap_or(88),
        critique_summary: req.critique_summary.unwrap_or_default(),
        google_photos_status: "pending".into(),
        image_content_type: req.image_content_type.unwrap_or_default(),
        image_path: String::new(),
        secondary_path: None,
        raw_path: None,
        dng_metadata: None,
        metadata: req.metadata,
    };

    match state.store.add_capture(AddCaptureInput {
        record,
        image_bytes,
        secondary_bytes,
        secondary_content_type: req.secondary_content_type,
        raw_bytes,
    }) {
        Ok((saved, duplicate)) => {
            if !duplicate {
                state.emit(
                    "capture_created",
                    json!({
                        "captureId": saved.id,
                        "sha256": saved.sha256,
                        "hasRaw": saved.has_raw,
                        "hasSecondary": saved.has_secondary,
                    }),
                );
            }
            let status = if duplicate {
                StatusCode::OK
            } else {
                StatusCode::CREATED
            };
            (
                status,
                Json(json!({
                    "capture": saved,
                    "duplicate": duplicate,
                })),
            )
                .into_response()
        }
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "upload_failed", "message": e })),
        )
            .into_response(),
    }
}

async fn handle_sync_events(
    State(state): State<Arc<ObturaState>>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let mut rx = state.events_tx.subscribe();
    let count = state.store.count();

    let s = stream! {
        let hello = json!({
            "app": "obtura",
            "version": OBTURA_VERSION,
            "captures": count,
            "engine": "rust-raw-f32",
        });
        yield Ok(Event::default().event("connected").data(hello.to_string()));

        loop {
            match rx.recv().await {
                Ok(msg) => {
                    yield Ok(Event::default().event(msg.event).data(msg.payload.to_string()));
                }
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => break,
            }
        }
    };

    Sse::new(s).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(20))
            .text("ping"),
    )
}

// --- Film Recipes CRUD ---

async fn handle_list_recipes(State(state): State<Arc<ObturaState>>) -> impl IntoResponse {
    let recipes = state.store.list_recipes();
    Json(json!({
        "recipes": recipes,
        "total": recipes.len(),
    }))
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct UpsertRecipeRequest {
    id: Option<String>,
    name: String,
    short_code: Option<String>,
    inspired_by: Option<String>,
    category: Option<String>,
    description: Option<String>,
    best_for: Option<String>,
    slot: Option<u8>,
    swatches: Option<Vec<String>>,
    adjustments: RawAdjustments,
}

async fn handle_upsert_recipe(
    State(state): State<Arc<ObturaState>>,
    Json(req): Json<UpsertRecipeRequest>,
) -> Response {
    let recipe = FilmRecipe {
        id: req.id.unwrap_or_default(),
        name: req.name,
        short_code: req.short_code.unwrap_or_default(),
        inspired_by: req.inspired_by.unwrap_or_default(),
        category: req.category.unwrap_or_default(),
        description: req.description.unwrap_or_default(),
        best_for: req.best_for.unwrap_or_default(),
        is_built_in: false,
        slot: req.slot,
        swatches: req.swatches.unwrap_or_default(),
        adjustments: req.adjustments,
    };

    match state.store.upsert_recipe(recipe) {
        Ok(saved) => {
            state.emit(
                "recipe_updated",
                json!({ "recipeId": saved.id, "action": "upsert" }),
            );
            (StatusCode::CREATED, Json(json!({ "recipe": saved }))).into_response()
        }
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "invalid_recipe", "message": e })),
        )
            .into_response(),
    }
}

async fn handle_delete_recipe(
    State(state): State<Arc<ObturaState>>,
    Path(id): Path<String>,
) -> Response {
    match state.store.delete_recipe(&id) {
        Ok(true) => {
            state.emit(
                "recipe_updated",
                json!({ "recipeId": id, "action": "delete" }),
            );
            (StatusCode::OK, Json(json!({ "ok": true, "id": id }))).into_response()
        }
        Ok(false) => (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "not_found", "message": "Custom recipe not found" })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "delete_forbidden", "message": e })),
        )
            .into_response(),
    }
}

// --- Native Rust RAW Develop Endpoint (Concurrency-Bounded & Offloaded to `spawn_blocking`) ---

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct RawDevelopRequest {
    capture_id: Option<String>,
    recipe_id: Option<String>,
    adjustments: Option<RawAdjustments>,
    image_base64: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RawDevelopResponse {
    capture_id: Option<String>,
    recipe_id: Option<String>,
    content_type: String,
    preview_base64: String,
    stats: ProcessStats,
}

enum DevelopSource {
    RasterBytes(Vec<u8>),
    SyntheticDemo {
        scene_id: String,
        dominant_colors: Vec<String>,
    },
}

fn develop_source_blocking(
    source: DevelopSource,
    target_w: u32,
    target_h: u32,
    adjustments: RawAdjustments,
) -> Result<(Vec<u8>, ProcessStats), (StatusCode, &'static str, String)> {
    let (mut pixels, width, height) = match source {
        DevelopSource::RasterBytes(bytes) => decode_raster_to_rgba(&bytes, target_w, target_h)
            .map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, "invalid_image", e))?,
        DevelopSource::SyntheticDemo {
            scene_id,
            dominant_colors,
        } => (
            render_synthetic_scene_rgba(&scene_id, &dominant_colors, target_w, target_h),
            target_w,
            target_h,
        ),
    };

    develop_rgba_to_png(&mut pixels, width, height, &adjustments)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, "encode_failed", e))
}

async fn handle_raw_develop(
    State(state): State<Arc<ObturaState>>,
    Json(req): Json<RawDevelopRequest>,
) -> Response {
    let target_w = req.width.unwrap_or(640).clamp(32, 960);
    let target_h = req.height.unwrap_or(426).clamp(32, 960);

    // Resolve adjustments: explicit adjustments override recipe, or fall back to recipeId
    let adjustments = if let Some(adj) = req.adjustments {
        adj
    } else if let Some(ref rid) = req.recipe_id {
        state
            .store
            .get_recipe(rid)
            .map(|r| r.adjustments)
            .unwrap_or_default()
    } else {
        RawAdjustments::default()
    };

    // Resolve input source with strict error handling outside demo SVG placeholders
    let source = if let Some(ref b64) = req.image_base64 {
        match decode_b64_payload(b64) {
            Ok(bytes) if !bytes.is_empty() => DevelopSource::RasterBytes(bytes),
            Ok(_) => {
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(json!({
                        "error": "invalid_image",
                        "message": "imageBase64 decoded to empty bytes"
                    })),
                )
                    .into_response();
            }
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "invalid_base64", "message": e })),
                )
                    .into_response();
            }
        }
    } else if let Some(ref cid) = req.capture_id {
        let Some(cap) = state.store.get(cid) else {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "not_found", "message": "Capture not found" })),
            )
                .into_response();
        };
        let is_svg = cap.image_content_type.eq_ignore_ascii_case("image/svg+xml")
            || cap.image_path.to_ascii_lowercase().ends_with(".svg");

        if is_svg {
            if state.config.demo_mode {
                DevelopSource::SyntheticDemo {
                    scene_id: cap.id.clone(),
                    dominant_colors: cap.dominant_colors.clone(),
                }
            } else {
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    Json(json!({
                        "error": "unsupported_image_format",
                        "message": "SVG capture cannot be raster-developed outside DEMO_MODE"
                    })),
                )
                    .into_response();
            }
        } else {
            let abs_path = match state.store.resolve_media_path(&cap.image_path) {
                Ok(p) => p,
                Err(e) => {
                    return (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        Json(json!({ "error": "invalid_media_path", "message": e })),
                    )
                        .into_response();
                }
            };
            match tokio::fs::read(&abs_path).await {
                Ok(bytes) if !bytes.is_empty() => DevelopSource::RasterBytes(bytes),
                Ok(_) => {
                    return (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        Json(json!({
                            "error": "invalid_image",
                            "message": "Stored image file is empty"
                        })),
                    )
                        .into_response();
                }
                Err(e) => {
                    return (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        Json(json!({
                            "error": "media_unreadable",
                            "message": format!("Unable to read capture media: {e}")
                        })),
                    )
                        .into_response();
                }
            }
        }
    } else if state.config.demo_mode {
        DevelopSource::SyntheticDemo {
            scene_id: "demo_paulista_neon".to_string(),
            dominant_colors: Vec::new(),
        }
    } else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "error": "missing_input",
                "message": "Provide captureId or imageBase64 to develop"
            })),
        )
            .into_response();
    };

    // Bound concurrent RAW develop jobs so CPU/memory stay predictable
    let _permit = match state.raw_develop_semaphore.clone().acquire_owned().await {
        Ok(p) => p,
        Err(_) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({
                    "error": "engine_unavailable",
                    "message": "RAW development pool is shutting down"
                })),
            )
                .into_response();
        }
    };

    // Offload heavy decode + f32 pixel pipeline + PNG encode to Tokio blocking thread pool
    let join_res = tokio::task::spawn_blocking(move || {
        develop_source_blocking(source, target_w, target_h, adjustments)
    })
    .await;

    let (png_bytes, stats) = match join_res {
        Ok(Ok(pair)) => pair,
        Ok(Err((status, code, msg))) => {
            return (status, Json(json!({ "error": code, "message": msg }))).into_response();
        }
        Err(e) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({
                    "error": "worker_failed",
                    "message": format!("RAW develop worker panicked: {e}")
                })),
            )
                .into_response();
        }
    };

    let resp = RawDevelopResponse {
        capture_id: req.capture_id,
        recipe_id: req.recipe_id,
        content_type: "image/png".to_string(),
        preview_base64: BASE64.encode(&png_bytes),
        stats,
    };

    (StatusCode::OK, Json(resp)).into_response()
}

// --- Revela Photos & Google Photos Bridge Endpoints ---

async fn handle_bridge_status(State(state): State<Arc<ObturaState>>) -> impl IntoResponse {
    Json(state.bridge.status())
}

async fn handle_bridge_config(
    State(state): State<Arc<ObturaState>>,
    Json(update): Json<BridgeConfigUpdate>,
) -> Response {
    match state.bridge.update_config(update) {
        Ok(status) => {
            state.emit("bridge_updated", json!({ "mode": status.mode }));
            (StatusCode::OK, Json(status)).into_response()
        }
        Err(BridgeError::Forbidden(e)) => (
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "revela_inbox_confined", "message": e })),
        )
            .into_response(),
        Err(BridgeError::BadRequest(e)) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "invalid_bridge_config", "message": e })),
        )
            .into_response(),
    }
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct BridgeRunRequest {
    dry_run: Option<bool>,
}

async fn handle_bridge_run(State(state): State<Arc<ObturaState>>, body: Bytes) -> Response {
    let req: BridgeRunRequest = if body.is_empty() {
        BridgeRunRequest::default()
    } else {
        serde_json::from_slice(&body).unwrap_or_default()
    };

    match state.bridge.run(req.dry_run) {
        Ok(run) => {
            let status = state.bridge.status();
            state.emit(
                "bridge_updated",
                json!({
                    "mode": run.mode,
                    "dryRun": run.dry_run,
                    "processedCount": run.processed_count,
                }),
            );
            (
                StatusCode::OK,
                Json(json!({
                    "run": run,
                    "status": status,
                })),
            )
                .into_response()
        }
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "bridge_run_failed", "message": e })),
        )
            .into_response(),
    }
}

// --- Fallback Pairing v2 + Discovery Router (only if `kit-rs` lacks `"obtura"`) ---

struct FallbackKitState {
    manifest: ServiceManifest,
    manifest_bytes: Bytes,
    pairing: Arc<PairingServer>,
    server_name: String,
    urls: Arc<dyn Fn() -> Vec<String> + Send + Sync>,
    claim_limiter: Arc<SlidingWindowRateLimiter>,
    poll_limiter: Arc<SlidingWindowRateLimiter>,
}

fn build_fallback_suite_router(
    manifest: ServiceManifest,
    pairing: Arc<PairingServer>,
    server_name: String,
    urls: Arc<dyn Fn() -> Vec<String> + Send + Sync>,
) -> Router {
    let manifest_bytes = Bytes::from(serde_json::to_vec(&manifest).expect("serialize manifest"));
    let health_path = manifest.health_path.clone();

    let st = Arc::new(FallbackKitState {
        manifest,
        manifest_bytes,
        pairing,
        server_name,
        urls,
        claim_limiter: Arc::new(SlidingWindowRateLimiter::new(
            DEFAULT_CLAIM_RATE_LIMIT,
            60_000,
            None,
        )),
        poll_limiter: Arc::new(SlidingWindowRateLimiter::new(
            DEFAULT_POLL_RATE_LIMIT,
            60_000,
            None,
        )),
    });

    Router::new()
        .route(SUITE_MANIFEST_PATH, get(fb_manifest))
        .route(&health_path, get(fb_health))
        .route("/v1/pair", get(fb_verify_pair))
        .route("/v1/pair/claim", post(fb_claim))
        .route("/v1/pair/claim/{id}", get(fb_poll))
        .route("/v1/pair/claim/{id}/ack", post(fb_ack))
        .route("/v1/admin/pair/secret", post(fb_admin_secret))
        .route("/v1/admin/pair/pending", get(fb_admin_pending))
        .route("/v1/admin/pair/approve/{id}", post(fb_admin_approve))
        .route("/v1/admin/pair/deny/{id}", post(fb_admin_deny))
        .route("/v1/admin/devices", get(fb_admin_devices))
        .route("/v1/admin/devices/{id}", delete(fb_admin_revoke))
        .with_state(st)
}

fn fb_remote(extensions: &Extensions) -> Option<SocketAddr> {
    extensions.get::<ConnectInfo<SocketAddr>>().map(|c| c.0)
}

fn fb_is_admin(state: &FallbackKitState, remote: Option<SocketAddr>, headers: &HeaderMap) -> bool {
    let has_xff = headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    if is_loopback_addr(remote) && !has_xff {
        return true;
    }
    if let Some(bearer) = extract_bearer(headers) {
        if let Some(dev) = state.pairing.authenticate_token(&bearer) {
            if dev.role == DeviceRole::Owner {
                return true;
            }
        }
    }
    false
}

fn fb_json(status: StatusCode, body: &impl Serialize) -> Response {
    let bytes = serde_json::to_vec(body).unwrap_or_else(|_| b"{}".to_vec());
    let mut resp = (status, bytes).into_response();
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    resp.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-store"),
    );
    resp
}

fn fb_err(err: PairingError) -> Response {
    let status = StatusCode::from_u16(err.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    fb_json(status, &json!({ "error": err.code, "message": err.message }))
}

async fn fb_manifest(State(st): State<Arc<FallbackKitState>>) -> Response {
    let mut resp = (StatusCode::OK, st.manifest_bytes.clone()).into_response();
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    resp.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache"),
    );
    resp
}

async fn fb_health() -> Response {
    fb_json(StatusCode::OK, &json!({ "ok": true }))
}

async fn fb_verify_pair(State(st): State<Arc<FallbackKitState>>, headers: HeaderMap) -> Response {
    let dev = extract_bearer(&headers).and_then(|b| st.pairing.authenticate_token(&b));
    let Some(dev) = dev else {
        return fb_json(
            StatusCode::UNAUTHORIZED,
            &json!({ "error": "unauthorized", "message": "Invalid or revoked device token." }),
        );
    };
    fb_json(
        StatusCode::OK,
        &json!({
            "name": st.server_name,
            "app": st.manifest.app,
            "version": st.manifest.version,
            "deviceId": dev.id,
            "role": dev.role,
            "capabilities": st.manifest.capabilities,
        }),
    )
}

async fn fb_claim(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let ip = extract_client_ip(fb_remote(&extensions), &headers);
    if !st.claim_limiter.allow(&ip) {
        return fb_json(
            StatusCode::TOO_MANY_REQUESTS,
            &json!({ "error": "rate_limited", "message": "Too many pairing attempts." }),
        );
    }
    let input: ClaimInput = serde_json::from_slice(&body).unwrap_or_default();
    match st.pairing.claim(input) {
        Ok(res) => fb_json(StatusCode::ACCEPTED, &res),
        Err(e) => fb_err(e),
    }
}

async fn fb_poll(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    Path(id): Path<String>,
    Query(query): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    let ip = extract_client_ip(fb_remote(&extensions), &headers);
    if !st.poll_limiter.allow(&ip) {
        return fb_json(
            StatusCode::TOO_MANY_REQUESTS,
            &json!({ "error": "rate_limited", "message": "Too many poll requests." }),
        );
    }
    let secret = headers
        .get("x-pair-secret")
        .and_then(|v| v.to_str().ok())
        .map(ToOwned::to_owned)
        .or_else(|| query.get("secret").cloned())
        .unwrap_or_default();
    match st.pairing.poll(&id, &secret) {
        Ok(res) => fb_json(StatusCode::OK, &res),
        Err(e) => fb_err(e),
    }
}

async fn fb_ack(
    State(st): State<Arc<FallbackKitState>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    let secret = headers
        .get("x-pair-secret")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    match st.pairing.ack(&id, secret) {
        Ok(()) => fb_json(StatusCode::OK, &json!({ "ok": true })),
        Err(e) => fb_err(e),
    }
}

async fn fb_admin_secret(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    headers: HeaderMap,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted to localhost or owner." }),
        );
    }
    let mut created = st.pairing.create_secret();
    let urls = (st.urls)();
    if !urls.is_empty() {
        if let Ok(uri) = build_pairing_uri(&QrPayload {
            scheme: "obtura".to_string(),
            version: 2,
            name: st.server_name.clone(),
            pair: created.secret.clone(),
            urls,
            fp: None,
        }) {
            created.uri = Some(uri);
        }
    }
    fb_json(StatusCode::CREATED, &created)
}

async fn fb_admin_pending(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    headers: HeaderMap,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted." }),
        );
    }
    fb_json(StatusCode::OK, &json!({ "pending": st.pairing.pending() }))
}

async fn fb_admin_approve(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted." }),
        );
    }
    let opts: ApproveOptions = if body.is_empty() {
        ApproveOptions::default()
    } else {
        serde_json::from_slice(&body).unwrap_or_default()
    };
    match st.pairing.approve(&id, opts) {
        Ok(device) => fb_json(StatusCode::OK, &json!({ "device": device })),
        Err(e) => fb_err(e),
    }
}

async fn fb_admin_deny(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted." }),
        );
    }
    match st.pairing.deny(&id) {
        Ok(()) => fb_json(StatusCode::OK, &json!({ "ok": true })),
        Err(e) => fb_err(e),
    }
}

async fn fb_admin_devices(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    headers: HeaderMap,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted." }),
        );
    }
    fb_json(StatusCode::OK, &json!({ "devices": st.pairing.devices() }))
}

async fn fb_admin_revoke(
    State(st): State<Arc<FallbackKitState>>,
    extensions: Extensions,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    if !fb_is_admin(&st, fb_remote(&extensions), &headers) {
        return fb_json(
            StatusCode::FORBIDDEN,
            &json!({ "error": "forbidden", "message": "Admin access restricted." }),
        );
    }
    match st.pairing.revoke(&id) {
        Ok(true) => fb_json(StatusCode::OK, &json!({ "ok": true })),
        Ok(false) => fb_json(StatusCode::NOT_FOUND, &json!({ "ok": false })),
        Err(e) => fb_err(e),
    }
}
