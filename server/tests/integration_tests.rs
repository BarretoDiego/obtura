use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tempfile::TempDir;
use tokio::sync::{broadcast, Semaphore};
use tower::ServiceExt;

use selfstream_kit::pairing::{
    compute_verification_code, ApproveOptions, ClaimInput, DeviceRole, PairingServer,
    PairingServerOptions, PAIRING_TEST_VECTOR_CODE, PAIRING_TEST_VECTOR_NONCE,
    PAIRING_TEST_VECTOR_SECRET,
};

use obtura_server::api::{
    build_obtura_manifest, build_router, ObturaState, DEFAULT_RAW_DEVELOP_CONCURRENCY,
};
use obtura_server::bridge::Bridge;
use obtura_server::config::Config;
use obtura_server::demo_svg::demo_dng_stub;
use obtura_server::raw_engine::{
    encode_rgba_to_png, inspect_dng_header, process_rgba_buffer, render_synthetic_scene_rgba,
    RawAdjustments,
};
use obtura_server::store::{sha256_hex, Store};

fn loopback_info() -> ConnectInfo<SocketAddr> {
    ConnectInfo(SocketAddr::from(([127, 0, 0, 1], 54321)))
}

fn remote_info() -> ConnectInfo<SocketAddr> {
    ConnectInfo(SocketAddr::from(([203, 0, 113, 10], 44444)))
}

fn with_peer(mut req: Request<Body>, peer: ConnectInfo<SocketAddr>) -> Request<Body> {
    req.extensions_mut().insert(peer);
    req
}

fn build_test_app_with_inbox(
    demo_mode: bool,
    revela_inbox_dir: Option<&Path>,
) -> (axum::Router, TempDir, Arc<Store>, Arc<PairingServer>) {
    let tmp = TempDir::new().expect("tempdir");
    let (app, store, pairing) = open_test_app(tmp.path(), demo_mode, revela_inbox_dir);
    (app, tmp, store, pairing)
}

fn open_test_app(
    data_dir: &Path,
    demo_mode: bool,
    revela_inbox_dir: Option<&Path>,
) -> (axum::Router, Arc<Store>, Arc<PairingServer>) {
    let inbox_str = revela_inbox_dir.map(|p| p.to_string_lossy().to_string());
    let cfg = Config::load_with(|key| match key {
        "OBTURA_DATA_DIR" => Some(data_dir.to_string_lossy().to_string()),
        "OBTURA_SERVER_NAME" => Some("Obtura Test Lab".to_string()),
        "OBTURA_PUBLIC_URLS" => Some("https://demo.mesh.invalid:8600".to_string()),
        "DEMO_MODE" => Some(if demo_mode { "1" } else { "0" }.to_string()),
        "OBTURA_REVELA_INBOX_DIR" => inbox_str.clone(),
        _ => None,
    });

    let store = Arc::new(Store::new(&cfg.data_dir).expect("init store"));
    if demo_mode {
        store.seed_demo_data().expect("seed demo data");
    }
    let pairing = Arc::new(
        PairingServer::new(PairingServerOptions {
            devices_file: Some(store.data_dir().join("devices.json")),
            ..Default::default()
        })
        .expect("init pairing"),
    );
    let bridge = Arc::new(Bridge::new(Arc::clone(&store), &cfg).expect("init bridge"));
    let (events_tx, _) = broadcast::channel(64);
    let manifest = build_obtura_manifest();

    let state = Arc::new(ObturaState {
        web_dir: None,
        config: cfg,
        store: Arc::clone(&store),
        bridge,
        pairing: Arc::clone(&pairing),
        events_tx,
        manifest,
        raw_develop_semaphore: Arc::new(Semaphore::new(DEFAULT_RAW_DEVELOP_CONCURRENCY)),
    });

    (build_router(state), store, pairing)
}

fn build_test_app(demo_mode: bool) -> (axum::Router, TempDir, Arc<Store>, Arc<PairingServer>) {
    build_test_app_with_inbox(demo_mode, None)
}

fn issue_device_token(pairing: &PairingServer, name: &str, role: DeviceRole) -> String {
    let secret = pairing.create_secret().secret;
    let claim = pairing
        .claim(ClaimInput {
            secret: Some(secret.clone()),
            device: Some(name.to_string()),
            platform: Some("android".to_string()),
            nonce: Some(PAIRING_TEST_VECTOR_NONCE.to_string()),
        })
        .expect("claim");
    pairing
        .approve(
            &claim.request_id,
            ApproveOptions {
                role: Some(role),
                ..Default::default()
            },
        )
        .expect("approve");
    let poll = pairing.poll(&claim.request_id, &secret).expect("poll");
    poll.token.expect("issued token")
}

async fn read_json(resp: axum::response::Response) -> Value {
    let bytes = resp
        .into_body()
        .collect()
        .await
        .expect("collect body")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("parse json")
}

async fn device_request(
    app: &axum::Router,
    token: &str,
    method: &str,
    path: &str,
    body: Option<&Value>,
) -> axum::response::Response {
    let mut req = Request::builder()
        .method(method)
        .uri(path)
        .header("authorization", format!("Bearer {token}"));
    let request_body = if let Some(body) = body {
        req = req.header("content-type", "application/json");
        Body::from(body.to_string())
    } else {
        Body::empty()
    };
    app.clone()
        .oneshot(with_peer(req.body(request_body).unwrap(), remote_info()))
        .await
        .unwrap()
}

