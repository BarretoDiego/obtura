//! Fast photographic analysis for captures.
//!
//! Decodes a stored JPEG/PNG at a reduced resolution, measures real pixel
//! statistics (luma/RGB means, clipping, shadow crushing, contrast, saturation,
//! Laplacian sharpness, estimated noise, color cast) and combines them with the
//! capture metadata to produce a deterministic score, actionable feedback in
//! Brazilian Portuguese and suggested adjustments in the mobile app's
//! `RawAdjustments` scale (-100..=100, exposure in EV).

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::raw_engine::decode_raster_to_rgba;
use crate::store::CaptureRecord;

/// Longest edge used for the analysis decode. Large images are downscaled by
/// the image crate, keeping the analysis fast and memory-bounded.
pub const MAX_ANALYSIS_EDGE: u32 = 1024;
/// Hard cap on the source file read from disk (matches the depth-map guard).
pub const MAX_SOURCE_BYTES: u64 = 48 * 1024 * 1024;

const LUMA_HISTOGRAM_BINS: usize = 32;
const HIGHLIGHT_LUMA: f64 = 250.0;
const SHADOW_LUMA: f64 = 6.0;
const SYNTHETIC_SCENE_WIDTH: u32 = 640;
const SYNTHETIC_SCENE_HEIGHT: u32 = 426;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImageStats {
    pub width: u32,
    pub height: u32,
    pub mean_luma: f64,
    pub mean_r: f64,
    pub mean_g: f64,
    pub mean_b: f64,
    pub luma_std_dev: f64,
    /// Normalized luma standard deviation, 0..=100.
    pub contrast: f64,
    pub luma_p05: f64,
    pub luma_p95: f64,
    /// Percentage of pixels with luma >= 250, 0..=100.
    pub highlight_clipping_pct: f64,
    /// Percentage of pixels with luma <= 6, 0..=100.
    pub shadow_crushing_pct: f64,
    /// Mean HSV saturation, 0..=100.
    pub saturation: f64,
    /// Variance of the 4-neighbor Laplacian over luma (0..255 scale).
    pub sharpness: f64,
    /// Perceptual normalization of `sharpness`, 0..=100.
    pub sharpness_score: f64,
    /// Estimated luma noise sigma (Immerkaer estimator).
    pub noise: f64,
    /// "neutral" | "warm" | "cool" | "green" | "magenta".
    pub color_cast: String,
    /// Normalized strength of the cast, 0..=100.
    pub color_cast_strength: f64,
    /// Rough estimated scene color temperature in Kelvin.
    pub estimated_temp_k: u32,
    /// 32-bin luma histogram normalized so the peak is 100.
    pub luma_histogram: Vec<u32>,
}

/// Suggested adjustments using the same keys and numeric ranges as the mobile
/// app's `RawAdjustments`: exposureEv in EV (-3..=3), the other sliders in
/// -100..=100 (texture keys 0..=100).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedAdjustments {
    pub exposure_ev: f32,
    pub highlights: f32,
    pub shadows: f32,
    pub contrast: f32,
    pub temp_shift: f32,
    pub tint_shift: f32,
    pub saturation: f32,
    pub clarity: f32,
    pub grain_amount: f32,
    pub halation: f32,
    pub vignette: f32,
}

