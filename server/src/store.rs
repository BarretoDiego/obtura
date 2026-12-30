//! Durable capture & recipe storage with SHA-256 deduplication and atomic index persistence.

use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::RwLock;

use chrono::{DateTime, TimeZone, Utc};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::demo_svg::{
    demo_dng_stub, DEMO_SVG_CENTRO_BW, DEMO_SVG_LIBERDADE_BLUE, DEMO_SVG_MINHOCAO_GOLDEN,
    DEMO_SVG_MINHOCAO_SECONDARY, DEMO_SVG_PAULISTA_NEON, DEMO_SVG_PAULISTA_SECONDARY,
    DEMO_SVG_PRAIA_MIST, DEMO_SVG_SERRA_TRAIL,
};
use crate::raw_engine::{builtin_recipes, inspect_dng_header, DngMetadata, FilmRecipe};

const EMBED_SCENE_PAULISTA: &[u8] = include_bytes!("../../web/assets/scenes/paulista-neon.jpg");
const EMBED_SCENE_MINHOCAO: &[u8] = include_bytes!("../../web/assets/scenes/minhocao-sunset.jpg");
const EMBED_SCENE_CENTRO: &[u8] = include_bytes!("../../web/assets/scenes/centro-shadows.jpg");
const EMBED_SCENE_LIBERDADE: &[u8] = include_bytes!("../../web/assets/scenes/liberdade-blue.jpg");
const EMBED_SCENE_SERRA: &[u8] = include_bytes!("../../web/assets/scenes/serra-trilha.jpg");
const EMBED_SCENE_PRAIA: &[u8] = include_bytes!("../../web/assets/scenes/praia-entardecer.jpg");

fn load_demo_scene_asset(
    filename: &str,
    embedded_jpg: Option<&'static [u8]>,
    fallback_svg: &str,
) -> (Vec<u8>, String) {
    let disk_candidates = [
        PathBuf::from(format!("../web/assets/scenes/{filename}")),
        PathBuf::from(format!("web/assets/scenes/{filename}")),
    ];
    for path in &disk_candidates {
        if let Ok(bytes) = fs::read(path) {
            if !bytes.is_empty() {
                return (bytes, "image/jpeg".to_string());
            }
        }
    }
    if let Some(bytes) = embedded_jpg {
        if !bytes.is_empty() {
            return (bytes.to_vec(), "image/jpeg".to_string());
        }
    }
    (
        fallback_svg.as_bytes().to_vec(),
        "image/svg+xml".to_string(),
    )
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RichPhotoMetadata {
    // Camera / Sensor
    pub camera_make: String,
    pub camera_model: String,
    pub lens_model: String,
    pub sensor_size: String,
    pub megapixels: f32,
    pub bit_depth: String,
    pub color_space: String,
    pub ois_active: bool,
    pub hardware_level: String,

    // Optics / Exposure
    pub physical_focal_mm: f32,
    pub ev100: f32,
    pub metering_mode: String,
    pub focus_mode: String,
    pub dof_near_meters: f32,
    pub dof_far_meters: String,
    pub hyperfocal_meters: f32,
    pub bracketing_mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dual_sync_delta_ms: Option<u32>,

    // Location / Environment
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub altitude_meters: Option<f32>,
    pub compass_heading_deg: f32,
    pub compass_cardinal: String,
    pub pitch_deg: f32,
    pub roll_deg: f32,
    pub neighborhood: String,
    pub city: String,
    pub state: String,
    pub country: String,
    pub spot_id: String,
    pub spot_name: String,
    pub transport_context: String,
    pub solar_phase: String,
    pub solar_elevation_deg: f32,
    pub weather_atmosphere: String,

    // Image / Color / IPTC
    pub color_harmony: String,
    pub dynamic_range_stops: f32,
    pub clipped_highlights_pct: f32,
    pub crushed_shadows_pct: f32,
    pub focus_sharpness_score: u32,
    pub keywords: Vec<String>,
    pub field_notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureRecord {
    pub id: String,
    pub captured_at: String,
    pub synced_at: String,
    pub sha256: String,
    pub device_name: String,
    pub lens_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub secondary_lens_id: Option<String>,
    pub equiv35mm: u32,
    pub aperture: f64,
    pub iso: u32,
    pub shutter_speed_sec: f64,
    pub white_balance_kelvin: u32,
    pub focus_distance_meters: f64,
    pub ev_compensation: f64,
    pub format: String,
    pub has_raw: bool,
    pub has_secondary: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recipe_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lut_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mission_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mission_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location_tag: Option<String>,
    pub style_category: String,
    pub width: u32,
    pub height: u32,
    pub file_size_bytes: u64,
    pub histogram: Vec<u32>,
    pub dominant_colors: Vec<String>,
    pub critique_score: u32,
    pub critique_summary: String,
    pub google_photos_status: String,
    pub image_content_type: String,
    pub image_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub secondary_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raw_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dng_metadata: Option<DngMetadata>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub metadata: Option<RichPhotoMetadata>,
}

#[derive(Debug, Clone, Default)]
pub struct ListFilter {
    pub lens: Option<String>,
    pub format: Option<String>,
    pub style: Option<String>,
    pub recipe: Option<String>,
    pub dual_only: bool,
    pub query: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AddCaptureInput {
    pub record: CaptureRecord,
    pub image_bytes: Vec<u8>,
    pub secondary_bytes: Option<Vec<u8>>,
    pub secondary_content_type: Option<String>,
    pub raw_bytes: Option<Vec<u8>>,
}

#[derive(Debug, Serialize, Deserialize)]
struct CapturesIndexFile {
    version: u32,
    captures: Vec<CaptureRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
struct RecipesIndexFile {
    version: u32,
    recipes: Vec<FilmRecipe>,
}

struct StoreInner {
    captures: Vec<CaptureRecord>,
    custom_recipes: Vec<FilmRecipe>,
}

pub struct Store {
    data_dir: PathBuf,
    inner: RwLock<StoreInner>,
}

pub fn sha256_hex(data: &[u8]) -> String {
    hex::encode(Sha256::digest(data))
}

pub fn random_id(prefix: &str) -> String {
    let mut b = [0u8; 6];
    rand::thread_rng().fill_bytes(&mut b);
    format!("{prefix}_{}", hex::encode(b))
}

pub fn write_file_atomic(dst: &Path, data: &[u8]) -> Result<(), String> {
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir {}: {e}", parent.display()))?;
    }
    let mut rnd = [0u8; 4];
    rand::thread_rng().fill_bytes(&mut rnd);
    let tmp = dst.with_extension(format!("tmp.{}.{}", std::process::id(), hex::encode(rnd)));
    fs::write(&tmp, data).map_err(|e| format!("write {}: {e}", tmp.display()))?;
    if let Err(e) = fs::rename(&tmp, dst) {
        let _ = fs::remove_file(&tmp);
        return Err(format!(
            "rename {} -> {}: {e}",
            tmp.display(),
            dst.display()
        ));
    }
    Ok(())
}

pub fn detect_content_type(data: &[u8]) -> &'static str {
    let head_len = data.len().min(128);
    if let Ok(s) = std::str::from_utf8(&data[..head_len]) {
        let trimmed = s.trim_start();
        if trimmed.starts_with("<svg") || trimmed.starts_with("<?xml") {
            return "image/svg+xml";
        }
    }
    if data.len() >= 8 && &data[..8] == b"\x89PNG\r\n\x1a\n" {
        return "image/png";
    }
    if data.len() >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
        return "image/jpeg";
    }
    if data.len() >= 12 && &data[4..8] == b"ftyp" {
        return "image/heif";
    }
    "image/jpeg"
}

fn extension_for_content_type(ct: &str) -> &'static str {
    let lower = ct.trim().to_ascii_lowercase();
    if lower.contains("svg") {
        ".svg"
    } else if lower.contains("png") {
        ".png"
    } else if lower.contains("heic") || lower.contains("heif") {
        ".heic"
    } else if lower.contains("webp") {
        ".webp"
    } else {
        ".jpg"
    }
}