#[tokio::test]
async fn interrupted_upload_is_retryable_and_survives_reopening_the_companion() {
    let (app, tmp, store, pairing) = build_test_app(false);
    let token = issue_device_token(&pairing, "Galaxy S24", DeviceRole::Owner);
    let image = include_bytes!("../../web/assets/scenes/liberdade-blue.jpg");
    let raw = demo_dng_stub("Retry fixture DNG header");
    let hash = sha256_hex(image);
    let request = json!({
        "id": "liberdade_retry",
        "capturedAt": "2026-12-27T21:00:00Z",
        "sha256": hash,
        "imageContentType": "image/jpeg",
        "imageBase64": BASE64.encode(image),
        "rawBase64": BASE64.encode(&raw),
        "metadata": {
            "cameraMake": "Samsung",
            "cameraModel": "Galaxy S24",
            "city": "São Paulo",
            "latitude": -23.555,
            "longitude": -46.635,
            "keywords": ["hora azul", "rua & noite"]
        }
    });
    let check = json!({ "hashes": [hash] });
    let index = store.data_dir().join("captures.json");
    let monthly_media_dir = store.data_dir().join("captures/2026/12");

    let stream = device_request(&app, &token, "GET", "/v1/sync/events", None).await;
    assert_eq!(stream.status(), StatusCode::OK);
    let mut events = stream.into_body();
    assert!(next_sse_frame(&mut events).await.contains("event: connected"));

    // Block the index publication while still allowing the JPEG and DNG writes.
    std::fs::create_dir(&index).unwrap();
    let response =
        device_request(&app, &token, "POST", "/v1/sync/upload", Some(&request)).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    assert_eq!(read_json(response).await["error"], "upload_failed");

    let response = device_request(&app, &token, "POST", "/v1/sync/check", Some(&check)).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(read_json(response).await, json!({"existing": [], "missing": [hash]}));
    let response = device_request(&app, &token, "GET", "/v1/captures/liberdade_retry", None).await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert_eq!(std::fs::read_dir(&monthly_media_dir).unwrap().count(), 0);

    std::fs::remove_dir(&index).unwrap();
    let response =
        device_request(&app, &token, "POST", "/v1/sync/upload", Some(&request)).await;
    assert_eq!(response.status(), StatusCode::CREATED);
    assert_eq!(read_json(response).await["duplicate"], false);
    let event = next_sse_frame(&mut events).await;
    assert!(event.contains("event: capture_created"));
    assert!(event.contains("\"captureId\":\"liberdade_retry\""));

    let response =
        device_request(&app, &token, "POST", "/v1/sync/upload", Some(&request)).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(read_json(response).await["duplicate"], true);
    assert_eq!(std::fs::read_dir(&monthly_media_dir).unwrap().count(), 2);

    drop((app, store, pairing));
    let (reopened, _, _) = open_test_app(tmp.path(), false, None);
    let response = device_request(&reopened, &token, "POST", "/v1/sync/check", Some(&check)).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(read_json(response).await, json!({"existing": [hash], "missing": []}));

    let response = device_request(&reopened, &token, "GET", "/v1/captures", None).await;
    assert_eq!(response.status(), StatusCode::OK);
    let listing = read_json(response).await;
    assert_eq!(listing["total"], 1);
    for (key, value) in request["metadata"].as_object().unwrap() {
        assert_eq!(&listing["captures"][0]["metadata"][key], value, "{key}");
    }

    for (file, content_type, expected) in [
        ("image", "image/jpeg", image.as_slice()),
        ("raw", "image/x-adobe-dng", raw.as_slice()),
    ] {
        let path = format!("/v1/captures/liberdade_retry/{file}");
        let response = device_request(&reopened, &token, "GET", &path, None).await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()["content-type"], content_type);
        assert_eq!(response.into_body().collect().await.unwrap().to_bytes().as_ref(), expected);
    }

    let response = device_request(&reopened, &token, "GET", "/v1/captures/liberdade_retry/xmp", None).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()["content-disposition"], "attachment; filename=\"liberdade_retry.xmp\"");
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let xmp = std::str::from_utf8(&bytes).unwrap();
    assert!(xmp.contains("photoshop:City=\"São Paulo\""));
    assert!(xmp.contains("exif:GPSLatitude=\"23,33.3000S\""));
    assert!(xmp.contains("<rdf:li>rua &amp; noite</rdf:li>"));
}

async fn next_sse_frame(stream: &mut Body) -> String {
    let frame = tokio::time::timeout(Duration::from_secs(2), stream.frame())
        .await
        .expect("SSE event within timeout")
        .expect("SSE stream is open")
        .expect("read SSE frame");
    String::from_utf8(frame.into_data().expect("SSE data frame").to_vec()).unwrap()
}

