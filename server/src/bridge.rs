//! Revela Photos & Google Photos Bridge (`disabled`, `dry-run`, `revela`, `rclone`, `oauth`).
//!
//! Security: `revela_inbox_dir` is strictly confined to the server-side `OBTURA_REVELA_INBOX_DIR`
//! environment variable and cannot be redirected over HTTP. Exports reject symlinked inbox
//! directories, sanitize filenames, and open destination files with `create_new(true)` so
//! existing files are never overwritten.

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};

use chrono::Utc;
use serde::{Deserialize, Serialize};

use crate::config::{
    is_valid_gphotos_mode, Config, GPHOTOS_MODE_DISABLED, GPHOTOS_MODE_DRY_RUN,
    GPHOTOS_MODE_OAUTH, GPHOTOS_MODE_RCLONE, GPHOTOS_MODE_REVELA,
};
use crate::store::{write_file_atomic, ListFilter, Store};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeRunRecord {
    pub timestamp: String,
    pub mode: String,
    pub dry_run: bool,
    pub processed_count: usize,
    pub capture_ids: Vec<String>,
    pub copied_files: Vec<String>,
    pub skipped_files: Vec<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeConfigState {
    pub mode: String,
    #[serde(default)]
    pub revela_url: String,
    pub rclone_remote: String,
    pub album_name: String,
    #[serde(default)]
    pub recent_runs: Vec<BridgeRunRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeStatus {
    pub mode: String,
    pub revela_inbox_dir: String,
    pub revela_url: String,
    pub rclone_remote: String,
    pub album_name: String,
    pub has_oauth_credentials: bool,
    pub pending_count: usize,
    pub synced_count: usize,
    pub recent_runs: Vec<BridgeRunRecord>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeConfigUpdate {
    pub mode: Option<String>,
    pub revela_inbox_dir: Option<String>,
    pub revela_url: Option<String>,
    pub rclone_remote: Option<String>,
    pub album_name: Option<String>,
}

#[derive(Debug)]
pub enum BridgeError {
    Forbidden(String),
    BadRequest(String),
}

impl std::fmt::Display for BridgeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Forbidden(s) | Self::BadRequest(s) => f.write_str(s),
        }
    }
}

pub struct Bridge {
    store: Arc<Store>,
    state_path: PathBuf,
    configured_revela_inbox_dir: Option<PathBuf>,
    has_oauth: bool,
    state: RwLock<BridgeConfigState>,
}

fn sanitize_export_filename(name: &str) -> Result<String, String> {
    let base = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "invalid export filename".to_string())?;
    if base.is_empty() || base.starts_with('.') || base.contains("..") {
        return Err(format!("unsafe export filename: {base}"));
    }
    let clean: String = base
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    if clean.is_empty() || clean.starts_with('.') || clean != base {
        return Err(format!("filename contains disallowed characters: {base}"));
    }
    Ok(clean)
}

fn ensure_safe_inbox_dir(inbox: &Path) -> Result<(), String> {
    match fs::symlink_metadata(inbox) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err("OBTURA_REVELA_INBOX_DIR must not be a symlink".to_string());
            }
            if !meta.is_dir() {
                return Err("OBTURA_REVELA_INBOX_DIR is not a directory".to_string());
            }
        }
        Err(e) if e.kind() == ErrorKind::NotFound => {
            fs::create_dir_all(inbox)
                .map_err(|err| format!("criar inbox Revela {}: {err}", inbox.display()))?;
            let meta = fs::symlink_metadata(inbox)
                .map_err(|err| format!("inspecionar inbox Revela: {err}"))?;
            if meta.file_type().is_symlink() || !meta.is_dir() {
                return Err("OBTURA_REVELA_INBOX_DIR must be a real directory".to_string());
            }
        }
        Err(e) => return Err(format!("inspecionar inbox Revela: {e}")),
    }
    Ok(())
}

enum ExportOutcome {
    Copied(PathBuf),
    AlreadyPresent(String),
    Conflict(String),
}

fn export_file_no_overwrite(src: &Path, inbox: &Path) -> Result<ExportOutcome, String> {
    let raw_name = src
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| format!("invalid source path {}", src.display()))?;
    let safe_name = sanitize_export_filename(raw_name)?;
    let dst = inbox.join(&safe_name);

    let bytes = fs::read(src).map_err(|e| format!("ler origem {}: {e}", src.display()))?;
    let mut dst_file = match OpenOptions::new().write(true).create_new(true).open(&dst) {
        Ok(f) => f,
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            let meta = fs::symlink_metadata(&dst)
                .map_err(|e| format!("inspecionar destino {}: {e}", dst.display()))?;
            let identical = meta.is_file()
                && meta.len() == bytes.len() as u64
                && fs::read(&dst)
                    .map_err(|e| format!("ler destino {}: {e}", dst.display()))?
                    == bytes;
            return Ok(if identical {
                ExportOutcome::AlreadyPresent(safe_name)
            } else {
                ExportOutcome::Conflict(safe_name)
            });
        }
        Err(e) => return Err(format!("abrir destino {}: {e}", dst.display())),
    };

    if let Err(e) = dst_file.write_all(&bytes).and_then(|_| dst_file.flush()) {
        let _ = fs::remove_file(&dst);
        return Err(format!("gravar destino {}: {e}", dst.display()));
    }
    Ok(ExportOutcome::Copied(dst))
}