fn sanitize_id(id: &str) -> String {
    let clean: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if clean.is_empty() {
        "img".to_string()
    } else {
        clean
    }
}

fn compute_fallback_histogram(data: &[u8]) -> Vec<u32> {
    let mut bins = vec![0u32; 64];
    if data.is_empty() {
        return bins;
    }
    let step = (data.len() / 1024).max(1);
    for &b in data.iter().step_by(step) {
        bins[(b >> 2) as usize] += 1;
    }
    let max_val = bins.iter().copied().max().unwrap_or(1).max(1);
    for v in &mut bins {
        *v = (*v * 100) / max_val;
    }
    bins
}

impl Store {
    pub fn new(data_dir: impl Into<PathBuf>) -> Result<Self, String> {
        let raw_dir = data_dir.into();
        fs::create_dir_all(&raw_dir)
            .map_err(|e| format!("create data dir {}: {e}", raw_dir.display()))?;
        let abs_dir = fs::canonicalize(&raw_dir).unwrap_or(raw_dir);

        let captures_path = abs_dir.join("captures.json");
        let captures = if captures_path.exists() {
            let data = fs::read_to_string(&captures_path)
                .map_err(|e| format!("read captures.json: {e}"))?;
            let idx: CapturesIndexFile =
                serde_json::from_str(&data).map_err(|e| format!("parse captures.json: {e}"))?;
            idx.captures
        } else {
            Vec::new()
        };

        let recipes_path = abs_dir.join("recipes.json");
        let custom_recipes = if recipes_path.exists() {
            let data =
                fs::read_to_string(&recipes_path).map_err(|e| format!("read recipes.json: {e}"))?;
            let idx: RecipesIndexFile =
                serde_json::from_str(&data).map_err(|e| format!("parse recipes.json: {e}"))?;
            idx.recipes
        } else {
            Vec::new()
        };

        Ok(Self {
            data_dir: abs_dir,
            inner: RwLock::new(StoreInner {
                captures,
                custom_recipes,
            }),
        })
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    fn save_captures_locked(&self, captures: &[CaptureRecord]) -> Result<(), String> {
        let mut payload = serde_json::to_vec_pretty(&CapturesIndexFile {
            version: 1,
            captures: captures.to_vec(),
        })
        .map_err(|e| format!("encode captures.json: {e}"))?;
        payload.push(b'\n');
        write_file_atomic(&self.data_dir.join("captures.json"), &payload)
    }

    fn save_recipes_locked(&self, recipes: &[FilmRecipe]) -> Result<(), String> {
        let mut payload = serde_json::to_vec_pretty(&RecipesIndexFile {
            version: 1,
            recipes: recipes.to_vec(),
        })
        .map_err(|e| format!("encode recipes.json: {e}"))?;
        payload.push(b'\n');
        write_file_atomic(&self.data_dir.join("recipes.json"), &payload)
    }

    pub fn count(&self) -> usize {
        self.inner.read().expect("store read lock").captures.len()
    }

    pub fn get(&self, id: &str) -> Option<CaptureRecord> {
        self.inner
            .read()
            .expect("store read lock")
            .captures
            .iter()
            .find(|c| c.id == id)
            .cloned()
    }

    pub fn list(&self, filter: &ListFilter) -> Vec<CaptureRecord> {
        let guard = self.inner.read().expect("store read lock");
        let lens_f = filter
            .lens
            .as_deref()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty() && s != "all");
        let fmt_f = filter
            .format
            .as_deref()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty() && s != "all");
        let style_f = filter
            .style
            .as_deref()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty() && s != "all");
        let recipe_f = filter
            .recipe
            .as_deref()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty() && s != "all");
        let query_f = filter
            .query
            .as_deref()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty());

        let mut out: Vec<CaptureRecord> = guard
            .captures
            .iter()
            .filter(|rec| {
                if filter.dual_only && !rec.has_secondary {
                    return false;
                }
                if let Some(ref lf) = lens_f {
                    if !matches_lens(rec, lf) {
                        return false;
                    }
                }
                if let Some(ref ff) = fmt_f {
                    if matches!(ff.as_str(), "raw" | "dng" | "raw+jpeg") {
                        if !rec.has_raw && !rec.format.to_ascii_lowercase().contains("raw") {
                            return false;
                        }
                    } else if rec.format.to_ascii_lowercase() != *ff {
                        return false;
                    }
                }
                if let Some(ref sf) = style_f {
                    if !matches_style(rec, sf) {
                        return false;
                    }
                }
                if let Some(ref rf) = recipe_f {
                    let r_match = rec
                        .recipe_id
                        .as_deref()
                        .map(|s| s.to_ascii_lowercase() == *rf)
                        .unwrap_or(false)
                        || rec
                            .lut_id
                            .as_deref()
                            .map(|s| s.to_ascii_lowercase() == *rf)
                            .unwrap_or(false);
                    if !r_match {
                        return false;
                    }
                }
                if let Some(ref q) = query_f {
                    let haystack = format!(
                        "{} {} {} {} {} {} {} {} {} {}",
                        rec.id,
                        rec.location_tag.as_deref().unwrap_or(""),
                        rec.mission_title.as_deref().unwrap_or(""),
                        rec.mission_id.as_deref().unwrap_or(""),
                        rec.device_name,
                        rec.lens_id,
                        rec.style_category,
                        rec.recipe_id.as_deref().unwrap_or(""),
                        rec.lut_id.as_deref().unwrap_or(""),
                        rec.critique_summary
                    )
                    .to_ascii_lowercase();
                    if !haystack.contains(q) {
                        return false;
                    }
                }
                true
            })
            .cloned()
            .collect();

        out.sort_by(|a, b| {
            b.captured_at
                .cmp(&a.captured_at)
                .then_with(|| b.synced_at.cmp(&a.synced_at))
        });
        out
    }

    pub fn check_hashes(&self, hashes: &[String]) -> (Vec<String>, Vec<String>) {
        let guard = self.inner.read().expect("store read lock");
        let known: HashSet<String> = guard
            .captures
            .iter()
            .map(|c| c.sha256.to_ascii_lowercase())
            .collect();
        let mut seen = HashSet::new();
        let mut existing = Vec::new();
        let mut missing = Vec::new();
        for raw in hashes {
            let h = raw.trim().to_ascii_lowercase();
            if h.is_empty() || !seen.insert(h.clone()) {
                continue;
            }
            if known.contains(&h) {
                existing.push(h);
            } else {
                missing.push(h);
            }
        }
        (existing, missing)
    }

    /// Stores a new capture atomically, verifying/computing SHA-256 and deduplicating.
    /// Returns `(record, was_duplicate)`.
    pub fn add_capture(&self, input: AddCaptureInput) -> Result<(CaptureRecord, bool), String> {
        if input.image_bytes.is_empty() {
            return Err("image payload is empty".to_string());
        }
        let computed_hash = sha256_hex(&input.image_bytes);
        let claimed = input.record.sha256.trim().to_ascii_lowercase();
        if !claimed.is_empty() && claimed != computed_hash {
            return Err(format!(
                "sha256 mismatch: expected {claimed}, computed {computed_hash}"
            ));
        }

        let mut guard = self.inner.write().expect("store write lock");
        if let Some(existing) = guard
            .captures
            .iter()
            .find(|c| c.sha256.eq_ignore_ascii_case(&computed_hash))
        {
            return Ok((existing.clone(), true));
        }

        let now = Utc::now();
        let mut rec = input.record;
        if rec.id.trim().is_empty() {
            rec.id = random_id("cap");
        }
        rec.sha256 = computed_hash;

        let cap_time: DateTime<Utc> = if !rec.captured_at.trim().is_empty() {
            DateTime::parse_from_rfc3339(&rec.captured_at)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or(now)
        } else {
            rec.captured_at = now.to_rfc3339();
            now
        };
        if rec.synced_at.trim().is_empty() {
            rec.synced_at = now.to_rfc3339();
        }
        if rec.device_name.trim().is_empty() {
            rec.device_name = "Galaxy S24".to_string();
        }
        if rec.lens_id.trim().is_empty() {
            rec.lens_id = "wide_24mm".to_string();
        }
        if rec.equiv35mm == 0 {
            rec.equiv35mm = 24;
        }
        if rec.aperture <= 0.0 {
            rec.aperture = 1.8;
        }
        if rec.iso == 0 {
            rec.iso = 100;
        }
        if rec.shutter_speed_sec <= 0.0 {
            rec.shutter_speed_sec = 1.0 / 250.0;
        }
        if rec.white_balance_kelvin == 0 {
            rec.white_balance_kelvin = 5500;
        }
        if rec.image_content_type.trim().is_empty() {
            rec.image_content_type = detect_content_type(&input.image_bytes).to_string();
        }
        if rec.format.trim().is_empty() {
            rec.format = if input
                .raw_bytes
                .as_ref()
                .map(|b| !b.is_empty())
                .unwrap_or(false)
            {
                "raw+jpeg".to_string()
            } else if rec.image_content_type.to_ascii_lowercase().contains("heif")
                || rec.image_content_type.to_ascii_lowercase().contains("heic")
            {
                "heif".to_string()
            } else {
                "jpeg".to_string()
            };
        }
        if rec.style_category.trim().is_empty() {
            rec.style_category = "street".to_string();
        }
        if rec.google_photos_status.trim().is_empty() {
            rec.google_photos_status = "pending".to_string();
        }
        if rec.histogram.is_empty() {
            rec.histogram = compute_fallback_histogram(&input.image_bytes);
        }
        if rec.dominant_colors.is_empty() {
            rec.dominant_colors = vec![
                "#1B1F26".into(),
                "#F5A623".into(),
                "#38BDF8".into(),
                "#E5484D".into(),
            ];
        }
        if rec.critique_score == 0 {
            rec.critique_score = 86;
        }
        if rec.critique_summary.trim().is_empty() {
            rec.critique_summary =
                "Captura sincronizada com telemetria completa pronta para revelação no Darkroom Rust."
                    .to_string();
        }
        if rec.recipe_id.is_none() {
            rec.recipe_id = rec.lut_id.clone();
        } else if rec.lut_id.is_none() {
            rec.lut_id = rec.recipe_id.clone();
        }

        let year = cap_time.format("%Y").to_string();
        let month = cap_time.format("%m").to_string();
        let rel_dir = PathBuf::from("captures").join(&year).join(&month);
        let base_name = format!("{}_{}", rec.sha256, sanitize_id(&rec.id));
        let ext = extension_for_content_type(&rec.image_content_type);

        let rel_img = rel_dir.join(format!("{base_name}{ext}"));
        rec.image_path = rel_img.to_string_lossy().replace('\\', "/");
        rec.file_size_bytes = input.image_bytes.len() as u64;
        let mut media = vec![(self.data_dir.join(rel_img), input.image_bytes)];

        if let Some(sec_bytes) = input.secondary_bytes.filter(|b| !b.is_empty()) {
            let sec_ct = input
                .secondary_content_type
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| detect_content_type(&sec_bytes));
            let sec_ext = extension_for_content_type(sec_ct);
            let rel_sec = rel_dir.join(format!("{base_name}_secondary{sec_ext}"));
            rec.has_secondary = true;
            rec.secondary_path = Some(rel_sec.to_string_lossy().replace('\\', "/"));
            rec.file_size_bytes += sec_bytes.len() as u64;
            media.push((self.data_dir.join(rel_sec), sec_bytes));
        }

        if let Some(raw_bytes) = input.raw_bytes.filter(|b| !b.is_empty()) {
            let rel_raw = rel_dir.join(format!("{base_name}.dng"));
            rec.has_raw = true;
            rec.raw_path = Some(rel_raw.to_string_lossy().replace('\\', "/"));
            rec.dng_metadata = Some(inspect_dng_header(&raw_bytes));
            rec.file_size_bytes += raw_bytes.len() as u64;
            media.push((self.data_dir.join(rel_raw), raw_bytes));
        }

        let mut written = Vec::with_capacity(media.len());
        let persisted: Result<(), String> = (|| {
            for (path, bytes) in &media {
                write_file_atomic(path, bytes)?;
                written.push(path);
            }
            guard.captures.push(rec.clone());
            if let Err(err) = self.save_captures_locked(&guard.captures) {
                guard.captures.pop();
                return Err(err);
            }
            Ok(())
        })();
        if let Err(err) = persisted {
            for path in written {
                let _ = fs::remove_file(path);
            }
            return Err(err);
        }
        Ok((rec, false))
    }

    pub fn update_google_photos_status(
        &self,
        id: &str,
        status: &str,
    ) -> Result<Option<CaptureRecord>, String> {
        let mut guard = self.inner.write().expect("store write lock");
        let Some(index) = guard.captures.iter().position(|rec| rec.id == id) else {
            return Ok(None);
        };
        let previous = std::mem::replace(
            &mut guard.captures[index].google_photos_status,
            status.to_string(),
        );
        if let Err(err) = self.save_captures_locked(&guard.captures) {
            guard.captures[index].google_photos_status = previous;
            return Err(err);
        }
        Ok(Some(guard.captures[index].clone()))
    }

    pub fn resolve_media_path(&self, rel_path: &str) -> Result<PathBuf, String> {
        let trimmed = rel_path.trim();
        if trimmed.is_empty() {
            return Err("empty media path".to_string());
        }
        let path = Path::new(trimmed);
        if path.is_absolute() {
            return Err("absolute media path not allowed".to_string());
        }
        for comp in path.components() {
            if matches!(
                comp,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            ) {
                return Err("path traversal not allowed".to_string());
            }
        }
        Ok(self.data_dir.join(path))
    }

    // --- Film Recipes CRUD ---

    pub fn list_recipes(&self) -> Vec<FilmRecipe> {
        let guard = self.inner.read().expect("store read lock");
        let mut all = builtin_recipes();
        for custom in &guard.custom_recipes {
            if let Some(pos) = all.iter().position(|r| r.id == custom.id) {
                all[pos] = custom.clone();
            } else {
                all.push(custom.clone());
            }
        }
        all
    }

    pub fn get_recipe(&self, id: &str) -> Option<FilmRecipe> {
        self.list_recipes().into_iter().find(|r| r.id == id)
    }

    pub fn upsert_recipe(&self, mut recipe: FilmRecipe) -> Result<FilmRecipe, String> {
        if recipe.name.trim().is_empty() {
            return Err("recipe name is required".to_string());
        }
        if recipe.id.trim().is_empty() {
            recipe.id = random_id("recipe");
        } else {
            recipe.id = sanitize_id(&recipe.id);
        }
        if recipe.short_code.trim().is_empty() {
            recipe.short_code = "CUST".to_string();
        }
        if recipe.inspired_by.trim().is_empty() {
            recipe.inspired_by = "Custom Obtura Recipe".to_string();
        }
        if recipe.category.trim().is_empty() {
            recipe.category = "custom".to_string();
        }
        if recipe.swatches.is_empty() {
            recipe.swatches = vec!["#090A0C".into(), "#F5A623".into(), "#38BDF8".into()];
        }
        recipe.is_built_in = false;

        let mut guard = self.inner.write().expect("store write lock");
        if let Some(pos) = guard.custom_recipes.iter().position(|r| r.id == recipe.id) {
            guard.custom_recipes[pos] = recipe.clone();
        } else {
            guard.custom_recipes.push(recipe.clone());
        }
        self.save_recipes_locked(&guard.custom_recipes)?;
        Ok(recipe)
    }

    pub fn delete_recipe(&self, id: &str) -> Result<bool, String> {
        let builtins = builtin_recipes();
        if builtins.iter().any(|r| r.id == id) {
            return Err("cannot delete built-in recipe".to_string());
        }
        let mut guard = self.inner.write().expect("store write lock");
        let before = guard.custom_recipes.len();
        guard.custom_recipes.retain(|r| r.id != id);
        let removed = guard.custom_recipes.len() < before;
        if removed {
            self.save_recipes_locked(&guard.custom_recipes)?;
        }
        Ok(removed)
    }

    /// Seeds 6 rich São Paulo street & Brazil trail/coastal photographic demo captures when empty.
    pub fn seed_demo_data(&self) -> Result<usize, String> {
        if self.count() > 0 {
            return Ok(0);
        }
        let base_time = Utc
            .with_ymd_and_hms(2026, 12, 27, 21, 15, 0)
            .single()
            .unwrap_or_else(Utc::now);

        let (img_paulista, ct_paulista) = load_demo_scene_asset(
            "paulista-neon.jpg",
            Some(EMBED_SCENE_PAULISTA),
            DEMO_SVG_PAULISTA_NEON,
        );
        let (img_minhocao, ct_minhocao) = load_demo_scene_asset(
            "minhocao-sunset.jpg",
            Some(EMBED_SCENE_MINHOCAO),
            DEMO_SVG_MINHOCAO_GOLDEN,
        );
        let (img_centro, ct_centro) = load_demo_scene_asset(
            "centro-shadows.jpg",
            Some(EMBED_SCENE_CENTRO),
            DEMO_SVG_CENTRO_BW,
        );
        let (img_liberdade, ct_liberdade) = load_demo_scene_asset(
            "liberdade-blue.jpg",
            Some(EMBED_SCENE_LIBERDADE),
            DEMO_SVG_LIBERDADE_BLUE,
        );
        let (img_serra, ct_serra) = load_demo_scene_asset(
            "serra-trilha.jpg",
            Some(EMBED_SCENE_SERRA),
            DEMO_SVG_SERRA_TRAIL,
        );
        let (img_praia, ct_praia) = load_demo_scene_asset(
            "praia-entardecer.jpg",
            Some(EMBED_SCENE_PRAIA),
            DEMO_SVG_PRAIA_MIST,
        );

        let demos = vec![
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_paulista_neon".into(),
                    captured_at: base_time.to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "wide_24mm".into(),
                    secondary_lens_id: Some("ultrawide_13mm".into()),
                    equiv35mm: 24,
                    aperture: 1.8,
                    iso: 1600,
                    shutter_speed_sec: 1.0 / 60.0,
                    white_balance_kelvin: 3600,
                    focus_distance_meters: 3.2,
                    ev_compensation: -0.7,
                    format: "raw+jpeg".into(),
                    has_raw: true,
                    has_secondary: true,
                    recipe_id: Some("cinestill_800t".into()),
                    lut_id: Some("cinestill_800t".into()),
                    mission_id: Some("mission_sp_night_rain".into()),
                    mission_title: Some("Chuva Neon na Paulista".into()),
                    location_tag: Some("Av. Paulista · MASP, São Paulo".into()),
                    style_category: "night".into(),
                    width: 4000,
                    height: 2667,
                    file_size_bytes: 0,
                    histogram: vec![
                        62, 88, 95, 84, 72, 60, 52, 44, 38, 35, 33, 36, 42, 48, 55, 50, 44, 39,
                        34, 30, 28, 31, 37, 45, 52, 46, 36, 26, 20, 18, 22, 16,
                    ],
                    dominant_colors: vec![
                        "#14112B".into(),
                        "#FF2E88".into(),
                        "#22D3EE".into(),
                        "#E5484D".into(),
                        "#F5A623".into(),
                    ],
                    critique_score: 94,
                    critique_summary: "Excelente controle de altas luzes em -0.7 EV: preservou a saturação do neon magenta/ciano no asfalto molhado e congelou o ciclista em 1/60s. O DNG 12-bit permite explorar halation CineStill 800T no Darkroom Rust.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_paulista,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 24mm f/1.8 OIS (Wide)".into(),
                        sensor_size: "1/1.56\" (GN3 50MP)".into(),
                        megapixels: 12.5,
                        bit_depth: "12-bit RAW DNG".into(),
                        color_space: "ProPhoto RGB".into(),
                        ois_active: true,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 5.4,
                        ev100: 3.6,
                        metering_mode: "Pontual nas Altas Luzes".into(),
                        focus_mode: "MF Snap Hiperfocal".into(),
                        dof_near_meters: 1.8,
                        dof_far_meters: "∞".into(),
                        hyperfocal_meters: 2.9,
                        bracketing_mode: "Desligado".into(),
                        dual_sync_delta_ms: Some(4),
                        latitude: Some(-23.561414),
                        longitude: Some(-46.655881),
                        altitude_meters: Some(819.0),
                        compass_heading_deg: 312.0,
                        compass_cardinal: "NO".into(),
                        pitch_deg: -2.4,
                        roll_deg: 0.3,
                        neighborhood: "Bela Vista / Cerqueira César".into(),
                        city: "São Paulo".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_paulista_masp".into(),
                        spot_name: "Vão Livre do MASP · Av. Paulista".into(),
                        transport_context: "De Bike · Ciclovia".into(),
                        solar_phase: "Noite".into(),
                        solar_elevation_deg: -24.5,
                        weather_atmosphere: "Chuva leve · Asfalto espelhado · 19°C".into(),
                        color_harmony: "Complementar Neon (Ciano / Magenta / Carmim)".into(),
                        dynamic_range_stops: 12.4,
                        clipped_highlights_pct: 1.4,
                        crushed_shadows_pct: 4.8,
                        focus_sharpness_score: 94,
                        keywords: vec![
                            "sao-paulo".into(),
                            "av-paulista".into(),
                            "masp".into(),
                            "street-photography".into(),
                            "neon-rain".into(),
                            "cinestill-800t".into(),
                            "galaxy-s24-raw".into(),
                        ],
                        field_notes: "Parada rápida na ciclovia central da Paulista logo após pancada de chuva; medição travada nos letreiros para segurar o neon sem estourar o vermelho dos pilares do MASP.".into(),
                    }),
                },
                image_bytes: img_paulista,
                secondary_bytes: Some(DEMO_SVG_PAULISTA_SECONDARY.as_bytes().to_vec()),
                secondary_content_type: Some("image/svg+xml".into()),
                raw_bytes: Some(demo_dng_stub("Av Paulista Neon Rain 24mm")),
            },
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_minhocao_golden".into(),
                    captured_at: (base_time - chrono::Duration::hours(3)).to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "tele_69mm".into(),
                    secondary_lens_id: Some("wide_24mm".into()),
                    equiv35mm: 69,
                    aperture: 2.4,
                    iso: 100,
                    shutter_speed_sec: 1.0 / 1000.0,
                    white_balance_kelvin: 5800,
                    focus_distance_meters: 14.5,
                    ev_compensation: -1.0,
                    format: "raw+jpeg".into(),
                    has_raw: true,
                    has_secondary: true,
                    recipe_id: Some("kodak_portra_400".into()),
                    lut_id: Some("kodak_portra_400".into()),
                    mission_id: Some("mission_minhocao_bike".into()),
                    mission_title: Some("Silhuetas de Bike no Minhocão".into()),
                    location_tag: Some("Elevado Presidente João Goulart (Minhocão), SP".into()),
                    style_category: "street".into(),
                    width: 3648,
                    height: 2432,
                    file_size_bytes: 0,
                    histogram: vec![
                        45, 76, 82, 68, 52, 40, 35, 32, 34, 38, 44, 52, 60, 68, 74, 78, 82, 85,
                        79, 72, 64, 58, 54, 62, 74, 86, 92, 80, 62, 42, 28, 18,
                    ],
                    dominant_colors: vec![
                        "#161114".into(),
                        "#6B2B1E".into(),
                        "#D97706".into(),
                        "#F5A623".into(),
                        "#FDE68A".into(),
                    ],
                    critique_score: 96,
                    critique_summary: "Compressão óptica impecável com a tele 69mm (3x): os edifícios emolduram o corredor dourado e 1/1000s cravou as silhuetas dos ciclistas. Captura paralela 24mm guardou o contexto completo do elevado.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_minhocao,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 69mm f/2.4 OIS (Tele 3x)".into(),
                        sensor_size: "1/3.94\" (10MP Tele 3x)".into(),
                        megapixels: 10.0,
                        bit_depth: "12-bit RAW DNG".into(),
                        color_space: "Display P3".into(),
                        ois_active: true,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 6.7,
                        ev100: 12.5,
                        metering_mode: "Pontual nas Altas Luzes".into(),
                        focus_mode: "AF-S Ponto Único".into(),
                        dof_near_meters: 9.2,
                        dof_far_meters: "28.4m".into(),
                        hyperfocal_meters: 11.8,
                        bracketing_mode: "Desligado".into(),
                        dual_sync_delta_ms: Some(6),
                        latitude: Some(-23.539871),
                        longitude: Some(-46.652492),
                        altitude_meters: Some(762.0),
                        compass_heading_deg: 266.0,
                        compass_cardinal: "O".into(),
                        pitch_deg: 1.2,
                        roll_deg: -0.2,
                        neighborhood: "Santa Cecília / Higienópolis".into(),
                        city: "São Paulo".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_minhocao_elevado".into(),
                        spot_name: "Parque Minhocão · Rampa Amaral Gurgel".into(),
                        transport_context: "De Bike · Parque Elevado".into(),
                        solar_phase: "Golden Hour".into(),
                        solar_elevation_deg: 6.4,
                        weather_atmosphere: "Céu limpo · Névoa seca dourada · 25°C".into(),
                        color_harmony: "Análoga Quente (Âmbar / Terracota / Ouro)".into(),
                        dynamic_range_stops: 13.1,
                        clipped_highlights_pct: 2.1,
                        crushed_shadows_pct: 6.4,
                        focus_sharpness_score: 97,
                        keywords: vec![
                            "sao-paulo".into(),
                            "minhocao".into(),
                            "golden-hour".into(),
                            "bike".into(),
                            "tele-69mm".into(),
                            "silhouettes".into(),
                            "kodak-portra-400".into(),
                        ],
                        field_notes: "Contraluz rasante no corredor de prédios do Minhocão fechado no domingo; -1.0 EV manteve o degradê solar atrás das bikes em 69mm.".into(),
                    }),
                },
                image_bytes: img_minhocao,
                secondary_bytes: Some(DEMO_SVG_MINHOCAO_SECONDARY.as_bytes().to_vec()),
                secondary_content_type: Some("image/svg+xml".into()),
                raw_bytes: Some(demo_dng_stub("Minhocao Golden Hour 69mm")),
            },
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_centro_bw".into(),
                    captured_at: (base_time - chrono::Duration::hours(7)).to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "ultrawide_13mm".into(),
                    secondary_lens_id: None,
                    equiv35mm: 13,
                    aperture: 2.2,
                    iso: 200,
                    shutter_speed_sec: 1.0 / 500.0,
                    white_balance_kelvin: 5200,
                    focus_distance_meters: 2.2,
                    ev_compensation: -0.3,
                    format: "raw+jpeg".into(),
                    has_raw: true,
                    has_secondary: false,
                    recipe_id: Some("ricoh_hi_bw".into()),
                    lut_id: Some("ricoh_hi_bw".into()),
                    mission_id: Some("mission_centro_geometria".into()),
                    mission_title: Some("Geometria & Sombras no Centro".into()),
                    location_tag: Some("Edifício Copan · Centro Histórico, SP".into()),
                    style_category: "architecture".into(),
                    width: 4000,
                    height: 2667,
                    file_size_bytes: 0,
                    histogram: vec![
                        96, 88, 72, 50, 32, 22, 18, 16, 15, 16, 18, 20, 22, 24, 26, 25, 24, 22,
                        20, 22, 26, 30, 36, 44, 54, 66, 78, 86, 90, 82, 64, 42,
                    ],
                    dominant_colors: vec![
                        "#09090B".into(),
                        "#27272A".into(),
                        "#71717A".into(),
                        "#D4D4D8".into(),
                        "#F4F4F5".into(),
                    ],
                    critique_score: 92,
                    critique_summary: "Histograma bimodal clássico de P&B de alto contraste: pretos profundos no concreto e diagonal de sol cortando a calçada exatamente no ponto do pedestre. Foco Snap em 2.2m manteve tudo nítido até o infinito.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_centro,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 13mm f/2.2 (Ultrawide)".into(),
                        sensor_size: "1/2.55\" (12MP UW)".into(),
                        megapixels: 12.0,
                        bit_depth: "12-bit RAW DNG".into(),
                        color_space: "ProPhoto RGB".into(),
                        ois_active: false,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 2.2,
                        ev100: 10.2,
                        metering_mode: "Ponderada Central".into(),
                        focus_mode: "MF Snap Hiperfocal".into(),
                        dof_near_meters: 0.7,
                        dof_far_meters: "∞".into(),
                        hyperfocal_meters: 1.1,
                        bracketing_mode: "Desligado".into(),
                        dual_sync_delta_ms: None,
                        latitude: Some(-23.546590),
                        longitude: Some(-46.644510),
                        altitude_meters: Some(758.0),
                        compass_heading_deg: 142.0,
                        compass_cardinal: "SE".into(),
                        pitch_deg: 8.5,
                        roll_deg: 0.0,
                        neighborhood: "República · Centro Histórico".into(),
                        city: "São Paulo".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_centro_copan".into(),
                        spot_name: "Edifício Copan · Av. Ipiranga".into(),
                        transport_context: "A Pé · Caminhada Fotográfica".into(),
                        solar_phase: "Sol Duro".into(),
                        solar_elevation_deg: 54.0,
                        weather_atmosphere: "Sol direto sem nuvens · Contraste máximo · 28°C".into(),
                        color_harmony: "Monocromático Alto Contraste (Filtro Laranja)".into(),
                        dynamic_range_stops: 11.8,
                        clipped_highlights_pct: 1.8,
                        crushed_shadows_pct: 11.2,
                        focus_sharpness_score: 95,
                        keywords: vec![
                            "sao-paulo".into(),
                            "centro-historico".into(),
                            "copan".into(),
                            "brutalism".into(),
                            "monochrome".into(),
                            "ricoh-hi-bw".into(),
                            "architecture".into(),
                        ],
                        field_notes: "Espera de 4 minutos na esquina da Av. Ipiranga até um pedestre entrar na faixa diagonal de sol entre os brises de concreto.".into(),
                    }),
                },
                image_bytes: img_centro,
                secondary_bytes: None,
                secondary_content_type: None,
                raw_bytes: Some(demo_dng_stub("Centro Historico BW 13mm")),
            },
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_liberdade_blue".into(),
                    captured_at: (base_time - chrono::Duration::hours(25)).to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "wide_24mm".into(),
                    secondary_lens_id: None,
                    equiv35mm: 24,
                    aperture: 1.8,
                    iso: 800,
                    shutter_speed_sec: 1.0 / 30.0,
                    white_balance_kelvin: 4100,
                    focus_distance_meters: 5.8,
                    ev_compensation: 0.0,
                    format: "jpeg".into(),
                    has_raw: false,
                    has_secondary: false,
                    recipe_id: Some("fuji_classic_neg".into()),
                    lut_id: Some("fuji_classic_neg".into()),
                    mission_id: Some("mission_hora_azul_sp".into()),
                    mission_title: Some("Hora Azul na Liberdade".into()),
                    location_tag: Some("Rua Galvão Bueno · Liberdade, SP".into()),
                    style_category: "night".into(),
                    width: 4000,
                    height: 2667,
                    file_size_bytes: 0,
                    histogram: vec![
                        54, 72, 86, 92, 84, 70, 58, 48, 42, 36, 34, 32, 30, 28, 28, 30, 34, 38,
                        42, 46, 48, 44, 38, 34, 30, 28, 26, 24, 22, 20, 18, 14,
                    ],
                    dominant_colors: vec![
                        "#060D24".into(),
                        "#102A5C".into(),
                        "#DC2626".into(),
                        "#F59E0B".into(),
                        "#FFF7ED".into(),
                    ],
                    critique_score: 90,
                    critique_summary: "Balanço de branco manual em 4100K valorizou o azul cobalto da hora azul sem esfriar o brilho âmbar das lanternas Suzuranto. Boa estabilidade da OIS em 1/30s.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_liberdade,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 24mm f/1.8 OIS (Wide)".into(),
                        sensor_size: "1/1.56\" (GN3 50MP)".into(),
                        megapixels: 12.5,
                        bit_depth: "8-bit JPEG".into(),
                        color_space: "Display P3".into(),
                        ois_active: true,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 5.4,
                        ev100: 3.6,
                        metering_mode: "Matricial".into(),
                        focus_mode: "AF-S Ponto Único".into(),
                        dof_near_meters: 2.3,
                        dof_far_meters: "∞".into(),
                        hyperfocal_meters: 2.9,
                        bracketing_mode: "Desligado".into(),
                        dual_sync_delta_ms: None,
                        latitude: Some(-23.555920),
                        longitude: Some(-46.635540),
                        altitude_meters: Some(774.0),
                        compass_heading_deg: 185.0,
                        compass_cardinal: "S".into(),
                        pitch_deg: 4.1,
                        roll_deg: -0.4,
                        neighborhood: "Liberdade".into(),
                        city: "São Paulo".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_liberdade_torii".into(),
                        spot_name: "Portal Torii · Rua Galvão Bueno".into(),
                        transport_context: "A Pé · Bairro Histórico".into(),
                        solar_phase: "Hora Azul".into(),
                        solar_elevation_deg: -4.8,
                        weather_atmosphere: "Crepúsculo limpo · Brisa amena · 21°C".into(),
                        color_harmony: "Contraste Quente/Frio (Azul Cobalto / Âmbar / Vermelho)".into(),
                        dynamic_range_stops: 10.6,
                        clipped_highlights_pct: 0.9,
                        crushed_shadows_pct: 3.2,
                        focus_sharpness_score: 91,
                        keywords: vec![
                            "sao-paulo".into(),
                            "liberdade".into(),
                            "blue-hour".into(),
                            "lanterns".into(),
                            "torii".into(),
                            "fuji-classic-neg".into(),
                        ],
                        field_notes: "Janela exata de 12 minutos da hora azul com as lanternas Suzuranto acesas; WB travado em 4100K para preservar o cobalto do céu.".into(),
                    }),
                },
                image_bytes: img_liberdade,
                secondary_bytes: None,
                secondary_content_type: None,
                raw_bytes: None,
            },
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_serra_trail".into(),
                    captured_at: (base_time - chrono::Duration::hours(52)).to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "tele_69mm".into(),
                    secondary_lens_id: None,
                    equiv35mm: 69,
                    aperture: 2.4,
                    iso: 160,
                    shutter_speed_sec: 1.0 / 400.0,
                    white_balance_kelvin: 6200,
                    focus_distance_meters: 99.0,
                    ev_compensation: -0.3,
                    format: "raw+jpeg".into(),
                    has_raw: true,
                    has_secondary: false,
                    recipe_id: Some("fuji_velvia_50".into()),
                    lut_id: Some("fuji_velvia_50".into()),
                    mission_id: Some("mission_serra_camadas".into()),
                    mission_title: Some("Camadas Atmosféricas na Trilha".into()),
                    location_tag: Some("Mirante da Serra do Mar · Paranapiacaba, SP".into()),
                    style_category: "trail".into(),
                    width: 3648,
                    height: 2432,
                    file_size_bytes: 0,
                    histogram: vec![
                        36, 52, 68, 76, 82, 86, 80, 74, 68, 62, 58, 56, 54, 52, 50, 48, 46, 48,
                        52, 58, 64, 68, 62, 54, 44, 36, 28, 22, 18, 14, 10, 6,
                    ],
                    dominant_colors: vec![
                        "#0B191B".into(),
                        "#132A2E".into(),
                        "#2A4365".into(),
                        "#D97706".into(),
                        "#E0F2FE".into(),
                    ],
                    critique_score: 95,
                    critique_summary: "Uso exemplar da lente 69mm em paisagem: empilhou cinco planos de montanha e neblina com profundidade tridimensional. WB 6200K trouxe o calor do amanhecer preservando o índigo da Mata Atlântica.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_serra,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 69mm f/2.4 OIS (Tele 3x)".into(),
                        sensor_size: "1/3.94\" (10MP Tele 3x)".into(),
                        megapixels: 10.0,
                        bit_depth: "12-bit RAW DNG".into(),
                        color_space: "ProPhoto RGB".into(),
                        ois_active: true,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 6.7,
                        ev100: 10.5,
                        metering_mode: "Matricial".into(),
                        focus_mode: "MF Infinito".into(),
                        dof_near_meters: 11.8,
                        dof_far_meters: "∞".into(),
                        hyperfocal_meters: 11.8,
                        bracketing_mode: "AEB 3x ±1.0 EV".into(),
                        dual_sync_delta_ms: None,
                        latitude: Some(-23.776840),
                        longitude: Some(-46.302910),
                        altitude_meters: Some(1042.0),
                        compass_heading_deg: 118.0,
                        compass_cardinal: "ESE".into(),
                        pitch_deg: -3.2,
                        roll_deg: 0.1,
                        neighborhood: "Paranapiacaba · Parque Nascentes".into(),
                        city: "Santo André".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_serra_paranapiacaba".into(),
                        spot_name: "Mirante do Vale do Mogi · Serra do Mar".into(),
                        transport_context: "Trilha · Subida ao Amanhecer".into(),
                        solar_phase: "Golden Hour".into(),
                        solar_elevation_deg: 4.2,
                        weather_atmosphere: "Neblina nos vales · Umidade 88% · 14°C".into(),
                        color_harmony: "Triádica Natural (Esmeralda / Índigo / Ouro)".into(),
                        dynamic_range_stops: 13.4,
                        clipped_highlights_pct: 0.4,
                        crushed_shadows_pct: 1.9,
                        focus_sharpness_score: 96,
                        keywords: vec![
                            "serra-do-mar".into(),
                            "paranapiacaba".into(),
                            "mata-atlantica".into(),
                            "trilha".into(),
                            "landscape-69mm".into(),
                            "fuji-velvia-50".into(),
                        ],
                        field_notes: "Chegada ao mirante às 06h12 com mar de nuvens encaixado nos vales da Serra do Mar; 69mm comprimiu perfeitamente as cristas.".into(),
                    }),
                },
                image_bytes: img_serra,
                secondary_bytes: None,
                secondary_content_type: None,
                raw_bytes: Some(demo_dng_stub("Serra do Mar Trail 69mm")),
            },
            AddCaptureInput {
                record: CaptureRecord {
                    id: "demo_praia_longexp".into(),
                    captured_at: (base_time - chrono::Duration::hours(78)).to_rfc3339(),
                    synced_at: String::new(),
                    sha256: String::new(),
                    device_name: "Galaxy S24 (Demo)".into(),
                    lens_id: "ultrawide_13mm".into(),
                    secondary_lens_id: None,
                    equiv35mm: 13,
                    aperture: 2.2,
                    iso: 50,
                    shutter_speed_sec: 2.0,
                    white_balance_kelvin: 5400,
                    focus_distance_meters: 1.8,
                    ev_compensation: 0.0,
                    format: "raw+jpeg".into(),
                    has_raw: true,
                    has_secondary: false,
                    recipe_id: Some("hasselblad_hncs".into()),
                    lut_id: Some("hasselblad_hncs".into()),
                    mission_id: Some("mission_praia_longa_exp".into()),
                    mission_title: Some("Longa Exposição na Costa".into()),
                    location_tag: Some("Praia Brava · Ubatuba, Litoral Norte SP".into()),
                    style_category: "beach".into(),
                    width: 4000,
                    height: 2667,
                    file_size_bytes: 0,
                    histogram: vec![
                        28, 42, 52, 58, 54, 48, 46, 48, 52, 58, 64, 70, 76, 82, 86, 88, 84, 78,
                        72, 68, 64, 60, 56, 52, 48, 44, 38, 32, 24, 18, 12, 8,
                    ],
                    dominant_colors: vec![
                        "#11161F".into(),
                        "#2A7B88".into(),
                        "#644A68".into(),
                        "#E8998D".into(),
                        "#A7D8DE".into(),
                    ],
                    critique_score: 93,
                    critique_summary: "Exposição de 2.0s em ISO 50 transformou a arrebentação em névoa sedosa mantendo as rochas basálticas nítidas. Horizonte rigorosamente nivelado nos 13mm.".into(),
                    google_photos_status: "pending".into(),
                    image_content_type: ct_praia,
                    image_path: String::new(),
                    secondary_path: None,
                    raw_path: None,
                    dng_metadata: None,
                    metadata: Some(RichPhotoMetadata {
                        camera_make: "Samsung".into(),
                        camera_model: "Samsung Galaxy S24".into(),
                        lens_model: "Samsung S24 13mm f/2.2 (Ultrawide)".into(),
                        sensor_size: "1/2.55\" (12MP UW)".into(),
                        megapixels: 12.0,
                        bit_depth: "12-bit RAW DNG".into(),
                        color_space: "ProPhoto RGB".into(),
                        ois_active: false,
                        hardware_level: "CAMERA2_FULL_LEVEL_3".into(),
                        physical_focal_mm: 2.2,
                        ev100: 2.3,
                        metering_mode: "Matricial".into(),
                        focus_mode: "MF Snap Hiperfocal".into(),
                        dof_near_meters: 0.6,
                        dof_far_meters: "∞".into(),
                        hyperfocal_meters: 1.1,
                        bracketing_mode: "Desligado".into(),
                        dual_sync_delta_ms: None,
                        latitude: Some(-23.437120),
                        longitude: Some(-45.054820),
                        altitude_meters: Some(3.0),
                        compass_heading_deg: 104.0,
                        compass_cardinal: "ESE".into(),
                        pitch_deg: -1.1,
                        roll_deg: 0.0,
                        neighborhood: "Praia Brava da Fortaleza".into(),
                        city: "Ubatuba".into(),
                        state: "SP".into(),
                        country: "Brasil".into(),
                        spot_id: "sp_ubatuba_praia_brava".into(),
                        spot_name: "Costão Sul · Praia Brava, Ubatuba".into(),
                        transport_context: "Viagem · Tripé na Rocha".into(),
                        solar_phase: "Hora Azul".into(),
                        solar_elevation_deg: -2.6,
                        weather_atmosphere: "Maré enchendo · Maresia fina · 23°C".into(),
                        color_harmony: "Pastel Costeiro (Turquesa / Salmão / Lavanda)".into(),
                        dynamic_range_stops: 12.9,
                        clipped_highlights_pct: 0.2,
                        crushed_shadows_pct: 1.4,
                        focus_sharpness_score: 94,
                        keywords: vec![
                            "ubatuba".into(),
                            "litoral-norte-sp".into(),
                            "praia-brava".into(),
                            "long-exposure".into(),
                            "seascape".into(),
                            "hasselblad-hncs".into(),
                        ],
                        field_notes: "S24 apoiado em pedra basáltica com temporizador de 2s para eliminar vibração; 2.0s em ISO 50 suavizou o recuo da onda.".into(),
                    }),
                },
                image_bytes: img_praia,
                secondary_bytes: None,
                secondary_content_type: None,
                raw_bytes: Some(demo_dng_stub("Praia Brava Long Exposure 13mm")),
            },
        ];

        let mut added = 0;
        for item in demos {
            let (_, dup) = self.add_capture(item)?;
            if !dup {
                added += 1;
            }
        }
        Ok(added)
    }
}