#[tokio::test]
async fn test_health_and_discovery_manifest_and_web_pwa() {
    let (app, _tmp, _store, _pairing) = build_test_app(true);

    let resp = app
        .clone()
        .oneshot(Request::builder().uri("/healthz").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = read_json(resp).await;
    assert_eq!(body["ok"], true);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/.well-known/suite-service.json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let manifest = read_json(resp).await;
    assert_eq!(manifest["suite"], "selfstream");
    assert_eq!(manifest["app"], "obtura");
    assert_eq!(manifest["displayName"], "Obtura");
    assert_eq!(manifest["pairing"]["version"], 2);
    assert_eq!(manifest["pairing"]["scheme"], "obtura://pair");
    let caps = manifest["capabilities"].as_array().unwrap();
    assert!(caps.iter().any(|c| c == "raw-rust-engine"));
    assert!(caps.iter().any(|c| c == "film-recipes"));
    assert!(caps.iter().any(|c| c == "photo-analysis"));

    let resp = app
        .clone()
        .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let html = String::from_utf8_lossy(&bytes);
    assert!(html.contains("OBTURA"));
    assert!(html.contains("MOTOR RAW RUST"));
    assert!(html.contains("Analisar foto"));
    assert!(html.contains("analysisStatus"));

    let resp = app
        .oneshot(Request::builder().uri("/app.js").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let js = resp.into_body().collect().await.unwrap().to_bytes();
    let js = String::from_utf8_lossy(&js);
    assert!(js.contains("/analyze"));
    assert!(js.contains("runCaptureAnalysis"));
}

#[tokio::test]
async fn test_pairing_v2_mandatory_vector_625877_and_full_flow() {
    let code = compute_verification_code(PAIRING_TEST_VECTOR_SECRET, PAIRING_TEST_VECTOR_NONCE)
        .expect("compute verification code");
    assert_eq!(code, "625877");
    assert_eq!(code, PAIRING_TEST_VECTOR_CODE);

    let (app, _tmp, _store, _pairing) = build_test_app(false);

    let req = with_peer(
        Request::builder()
            .method("POST")
            .uri("/v1/admin/pair/secret")
            .body(Body::empty())
            .unwrap(),
        loopback_info(),
    );
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let secret_json = read_json(resp).await;
    let secret = secret_json["secret"].as_str().unwrap().to_string();
    let uri = secret_json["uri"].as_str().unwrap();
    assert!(uri.starts_with("obtura://pair?"));

    let claim_body = json!({
        "secret": secret,
        "nonce": PAIRING_TEST_VECTOR_NONCE,
        "device": "Galaxy S24 Ultra Test",
        "platform": "android"
    });
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/v1/pair/claim")
                .header("content-type", "application/json")
                .body(Body::from(claim_body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let claim_json = read_json(resp).await;
    let claim_id = claim_json["requestId"].as_str().unwrap().to_string();
    assert_eq!(claim_json["code"].as_str().unwrap().len(), 6);

    let req = with_peer(
        Request::builder()
            .method("POST")
            .uri(format!("/v1/admin/pair/approve/{claim_id}"))
            .header("content-type", "application/json")
            .body(Body::from(r#"{"role":"owner"}"#))
            .unwrap(),
        loopback_info(),
    );
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/v1/pair/claim/{claim_id}"))
                .header("x-pair-secret", &secret)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let poll_json = read_json(resp).await;
    assert_eq!(poll_json["status"], "approved");
    let token = poll_json["token"].as_str().unwrap().to_string();

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/v1/pair")
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let verify_json = read_json(resp).await;
    assert_eq!(verify_json["app"], "obtura");
}

#[test]
fn test_native_rust_raw_engine_pixel_math_and_dng_header() {
    let mut base = vec![80u8, 80, 80, 255].repeat(64 * 64);
    let mut bright = base.clone();
    let stats_neutral = process_rgba_buffer(&mut base, 64, 64, &RawAdjustments::default());
    let stats_ev = process_rgba_buffer(
        &mut bright,
        64,
        64,
        &RawAdjustments {
            exposure_ev: 1.0,
            ..Default::default()
        },
    );
    assert!(stats_ev.mean_luma > stats_neutral.mean_luma + 50.0);
    assert_eq!(stats_ev.luma_histogram.len(), 64);
    assert_eq!(stats_ev.red_histogram.len(), 64);
    assert_eq!(stats_ev.green_histogram.len(), 64);
    assert_eq!(stats_ev.blue_histogram.len(), 64);

    let mut red_buf = vec![200u8, 40, 40, 255].repeat(16 * 16);
    let mut blue_buf = vec![40u8, 40, 200, 255].repeat(16 * 16);
    let mono_red = RawAdjustments {
        monochrome: true,
        bw_filter: "red".to_string(),
        ..Default::default()
    };
    let sr = process_rgba_buffer(&mut red_buf, 16, 16, &mono_red);
    let sb = process_rgba_buffer(&mut blue_buf, 16, 16, &mono_red);
    assert_eq!(red_buf[0], red_buf[1]);
    assert_eq!(red_buf[1], red_buf[2]);
    assert!(sr.mean_luma > sb.mean_luma + 50.0);

    let (w, h) = (32u32, 32u32);
    let mut spot = vec![0u8; (w * h * 4) as usize];
    for i in 0..(w * h) as usize {
        spot[i * 4 + 3] = 255;
    }
    for y in 14..18 {
        for x in 14..18 {
            let off = (y * w + x) as usize * 4;
            spot[off] = 255;
            spot[off + 1] = 255;
            spot[off + 2] = 255;
        }
    }
    process_rgba_buffer(
        &mut spot,
        w,
        h,
        &RawAdjustments {
            halation: 0.9,
            ..Default::default()
        },
    );
    let halo_off = (15 * w + 12) as usize * 4;
    assert!(spot[halo_off] > 15 && spot[halo_off] > spot[halo_off + 2]);

    let mut grained = vec![128u8, 128, 128, 255].repeat(32 * 32);
    process_rgba_buffer(
        &mut grained,
        32,
        32,
        &RawAdjustments {
            grain_amount: 0.8,
            grain_size: 1.0,
            grain_roughness: 0.7,
            ..Default::default()
        },
    );
    let min_v = grained.iter().step_by(4).copied().min().unwrap();
    let max_v = grained.iter().step_by(4).copied().max().unwrap();
    assert!(max_v - min_v >= 10);

    let dng = demo_dng_stub("Galaxy S24 Test Frame");
    let meta = inspect_dng_header(&dng);
    assert!(meta.valid);
    assert_eq!(meta.endianness, "little-endian (II)");
    assert_eq!(meta.ifd_count, 2);
    assert!(meta.has_dng_version);
    assert_eq!(meta.dng_version.as_deref(), Some("1.4.0.0"));
    assert!(meta
        .description
        .as_deref()
        .unwrap()
        .contains("Galaxy S24 Test Frame"));
    assert_eq!(meta.byte_size, dng.len());
    assert_eq!(meta.sha256.len(), 64);

    let mut synth = render_synthetic_scene_rgba("demo_paulista_neon", &[], 64, 48);
    let stats_synth = process_rgba_buffer(&mut synth, 64, 48, &RawAdjustments::default());
    assert_eq!(stats_synth.pixel_count, 64 * 48);
}

#[tokio::test]
async fn test_sync_check_upload_dual_raw_and_develop_endpoint() {
    let (app, _tmp, _store, pairing) = build_test_app(false);
    let token = issue_device_token(&pairing, "Galaxy S24", DeviceRole::Owner);

    // Genuine raster PNG image (so DEMO_MODE=0 real raster decode succeeds!)
    let rgba = render_synthetic_scene_rgba("demo_paulista_neon", &[], 96, 64);
    let img_bytes = encode_rgba_to_png(&rgba, 96, 64).expect("encode png");
    let sec_bytes = img_bytes.clone();
    let raw_bytes = demo_dng_stub("Upload Test S24");
    let hash = sha256_hex(&img_bytes);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/sync/check")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(json!({ "hashes": [hash] }).to_string()))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let check_before = read_json(resp).await;
    assert_eq!(check_before["missing"].as_array().unwrap().len(), 1);
    assert_eq!(check_before["existing"].as_array().unwrap().len(), 0);

    let upload_body = json!({
        "sha256": hash,
        "deviceName": "Galaxy S24",
        "lensId": "wide_24mm",
        "secondaryLensId": "ultrawide_13mm",
        "equiv35mm": 24,
        "aperture": 1.8,
        "iso": 400,
        "shutterSpeedSec": 0.008,
        "whiteBalanceKelvin": 4800,
        "recipeId": "cinestill_800t",
        "locationTag": "Av. Paulista, SP",
        "styleCategory": "night",
        "imageContentType": "image/png",
        "imageBase64": BASE64.encode(&img_bytes),
        "secondaryBase64": BASE64.encode(&sec_bytes),
        "rawBase64": BASE64.encode(&raw_bytes)
    });
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/sync/upload")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(upload_body.to_string()))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let up_json = read_json(resp).await;
    assert_eq!(up_json["duplicate"], false);
    let cap_id = up_json["capture"]["id"].as_str().unwrap().to_string();
    assert_eq!(up_json["capture"]["hasRaw"], true);
    assert_eq!(up_json["capture"]["hasSecondary"], true);
    assert_eq!(up_json["capture"]["dngMetadata"]["valid"], true);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/sync/check")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(json!({ "hashes": [hash] }).to_string()))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    let check_after = read_json(resp).await;
    assert_eq!(check_after["existing"].as_array().unwrap().len(), 1);
    assert_eq!(check_after["missing"].as_array().unwrap().len(), 0);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .uri(format!("/v1/captures/{cap_id}/raw"))
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let dl_raw = resp.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&dl_raw[..4], b"II\x2A\x00");

    let resp = app
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/raw/develop")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "captureId": cap_id,
                        "recipeId": "cinestill_800t",
                        "width": 120,
                        "height": 80
                    })
                    .to_string(),
                ))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let dev_json = read_json(resp).await;
    assert_eq!(dev_json["contentType"], "image/png");
    let png_bytes = BASE64
        .decode(dev_json["previewBase64"].as_str().unwrap())
        .unwrap();
    assert_eq!(&png_bytes[..8], b"\x89PNG\r\n\x1a\n");
    assert_eq!(
        dev_json["stats"]["lumaHistogram"].as_array().unwrap().len(),
        64
    );
}

#[tokio::test]
async fn test_custom_recipes_crud_and_bridge_dry_run_and_revela_confinement_no_overwrite() {
    let revela_inbox = TempDir::new().unwrap();
    let (app, _tmp, store, pairing) = build_test_app_with_inbox(true, Some(revela_inbox.path()));
    let owner = issue_device_token(&pairing, "Desktop Darkroom", DeviceRole::Owner);

    // 1. List built-ins and verify conversion of app slider values
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .uri("/v1/recipes")
                .body(Body::empty())
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let library = read_json(resp).await;
    assert_eq!(library["total"], 35);
    let recipes = library["recipes"].as_array().unwrap();
    let tungsten = recipes.iter().find(|recipe| recipe["id"] == "kodak-vision3-500t").unwrap();
    let adjustments = &tungsten["adjustments"];
    assert!((adjustments["tempShift"].as_f64().unwrap() + 0.16).abs() < 1e-6);
    assert!((adjustments["exposureEv"].as_f64().unwrap() - 0.1).abs() < 1e-6);
    assert_eq!(adjustments["splitShadowHue"], 209.0);
    assert!((adjustments["grainSize"].as_f64().unwrap() - 1.1).abs() < 1e-6);

    // 2. Create custom recipe via loopback
    let create_req = json!({
        "id": "sp_bike_night",
        "name": "SP Bike Night 800T",
        "shortCode": "SPBN",
        "inspiredBy": "CineStill + Ricoh GR",
        "category": "night",
        "description": "Custom night cycling recipe",
        "adjustments": {
            "exposureEv": 0.2,
            "halation": 0.8,
            "grainAmount": 0.25
        }
    });
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/recipes")
                .header("content-type", "application/json")
                .body(Body::from(create_req.to_string()))
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);

    // 3. Built-in protected; custom deletable by loopback/owner
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("DELETE")
                .uri("/v1/recipes/cinestill_800t")
                .body(Body::empty())
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("DELETE")
                .uri("/v1/recipes/sp_bike_night")
                .body(Body::empty())
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // 4. Attempting to redirect revelaInboxDir over HTTP MUST be rejected (403 Forbidden)
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/integrations/google-photos/config")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "revela",
                        "revelaInboxDir": "/tmp/attacker_arbitrary_dir"
                    })
                    .to_string(),
                ))
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    // 5. Bridge dry-run on 6 seeded demo captures
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/integrations/google-photos/run")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"dryRun":true}"#))
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let dry = read_json(resp).await;
    assert_eq!(dry["run"]["dryRun"], true);
    assert_eq!(dry["run"]["processedCount"], 6);
    assert_eq!(std::fs::read_dir(revela_inbox.path()).unwrap().count(), 0);

    // 6. Pre-create one colliding filename in Revela inbox with sentinel bytes to prove NO OVERWRITE
    let paulista = store.get("demo_paulista_neon").unwrap();
    let paulista_fname = Path::new(&paulista.image_path)
        .file_name()
        .unwrap()
        .to_os_string();
    let sentinel_path = revela_inbox.path().join(&paulista_fname);
    std::fs::write(&sentinel_path, b"EXISTING_SENTINEL_DO_NOT_OVERWRITE").unwrap();

    // Switch mode to revela (without changing env-confined inbox dir)
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/integrations/google-photos/config")
                .header("content-type", "application/json")
                .body(Body::from(json!({ "mode": "revela" }).to_string()))
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // Execute Revela bridge run
    let run_url = "/v1/integrations/google-photos/run";
    let export = json!({"dryRun": false});
    let resp = device_request(&app, &owner, "POST", run_url, Some(&export)).await;
    assert_eq!(resp.status(), StatusCode::OK);
    let rev_run = read_json(resp).await;
    assert_eq!(rev_run["run"]["mode"], "revela");
    assert_eq!(rev_run["run"]["processedCount"], 5);
    assert_eq!(rev_run["status"]["pendingCount"], 1);
    assert_eq!(rev_run["status"]["syncedCount"], 5);
    assert_eq!(rev_run["run"]["skippedFiles"], json!([paulista_fname.to_str().unwrap()]));
    // Five other primary images, five DNGs, two secondary exposures.
    assert_eq!(rev_run["run"]["copiedFiles"].as_array().unwrap().len(), 12);
    assert_eq!(
        std::fs::read(&sentinel_path).unwrap(),
        b"EXISTING_SENTINEL_DO_NOT_OVERWRITE"
    );

    std::fs::remove_file(&sentinel_path).unwrap();
    let index_path = store.data_dir().join("captures.json");
    let backup_index = store.data_dir().join("captures.backup.json");
    std::fs::rename(&index_path, &backup_index).unwrap();
    std::fs::create_dir(&index_path).unwrap();
    let resp = device_request(&app, &owner, "POST", run_url, Some(&export)).await;
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let status = device_request(&app, &owner, "GET", "/v1/integrations/status", None).await;
    assert_eq!(read_json(status).await["pendingCount"], 1);
    std::fs::remove_dir(&index_path).unwrap();
    std::fs::rename(&backup_index, &index_path).unwrap();

    let resp = device_request(&app, &owner, "POST", run_url, Some(&export)).await;
    assert_eq!(resp.status(), StatusCode::OK);
    let retry = read_json(resp).await;
    assert_eq!(retry["run"]["captureIds"], json!(["demo_paulista_neon"]));
    assert_eq!(retry["run"]["copiedFiles"], json!([]));
    assert_eq!(retry["run"]["skippedFiles"].as_array().unwrap().len(), 3);
    assert_eq!(retry["status"]["pendingCount"], 0);
    for rel_path in [
        paulista.image_path.as_str(),
        paulista.secondary_path.as_deref().unwrap(),
        paulista.raw_path.as_deref().unwrap(),
    ] {
        let source = store.resolve_media_path(rel_path).unwrap();
        let delivered = revela_inbox.path().join(source.file_name().unwrap());
        assert_eq!(std::fs::read(delivered).unwrap(), std::fs::read(source).unwrap());
    }

    let resp = device_request(&app, &owner, "POST", run_url, Some(&export)).await;
    assert_eq!(resp.status(), StatusCode::OK);
    assert_eq!(read_json(resp).await["run"]["processedCount"], 0);
    assert_eq!(std::fs::read_dir(revela_inbox.path()).unwrap().count(), 13);
}