impl Default for SuggestedAdjustments {
    fn default() -> Self {
        Self {
            exposure_ev: 0.0,
            highlights: 0.0,
            shadows: 0.0,
            contrast: 0.0,
            temp_shift: 0.0,
            tint_shift: 0.0,
            saturation: 0.0,
            clarity: 0.0,
            grain_amount: 0.0,
            halation: 0.0,
            vignette: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisReport {
    pub capture_id: String,
    pub score: u32,
    pub verdict: String,
    pub strengths: Vec<String>,
    pub improvements: Vec<String>,
    pub quick_tips: Vec<String>,
    pub suggested_adjustments: SuggestedAdjustments,
    pub image_stats: ImageStats,
    pub elapsed_ms: f64,
}

#[derive(Debug, Clone)]
pub struct AnalysisContext {
    pub capture_id: String,
    pub iso: u32,
    pub shutter_speed_sec: f64,
    pub aperture: f64,
    pub equiv35mm: u32,
    pub white_balance_kelvin: u32,
    pub ev_compensation: f64,
    pub has_raw: bool,
    pub format: String,
    pub style_category: String,
    pub lens_id: String,
    pub recipe_id: Option<String>,
    pub recipe_name: Option<String>,
    pub ois_active: bool,
    pub focus_mode: Option<String>,
    pub has_secondary: bool,
    pub monochrome_look: bool,
    pub width: u32,
    pub height: u32,
}

impl AnalysisContext {
    pub fn from_capture(capture: &CaptureRecord, recipe_name: Option<&str>) -> Self {
        let recipe_id = capture
            .recipe_id
            .clone()
            .or_else(|| capture.lut_id.clone());
        let metadata = capture.metadata.as_ref();
        let monochrome_look = is_monochrome_label(recipe_id.as_deref())
            || is_monochrome_label(recipe_name)
            || metadata
                .map(|m| is_monochrome_label(Some(m.color_harmony.as_str())))
                .unwrap_or(false);
        Self {
            capture_id: capture.id.clone(),
            iso: capture.iso,
            shutter_speed_sec: capture.shutter_speed_sec,
            aperture: capture.aperture,
            equiv35mm: capture.equiv35mm,
            white_balance_kelvin: capture.white_balance_kelvin,
            ev_compensation: capture.ev_compensation,
            has_raw: capture.has_raw,
            format: capture.format.clone(),
            style_category: capture.style_category.clone(),
            lens_id: capture.lens_id.clone(),
            recipe_id,
            recipe_name: recipe_name.map(str::to_string),
            ois_active: metadata.map(|m| m.ois_active).unwrap_or(false),
            focus_mode: metadata
                .map(|m| m.focus_mode.clone())
                .filter(|value| !value.trim().is_empty()),
            has_secondary: capture.has_secondary,
            monochrome_look,
            width: capture.width,
            height: capture.height,
        }
    }
}

fn is_monochrome_label(label: Option<&str>) -> bool {
    let Some(text) = label else {
        return false;
    };
    let lower = text.to_ascii_lowercase();
    lower.contains("monocrom")
        || lower.contains("monochrome")
        || lower.contains("preto e branco")
        || lower.contains("p&b")
        || lower.contains("_bw")
        || lower.starts_with("bw_")
        || lower == "bw"
        || lower.contains("black and white")
}

/// Analyzes an already decoded RGBA8 buffer. Exposed for deterministic unit tests.
pub fn analyze_rgba(
    pixels: &[u8],
    width: u32,
    height: u32,
    ctx: &AnalysisContext,
) -> Result<AnalysisReport, String> {
    let started = Instant::now();
    let stats = compute_stats(pixels, width, height)?;
    Ok(build_report(stats, ctx, started.elapsed()))
}

/// Decodes and analyzes stored JPEG/PNG bytes without touching the store.
pub fn analyze_image_bytes(bytes: &[u8], ctx: &AnalysisContext) -> Result<AnalysisReport, String> {
    let started = Instant::now();
    if bytes.is_empty() {
        return Err("Stored image file is empty".to_string());
    }
    let (pixels, width, height) =
        decode_raster_to_rgba(bytes, MAX_ANALYSIS_EDGE, MAX_ANALYSIS_EDGE)?;
    let stats = compute_stats(&pixels, width, height)?;
    Ok(build_report(stats, ctx, started.elapsed()))
}

/// Analyzes a demo synthetic scene when the stored asset fell back to SVG.
pub fn analyze_synthetic_scene(
    scene_id: &str,
    dominant_colors: &[String],
    ctx: &AnalysisContext,
) -> AnalysisReport {
    let started = Instant::now();
    let pixels = crate::raw_engine::render_synthetic_scene_rgba(
        scene_id,
        dominant_colors,
        SYNTHETIC_SCENE_WIDTH,
        SYNTHETIC_SCENE_HEIGHT,
    );
    match compute_stats(&pixels, SYNTHETIC_SCENE_WIDTH, SYNTHETIC_SCENE_HEIGHT) {
        Ok(stats) => build_report(stats, ctx, started.elapsed()),
        Err(_) => build_report(fallback_stats(), ctx, started.elapsed()),
    }
}

fn fallback_stats() -> ImageStats {
    let mut histogram = vec![0u32; LUMA_HISTOGRAM_BINS];
    histogram[LUMA_HISTOGRAM_BINS / 2] = 100;
    ImageStats {
        width: SYNTHETIC_SCENE_WIDTH,
        height: SYNTHETIC_SCENE_HEIGHT,
        mean_luma: 118.0,
        mean_r: 118.0,
        mean_g: 118.0,
        mean_b: 118.0,
        luma_std_dev: 0.0,
        contrast: 0.0,
        luma_p05: 118.0,
        luma_p95: 118.0,
        highlight_clipping_pct: 0.0,
        shadow_crushing_pct: 0.0,
        saturation: 0.0,
        sharpness: 0.0,
        sharpness_score: 0.0,
        noise: 0.0,
        color_cast: "neutral".to_string(),
        color_cast_strength: 0.0,
        estimated_temp_k: 5500,
        luma_histogram: histogram,
    }
}

fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn percentile_from_hist(hist: &[u32; 256], count: usize, fraction: f64) -> f64 {
    if count == 0 {
        return 0.0;
    }
    let target = ((count as f64) * fraction).ceil() as u32;
    let mut acc = 0u32;
    for (value, bucket) in hist.iter().enumerate() {
        acc = acc.saturating_add(*bucket);
        if acc >= target.max(1) {
            return value as f64;
        }
    }
    255.0
}

fn compute_stats(pixels: &[u8], width: u32, height: u32) -> Result<ImageStats, String> {
    let w = width as usize;
    let h = height as usize;
    let count = w
        .checked_mul(h)
        .ok_or_else(|| "dimensões de imagem inválidas".to_string())?;
    if count == 0 {
        return Err("imagem sem pixels".to_string());
    }
    let expected = count
        .checked_mul(4)
        .ok_or_else(|| "dimensões de imagem inválidas".to_string())?;
    if pixels.len() < expected {
        return Err("buffer RGBA inválido".to_string());
    }

    let mut luma = vec![0f32; count];
    let mut luma_hist = [0u32; 256];
    let mut sum_r = 0f64;
    let mut sum_g = 0f64;
    let mut sum_b = 0f64;
    let mut sum_luma = 0f64;
    let mut sum_luma_sq = 0f64;
    let mut sum_saturation = 0f64;
    let mut clipped = 0usize;
    let mut crushed = 0usize;

    for i in 0..count {
        let off = i * 4;
        let r = pixels[off] as f64;
        let g = pixels[off + 1] as f64;
        let b = pixels[off + 2] as f64;
        let y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        luma[i] = y as f32;
        let yi = y.round().clamp(0.0, 255.0) as usize;
        luma_hist[yi] += 1;
        sum_r += r;
        sum_g += g;
        sum_b += b;
        sum_luma += y;
        sum_luma_sq += y * y;
        if y >= HIGHLIGHT_LUMA {
            clipped += 1;
        }
        if y <= SHADOW_LUMA {
            crushed += 1;
        }
        let max = r.max(g).max(b);
        let min = r.min(g).min(b);
        if max > 0.0 {
            sum_saturation += (max - min) / max;
        }
    }

    let n = count as f64;
    let mean_luma = sum_luma / n;
    let mean_r = sum_r / n;
    let mean_g = sum_g / n;
    let mean_b = sum_b / n;
    let variance = (sum_luma_sq / n - mean_luma * mean_luma).max(0.0);
    let luma_std_dev = variance.sqrt();
    let contrast = (luma_std_dev / 127.5 * 100.0).clamp(0.0, 100.0);
    let saturation = (sum_saturation / n * 100.0).clamp(0.0, 100.0);
    let highlight_clipping_pct = (clipped as f64 / n * 100.0).clamp(0.0, 100.0);
    let shadow_crushing_pct = (crushed as f64 / n * 100.0).clamp(0.0, 100.0);

    let luma_p05 = percentile_from_hist(&luma_hist, count, 0.05);
    let luma_p95 = percentile_from_hist(&luma_hist, count, 0.95);

    let mut coarse_hist = [0u32; LUMA_HISTOGRAM_BINS];
    for (value, bucket) in luma_hist.iter().enumerate() {
        let bin = (value * LUMA_HISTOGRAM_BINS / 256).min(LUMA_HISTOGRAM_BINS - 1);
        coarse_hist[bin] += *bucket;
    }
    let peak = coarse_hist.iter().copied().max().unwrap_or(1).max(1);
    let luma_histogram = coarse_hist
        .iter()
        .map(|bucket| (bucket * 100) / peak)
        .collect();

    let (sharpness, noise) = if w >= 3 && h >= 3 {
        let mut lap_sum = 0f64;
        let mut lap_sq_sum = 0f64;
        let mut noise_abs_sum = 0f64;
        let mut interior = 0usize;
        for y in 1..h - 1 {
            let row = y * w;
            let prev = (y - 1) * w;
            let next = (y + 1) * w;
            for x in 1..w - 1 {
                let c = luma[row + x] as f64;
                let tl = luma[prev + x - 1] as f64;
                let t = luma[prev + x] as f64;
                let tr = luma[prev + x + 1] as f64;
                let l = luma[row + x - 1] as f64;
                let r = luma[row + x + 1] as f64;
                let bl = luma[next + x - 1] as f64;
                let b = luma[next + x] as f64;
                let br = luma[next + x + 1] as f64;
                let lap = 4.0 * c - t - b - l - r;
                lap_sum += lap;
                lap_sq_sum += lap * lap;
                let immerkaer =
                    tl - 2.0 * t + tr - 2.0 * l + 4.0 * c - 2.0 * r + bl - 2.0 * b + br;
                noise_abs_sum += immerkaer.abs();
                interior += 1;
            }
        }
        let inf = interior as f64;
        let lap_mean = lap_sum / inf;
        let lap_var = (lap_sq_sum / inf - lap_mean * lap_mean).max(0.0);
        let noise = (std::f64::consts::FRAC_PI_2).sqrt() * (noise_abs_sum / inf) / 6.0;
        (lap_var, noise.max(0.0))
    } else {
        (0.0, 0.0)
    };
    let sharpness_score = if sharpness > 0.0 {
        (sharpness / (sharpness + 260.0)).sqrt() * 100.0
    } else {
        0.0
    };

    let denom_rb = (mean_r + mean_b).max(1.0);
    let warmth = (mean_r - mean_b) / denom_rb;
    let green_magenta = (mean_g - (mean_r + mean_b) * 0.5) / mean_luma.max(1.0);
    let (color_cast, color_cast_strength) =
        if green_magenta > 0.09 && green_magenta.abs() >= warmth.abs() {
            ("green", (green_magenta * 100.0).min(100.0))
        } else if green_magenta < -0.09 && green_magenta.abs() >= warmth.abs() {
            ("magenta", (-green_magenta * 100.0).min(100.0))
        } else if warmth > 0.055 {
            ("warm", (warmth * 100.0).min(100.0))
        } else if warmth < -0.055 {
            ("cool", (-warmth * 100.0).min(100.0))
        } else {
            (
                "neutral",
                (warmth.abs().max(green_magenta.abs()) * 100.0).min(100.0),
            )
        };
    let estimated_temp_k =
        ((5500.0 * (1.0 - warmth * 1.4)).clamp(2000.0, 12000.0) / 50.0).round() as u32 * 50;

    Ok(ImageStats {
        width,
        height,
        mean_luma: round2(mean_luma),
        mean_r: round2(mean_r),
        mean_g: round2(mean_g),
        mean_b: round2(mean_b),
        luma_std_dev: round2(luma_std_dev),
        contrast: round2(contrast),
        luma_p05: round2(luma_p05),
        luma_p95: round2(luma_p95),
        highlight_clipping_pct: round2(highlight_clipping_pct),
        shadow_crushing_pct: round2(shadow_crushing_pct),
        saturation: round2(saturation),
        sharpness: round2(sharpness),
        sharpness_score: round2(sharpness_score),
        noise: round2(noise),
        color_cast: color_cast.to_string(),
        color_cast_strength: round2(color_cast_strength),
        estimated_temp_k,
        luma_histogram,
    })
}

fn compute_score(stats: &ImageStats, night: bool) -> u32 {
    let target_mean = if night { 80.0 } else { 122.0 };
    let mut penalty = 0.0f64;
    penalty += ((stats.highlight_clipping_pct - 1.0).max(0.0) * 2.2).min(25.0);
    penalty += ((stats.shadow_crushing_pct - 4.0).max(0.0) * 0.9).min(16.0);
    penalty += (((stats.mean_luma - target_mean).abs() - 22.0).max(0.0) * 0.28).min(20.0);
    penalty += ((26.0 - stats.contrast).max(0.0) * 0.55).min(14.0);
    penalty += ((stats.contrast - 88.0).max(0.0) * 0.4).min(6.0);
    penalty += ((42.0 - stats.sharpness_score).max(0.0) * 0.45).min(18.0);
    penalty += ((stats.saturation - 82.0).max(0.0) * 0.25).min(5.0);
    penalty += ((stats.noise - 10.0).max(0.0) * 0.45).min(8.0);
    (100.0 - penalty).clamp(0.0, 100.0).round() as u32
}

fn build_verdict(score: u32, stats: &ImageStats) -> String {
    if score >= 85 {
        return "Excelente captura — exposição e definição bem controladas.".to_string();
    }
    if stats.highlight_clipping_pct > 6.0 {
        return if score >= 55 {
            "Boa captura, mas reduza a exposição para conter as altas luzes.".to_string()
        } else {
            "Captura estourada — reduza a exposição e recupere as altas luzes.".to_string()
        };
    }
    if stats.mean_luma < 40.0 {
        return "Captura escura — aumente a exposição e abra as sombras.".to_string();
    }
    if stats.sharpness_score < 42.0 {
        return "Falta nitidez — revise o foco e a estabilização.".to_string();
    }
    if stats.contrast < 26.0 {
        return "Imagem plana — falta contraste para separar os tons.".to_string();
    }
    if stats.color_cast != "neutral" && stats.color_cast_strength > 12.0 {
        return "Balanço de cor deslocado — corrija a temperatura no revelado.".to_string();
    }
    if stats.mean_luma > 185.0 {
        return "Captura clara demais — reduza a exposição com moderação.".to_string();
    }
    if score >= 70 {
        "Boa captura — pequenos ajustes elevam o resultado.".to_string()
    } else if score >= 55 {
        "Captura aproveitável — corrija os pontos indicados no revelado.".to_string()
    } else if score >= 40 {
        "Captura frágil — exposição e definição pedem correção.".to_string()
    } else {
        "Captura comprometida — vale refazer com ajustes de exposição e foco.".to_string()
    }
}

fn format_shutter(sec: f64) -> String {
    if sec <= 0.0 {
        return "—".to_string();
    }
    if sec >= 1.0 {
        format!("{sec:.1} s")
    } else {
        format!("1/{} s", (1.0 / sec).round().max(1.0) as u64)
    }
}

fn round_step(value: f64, step: f64) -> f32 {
    ((value / step).round() * step) as f32
}

fn build_suggested_adjustments(
    stats: &ImageStats,
    ctx: &AnalysisContext,
) -> SuggestedAdjustments {
    let mut adj = SuggestedAdjustments::default();
    let night = ctx.style_category.eq_ignore_ascii_case("night");

    // Exposure: pull down clipped/bright frames, lift dark ones, nudge the rest.
    // Night scenes are exposed lower on purpose.
    let target_mean = if night { 55.0 } else { 118.0 };
    let mut ev = ((target_mean - stats.mean_luma) / 100.0).clamp(-1.2, 1.2);
    if stats.highlight_clipping_pct > 6.0 {
        ev = ev.min(-0.3 - ((stats.highlight_clipping_pct - 6.0) * 0.025).min(0.4));
    } else if stats.mean_luma > 185.0 {
        ev = ev.min(-0.4);
    }
    if stats.mean_luma < if night { 35.0 } else { 65.0 } {
        ev = ev.max(0.5 + (65.0 - stats.mean_luma) / 140.0);
    }
    if ev.abs() < 0.15 {
        ev = 0.0;
    }
    adj.exposure_ev = (((ev.clamp(-2.0, 2.0) * 10.0).round()) / 10.0) as f32;

    if stats.highlight_clipping_pct > 1.5 {
        let recovery = (10.0 + (stats.highlight_clipping_pct - 1.5) * 7.0).clamp(10.0, 70.0);
        adj.highlights = -round_step(recovery, 5.0);
    }
    if stats.shadow_crushing_pct > 3.5 {
        let lift = (8.0 + (stats.shadow_crushing_pct - 3.5) * 4.0).clamp(8.0, 45.0);
        adj.shadows = round_step(lift, 5.0);
    }
    if stats.contrast < 26.0 {
        let add = ((26.0 - stats.contrast) * 1.2).clamp(8.0, 30.0);
        adj.contrast = round_step(add, 5.0);
    } else if stats.contrast > 85.0 {
        let sub = ((stats.contrast - 85.0) * 0.9).clamp(5.0, 20.0);
        adj.contrast = -round_step(sub, 5.0);
    }

    let strength = stats.color_cast_strength;
    match stats.color_cast.as_str() {
        "warm" if strength > 8.0 => {
            adj.temp_shift = -round_step((6.0 + strength * 0.9).clamp(6.0, 28.0), 5.0);
        }
        "cool" if strength > 8.0 => {
            adj.temp_shift = round_step((6.0 + strength * 0.9).clamp(6.0, 28.0), 5.0);
        }
        "green" if strength > 8.0 => {
            adj.tint_shift = round_step((6.0 + strength * 0.8).clamp(6.0, 24.0), 5.0);
        }
        "magenta" if strength > 8.0 => {
            adj.tint_shift = -round_step((6.0 + strength * 0.8).clamp(6.0, 24.0), 5.0);
        }
        _ => {}
    }

    if !ctx.monochrome_look {
        if stats.saturation < 14.0 {
            let add = ((14.0 - stats.saturation) * 1.2).clamp(5.0, 18.0);
            adj.saturation = round_step(add, 5.0);
        } else if stats.saturation > 82.0 {
            let sub = ((stats.saturation - 82.0) * 1.0).clamp(5.0, 18.0);
            adj.saturation = -round_step(sub, 5.0);
        }
    }

    if stats.sharpness_score < 42.0 {
        let add = (12.0 + (42.0 - stats.sharpness_score) * 0.4).clamp(12.0, 25.0);
        adj.clarity = round_step(add, 5.0);
    } else if stats.sharpness_score < 58.0 || stats.contrast < 26.0 {
        adj.clarity = 10.0;
    }

    if (stats.noise > 9.0 && ctx.iso >= 800) || (ctx.iso >= 3200 && stats.noise > 6.0) {
        adj.grain_amount = 15.0;
    }

    let recipe_lower = ctx
        .recipe_id
        .as_deref()
        .unwrap_or("")
        .to_ascii_lowercase();
    let recipe_name_lower = ctx
        .recipe_name
        .as_deref()
        .unwrap_or("")
        .to_ascii_lowercase();
    let is_cinestill = recipe_lower.contains("cinestill")
        || recipe_name_lower.contains("cinestill")
        || recipe_lower.contains("800t")
        || recipe_name_lower.contains("800t");
    if is_cinestill && ctx.style_category.eq_ignore_ascii_case("night") {
        adj.halation = 20.0;
    }

    if stats.contrast < 30.0 && stats.mean_luma > 140.0 {
        adj.vignette = -10.0;
    }

    adj
}

fn build_report(stats: ImageStats, ctx: &AnalysisContext, elapsed: Duration) -> AnalysisReport {
    let night = ctx.style_category.eq_ignore_ascii_case("night");
    let score = compute_score(&stats, night);
    let verdict = build_verdict(score, &stats);
    let suggested_adjustments = build_suggested_adjustments(&stats, ctx);

    let pct = stats.highlight_clipping_pct;
    let shadow_pct = stats.shadow_crushing_pct;
    let mean = stats.mean_luma;
    let contrast = stats.contrast;
    let saturation = stats.saturation;
    let sharpness = stats.sharpness;
    let sharpness_score = stats.sharpness_score;
    let noise = stats.noise;
    let cast = stats.color_cast.as_str();
    let cast_strength = stats.color_cast_strength;

    let highlight_heavy = pct > 6.0;
    let highlight_mild = pct > 1.5;
    let shadows_heavy = shadow_pct > 8.0;
    let shadows_mild = shadow_pct > 3.5;
    let dark = mean < if night { 35.0 } else { 65.0 };
    let dim = mean < if night { 45.0 } else { 85.0 };
    let bright = mean > 185.0;
    let flat = contrast < 26.0;
    let harsh_contrast = contrast > 85.0;
    let low_sharp = sharpness_score < 42.0;
    let soft = sharpness_score < 58.0;
    let dull = saturation < 14.0;
    let oversat = saturation > 82.0;
    let noisy = noise > 9.0;
    let cast_strong = cast != "neutral" && cast_strength > 8.0;
    let safe_shutter = 1.0 / ctx.equiv35mm.max(1) as f64;
    let slow_shutter = ctx.shutter_speed_sec > safe_shutter * 1.05;

    let mut strengths = Vec::new();
    if mean >= 90.0 && mean <= 150.0 {
        strengths.push(format!(
            "Exposição equilibrada, com luma média {mean:.0}/255."
        ));
    }
    if pct <= 1.5 {
        strengths.push(format!(
            "Altas luzes preservadas: apenas {pct:.1}% de clipping."
        ));
    }
    if shadow_pct <= 3.0 {
        strengths.push(format!(
            "Sombras abertas com apenas {shadow_pct:.1}% de pretos esmagados."
        ));
    }
    if sharpness_score >= 65.0 {
        strengths.push(format!(
            "Boa nitidez: Laplaciano {sharpness:.0} (índice {sharpness_score:.0}/100)."
        ));
    }
    if contrast >= 35.0 && contrast <= 78.0 {
        strengths.push(format!("Contraste bem dosado ({contrast:.0}/100)."));
    }
    if !ctx.monochrome_look && (22.0..=72.0).contains(&saturation) {
        strengths.push(format!("Saturação natural ({saturation:.0}/100)."));
    }
    if cast == "neutral" && cast_strength <= 6.0 {
        strengths.push(format!(
            "Balanço de cor neutro (desvio {cast_strength:.0}%)."
        ));
    }
    if ctx.iso >= 400 && noise < 6.0 {
        strengths.push(format!(
            "Ruído controlado em ISO {} (sigma {noise:.1}).",
            ctx.iso
        ));
    }
    if ctx.shutter_speed_sec > 0.0 && ctx.shutter_speed_sec <= 1.0 / 250.0 && ctx.iso <= 400 {
        strengths.push(format!(
            "Obturação rápida ({}) com ISO {} congela movimento.",
            format_shutter(ctx.shutter_speed_sec),
            ctx.iso
        ));
    }
    if ctx.ois_active && ctx.shutter_speed_sec > 0.0 && ctx.shutter_speed_sec < 1.0 / 60.0 {
        strengths.push(format!(
            "OIS ativo em {} ajuda a conter tremida.",
            format_shutter(ctx.shutter_speed_sec)
        ));
    }
    if ctx.has_raw {
        strengths.push("DNG disponível: há latitude extra para recuperar luz e sombra.".to_string());
    }
    if ctx.has_secondary {
        strengths.push("Captura Dual-Cam preservou uma segunda lente em paralelo.".to_string());
    }
    if let Some(name) = ctx.recipe_name.as_deref() {
        if !name.trim().is_empty() {
            strengths.push(format!("Receita registrada: {name}."));
        }
    }
    if strengths.is_empty() {
        strengths.push(format!(
            "Captura válida em {}×{} px com leitura estável (luma média {mean:.0}/255).",
            ctx.width, ctx.height
        ));
    }
    strengths.truncate(5);

    let mut improvements = Vec::new();
    if highlight_heavy {
        improvements.push(format!(
            "Reduza a exposição em 0,3 a 0,7 EV ou baixe Altas Luzes para -35/-55: {pct:.1}% da imagem está estourada."
        ));
    } else if highlight_mild {
        improvements.push(format!(
            "Recupere as altas luzes (Altas Luzes -15 a -30): {pct:.1}% dos pixels estão no limite do branco."
        ));
    }
    if shadows_heavy {
        improvements.push(format!(
            "Abra as sombras (+20 a +35) ou reduza o contraste: {shadow_pct:.1}% da imagem está esmagada nos pretos."
        ));
    } else if shadows_mild {
        improvements.push(format!(
            "Levante levemente as sombras (+10 a +15): {shadow_pct:.1}% dos pixels estão em preto profundo."
        ));
    }
    if dark {
        improvements.push(format!(
            "Aumente a exposição em +0,5 a +1,0 EV: a luma média está em {mean:.0}/255."
        ));
    } else if dim {
        improvements.push(format!(
            "Abra a exposição em +0,2 a +0,4 EV: a cena está um pouco escura (luma média {mean:.0}/255)."
        ));
    } else if bright && !highlight_heavy {
        improvements.push(format!(
            "Reduza a exposição em -0,4 a -0,8 EV: a luma média está em {mean:.0}/255."
        ));
    }
    if flat {
        improvements.push(format!(
            "Aumente o contraste (+15 a +25) e teste Claridade +10: a imagem está plana (contraste {contrast:.0}/100)."
        ));
    } else if harsh_contrast {
        improvements.push(format!(
            "Suavize o contraste (-10 a -20) para não perder detalhe nas transições (contraste {contrast:.0}/100)."
        ));
    }
    if !ctx.monochrome_look && dull {
        improvements.push(format!(
            "Eleve a saturação (+8 a +15) ou Vibrance (+15): as cores estão discretas ({saturation:.0}/100)."
        ));
    } else if !ctx.monochrome_look && oversat {
        improvements.push(format!(
            "Reduza a saturação (-8 a -15): as cores estão no limite do natural ({saturation:.0}/100)."
        ));
    }
    if low_sharp {
        improvements.push(format!(
            "Reforce o foco: a nitidez está baixa (Laplaciano {sharpness:.0}) — refaça com foco travado, use 1/2× mais rápido ou apoie em superfície estável."
        ));
    } else if soft {
        improvements.push(format!(
            "Aplique Claridade (+10 a +15) para dar mais microcontraste: o Laplaciano está em {sharpness:.0}."
        ));
    }
    if slow_shutter && ctx.shutter_speed_sec > 0.0 {
        improvements.push(format!(
            "Com {}mm, {} arrisca tremor de mão: tente 1/{} s ou mais rápido.",
            ctx.equiv35mm,
            format_shutter(ctx.shutter_speed_sec),
            ctx.equiv35mm.max(1)
        ));
    }
    if cast_strong {
        match cast {
            "warm" => improvements.push(format!(
                "Corrija a dominante quente (força {cast_strength:.0}%) com tempShift entre -8 e -15 no revelado."
            )),
            "cool" => improvements.push(format!(
                "Aqueça a imagem com tempShift entre +8 e +15: a dominante fria está em {cast_strength:.0}%."
            )),
            "green" => improvements.push(format!(
                "Corrija a dominante esverdeada (força {cast_strength:.0}%) com tintShift positivo (+8 a +15)."
            )),
            "magenta" => improvements.push(format!(
                "Corrija a dominante magenta (força {cast_strength:.0}%) com tintShift negativo (-8 a -15)."
            )),
            _ => {}
        }
    }
    if noisy {
        if ctx.iso >= 800 {
            improvements.push(format!(
                "ISO {} gerou ruído perceptível (sigma {noise:.1}): reduza o ISO se possível e declare grão fino (Grão 10 a 20) no revelado.",
                ctx.iso
            ));
        } else {
            improvements.push(format!(
                "Há ruído fino (sigma {noise:.1}): aplique leve redução ou grão discreto no revelado."
            ));
        }
    }
    if highlight_heavy && ctx.ev_compensation >= 0.7 {
        improvements.push(format!(
            "A compensação de +{:.1} EV registrada contribuiu para o estouro; use -0,3 a -0,7 EV em cenas assim.",
            ctx.ev_compensation
        ));
    } else if dark && ctx.ev_compensation <= -0.7 {
        improvements.push(format!(
            "A compensação de {:.1} EV subexpos a cena; volte para 0 EV ou +0,3 EV.",
            ctx.ev_compensation
        ));
    }
    if improvements.is_empty() {
        improvements.push(
            "A base está sólida: experimente Claridade +5 a +10 e compare com a receita original para dar mais presença."
                .to_string(),
        );
    }
    improvements.truncate(6);

    let mut quick_tips = Vec::new();
    if ctx.has_raw && highlight_mild {
        quick_tips.push(
            "Há DNG disponível: recupere até ~1 stop de altas luzes no Motor RAW antes de exportar em JPEG."
                .to_string(),
        );
    } else if !ctx.has_raw && pct > 3.0 {
        quick_tips.push(
            "Arquivo só em JPEG: recupere altas luzes com moderação — o detalhe estourado não existe no arquivo."
                .to_string(),
        );
    }
    if slow_shutter && ctx.shutter_speed_sec > 0.0 {
        quick_tips.push(format!(
            "Para {}mm, mantenha a obturação em 1/{} s ou mais rápida (atual {}).",
            ctx.equiv35mm,
            ctx.equiv35mm.max(1),
            format_shutter(ctx.shutter_speed_sec)
        ));
    }
    if ctx.iso >= 1600 {
        quick_tips.push(format!(
            "Em ISO {}, subexponha levemente (-0,3 EV) e abra sombras no RAW para preservar cor e conter ruído.",
            ctx.iso
        ));
    }
    if cast_strong && (cast == "warm" || cast == "cool") {
        let wb = ctx.white_balance_kelvin.max(1000) as f64;
        let target = if cast == "warm" {
            wb * 0.88
        } else {
            wb * 1.14
        };
        let target = ((target.clamp(2500.0, 10000.0) / 50.0).round() * 50.0) as u32;
        quick_tips.push(format!(
            "Se possível, trave o WB em ~{target} K (registrado: {} K) para neutralizar a dominante.",
            ctx.white_balance_kelvin
        ));
    }
    if ctx.style_category.eq_ignore_ascii_case("night") && highlight_heavy {
        quick_tips.push(
            "Em cena noturna, faça medição pontual nos letreiros para não estourar o neon."
                .to_string(),
        );
    }
    if let Some(name) = ctx.recipe_name.as_deref() {
        if !name.trim().is_empty() {
            quick_tips.push(format!(
                "Receita {name} já registrada: revele em prévia de 640 px para iterar rápido antes do arquivo final."
            ));
        }
    }
    if quick_tips.len() < 2 {
        quick_tips.push(
            "Compare a prévia do Motor RAW Rust com a foto original antes de exportar o JPEG."
                .to_string(),
        );
    }
    if quick_tips.len() < 2 {
        quick_tips.push(
            "Exporte o .XMP para reabrir os ajustes em Lightroom ou Darktable.".to_string(),
        );
    }
    quick_tips.truncate(4);

    AnalysisReport {
        capture_id: ctx.capture_id.clone(),
        score,
        verdict,
        strengths,
        improvements,
        quick_tips,
        suggested_adjustments,
        image_stats: stats,
        elapsed_ms: round2(elapsed.as_secs_f64() * 1000.0),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::raw_engine::encode_rgba_to_png;

    fn test_context() -> AnalysisContext {
        AnalysisContext {
            capture_id: "unit_test_capture".to_string(),
            iso: 100,
            shutter_speed_sec: 1.0 / 250.0,
            aperture: 1.8,
            equiv35mm: 24,
            white_balance_kelvin: 5500,
            ev_compensation: 0.0,
            has_raw: true,
            format: "raw+jpeg".to_string(),
            style_category: "street".to_string(),
            lens_id: "wide_24mm".to_string(),
            recipe_id: None,
            recipe_name: None,
            ois_active: true,
            focus_mode: Some("AF-S".to_string()),
            has_secondary: false,
            monochrome_look: false,
            width: 4000,
            height: 2667,
        }
    }

    fn solid_image(width: u32, height: u32, r: u8, g: u8, b: u8) -> Vec<u8> {
        let mut pixels = Vec::with_capacity((width * height * 4) as usize);
        for _ in 0..width * height {
            pixels.extend_from_slice(&[r, g, b, 255]);
        }
        pixels
    }

    fn checker_image(width: u32, height: u32) -> Vec<u8> {
        let mut pixels = Vec::with_capacity((width * height * 4) as usize);
        for y in 0..height {
            for x in 0..width {
                let high = (x / 8 + y / 8) % 2 == 0;
                let v = if high { 220 } else { 35 };
                pixels.extend_from_slice(&[v, v, v, 255]);
            }
        }
        pixels
    }

    #[test]
    fn neutral_gray_stats_are_coherent() {
        let pixels = solid_image(64, 64, 128, 128, 128);
        let report = analyze_rgba(&pixels, 64, 64, &test_context()).expect("analyze");
        let stats = &report.image_stats;
        assert!((stats.mean_luma - 128.0).abs() <= 0.5);
        assert_eq!(stats.highlight_clipping_pct, 0.0);
        assert_eq!(stats.shadow_crushing_pct, 0.0);
        assert_eq!(stats.contrast, 0.0);
        assert_eq!(stats.saturation, 0.0);
        assert_eq!(stats.color_cast, "neutral");
        assert_eq!(stats.sharpness, 0.0);
        assert!(report.score <= 100);
        assert!(!report.verdict.is_empty());
        assert!(!report.strengths.is_empty());
        assert!(!report.improvements.is_empty());
        assert!(!report.quick_tips.is_empty());
    }

    #[test]
    fn overexposed_image_recommends_pulling_exposure_and_highlights() {
        let pixels = solid_image(96, 96, 252, 250, 246);
        let report = analyze_rgba(&pixels, 96, 96, &test_context()).expect("analyze");
        assert!(report.image_stats.highlight_clipping_pct > 90.0);
        assert!(report.image_stats.mean_luma > 200.0);
        assert!(report.score < 70, "score should be penalized: {}", report.score);
        assert!(
            report
                .improvements
                .iter()
                .any(|line| line.contains("estourada") || line.contains("Altas Luzes")),
            "expected highlight advice, got {:?}",
            report.improvements
        );
        assert!(report.suggested_adjustments.exposure_ev < 0.0);
        assert!(report.suggested_adjustments.highlights < 0.0);
        assert!(
            report.verdict.contains("altas luzes") || report.verdict.contains("estourada"),
            "verdict should reflect clipping: {}",
            report.verdict
        );
    }

    #[test]
    fn underexposed_low_contrast_image_recommends_opening_shadows_and_contrast() {
        let mut pixels = Vec::new();
        for y in 0..96u32 {
            for x in 0..96u32 {
                // Low-contrast, deeply underexposed blocks in 2..10.
                let v = 2 + ((x / 6 + y / 6) % 5) as u8 * 2;
                pixels.extend_from_slice(&[v, v, v, 255]);
            }
        }
        let report = analyze_rgba(&pixels, 96, 96, &test_context()).expect("analyze");
        let stats = &report.image_stats;
        assert!(stats.mean_luma < 30.0);
        assert!(stats.shadow_crushing_pct > 40.0);
        assert!(stats.contrast < 26.0);
        assert!(report.score < 70, "score should be penalized: {}", report.score);
        assert!(
            report.improvements.iter().any(|line| line.contains("sombras")),
            "expected shadow advice, got {:?}",
            report.improvements
        );
        assert!(
            report
                .improvements
                .iter()
                .any(|line| line.contains("contraste") || line.contains("exposição")),
            "expected exposure/contrast advice, got {:?}",
            report.improvements
        );
        assert!(report.suggested_adjustments.exposure_ev > 0.0);
        assert!(report.suggested_adjustments.shadows > 0.0);
        assert!(report.suggested_adjustments.contrast > 0.0);
        assert!(report.suggested_adjustments.highlights == 0.0);
        assert!(
            report.verdict.contains("escura") || report.verdict.contains("plana"),
            "verdict should reflect darkness/flatness: {}",
            report.verdict
        );
    }

    #[test]
    fn warm_and_cool_casts_shift_temperature_opposite_ways() {
        let warm = analyze_rgba(
            &solid_image(64, 64, 196, 152, 104),
            64,
            64,
            &test_context(),
        )
        .expect("analyze warm");
        let cool = analyze_rgba(
            &solid_image(64, 64, 104, 150, 196),
            64,
            64,
            &test_context(),
        )
        .expect("analyze cool");
        assert_eq!(warm.image_stats.color_cast, "warm");
        assert_eq!(cool.image_stats.color_cast, "cool");
        assert!(warm.suggested_adjustments.temp_shift < 0.0);
        assert!(cool.suggested_adjustments.temp_shift > 0.0);
        assert!(warm
            .improvements
            .iter()
            .any(|line| line.contains("quente")));
        assert!(cool
            .improvements
            .iter()
            .any(|line| line.contains("fria")));
    }

    #[test]
    fn sharp_checkerboard_scores_higher_laplacian_than_blurred_surface() {
        let sharp = analyze_rgba(&checker_image(64, 64), 64, 64, &test_context()).expect("sharp");
        let blurred = analyze_rgba(&solid_image(64, 64, 120, 120, 120), 64, 64, &test_context())
            .expect("blurred");
        assert!(sharp.image_stats.sharpness > 100.0);
        assert!(sharp.image_stats.sharpness > blurred.image_stats.sharpness);
        assert!(sharp.image_stats.sharpness_score > blurred.image_stats.sharpness_score);
        assert!(
            blurred
                .improvements
                .iter()
                .any(|line| line.contains("nitidez") || line.contains("foco")),
            "expected focus advice, got {:?}",
            blurred.improvements
        );
    }

    #[test]
    fn monochrome_look_skips_saturation_advice() {
        let mut ctx = test_context();
        ctx.monochrome_look = true;
        ctx.recipe_id = Some("ricoh_hi_bw".to_string());
        let pixels = checker_image(64, 64);
        let report = analyze_rgba(&pixels, 64, 64, &ctx).expect("analyze");
        assert_eq!(report.suggested_adjustments.saturation, 0.0);
        assert!(
            !report
                .improvements
                .iter()
                .any(|line| line.to_ascii_lowercase().contains("saturação")),
            "monochrome captures must not get saturation advice: {:?}",
            report.improvements
        );
    }

    #[test]
    fn analyze_image_bytes_decodes_png_and_rejects_invalid_payloads() {
        let pixels = solid_image(48, 48, 255, 255, 250);
        let png = encode_rgba_to_png(&pixels, 48, 48).expect("encode png");
        let report = analyze_image_bytes(&png, &test_context()).expect("analyze png");
        assert!(report.image_stats.highlight_clipping_pct > 50.0);
        assert!(report.elapsed_ms >= 0.0);
        assert!(analyze_image_bytes(b"not an image", &test_context()).is_err());
        assert!(analyze_image_bytes(&[], &test_context()).is_err());
    }

    #[test]
    fn demo_scene_assets_yield_plausible_reports() {
        let scenes: [(&str, &[u8]); 6] = [
            (
                "paulista-neon.jpg",
                include_bytes!("../../web/assets/scenes/paulista-neon.jpg"),
            ),
            (
                "minhocao-sunset.jpg",
                include_bytes!("../../web/assets/scenes/minhocao-sunset.jpg"),
            ),
            (
                "centro-shadows.jpg",
                include_bytes!("../../web/assets/scenes/centro-shadows.jpg"),
            ),
            (
                "liberdade-blue.jpg",
                include_bytes!("../../web/assets/scenes/liberdade-blue.jpg"),
            ),
            (
                "serra-trilha.jpg",
                include_bytes!("../../web/assets/scenes/serra-trilha.jpg"),
            ),
            (
                "praia-entardecer.jpg",
                include_bytes!("../../web/assets/scenes/praia-entardecer.jpg"),
            ),
        ];
        for (name, bytes) in scenes {
            let report = analyze_image_bytes(bytes, &test_context()).expect(name);
            let stats = &report.image_stats;
            assert!(stats.mean_luma >= 0.0 && stats.mean_luma <= 255.0, "{name}");
            assert!(stats.sharpness > 0.0, "{name}");
            assert!(!report.strengths.is_empty(), "{name}");
            assert!(!report.improvements.is_empty(), "{name}");
            assert!(!report.quick_tips.is_empty(), "{name}");
        }
    }

    #[test]
    fn synthetic_scene_analysis_returns_bounded_report() {
        let report = analyze_synthetic_scene(
            "demo_paulista_neon",
            &["#14112B".into(), "#FF2E88".into(), "#22D3EE".into()],
            &test_context(),
        );
        assert!(report.score <= 100);
        assert!(report.image_stats.mean_luma >= 0.0 && report.image_stats.mean_luma <= 255.0);
        assert!(!report.improvements.is_empty());
    }
}