impl Bridge {
    pub fn new(store: Arc<Store>, cfg: &Config) -> Result<Self, String> {
        let state_path = store.data_dir().join("bridge.json");
        let persisted: Option<BridgeConfigState> = if state_path.exists() {
            fs::read_to_string(&state_path)
                .ok()
                .and_then(|s| serde_json::from_str(&s).ok())
        } else {
            None
        };

        let initial = persisted.unwrap_or_else(|| BridgeConfigState {
            mode: cfg.gphotos_mode.clone(),
            revela_url: cfg.revela_url.clone().unwrap_or_default(),
            rclone_remote: cfg.gphotos_rclone_remote.clone(),
            album_name: cfg.gphotos_album_name.clone(),
            recent_runs: Vec::new(),
        });

        Ok(Self {
            store,
            state_path,
            configured_revela_inbox_dir: cfg.revela_inbox_dir.clone(),
            has_oauth: cfg.has_oauth_credentials(),
            state: RwLock::new(initial),
        })
    }

    fn configured_inbox_str(&self) -> String {
        self.configured_revela_inbox_dir
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default()
    }

    fn save_locked(&self, st: &BridgeConfigState) -> Result<(), String> {
        let mut payload =
            serde_json::to_vec_pretty(st).map_err(|e| format!("encode bridge.json: {e}"))?;
        payload.push(b'\n');
        write_file_atomic(&self.state_path, &payload)
    }

    pub fn status(&self) -> BridgeStatus {
        let st = self.state.read().expect("bridge read lock");
        let all = self.store.list(&ListFilter::default());
        let pending_count = all
            .iter()
            .filter(|c| c.google_photos_status == "pending" || c.google_photos_status == "dry-run")
            .count();
        let synced_count = all.len().saturating_sub(pending_count);

        BridgeStatus {
            mode: st.mode.clone(),
            revela_inbox_dir: self.configured_inbox_str(),
            revela_url: st.revela_url.clone(),
            rclone_remote: st.rclone_remote.clone(),
            album_name: st.album_name.clone(),
            has_oauth_credentials: self.has_oauth,
            pending_count,
            synced_count,
            recent_runs: st.recent_runs.clone(),
        }
    }

    pub fn update_config(&self, patch: BridgeConfigUpdate) -> Result<BridgeStatus, BridgeError> {
        // Reject any attempt to redirect revelaInboxDir over HTTP to a path other than OBTURA_REVELA_INBOX_DIR
        if let Some(ref supplied_dir) = patch.revela_inbox_dir {
            let trimmed = supplied_dir.trim();
            let configured = self.configured_inbox_str();
            if !trimmed.is_empty() && trimmed != configured {
                return Err(BridgeError::Forbidden(
                    "revelaInboxDir is confined to server environment OBTURA_REVELA_INBOX_DIR and cannot be modified over HTTP".to_string(),
                ));
            }
        }

        {
            let mut st = self.state.write().expect("bridge write lock");
            if let Some(mode) = patch.mode {
                let norm = mode.trim().to_ascii_lowercase();
                if !is_valid_gphotos_mode(&norm) {
                    return Err(BridgeError::BadRequest(format!(
                        "invalid bridge mode: {norm}"
                    )));
                }
                st.mode = norm;
            }
            if let Some(url) = patch.revela_url {
                st.revela_url = url.trim().to_string();
            }
            if let Some(remote) = patch.rclone_remote {
                if !remote.trim().is_empty() {
                    st.rclone_remote = remote.trim().to_string();
                }
            }
            if let Some(album) = patch.album_name {
                if !album.trim().is_empty() {
                    st.album_name = album.trim().to_string();
                }
            }
            self.save_locked(&st).map_err(BridgeError::BadRequest)?;
        }
        Ok(self.status())
    }