#[tokio::test]
async fn test_auth_401_role_403_and_restricted_cors() {
    let (app, _tmp, _store, pairing) = build_test_app(false);

    // 1. DEMO_MODE=0, non-loopback without Bearer -> 401 on ALL private Obtura routes
    let unauth_routes = [
        ("GET", "/v1/captures"),
        ("GET", "/v1/recipes"),
        ("GET", "/v1/integrations/status"),
        ("POST", "/v1/sync/check"),
        ("POST", "/v1/raw/develop"),
        ("POST", "/v1/captures/demo_paulista_neon/analyze"),
        ("POST", "/v1/integrations/google-photos/run"),
        ("DELETE", "/v1/recipes/custom_1"),
    ];
    for (method, uri) in unauth_routes {
        let resp = app
            .clone()
            .oneshot(with_peer(
                Request::builder()
                    .method(method)
                    .uri(uri)
                    .header("content-type", "application/json")
                    .body(Body::from("{}"))
                    .unwrap(),
                remote_info(),
            ))
            .await
            .unwrap();
        assert_eq!(
            resp.status(),
            StatusCode::UNAUTHORIZED,
            "expected 401 for unauthenticated remote {method} {uri}"
        );
    }

    // 2. Friend Bearer token can read /v1/captures (200) but gets 403 on owner/admin routes
    let friend_token = issue_device_token(&pairing, "Friend Phone", DeviceRole::Friend);
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .uri("/v1/captures")
                .header("authorization", format!("Bearer {friend_token}"))
                .body(Body::empty())
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/integrations/google-photos/run")
                .header("authorization", format!("Bearer {friend_token}"))
                .header("content-type", "application/json")
                .body(Body::from(r#"{"dryRun":true}"#))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("DELETE")
                .uri("/v1/recipes/some_custom")
                .header("authorization", format!("Bearer {friend_token}"))
                .body(Body::empty())
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    // 3. Restricted CORS: allow loopback + configured OBTURA_PUBLIC_URLS, reject unknown third-party origin
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("OPTIONS")
                .uri("/v1/raw/develop")
                .header("origin", "http://localhost:8081")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::NO_CONTENT);
    assert_eq!(
        resp.headers()
            .get("access-control-allow-origin")
            .unwrap()
            .to_str()
            .unwrap(),
        "http://localhost:8081"
    );

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("OPTIONS")
                .uri("/v1/raw/develop")
                .header("origin", "https://demo.mesh.invalid:8600")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(
        resp.headers()
            .get("access-control-allow-origin")
            .unwrap()
            .to_str()
            .unwrap(),
        "https://demo.mesh.invalid:8600"
    );

    let resp = app
        .oneshot(
            Request::builder()
                .method("OPTIONS")
                .uri("/v1/raw/develop")
                .header("origin", "https://evil.example.com")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert!(
        resp.headers().get("access-control-allow-origin").is_none(),
        "unknown origin must not receive Access-Control-Allow-Origin"
    );
}

#[tokio::test]
async fn test_raw_develop_422_on_corrupt_image_bytes() {
    let (app, _tmp, _store, pairing) = build_test_app(false);
    let owner_token = issue_device_token(&pairing, "Galaxy S24", DeviceRole::Owner);

    // 1. Corrupt inline imageBase64 -> 422 Unprocessable Entity
    let corrupt_bytes = b"not-a-valid-jpeg-or-png-header-at-all";
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/raw/develop")
                .header("authorization", format!("Bearer {owner_token}"))
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "imageBase64": BASE64.encode(corrupt_bytes),
                        "recipeId": "cinestill_800t"
                    })
                    .to_string(),
                ))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::UNPROCESSABLE_ENTITY);
    let err_json = read_json(resp).await;
    assert_eq!(err_json["error"], "invalid_image");

    // 2. Upload capture with corrupt JPEG bytes, then develop -> 422 (no silent synthetic fallback!)
    let upload_resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/sync/upload")
                .header("authorization", format!("Bearer {owner_token}"))
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "imageContentType": "image/jpeg",
                        "imageBase64": BASE64.encode(corrupt_bytes)
                    })
                    .to_string(),
                ))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(upload_resp.status(), StatusCode::CREATED);
    let cap_id = read_json(upload_resp).await["capture"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let dev_resp = app
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/raw/develop")
                .header("authorization", format!("Bearer {owner_token}"))
                .header("content-type", "application/json")
                .body(Body::from(json!({ "captureId": cap_id }).to_string()))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(dev_resp.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn test_capture_filters_and_sse_connected_event_and_demo_admin_restriction() {
    let (app, _tmp, _store, _pairing) = build_test_app(true);

    // Even in DEMO_MODE=1, unauthenticated remote cannot run bridge or delete recipes (401)
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/integrations/google-photos/run")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"dryRun":true}"#))
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);

    // Demo read filters work
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/v1/captures?lens=69mm&dual=1&format=raw&recipe=kodak_portra_400")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let filtered = read_json(resp).await;
    assert_eq!(filtered["total"], 1);
    assert_eq!(filtered["captures"][0]["id"], "demo_minhocao_golden");

    // SSE /v1/sync/events emits initial `connected` event
    let resp = app
        .oneshot(
            Request::builder()
                .uri("/v1/sync/events")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let ct = resp
        .headers()
        .get("content-type")
        .unwrap()
        .to_str()
        .unwrap()
        .to_string();
    assert!(ct.contains("text/event-stream"));
    let first_frame = resp.into_body().frame().await.unwrap().unwrap();
    let chunk = first_frame.into_data().unwrap();
    let text = String::from_utf8_lossy(&chunk);
    assert!(text.contains("event: connected"));
    assert!(text.contains("rust-raw-f32"));
}

#[tokio::test]
async fn test_real_jpeg_demo_photos_brand_icon_rich_metadata_and_xmp_sidecar() {
    let (app, _tmp, _store, _pairing) = build_test_app(true);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/assets/icon.png")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let icon_bytes = resp.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&icon_bytes[..8], b"\x89PNG\r\n\x1a\n");

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/v1/captures/demo_paulista_neon")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let cap_json = read_json(resp).await;
    assert_eq!(cap_json["capture"]["imageContentType"], "image/jpeg");
    assert_eq!(
        cap_json["capture"]["metadata"]["cameraModel"],
        "Samsung Galaxy S24"
    );

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/v1/captures/demo_paulista_neon/image")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let jpg_bytes = resp.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&jpg_bytes[..3], &[0xFF, 0xD8, 0xFF]);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/v1/raw/develop")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "captureId": "demo_paulista_neon",
                        "recipeId": "cinestill_800t",
                        "width": 640,
                        "height": 426
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let dev = read_json(resp).await;
    assert_eq!(dev["contentType"], "image/png");
    let png = BASE64
        .decode(dev["previewBase64"].as_str().unwrap())
        .unwrap();
    assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/v1/captures/demo_paulista_neon/xmp")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    assert_eq!(
        resp.headers().get("content-type").unwrap().to_str().unwrap(),
        "application/rdf+xml; charset=utf-8"
    );
    let xmp_bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let xmp = String::from_utf8_lossy(&xmp_bytes);
    assert!(xmp.contains("<x:xmpmeta"));
    assert!(xmp.contains("tiff:Model=\"Samsung Galaxy S24\""));
    assert!(xmp.contains("obtura:RecipeId=\"cinestill_800t\""));
}

