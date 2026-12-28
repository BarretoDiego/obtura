use std::path::PathBuf;

use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use serde::Deserialize;

#[derive(Deserialize)]
struct SignedManifest {
    body: String,
    signature: String,
}

pub fn router(root: PathBuf) -> Router {
    Router::new()
        .route("/ota/manifest", get(manifest))
        .route("/ota/{runtime}/assets/{name}", get(asset))
        .with_state(root)
}

fn valid_runtime(runtime: &str) -> bool {
    runtime.len() == 64 && runtime.bytes().all(|byte| byte.is_ascii_hexdigit())
}

async fn manifest(State(root): State<PathBuf>, headers: HeaderMap) -> Response {
    if headers
        .get("expo-protocol-version")
        .and_then(|v| v.to_str().ok())
        != Some("1")
        || headers.get("expo-platform").and_then(|v| v.to_str().ok()) != Some("android")
    {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let Some(runtime) = headers
        .get("expo-runtime-version")
        .and_then(|v| v.to_str().ok())
    else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    if !valid_runtime(runtime) {
        return StatusCode::BAD_REQUEST.into_response();
    }

    let protocol_headers = [
        ("expo-protocol-version", "1"),
        ("expo-sfv-version", "0"),
        ("cache-control", "private, no-store"),
        (
            "vary",
            "expo-platform, expo-runtime-version, expo-protocol-version",
        ),
    ];
    let data = match tokio::fs::read(root.join(runtime).join("manifest.json")).await {
        Ok(data) => data,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return (StatusCode::NO_CONTENT, protocol_headers).into_response();
        }
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    let Ok(manifest) = serde_json::from_slice::<SignedManifest>(&data) else {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    };
    if manifest.signature.is_empty()
        || !manifest
            .signature
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"+/=".contains(&b))
    {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }

    let mut response = (protocol_headers, manifest.body).into_response();
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        "application/expo+json".parse().unwrap(),
    );
    let signature = format!(
        "sig=\"{}\", keyid=\"obtura\", alg=\"rsa-v1_5-sha256\"",
        manifest.signature
    );
    response
        .headers_mut()
        .insert("expo-signature", signature.parse().unwrap());
    response
}

async fn asset(
    State(root): State<PathBuf>,
    Path((runtime, name)): Path<(String, String)>,
) -> Response {
    let Some((digest, extension)) = name.split_once('.') else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if !valid_runtime(&runtime)
        || digest.len() != 43
        || !digest
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
    {
        return StatusCode::NOT_FOUND.into_response();
    }

    let content_type = match extension {
        "hbc" => "application/javascript",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "gif" => "image/gif",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    match tokio::fs::read(root.join(runtime).join("assets").join(&name)).await {
        Ok(bytes) => (
            [
                (header::CONTENT_TYPE, content_type),
                (
                    header::CACHE_CONTROL,
                    "private, max-age=31536000, immutable",
                ),
            ],
            bytes,
        )
            .into_response(),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            StatusCode::NOT_FOUND.into_response()
        }
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}
