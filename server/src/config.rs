use std::path::PathBuf;

pub const DEFAULT_BIND: &str = "127.0.0.1:4600";
pub const DEFAULT_SERVER_NAME: &str = "SelfStream HomeLab";
pub const DEFAULT_GPHOTOS_MODE: &str = "disabled";
pub const DEFAULT_GPHOTOS_RCLONE: &str = "gphotos:album/Obtura";
pub const DEFAULT_GPHOTOS_ALBUM_NAME: &str = "Obtura";

pub const GPHOTOS_MODE_DISABLED: &str = "disabled";
pub const GPHOTOS_MODE_DRY_RUN: &str = "dry-run";
pub const GPHOTOS_MODE_REVELA: &str = "revela";
pub const GPHOTOS_MODE_RCLONE: &str = "rclone";
pub const GPHOTOS_MODE_OAUTH: &str = "oauth";

#[derive(Debug, Clone)]
pub struct Config {
    pub bind: String,
    pub data_dir: PathBuf,
    pub server_name: String,
    pub public_urls: Vec<String>,
    pub demo_mode: bool,
    pub web_dir: Option<PathBuf>,
    pub revela_inbox_dir: Option<PathBuf>,
    pub revela_url: Option<String>,
    pub gphotos_mode: String,
    pub gphotos_rclone_remote: String,
    pub gphotos_album_name: String,
    pub gphotos_oauth_client_id: Option<String>,
    pub gphotos_oauth_client_secret: Option<String>,
    pub gphotos_oauth_refresh_token: Option<String>,
}

pub fn is_valid_gphotos_mode(mode: &str) -> bool {
    matches!(
        mode.trim().to_ascii_lowercase().as_str(),
        GPHOTOS_MODE_DISABLED
            | GPHOTOS_MODE_DRY_RUN
            | GPHOTOS_MODE_REVELA
            | GPHOTOS_MODE_RCLONE
            | GPHOTOS_MODE_OAUTH
    )
}

impl Config {
    /// Loads configuration from process environment variables.
    /// Zero personal Tailnet URLs, tokens, or secrets are hardcoded.
    pub fn load() -> Self {
        Self::load_with(|k| std::env::var(k).ok())
    }

    pub fn load_with<F>(lookup: F) -> Self
    where
        F: Fn(&str) -> Option<String>,
    {
        let get = |key: &str| -> Option<String> {
            lookup(key)
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        };
        let get_or = |key: &str, fallback: &str| -> String {
            get(key).unwrap_or_else(|| fallback.to_string())
        };

        let data_dir = if let Some(d) = get("OBTURA_DATA_DIR") {
            PathBuf::from(d)
        } else if let Some(suite_root) = get("SUITE_DATA_ROOT") {
            PathBuf::from(suite_root).join("obtura")
        } else {
            PathBuf::from("./data")
        };

        let demo_mode = get("DEMO_MODE")
            .map(|v| matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
            .unwrap_or(false);

        let public_urls = get("OBTURA_PUBLIC_URLS")
            .map(|raw| {
                raw.split(',')
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToOwned::to_owned)
                    .collect()
            })
            .unwrap_or_default();

        let raw_mode = get_or("OBTURA_GPHOTOS_MODE", DEFAULT_GPHOTOS_MODE).to_ascii_lowercase();
        let gphotos_mode = if is_valid_gphotos_mode(&raw_mode) {
            raw_mode
        } else {
            DEFAULT_GPHOTOS_MODE.to_string()
        };

        Self {
            bind: get_or("OBTURA_BIND", DEFAULT_BIND),
            data_dir,
            server_name: get_or("OBTURA_SERVER_NAME", DEFAULT_SERVER_NAME),
            public_urls,
            demo_mode,
            web_dir: get("OBTURA_WEB_DIR").map(PathBuf::from),
            revela_inbox_dir: get("OBTURA_REVELA_INBOX_DIR").map(PathBuf::from),
            revela_url: get("OBTURA_REVELA_URL"),
            gphotos_mode,
            gphotos_rclone_remote: get_or("OBTURA_GPHOTOS_RCLONE_REMOTE", DEFAULT_GPHOTOS_RCLONE),
            gphotos_album_name: get_or("OBTURA_GPHOTOS_ALBUM_NAME", DEFAULT_GPHOTOS_ALBUM_NAME),
            gphotos_oauth_client_id: get("OBTURA_GPHOTOS_OAUTH_CLIENT_ID"),
            gphotos_oauth_client_secret: get("OBTURA_GPHOTOS_OAUTH_CLIENT_SECRET"),
            gphotos_oauth_refresh_token: get("OBTURA_GPHOTOS_OAUTH_REFRESH_TOKEN"),
        }
    }

    pub fn has_oauth_credentials(&self) -> bool {
        self.gphotos_oauth_client_id.is_some()
            && self.gphotos_oauth_client_secret.is_some()
            && self.gphotos_oauth_refresh_token.is_some()
    }
}