#[tokio::test]
async fn bokeh_on_synced_photo_obeys_focus_and_preserves_original() {
    use std::io::Cursor;

    use image::{GrayImage, ImageFormat, Luma, Rgba, RgbaImage};

    fn png(image: impl Into<image::DynamicImage>) -> Vec<u8> {
        let mut output = Cursor::new(Vec::new());
        image.into().write_to(&mut output, ImageFormat::Png).unwrap();
        output.into_inner()
    }

    let (app, _, _store, pairing) = build_test_app(false);
    let token = issue_device_token(&pairing, "Bokeh fixture", DeviceRole::Owner);
    let width = 64;
    let height = 40;
    let subject = Rgba([255, 0, 0, 255]);
    let photo = RgbaImage::from_fn(width, height, |x, y| {
        if x < 28 {
            subject
        } else if (x + y) % 2 == 0 {
            Rgba([0, 0, 0, 255])
        } else {
            Rgba([0, 0, 255, 255])
        }
    });
    let original = png(photo.clone());
    let map = png(image::ImageBuffer::from_fn(width, height, |x, _| {
        Luma([if x < 28 { 16384u16 } else { 49151u16 }])
    }));
    let upload = json!({
        "id": "bokeh_fixture",
        "capturedAt": "2026-08-01T06:30:00Z",
        "sha256": sha256_hex(&original),
        "imageContentType": "image/png",
        "imageBase64": BASE64.encode(&original),
    });
    let response = device_request(&app, &token, "POST", "/v1/sync/upload", Some(&upload)).await;
    assert_eq!(response.status(), StatusCode::CREATED);

    let process = |map: Vec<u8>, query: &str, authenticated| {
        let app = app.clone();
        let mut request = Request::builder()
            .method("POST")
            .uri(format!("/v1/captures/bokeh_fixture/bokeh?{query}"))
            .header("content-type", "image/png");
        if authenticated {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        async move {
            app.oneshot(with_peer(request.body(Body::from(map)).unwrap(), remote_info()))
                .await
                .unwrap()
        }
    };

    let response = process(map.clone(), "", false).await;
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);

    let square = png(GrayImage::from_pixel(20, 20, Luma([128])));
    let response = process(square, "", true).await;
    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(read_json(response).await["error"], "bokeh_input");

    let response = process(map.clone(), "focus=2", true).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    let response = process(map.clone(), "radius=0", true).await;
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(image::load_from_memory(&bytes).unwrap().into_rgba8(), photo);

    let response = process(map.clone(), "focus=0.25&radius=18", true).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()["content-type"], "image/png");
    assert_eq!(response.headers()["cache-control"], "no-store");
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let bokeh = image::load_from_memory(&bytes).unwrap().into_rgba8();
    assert_eq!(bokeh.dimensions(), photo.dimensions());
    assert_eq!(*bokeh.get_pixel(27, 20), subject, "subject edge stays sharp");
    let boundary = bokeh.get_pixel(28, 20);
    assert_eq!(boundary[0], 0, "subject color must not leak into the background");
    assert!((100..230).contains(&boundary[2]), "texture is softened");

    let response = process(map, "focus=0.25&radius=18&nearIsWhite=true", true).await;
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let result = image::load_from_memory(&bytes).unwrap().into_rgba8();
    assert_eq!(result.get_pixel(28, 20), photo.get_pixel(28, 20));

    let response = device_request(&app, &token, "GET", "/v1/captures/bokeh_fixture/image", None).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.into_body().collect().await.unwrap().to_bytes().as_ref(), original);
}