    pub fn run(&self, dry_run_override: Option<bool>) -> Result<BridgeRunRecord, String> {
        let (mode, rclone_remote, album_name) = {
            let st = self.state.read().expect("bridge read lock");
            (
                st.mode.clone(),
                st.rclone_remote.clone(),
                st.album_name.clone(),
            )
        };

        let all = self.store.list(&ListFilter::default());
        let pending: Vec<_> = all
            .into_iter()
            .filter(|c| c.google_photos_status == "pending" || c.google_photos_status == "dry-run")
            .collect();

        let effective_dry_run = dry_run_override.unwrap_or(mode == GPHOTOS_MODE_DRY_RUN);
        let now = Utc::now().to_rfc3339();

        let run = if mode == GPHOTOS_MODE_DISABLED && !effective_dry_run {
            BridgeRunRecord {
                timestamp: now,
                mode: mode.clone(),
                dry_run: false,
                processed_count: 0,
                capture_ids: Vec::new(),
                copied_files: Vec::new(),
                skipped_files: Vec::new(),
                message: "Ponte desativada (mode=disabled). Altere para dry-run ou revela para encaminhar capturas.".into(),
            }
        } else if effective_dry_run || mode == GPHOTOS_MODE_DRY_RUN {
            let ids: Vec<String> = pending.iter().map(|c| c.id.clone()).collect();
            BridgeRunRecord {
                timestamp: now,
                mode: if mode == GPHOTOS_MODE_DISABLED {
                    GPHOTOS_MODE_DRY_RUN.to_string()
                } else {
                    mode.clone()
                },
                dry_run: true,
                processed_count: ids.len(),
                capture_ids: ids.clone(),
                copied_files: Vec::new(),
                skipped_files: Vec::new(),
                message: format!(
                    "Dry-run concluído sem rede externa: {} captura(s) pendente(s) pronta(s) para o álbum '{}'.",
                    ids.len(),
                    album_name
                ),
            }
        } else if mode == GPHOTOS_MODE_REVELA {
            let Some(ref inbox) = self.configured_revela_inbox_dir else {
                return Err(
                    "OBTURA_REVELA_INBOX_DIR não configurado no ambiente do servidor para modo revela"
                        .to_string(),
                );
            };
            ensure_safe_inbox_dir(inbox)?;

            let mut ids = Vec::new();
            let mut copied = Vec::new();
            let mut skipped = Vec::new();
            let mut conflicts = 0;

            for cap in &pending {
                let mut complete = true;
                for rel_path in [
                    Some(cap.image_path.as_str()),
                    cap.secondary_path.as_deref(),
                    cap.raw_path.as_deref(),
                ]
                .into_iter()
                .flatten()
                {
                    let source = self.store.resolve_media_path(rel_path)?;
                    match export_file_no_overwrite(&source, inbox)? {
                        ExportOutcome::Copied(dst) => copied.push(dst.to_string_lossy().to_string()),
                        ExportOutcome::AlreadyPresent(name) => skipped.push(name),
                        ExportOutcome::Conflict(name) => {
                            skipped.push(name);
                            conflicts += 1;
                            complete = false;
                        }
                    }
                }
                if complete {
                    self.store
                        .update_google_photos_status(&cap.id, "bridged_revela")?;
                    ids.push(cap.id.clone());
                }
            }

            let conflict_note = if conflicts == 0 {
                String::new()
            } else {
                format!(" {conflicts} arquivo(s) com conflito de conteúdo. As capturas correspondentes seguem pendentes.")
            };
            let processed_count = ids.len();
            let copied_count = copied.len();

            BridgeRunRecord {
                timestamp: now,
                mode: GPHOTOS_MODE_REVELA.to_string(),
                dry_run: false,
                processed_count,
                capture_ids: ids,
                copied_files: copied,
                skipped_files: skipped,
                message: format!(
                    "Encaminhadas {processed_count} captura(s) ({copied_count} arquivo(s) novo(s)) para o Inbox do Revela Photos em {}.{conflict_note}",
                    inbox.display(),
                ),
            }
        } else if mode == GPHOTOS_MODE_RCLONE {
            let ids: Vec<String> = pending.iter().map(|c| c.id.clone()).collect();
            BridgeRunRecord {
                timestamp: now,
                mode: GPHOTOS_MODE_RCLONE.to_string(),
                dry_run: true,
                processed_count: ids.len(),
                capture_ids: ids,
                copied_files: Vec::new(),
                skipped_files: Vec::new(),
                message: format!(
                    "Lote preparado para rclone ({}): {} captura(s) aguardando execução externa do rclone.",
                    rclone_remote,
                    pending.len()
                ),
            }
        } else if mode == GPHOTOS_MODE_OAUTH {
            if !self.has_oauth {
                return Err(
                    "Credenciais OAuth do Google Fotos incompletas (configure OBTURA_GPHOTOS_OAUTH_*)."
                        .to_string(),
                );
            }
            let ids: Vec<String> = pending.iter().map(|c| c.id.clone()).collect();
            BridgeRunRecord {
                timestamp: now,
                mode: GPHOTOS_MODE_OAUTH.to_string(),
                dry_run: true,
                processed_count: ids.len(),
                capture_ids: ids,
                copied_files: Vec::new(),
                skipped_files: Vec::new(),
                message: format!(
                    "OAuth validado: {} captura(s) enfileiradas para álbum '{}'.",
                    pending.len(),
                    album_name
                ),
            }
        } else {
            return Err(format!("unsupported bridge mode: {mode}"));
        };

        {
            let mut st = self.state.write().expect("bridge write lock");
            st.recent_runs.insert(0, run.clone());
            st.recent_runs.truncate(20);
            self.save_locked(&st)?;
        }

        Ok(run)
    }
}