fn normalize_style(value: &str) -> &str {
    match value {
        "noturna" | "night" | "noite" => "night",
        "rua" | "street" => "street",
        "arquitetura" | "architecture" => "architecture",
        "trilha" | "trilhas" | "trail" => "trail",
        "praia" | "beach" => "beach",
        other => other,
    }
}

fn matches_style(rec: &CaptureRecord, filter: &str) -> bool {
    let current = rec.style_category.trim().to_ascii_lowercase();
    let wanted = filter.trim().to_ascii_lowercase();
    if current == wanted {
        return true;
    }
    normalize_style(&current) == normalize_style(&wanted)
}

fn matches_lens(rec: &CaptureRecord, filter: &str) -> bool {
    let lid = rec.lens_id.to_ascii_lowercase();
    if lid == filter {
        return true;
    }
    match filter {
        "13" | "13mm" | "uw" | "ultrawide" | "0.6x" => {
            rec.equiv35mm <= 16 || lid.contains("ultra") || lid.contains("13")
        }
        "24" | "24mm" | "wide" | "1x" => (20..=35).contains(&rec.equiv35mm) || lid.contains("24"),
        "69" | "69mm" | "tele" | "3x" => {
            rec.equiv35mm >= 50 || lid.contains("tele") || lid.contains("69")
        }
        "dual" => rec.has_secondary,
        _ => lid.contains(filter),
    }
}


#[cfg(test)]
mod style_filter_tests {
    use super::normalize_style;

    #[test]
    fn style_filter_normalizes_aliases() {
        assert_eq!(normalize_style("noturna"), "night");
        assert_eq!(normalize_style("night"), "night");
        assert_eq!(normalize_style("rua"), "street");
        assert_eq!(normalize_style("arquitetura"), "architecture");
        assert_eq!(normalize_style("trilhas"), "trail");
        assert_eq!(normalize_style("praia"), "beach");
        assert_eq!(normalize_style("outro"), "outro");
    }
}