#[tokio::test]
async fn bundled_depth_example_applies_to_the_matching_demo_photo() {
    let (app, _tmp, _store, _pairing) = build_test_app(true);
    let list = app
        .clone()
        .oneshot(Request::get("/v1/captures").body(Body::empty()).unwrap())
        .await
        .unwrap();
    let listing = read_json(list).await;
    assert_eq!(listing["depthExampleCaptureId"], "demo_liberdade_blue");

    let capture = "/v1/captures/demo_liberdade_blue";
    let response = app
        .clone()
        .oneshot(Request::get(format!("{capture}/depth-example")).body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let depth = response.into_body().collect().await.unwrap().to_bytes();
    assert!(matches!(image::load_from_memory(&depth).unwrap(), image::DynamicImage::ImageLuma16(_)));

    let response = app
        .clone()
        .oneshot(Request::post(format!("{capture}/bokeh")).body(Body::from(depth)).unwrap())
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let png = response.into_body().collect().await.unwrap().to_bytes();
    let photo = image::load_from_memory(include_bytes!("../../web/assets/scenes/liberdade-blue.jpg"))
        .unwrap()
        .into_rgba8();
    let rendered = image::load_from_memory(&png).unwrap().into_rgba8();
    assert_eq!(photo.dimensions(), rendered.dimensions());
    assert_ne!(photo, rendered);

    let response = app
        .oneshot(
            Request::get("/v1/captures/demo_paulista_neon/depth-example")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

fn snapshot_tree(root: &Path) -> Vec<(String, Vec<u8>)> {
    fn walk(base: &Path, dir: &Path, out: &mut Vec<(String, Vec<u8>)>) {
        let mut entries: Vec<_> = std::fs::read_dir(dir)
            .expect("read_dir")
            .map(|entry| entry.expect("entry"))
            .collect();
        entries.sort_by_key(|entry| entry.path());
        for entry in entries {
            let path = entry.path();
            if path.is_dir() {
                walk(base, &path, out);
            } else {
                let rel = path
                    .strip_prefix(base)
                    .expect("strip prefix")
                    .to_string_lossy()
                    .to_string();
                out.push((rel, std::fs::read(&path).expect("read file")));
            }
        }
    }
    let mut out = Vec::new();
    walk(root, root, &mut out);
    out
}

#[tokio::test]
async fn analyze_demo_capture_returns_real_stats_and_preserves_store() {
    let (app, tmp, store, _pairing) = build_test_app(true);
    let before_json = serde_json::to_value(store.get("demo_paulista_neon").expect("demo capture"))
        .expect("serialize capture");
    let before_snapshot = snapshot_tree(tmp.path());

    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/captures/demo_paulista_neon/analyze")
                .header("content-type", "application/json")
                .body(Body::from("{}"))
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    assert_eq!(resp.headers()["cache-control"], "no-store");
    let report = read_json(resp).await;

    assert_eq!(report["captureId"], "demo_paulista_neon");
    let score = report["score"].as_u64().expect("score");
    assert!(score <= 100);
    assert!(!report["verdict"].as_str().expect("verdict").is_empty());
    for key in ["strengths", "improvements", "quickTips"] {
        let items = report[key]
            .as_array()
            .unwrap_or_else(|| panic!("{key} must be an array"));
        assert!(!items.is_empty(), "{key} must not be empty");
        assert!(
            items.iter().all(|item| item
                .as_str()
                .map(|text| !text.trim().is_empty())
                .unwrap_or(false)),
            "{key} must contain non-empty strings"
        );
    }

    let stats = &report["imageStats"];
    let mean_luma = stats["meanLuma"].as_f64().expect("meanLuma");
    assert!((0.0..=255.0).contains(&mean_luma), "meanLuma {mean_luma}");
    for key in [
        "highlightClippingPct",
        "shadowCrushingPct",
        "contrast",
        "saturation",
        "sharpnessScore",
    ] {
        let value = stats[key].as_f64().unwrap_or_else(|| panic!("{key}"));
        assert!((0.0..=100.0).contains(&value), "{key} out of range: {value}");
    }
    assert!(stats["sharpness"].as_f64().expect("sharpness") > 0.0);
    assert!(stats["noise"].as_f64().expect("noise") >= 0.0);
    assert!(matches!(
        stats["colorCast"].as_str().expect("colorCast"),
        "neutral" | "warm" | "cool" | "green" | "magenta"
    ));
    assert_eq!(stats["lumaHistogram"].as_array().unwrap().len(), 32);
    assert!(report["elapsedMs"].as_f64().expect("elapsedMs") >= 0.0);

    let adj = &report["suggestedAdjustments"];
    let ev = adj["exposureEv"].as_f64().expect("exposureEv");
    assert!((-3.0..=3.0).contains(&ev));
    for key in [
        "highlights",
        "shadows",
        "contrast",
        "tempShift",
        "tintShift",
        "saturation",
        "clarity",
        "vignette",
    ] {
        let value = adj[key].as_f64().unwrap_or_else(|| panic!("missing {key}"));
        assert!((-100.0..=100.0).contains(&value), "{key} out of range: {value}");
    }
    for key in ["grainAmount", "halation"] {
        let value = adj[key].as_f64().unwrap_or_else(|| panic!("missing {key}"));
        assert!((0.0..=100.0).contains(&value), "{key} out of range: {value}");
    }

    let after_json = serde_json::to_value(store.get("demo_paulista_neon").expect("capture"))
        .expect("serialize capture");
    assert_eq!(before_json, after_json);
    assert_eq!(
        before_snapshot,
        snapshot_tree(tmp.path()),
        "analysis must not modify or persist any capture data"
    );
}

#[tokio::test]
async fn analyze_unknown_capture_returns_404() {
    let (app, _tmp, _store, _pairing) = build_test_app(false);
    let resp = app
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri("/v1/captures/missing_capture/analyze")
                .body(Body::empty())
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    let body = read_json(resp).await;
    assert_eq!(body["error"], "not_found");
}

#[tokio::test]
async fn analyze_synced_photo_with_bearer_token_and_rejects_unauthenticated_remote() {
    let (app, _tmp, _store, pairing) = build_test_app(false);
    let token = issue_device_token(&pairing, "Galaxy S24", DeviceRole::Owner);
    let img_bytes = include_bytes!("../../web/assets/scenes/liberdade-blue.jpg");
    let upload = json!({
        "deviceName": "Galaxy S24",
        "lensId": "wide_24mm",
        "equiv35mm": 24,
        "aperture": 1.8,
        "iso": 800,
        "shutterSpeedSec": 1.0 / 30.0,
        "whiteBalanceKelvin": 4100,
        "styleCategory": "night",
        "imageContentType": "image/jpeg",
        "imageBase64": BASE64.encode(img_bytes),
    });
    let resp = device_request(&app, &token, "POST", "/v1/sync/upload", Some(&upload)).await;
    assert_eq!(resp.status(), StatusCode::CREATED);
    let up = read_json(resp).await;
    let id = up["capture"]["id"].as_str().expect("capture id").to_string();
    let path = format!("/v1/captures/{id}/analyze");

    // DEMO_MODE=0 and non-loopback without Bearer must be rejected.
    let resp = app
        .clone()
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri(&path)
                .body(Body::empty())
                .unwrap(),
            remote_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);

    // Analysis is read-only: a paired Friend token is allowed.
    let friend = issue_device_token(&pairing, "Friend Phone", DeviceRole::Friend);
    let resp = device_request(&app, &friend, "POST", &path, Some(&json!({}))).await;
    assert_eq!(resp.status(), StatusCode::OK);
    let report = read_json(resp).await;
    assert_eq!(report["captureId"], id);
    assert!(report["imageStats"]["sharpness"].as_f64().unwrap() > 0.0);
    assert!(report["imageStats"]["meanLuma"].as_f64().unwrap() > 0.0);
    assert!(report["score"].as_u64().unwrap() <= 100);
    assert!(!report["improvements"].as_array().unwrap().is_empty());

    // Loopback also works without a token even outside DEMO_MODE.
    let resp = app
        .oneshot(with_peer(
            Request::builder()
                .method("POST")
                .uri(&path)
                .body(Body::empty())
                .unwrap(),
            loopback_info(),
        ))
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
}
