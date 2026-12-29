//! Native Rust Heavy Image / RAW / Film-Recipe Processing Pipeline & DNG Header Inspector.
//!
//! Zero-GC, high-precision `f32` per-pixel color science + spatial 2D kernels:
//! exposure EV, Kelvin/Tint WB matrix, highlights/shadows/whites/blacks, filmic S-curve,
//! fade blacks, optical B&W glass filter channel mixer, vibrance + saturation + Fujifilm
//! Color Chrome Effect, split toning, 2D local clarity, highlight halation (CineStill 800T),
//! optical bloom diffusion, deterministic organic film grain, radial vignette, chromatic
//! aberration, and 64-bin Luma/R/G/B histogram analysis.

use std::io::Cursor;
use std::time::Instant;

use image::codecs::png::{CompressionType, FilterType as PngFilterType, PngEncoder};
use image::imageops::FilterType;
use image::{ColorType, ImageEncoder, ImageReader, Limits};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const MAX_DECODE_DIMENSION: u32 = 12_000;
pub const MAX_DECODE_ALLOC_BYTES: u64 = 128 * 1024 * 1024; // 128 MiB

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RawAdjustments {
    #[serde(alias = "exposure_ev")]
    pub exposure_ev: f32,
    pub contrast: f32,
    pub highlights: f32,
    pub shadows: f32,
    pub whites: f32,
    pub blacks: f32,
    #[serde(alias = "filmic_curve")]
    pub filmic_curve: f32,
    #[serde(alias = "temp_shift")]
    pub temp_shift: f32,
    #[serde(alias = "tint_shift")]
    pub tint_shift: f32,
    pub vibrance: f32,
    pub saturation: f32,
    #[serde(alias = "color_chrome")]
    pub color_chrome: f32,
    pub monochrome: bool,
    #[serde(alias = "bw_filter")]
    pub bw_filter: String,
    #[serde(alias = "split_shadow_hue")]
    pub split_shadow_hue: f32,
    #[serde(alias = "split_shadow_strength")]
    pub split_shadow_strength: f32,
    #[serde(alias = "split_highlight_hue")]
    pub split_highlight_hue: f32,
    #[serde(alias = "split_highlight_strength")]
    pub split_highlight_strength: f32,
    pub clarity: f32,
    #[serde(alias = "grain_amount")]
    pub grain_amount: f32,
    #[serde(alias = "grain_size")]
    pub grain_size: f32,
    #[serde(alias = "grain_roughness")]
    pub grain_roughness: f32,
    pub halation: f32,
    pub bloom: f32,
    pub vignette: f32,
    #[serde(alias = "fade_blacks")]
    pub fade_blacks: f32,
    #[serde(alias = "chromatic_aberration")]
    pub chromatic_aberration: f32,
}

impl Default for RawAdjustments {
    fn default() -> Self {
        Self {
            exposure_ev: 0.0,
            contrast: 0.0,
            highlights: 0.0,
            shadows: 0.0,
            whites: 0.0,
            blacks: 0.0,
            filmic_curve: 0.0,
            temp_shift: 0.0,
            tint_shift: 0.0,
            vibrance: 0.0,
            saturation: 0.0,
            color_chrome: 0.0,
            monochrome: false,
            bw_filter: "none".to_string(),
            split_shadow_hue: 220.0,
            split_shadow_strength: 0.0,
            split_highlight_hue: 42.0,
            split_highlight_strength: 0.0,
            clarity: 0.0,
            grain_amount: 0.0,
            grain_size: 1.0,
            grain_roughness: 0.5,
            halation: 0.0,
            bloom: 0.0,
            vignette: 0.0,
            fade_blacks: 0.0,
            chromatic_aberration: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilmRecipe {
    pub id: String,
    pub name: String,
    pub short_code: String,
    pub inspired_by: String,
    pub category: String,
    pub description: String,
    pub best_for: String,
    pub is_built_in: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slot: Option<u8>,
    pub swatches: Vec<String>,
    pub adjustments: RawAdjustments,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessStats {
    pub width: u32,
    pub height: u32,
    pub pixel_count: usize,
    pub processing_ms: f64,
    pub luma_histogram: Vec<u32>,
    pub red_histogram: Vec<u32>,
    pub green_histogram: Vec<u32>,
    pub blue_histogram: Vec<u32>,
    pub clipped_highlights_pct: f32,
    pub crushed_shadows_pct: f32,
    pub mean_luma: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DngMetadata {
    pub valid: bool,
    pub endianness: String,
    pub ifd_offset: u32,
    pub ifd_count: u16,
    pub has_dng_version: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dng_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub byte_size: usize,
    pub sha256: String,
}

/// Returns the original Darkroom presets and the shared collection of new film looks.
pub fn builtin_recipes() -> Vec<FilmRecipe> {
    let mut recipes = vec![
        FilmRecipe {
            id: "ricoh_positive_film".into(),
            name: "Ricoh GR Positive Film".into(),
            short_code: "POS".into(),
            inspired_by: "Ricoh GR III · Positive Film".into(),
            category: "street".into(),
            description: "Contraste incisivo, pretos firmes, azuis profundos e microcontraste de rua.".into(),
            best_for: "Rua em São Paulo sob sol ou nublado".into(),
            is_built_in: true,
            slot: Some(1),
            swatches: vec!["#0D1117".into(), "#1D4E89".into(), "#D97706".into(), "#E5484D".into()],
            adjustments: RawAdjustments {
                exposure_ev: -0.1,
                contrast: 0.24,
                highlights: -0.18,
                shadows: -0.12,
                blacks: -0.10,
                filmic_curve: 0.42,
                temp_shift: 0.06,
                vibrance: 0.22,
                saturation: 0.14,
                color_chrome: 0.45,
                clarity: 0.28,
                grain_amount: 0.12,
                grain_size: 1.0,
                vignette: -0.22,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "ricoh_hi_bw".into(),
            name: "Ricoh GR Hi-Contrast B&W".into(),
            short_code: "HiBW".into(),
            inspired_by: "Ricoh GR · Daido Moriyama High-Contrast B&W".into(),
            category: "bw".into(),
            description: "Preto e branco gráfico brutalista com filtro laranja, grão marcado e contraste extremo.".into(),
            best_for: "Arquitetura brutalista, Copan, sombras duras".into(),
            is_built_in: true,
            slot: Some(2),
            swatches: vec!["#050507".into(), "#27272A".into(), "#A1A1AA".into(), "#FAFAFA".into()],
            adjustments: RawAdjustments {
                contrast: 0.62,
                highlights: 0.14,
                shadows: -0.34,
                blacks: -0.26,
                whites: 0.18,
                filmic_curve: 0.35,
                monochrome: true,
                bw_filter: "orange".into(),
                clarity: 0.45,
                grain_amount: 0.38,
                grain_size: 1.4,
                grain_roughness: 0.72,
                vignette: -0.32,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "leica_monochrom".into(),
            name: "Leica M11 Monochrom".into(),
            short_code: "MONO".into(),
            inspired_by: "Leica M11 Monochrom · Sensor P&B Dedicado".into(),
            category: "bw".into(),
            description: "Degradê tonal sedoso de 14 stops com microcontraste limpo e filtro amarelo sutil.".into(),
            best_for: "Retratos documentais, luz lateral, rua minimalista".into(),
            is_built_in: true,
            slot: Some(3),
            swatches: vec!["#0B0C0E".into(), "#3F434A".into(), "#9CA3AF".into(), "#F4F5F7".into()],
            adjustments: RawAdjustments {
                contrast: 0.28,
                highlights: -0.22,
                shadows: 0.12,
                filmic_curve: 0.58,
                monochrome: true,
                bw_filter: "yellow".into(),
                clarity: 0.22,
                grain_amount: 0.10,
                grain_size: 0.85,
                grain_roughness: 0.35,
                vignette: -0.15,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "cinestill_800t".into(),
            name: "CineStill 800T Neon".into(),
            short_code: "800T".into(),
            inspired_by: "CineStill 800T (Kodak Vision3 500T remjet-removed)".into(),
            category: "night".into(),
            description: "Tungstênio frio nas sombras, ciano cinematográfico e halation avermelhada ao redor de luzes.".into(),
            best_for: "Chuva neon na Paulista, Liberdade à noite, letreiros".into(),
            is_built_in: true,
            slot: Some(4),
            swatches: vec!["#0A1628".into(), "#0EA5E9".into(), "#E5484D".into(), "#F5A623".into()],
            adjustments: RawAdjustments {
                exposure_ev: 0.05,
                contrast: 0.18,
                highlights: -0.24,
                shadows: 0.16,
                filmic_curve: 0.50,
                temp_shift: -0.24,
                tint_shift: 0.08,
                vibrance: 0.24,
                saturation: 0.10,
                split_shadow_hue: 202.0,
                split_shadow_strength: 0.28,
                split_highlight_hue: 28.0,
                split_highlight_strength: 0.18,
                halation: 0.72,
                bloom: 0.32,
                grain_amount: 0.24,
                grain_size: 1.15,
                fade_blacks: 0.04,
                vignette: -0.24,
                chromatic_aberration: 0.18,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "fuji_classic_chrome".into(),
            name: "Fuji Classic Chrome".into(),
            short_code: "CC".into(),
            inspired_by: "Fujifilm X100VI · Classic Chrome".into(),
            category: "documentary".into(),
            description: "Cores dessaturadas de fotojornalismo, sombras profundas e tons de céu contidos.".into(),
            best_for: "Fotojornalismo urbano, arquitetura, viagens".into(),
            is_built_in: true,
            slot: Some(5),
            swatches: vec!["#171C22".into(), "#4A6274".into(), "#B88A5A".into(), "#D8CFC2".into()],
            adjustments: RawAdjustments {
                contrast: 0.20,
                highlights: -0.26,
                shadows: -0.10,
                filmic_curve: 0.52,
                temp_shift: 0.05,
                vibrance: -0.12,
                saturation: -0.22,
                color_chrome: 0.38,
                split_shadow_hue: 195.0,
                split_shadow_strength: 0.12,
                split_highlight_hue: 44.0,
                split_highlight_strength: 0.10,
                clarity: 0.14,
                grain_amount: 0.14,
                fade_blacks: 0.03,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "fuji_classic_neg".into(),
            name: "Fuji Classic Neg.".into(),
            short_code: "CN".into(),
            inspired_by: "Fujifilm Superia · Classic Negative".into(),
            category: "street".into(),
            description: "Contraste nostálgico com sombras esverdeadas/frias e altas luzes quentes vintage.".into(),
            best_for: "Cotidiano de rua, fim de tarde urbano, retratos espontâneos".into(),
            is_built_in: true,
            slot: Some(6),
            swatches: vec!["#102320".into(), "#2D6A5E".into(), "#C85A32".into(), "#F2DFC4".into()],
            adjustments: RawAdjustments {
                contrast: 0.28,
                highlights: -0.16,
                shadows: -0.14,
                filmic_curve: 0.48,
                temp_shift: 0.10,
                tint_shift: -0.06,
                vibrance: 0.12,
                saturation: -0.06,
                color_chrome: 0.40,
                split_shadow_hue: 168.0,
                split_shadow_strength: 0.20,
                split_highlight_hue: 34.0,
                split_highlight_strength: 0.16,
                grain_amount: 0.18,
                fade_blacks: 0.05,
                vignette: -0.18,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "kodak_portra_400".into(),
            name: "Kodak Portra 400".into(),
            short_code: "P400".into(),
            inspired_by: "Kodak Professional Portra 400".into(),
            category: "portrait".into(),
            description: "Altas luzes cremosas, tons de pele naturais, pastel dourado e grão fino orgânico.".into(),
            best_for: "Golden hour no Minhocão, praia, retratos, viagens".into(),
            is_built_in: true,
            slot: Some(7),
            swatches: vec!["#2B211E".into(), "#C68663".into(), "#E9B872".into(), "#F8EFE2".into()],
            adjustments: RawAdjustments {
                exposure_ev: 0.18,
                contrast: -0.06,
                highlights: -0.30,
                shadows: 0.24,
                filmic_curve: 0.62,
                temp_shift: 0.16,
                tint_shift: 0.05,
                vibrance: 0.10,
                saturation: -0.05,
                split_shadow_hue: 208.0,
                split_shadow_strength: 0.08,
                split_highlight_hue: 46.0,
                split_highlight_strength: 0.16,
                grain_amount: 0.16,
                grain_size: 1.0,
                bloom: 0.14,
                fade_blacks: 0.05,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "kodak_trix_400".into(),
            name: "Kodak Tri-X 400".into(),
            short_code: "TX".into(),
            inspired_by: "Kodak Tri-X 400 · Fotojornalismo Clássico".into(),
            category: "bw".into(),
            description: "P&B clássico com filtro vermelho para céus dramáticos, médios densos e grão autêntico.".into(),
            best_for: "Rua atemporal, céu dramático, fotojornalismo".into(),
            is_built_in: true,
            slot: Some(8),
            swatches: vec!["#0D0D0F".into(), "#45454A".into(), "#9E9EA6".into(), "#ECECEF".into()],
            adjustments: RawAdjustments {
                contrast: 0.36,
                highlights: -0.10,
                shadows: -0.12,
                filmic_curve: 0.45,
                monochrome: true,
                bw_filter: "red".into(),
                clarity: 0.26,
                grain_amount: 0.30,
                grain_size: 1.25,
                grain_roughness: 0.64,
                fade_blacks: 0.04,
                vignette: -0.20,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "fuji_velvia_50".into(),
            name: "Fuji Velvia 50".into(),
            short_code: "V50".into(),
            inspired_by: "Fujichrome Velvia 50 · Slide de Paisagem".into(),
            category: "landscape".into(),
            description: "Verdes esmeralda, magentas no amanhecer e saturação vibrante de filme cromo.".into(),
            best_for: "Serra do Mar, trilhas, montanhas, pôr do sol na costa".into(),
            is_built_in: true,
            slot: Some(9),
            swatches: vec!["#0B2B26".into(), "#1D6F5A".into(), "#D97706".into(), "#EC4899".into()],
            adjustments: RawAdjustments {
                contrast: 0.22,
                highlights: -0.18,
                shadows: -0.06,
                filmic_curve: 0.40,
                temp_shift: 0.04,
                tint_shift: 0.08,
                vibrance: 0.38,
                saturation: 0.26,
                color_chrome: 0.62,
                clarity: 0.24,
                grain_amount: 0.06,
                vignette: -0.14,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "hasselblad_hncs".into(),
            name: "Hasselblad HNCS".into(),
            short_code: "HNCS".into(),
            inspired_by: "Hasselblad Natural Color Solution".into(),
            category: "natural".into(),
            description: "Fidelidade cromática de médio formato, transições tonais suaves e zero exagero digital.".into(),
            best_for: "Paisagens naturais, praia, arquitetura fiel".into(),
            is_built_in: true,
            slot: Some(10),
            swatches: vec!["#111827".into(), "#3B6E8C".into(), "#C28B5B".into(), "#E5E7EB".into()],
            adjustments: RawAdjustments {
                contrast: 0.08,
                highlights: -0.20,
                shadows: 0.14,
                filmic_curve: 0.56,
                vibrance: 0.08,
                saturation: 0.02,
                color_chrome: 0.20,
                clarity: 0.10,
                ..Default::default()
            },
        },
        FilmRecipe {
            id: "sensor_dng_neutral".into(),
            name: "Sensor DNG Neutro".into(),
            short_code: "RAW".into(),
            inspired_by: "Leitura linear neutra do sensor RAW DNG".into(),
            category: "neutral".into(),
            description: "Sem estilização — ponto de partida puro para revelação manual no Darkroom Rust.".into(),
            best_for: "Edição RAW completa no Darkroom".into(),
            is_built_in: true,
            slot: Some(11),
            swatches: vec!["#121418".into(), "#52525B".into(), "#A1A1AA".into(), "#F4F5F7".into()],
            adjustments: RawAdjustments::default(),
        },
    ];
    recipes.extend(expanded_recipes());
    recipes
}

fn expanded_recipes() -> Vec<FilmRecipe> {
    let mut recipes: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../app/src/raw/expanded-recipes.json"
    ))
    .expect("bundled Obtura recipe collection");

    for recipe in &mut recipes {
        let adjustments = recipe["adjustments"].as_object_mut().expect("recipe adjustments");
        // The app uses percentage sliders. The Rust engine takes values normalized to ±1.
        for (field, value) in adjustments.iter_mut() {
            if field == "grainSize" {
                *value = serde_json::json!(match value.as_str() {
                    Some("fine") => 0.7,
                    Some("medium") => 1.1,
                    Some("coarse") => 1.8,
                    _ => panic!("unknown grain size in bundled recipe"),
                });
            } else if field != "exposureEv" && !field.ends_with("Hue") {
                if let Some(number) = value.as_f64() {
                    *value = serde_json::json!(number / 100.0);
                }
            }
        }
    }

    recipes
        .into_iter()
        .map(|recipe| serde_json::from_value(recipe).expect("valid bundled Obtura recipe"))
        .collect()
}

#[inline]
fn clamp01(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}

#[inline]
fn luma(r: f32, g: f32, b: f32) -> f32 {
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

#[inline]
fn hue_to_rgb(hue_deg: f32) -> [f32; 3] {
    let h = ((hue_deg % 360.0) + 360.0) % 360.0;
    let sector = h / 60.0;
    let f = sector - sector.floor();
    let q = 1.0 - f;
    match sector.floor() as i32 {
        0 => [1.0, f, 0.0],
        1 => [q, 1.0, 0.0],
        2 => [0.0, 1.0, f],
        3 => [0.0, q, 1.0],
        4 => [f, 0.0, 1.0],
        _ => [1.0, 0.0, q],
    }
}

#[inline]
fn filmic_tonemap(x: f32) -> f32 {
    // Smooth ACES-inspired filmic toe & shoulder
    let v = x.max(0.0);
    let num = v * (2.51 * v + 0.03);
    let den = v * (2.43 * v + 0.59) + 0.14;
    clamp01(num / den)
}

#[inline]
fn hash_noise(x: u32, y: u32, seed: u32) -> f32 {
    let mut h = x
        .wrapping_mul(374_761_393)
        .wrapping_add(y.wrapping_mul(668_265_263))
        .wrapping_add(seed.wrapping_mul(1_442_695_041));
    h = (h ^ (h >> 13)).wrapping_mul(1_274_126_177);
    h ^= h >> 16;
    (h as f32) * (1.0 / 4_294_967_295.0)
}

/// Fast separable box blur on a single-channel or 3-channel f32 image buffer.
fn separable_blur_rgb(src: &[[f32; 3]], width: usize, height: usize, radius: usize) -> Vec<[f32; 3]> {
    if radius == 0 || width == 0 || height == 0 {
        return src.to_vec();
    }
    let mut temp = vec![[0.0f32; 3]; width * height];
    let mut dst = vec![[0.0f32; 3]; width * height];
    let r = radius as isize;
    let w = width as isize;
    let h = height as isize;

    // Horizontal pass with sliding sum
    for y in 0..height {
        let row = y * width;
        for x in 0..width {
            let mut acc = [0.0f32; 3];
            let mut count = 0.0f32;
            let xi = x as isize;
            let x0 = (xi - r).max(0) as usize;
            let x1 = (xi + r).min(w - 1) as usize;
            for kx in x0..=x1 {
                let p = src[row + kx];
                acc[0] += p[0];
                acc[1] += p[1];
                acc[2] += p[2];
                count += 1.0;
            }
            temp[row + x] = [acc[0] / count, acc[1] / count, acc[2] / count];
        }
    }

    // Vertical pass
    for y in 0..height {
        let yi = y as isize;
        let y0 = (yi - r).max(0) as usize;
        let y1 = (yi + r).min(h - 1) as usize;
        let inv = 1.0 / ((y1 - y0 + 1) as f32);
        for x in 0..width {
            let mut acc = [0.0f32; 3];
            for ky in y0..=y1 {
                let p = temp[ky * width + x];
                acc[0] += p[0];
                acc[1] += p[1];
                acc[2] += p[2];
            }
            dst[y * width + x] = [acc[0] * inv, acc[1] * inv, acc[2] * inv];
        }
    }
    dst
}

/// Executes the full native Rust `f32` RAW & Film Recipe pixel pipeline in-place on an RGBA8 buffer.
pub fn process_rgba_buffer(
    pixels: &mut [u8],
    width: u32,
    height: u32,
    adj: &RawAdjustments,
) -> ProcessStats {
    let start = Instant::now();
    let w = width as usize;
    let h = height as usize;
    let count = (w * h).min(pixels.len() / 4);

    if count == 0 {
        return ProcessStats {
            width,
            height,
            pixel_count: 0,
            processing_ms: start.elapsed().as_secs_f64() * 1000.0,
            luma_histogram: vec![0; 64],
            red_histogram: vec![0; 64],
            green_histogram: vec![0; 64],
            blue_histogram: vec![0; 64],
            clipped_highlights_pct: 0.0,
            crushed_shadows_pct: 0.0,
            mean_luma: 0.0,
        };
    }

    // 1. Unpack RGBA8 to linear working f32 triplets
    let mut buf: Vec<[f32; 3]> = Vec::with_capacity(count);
    for i in 0..count {
        let off = i * 4;
        buf.push([
            pixels[off] as f32 / 255.0,
            pixels[off + 1] as f32 / 255.0,
            pixels[off + 2] as f32 / 255.0,
        ]);
    }

    // 2. Optional radial chromatic aberration (lateral R/B shift at edges)
    if adj.chromatic_aberration.abs() > 0.005 && w > 4 && h > 4 {
        let orig = buf.clone();
        let cx = (w as f32) * 0.5;
        let cy = (h as f32) * 0.5;
        let max_shift = adj.chromatic_aberration.clamp(0.0, 1.0) * 3.0;
        for y in 0..h {
            for x in 0..w {
                let idx = y * w + x;
                let nx = (x as f32 - cx) / cx.max(1.0);
                let ny = (y as f32 - cy) / cy.max(1.0);
                let rx = (x as f32 + nx * max_shift).round().clamp(0.0, (w - 1) as f32) as usize;
                let ry = (y as f32 + ny * max_shift).round().clamp(0.0, (h - 1) as f32) as usize;
                let bx = (x as f32 - nx * max_shift).round().clamp(0.0, (w - 1) as f32) as usize;
                let by = (y as f32 - ny * max_shift).round().clamp(0.0, (h - 1) as f32) as usize;
                buf[idx][0] = orig[ry * w + rx][0];
                buf[idx][2] = orig[by * w + bx][2];
            }
        }
    }

    // Precompute per-pixel parameters
    let exp_gain = 2.0_f32.powf(adj.exposure_ev.clamp(-4.0, 4.0));
    let wb_r = 1.0 + adj.temp_shift.clamp(-1.0, 1.0) * 0.24 + adj.tint_shift.clamp(-1.0, 1.0) * 0.08;
    let wb_g = 1.0 - adj.tint_shift.clamp(-1.0, 1.0) * 0.16;
    let wb_b = 1.0 - adj.temp_shift.clamp(-1.0, 1.0) * 0.24 + adj.tint_shift.clamp(-1.0, 1.0) * 0.08;
    let contrast_k = 1.0 + adj.contrast.clamp(-0.95, 1.5);
    let filmic_mix = adj.filmic_curve.clamp(0.0, 1.0);
    let fade = adj.fade_blacks.clamp(0.0, 0.35);
    let bw_weights = match adj.bw_filter.to_ascii_lowercase().as_str() {
        "red" => [0.64, 0.28, 0.08],
        "orange" => [0.50, 0.40, 0.10],
        "yellow" => [0.38, 0.48, 0.14],
        "green" => [0.16, 0.68, 0.16],
        _ => [0.299, 0.587, 0.114],
    };
    let shadow_tint = hue_to_rgb(adj.split_shadow_hue);
    let highlight_tint = hue_to_rgb(adj.split_highlight_hue);
    let split_s = adj.split_shadow_strength.clamp(0.0, 1.0);
    let split_h = adj.split_highlight_strength.clamp(0.0, 1.0);

    // 3. Per-pixel exposure, WB, tone curve, color science & split toning
    for p in &mut buf {
        let mut r = p[0] * exp_gain * wb_r;
        let mut g = p[1] * exp_gain * wb_g;
        let mut b = p[2] * exp_gain * wb_b;

        let lum = luma(r, g, b);

        // Highlights recovery & shadows lift
        if adj.highlights.abs() > 0.001 {
            let hi_mask = ((lum - 0.5) / 0.5).clamp(0.0, 1.0);
            let hi_factor = 1.0 + adj.highlights * 0.48 * hi_mask * hi_mask;
            r *= hi_factor;
            g *= hi_factor;
            b *= hi_factor;
        }
        if adj.shadows.abs() > 0.001 {
            let sh_mask = ((0.55 - lum) / 0.55).clamp(0.0, 1.0);
            let sh_add = adj.shadows * 0.28 * sh_mask * sh_mask;
            r += sh_add;
            g += sh_add;
            b += sh_add;
        }
        if adj.whites.abs() > 0.001 {
            let w_mask = ((lum - 0.72) / 0.28).clamp(0.0, 1.0);
            let delta = adj.whites * 0.22 * w_mask;
            r += delta;
            g += delta;
            b += delta;
        }
        if adj.blacks.abs() > 0.001 {
            let b_mask = ((0.28 - lum) / 0.28).clamp(0.0, 1.0);
            let delta = adj.blacks * 0.18 * b_mask;
            r += delta;
            g += delta;
            b += delta;
        }

        // Filmic S-curve blend
        if filmic_mix > 0.001 {
            let fr = filmic_tonemap(r * 1.15);
            let fg = filmic_tonemap(g * 1.15);
            let fb = filmic_tonemap(b * 1.15);
            r = r * (1.0 - filmic_mix) + fr * filmic_mix;
            g = g * (1.0 - filmic_mix) + fg * filmic_mix;
            b = b * (1.0 - filmic_mix) + fb * filmic_mix;
        }

        // Contrast around mid-gray 0.5
        if (contrast_k - 1.0).abs() > 0.001 {
            r = (r - 0.5) * contrast_k + 0.5;
            g = (g - 0.5) * contrast_k + 0.5;
            b = (b - 0.5) * contrast_k + 0.5;
        }

        r = clamp01(r);
        g = clamp01(g);
        b = clamp01(b);

        // Color science: Monochrome optical glass filter OR Vibrance + Saturation + Color Chrome
        if adj.monochrome {
            let mono = clamp01(r * bw_weights[0] + g * bw_weights[1] + b * bw_weights[2]);
            r = mono;
            g = mono;
            b = mono;
        } else {
            let y = luma(r, g, b);
            let max_c = r.max(g).max(b);
            let min_c = r.min(g).min(b);
            let sat_now = max_c - min_c;

            // Vibrance boosts lower-saturated pixels more than already-saturated ones
            let vib_gain = 1.0 + adj.vibrance.clamp(-1.0, 1.0) * (1.0 - sat_now);
            let sat_gain = (1.0 + adj.saturation.clamp(-1.0, 1.0)) * vib_gain;
            r = y + (r - y) * sat_gain;
            g = y + (g - y) * sat_gain;
            b = y + (b - y) * sat_gain;

            // Fujifilm Color Chrome Effect: deepens luminance in strongly saturated hues
            if adj.color_chrome > 0.005 && sat_now > 0.18 {
                let depth = 1.0 - adj.color_chrome.clamp(0.0, 1.0) * 0.28 * ((sat_now - 0.18) / 0.82).clamp(0.0, 1.0);
                r *= depth;
                g *= depth;
                b *= depth;
            }
        }

        // Split toning (shadows & highlights)
        let post_lum = luma(clamp01(r), clamp01(g), clamp01(b));
        if split_s > 0.001 {
            let w_sh = (1.0 - post_lum).powf(1.8) * split_s * 0.34;
            r = r * (1.0 - w_sh) + shadow_tint[0] * w_sh;
            g = g * (1.0 - w_sh) + shadow_tint[1] * w_sh;
            b = b * (1.0 - w_sh) + shadow_tint[2] * w_sh;
        }
        if split_h > 0.001 {
            let w_hi = post_lum.powf(1.8) * split_h * 0.30;
            r = r * (1.0 - w_hi) + highlight_tint[0] * w_hi;
            g = g * (1.0 - w_hi) + highlight_tint[1] * w_hi;
            b = b * (1.0 - w_hi) + highlight_tint[2] * w_hi;
        }

        // Fade blacks (matte lift)
        if fade > 0.0005 {
            r = fade + r * (1.0 - fade);
            g = fade + g * (1.0 - fade);
            b = fade + b * (1.0 - fade);
        }

        p[0] = clamp01(r);
        p[1] = clamp01(g);
        p[2] = clamp01(b);
    }

    // 4. Spatial 2D Clarity (local midtone contrast unsharp mask)
    if adj.clarity.abs() > 0.01 && w >= 4 && h >= 4 {
        let blurred = separable_blur_rgb(&buf, w, h, 2);
        let amt = adj.clarity.clamp(-1.0, 1.0) * 0.65;
        for i in 0..count {
            let lum = luma(buf[i][0], buf[i][1], buf[i][2]);
            let mid_mask = 1.0 - (2.0 * lum - 1.0).abs().powf(1.5);
            let k = amt * mid_mask;
            for c in 0..3 {
                buf[i][c] = clamp01(buf[i][c] + (buf[i][c] - blurred[i][c]) * k);
            }
        }
    }

    // 5. Spatial 2D Highlight Halation (warm red-orange glow) & Bloom diffusion
    if (adj.halation > 0.01 || adj.bloom > 0.01) && w >= 4 && h >= 4 {
        let mut bright_mask = vec![[0.0f32; 3]; count];
        let threshold = 0.72;
        for i in 0..count {
            let lum = luma(buf[i][0], buf[i][1], buf[i][2]);
            if lum > threshold {
                let excess = ((lum - threshold) / (1.0 - threshold)).clamp(0.0, 1.0);
                bright_mask[i] = [
                    buf[i][0] * excess,
                    buf[i][1] * excess,
                    buf[i][2] * excess,
                ];
            }
        }
        let radius = ((w.min(h) / 48).clamp(2, 6)) as usize;
        let glow = separable_blur_rgb(&bright_mask, w, h, radius);
        let hal = adj.halation.clamp(0.0, 1.0);
        let blm = adj.bloom.clamp(0.0, 1.0);
        for i in 0..count {
            let g_lum = luma(glow[i][0], glow[i][1], glow[i][2]);
            if hal > 0.01 {
                // Red/amber CineStill-style anti-halation scatter
                buf[i][0] = clamp01(buf[i][0] + g_lum * hal * 0.95);
                buf[i][1] = clamp01(buf[i][1] + g_lum * hal * 0.24);
                buf[i][2] = clamp01(buf[i][2] + g_lum * hal * 0.06);
            }
            if blm > 0.01 {
                buf[i][0] = clamp01(buf[i][0] + glow[i][0] * blm * 0.55);
                buf[i][1] = clamp01(buf[i][1] + glow[i][1] * blm * 0.55);
                buf[i][2] = clamp01(buf[i][2] + glow[i][2] * blm * 0.55);
            }
        }
    }

    // 6. Organic deterministic Film Grain & Radial Vignette + 64-bin Histogram
    let grain_amt = adj.grain_amount.clamp(0.0, 1.0);
    let grain_cell = adj.grain_size.clamp(0.5, 3.0);
    let grain_rough = adj.grain_roughness.clamp(0.0, 1.0);
    let vig = adj.vignette.clamp(-1.0, 1.0);
    let cx = (w as f32) * 0.5;
    let cy = (h as f32) * 0.5;
    let inv_cx = 1.0 / cx.max(1.0);
    let inv_cy = 1.0 / cy.max(1.0);

    let mut luma_raw = [0u32; 64];
    let mut r_raw = [0u32; 64];
    let mut g_raw = [0u32; 64];
    let mut b_raw = [0u32; 64];
    let mut clipped: usize = 0;
    let mut crushed: usize = 0;
    let mut luma_sum: f64 = 0.0;

    for y in 0..h {
        let ny = (y as f32 - cy) * inv_cy;
        for x in 0..w {
            let idx = y * w + x;
            let mut r = buf[idx][0];
            let mut g = buf[idx][1];
            let mut b = buf[idx][2];

            // Radial vignette
            if vig.abs() > 0.005 {
                let nx = (x as f32 - cx) * inv_cx;
                let r2 = (nx * nx + ny * ny) * 0.5;
                let vig_gain = (1.0 + vig * r2.clamp(0.0, 1.4)).clamp(0.15, 1.5);
                r *= vig_gain;
                g *= vig_gain;
                b *= vig_gain;
            }

            // Organic midtone-weighted film grain
            if grain_amt > 0.005 {
                let gx = ((x as f32) / grain_cell) as u32;
                let gy = ((y as f32) / grain_cell) as u32;
                let n1 = hash_noise(gx, gy, 17) - 0.5;
                let n2 = hash_noise(x as u32, y as u32, 97) - 0.5;
                let n = n1 * (1.0 - grain_rough * 0.45) + n2 * (0.45 + grain_rough * 0.55);
                let lum = luma(r, g, b);
                let mid_weight = 0.35 + 0.65 * (1.0 - (2.0 * lum - 1.0).abs());
                let delta = n * grain_amt * 0.24 * mid_weight;
                r += delta;
                g += delta;
                b += delta;
            }

            let rb = (clamp01(r) * 255.0).round() as u8;
            let gb = (clamp01(g) * 255.0).round() as u8;
            let bb = (clamp01(b) * 255.0).round() as u8;

            let off = idx * 4;
            pixels[off] = rb;
            pixels[off + 1] = gb;
            pixels[off + 2] = bb;
            pixels[off + 3] = 255;

            let lb = ((0.2126 * rb as f32 + 0.7152 * gb as f32 + 0.0722 * bb as f32).round() as u8)
                .min(255);
            luma_raw[(lb >> 2) as usize] += 1;
            r_raw[(rb >> 2) as usize] += 1;
            g_raw[(gb >> 2) as usize] += 1;
            b_raw[(bb >> 2) as usize] += 1;

            if lb >= 250 {
                clipped += 1;
            }
            if lb <= 5 {
                crushed += 1;
            }
            luma_sum += lb as f64;
        }
    }

    let normalize = |arr: [u32; 64]| -> Vec<u32> {
        let max = arr.iter().copied().max().unwrap_or(1).max(1);
        arr.iter().map(|&v| (v * 100) / max).collect()
    };

    let count_f = count as f32;
    ProcessStats {
        width,
        height,
        pixel_count: count,
        processing_ms: start.elapsed().as_secs_f64() * 1000.0,
        luma_histogram: normalize(luma_raw),
        red_histogram: normalize(r_raw),
        green_histogram: normalize(g_raw),
        blue_histogram: normalize(b_raw),
        clipped_highlights_pct: (clipped as f32 * 100.0) / count_f,
        crushed_shadows_pct: (crushed as f32 * 100.0) / count_f,
        mean_luma: (luma_sum as f32) / count_f,
    }
}

/// Inspects a binary TIFF / Adobe DNG buffer, parsing endianness, magic `42`, IFD0 count,
/// `DNGVersion` (0xC612), `ImageDescription` (0x010E), byte size, and SHA-256 checksum.
pub fn inspect_dng_header(bytes: &[u8]) -> DngMetadata {
    let sha256 = hex::encode(Sha256::digest(bytes));
    let invalid = |reason: &str| DngMetadata {
        valid: false,
        endianness: reason.to_string(),
        ifd_offset: 0,
        ifd_count: 0,
        has_dng_version: false,
        dng_version: None,
        description: None,
        byte_size: bytes.len(),
        sha256: sha256.clone(),
    };

    if bytes.len() < 8 {
        return invalid("too_short");
    }

    let little_endian = match &bytes[0..4] {
        [b'I', b'I', 0x2A, 0x00] => true,
        [b'M', b'M', 0x00, 0x2A] => false,
        _ => return invalid("invalid_magic"),
    };

    let read_u16 = |off: usize| -> Option<u16> {
        let slice: [u8; 2] = bytes.get(off..off + 2)?.try_into().ok()?;
        Some(if little_endian {
            u16::from_le_bytes(slice)
        } else {
            u16::from_be_bytes(slice)
        })
    };
    let read_u32 = |off: usize| -> Option<u32> {
        let slice: [u8; 4] = bytes.get(off..off + 4)?.try_into().ok()?;
        Some(if little_endian {
            u32::from_le_bytes(slice)
        } else {
            u32::from_be_bytes(slice)
        })
    };

    let ifd_offset = match read_u32(4) {
        Some(v) => v,
        None => return invalid("bad_ifd_offset"),
    };
    let ifd_pos = ifd_offset as usize;
    let ifd_count = match read_u16(ifd_pos) {
        Some(c) => c,
        None => return invalid("truncated_ifd"),
    };

    let mut has_dng_version = false;
    let mut dng_version = None;
    let mut description = None;

    for i in 0..(ifd_count as usize) {
        let entry_off = ifd_pos + 2 + i * 12;
        if entry_off + 12 > bytes.len() {
            break;
        }
        let tag = read_u16(entry_off).unwrap_or(0);
        let field_type = read_u16(entry_off + 2).unwrap_or(0);
        let count = read_u32(entry_off + 4).unwrap_or(0) as usize;

        if tag == 0xC612 && count >= 4 {
            has_dng_version = true;
            let v = &bytes[entry_off + 8..entry_off + 12];
            dng_version = Some(format!("{}.{}.{}.{}", v[0], v[1], v[2], v[3]));
        } else if tag == 0x010E && field_type == 2 && count > 0 {
            if count <= 4 {
                let raw = &bytes[entry_off + 8..entry_off + 8 + count];
                description = Some(
                    String::from_utf8_lossy(raw)
                        .trim_end_matches('\0')
                        .to_string(),
                );
            } else if let Some(val_off) = read_u32(entry_off + 8) {
                let start = val_off as usize;
                let end = start.saturating_add(count).min(bytes.len());
                if start < end {
                    description = Some(
                        String::from_utf8_lossy(&bytes[start..end])
                            .trim_end_matches('\0')
                            .to_string(),
                    );
                }
            }
        }
    }

    DngMetadata {
        valid: true,
        endianness: if little_endian {
            "little-endian (II)".to_string()
        } else {
            "big-endian (MM)".to_string()
        },
        ifd_offset,
        ifd_count,
        has_dng_version,
        dng_version,
        description,
        byte_size: bytes.len(),
        sha256,
    }
}

fn parse_hex_color(hex_str: &str) -> [f32; 3] {
    let s = hex_str.trim().trim_start_matches('#');
    if s.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&s[0..2], 16),
            u8::from_str_radix(&s[2..4], 16),
            u8::from_str_radix(&s[4..6], 16),
        ) {
            return [r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0];
        }
    }
    [0.18, 0.22, 0.30]
}

/// Renders a rich photometric synthetic RGBA scene matching a capture's mood and palette
/// (used for SVG demo captures and standalone Rust RAW development tests).
pub fn render_synthetic_scene_rgba(
    scene_id: &str,
    dominant_colors: &[String],
    width: u32,
    height: u32,
) -> Vec<u8> {
    let w = width.max(16) as usize;
    let h = height.max(16) as usize;
    let mut pixels = vec![0u8; w * h * 4];

    let c0 = dominant_colors
        .first()
        .map(|s| parse_hex_color(s))
        .unwrap_or([0.07, 0.08, 0.16]);
    let c1 = dominant_colors
        .get(1)
        .map(|s| parse_hex_color(s))
        .unwrap_or([0.92, 0.22, 0.50]);
    let c2 = dominant_colors
        .get(2)
        .map(|s| parse_hex_color(s))
        .unwrap_or([0.16, 0.78, 0.92]);
    let c3 = dominant_colors
        .get(3)
        .map(|s| parse_hex_color(s))
        .unwrap_or([0.96, 0.65, 0.14]);

    let is_bw_scene = scene_id.contains("centro") || scene_id.contains("bw");
    let is_trail = scene_id.contains("serra") || scene_id.contains("trail");
    let is_beach = scene_id.contains("praia") || scene_id.contains("beach");

    for y in 0..h {
        let fy = y as f32 / (h - 1) as f32;
        for x in 0..w {
            let fx = x as f32 / (w - 1) as f32;

            // Base atmospheric gradient
            let horizon = if is_beach { 0.48 } else { 0.60 };
            let mut r;
            let mut g;
            let mut b;

            if fy < horizon {
                let t = (fy / horizon).clamp(0.0, 1.0);
                r = c0[0] * (1.0 - t) + c1[0] * t * 0.55 + c2[0] * (1.0 - (fx - 0.7).abs()) * 0.25;
                g = c0[1] * (1.0 - t) + c1[1] * t * 0.55 + c2[1] * (1.0 - (fx - 0.7).abs()) * 0.25;
                b = c0[2] * (1.0 - t) + c1[2] * t * 0.55 + c2[2] * (1.0 - (fx - 0.7).abs()) * 0.25;
            } else {
                let t = ((fy - horizon) / (1.0 - horizon)).clamp(0.0, 1.0);
                let refl = (1.0 - t * 0.65) * (0.45 + 0.55 * (fx * 12.0).sin().abs());
                r = c0[0] * 0.5 + c3[0] * refl * 0.40 + c1[0] * (1.0 - fx) * 0.20;
                g = c0[1] * 0.5 + c3[1] * refl * 0.40 + c2[1] * fx * 0.20;
                b = c0[2] * 0.5 + c3[2] * refl * 0.35 + c2[2] * fx * 0.25;
            }

            // Scene structures (architectural silhouettes / mountain ridges / highlights)
            if is_trail {
                let ridge1 = 0.44 + 0.06 * (fx * 7.5).sin();
                let ridge2 = 0.58 + 0.05 * (fx * 5.2 + 1.2).cos();
                let ridge3 = 0.74 + 0.04 * (fx * 9.0 + 0.5).sin();
                if fy > ridge3 {
                    r *= 0.22;
                    g *= 0.28;
                    b *= 0.26;
                } else if fy > ridge2 {
                    r *= 0.42;
                    g *= 0.48;
                    b *= 0.52;
                } else if fy > ridge1 {
                    r *= 0.65;
                    g *= 0.70;
                    b *= 0.78;
                }
            } else if !is_beach {
                // Urban skyline silhouette + brutalist columns
                let col = ((fx * 10.0) as usize) % 2 == 0;
                let tower_top = if fx < 0.24 || fx > 0.76 {
                    if col { 0.14 } else { 0.24 }
                } else {
                    0.34
                };
                if fy > tower_top && fy < horizon && (fx < 0.26 || fx > 0.74) {
                    r *= 0.22;
                    g *= 0.22;
                    b *= 0.26;
                }
            }

            // Bright specular highlights (street lamps / sun / neon) so halation & bloom pop!
            let lights = [
                (0.28f32, 0.46f32, 0.045f32, c1),
                (0.74f32, 0.42f32, 0.050f32, c2),
                (0.51f32, 0.55f32, 0.065f32, [1.0, 0.94, 0.80]),
            ];
            for (lx, ly, rad, lc) in lights {
                let dx = fx - lx;
                let dy = (fy - ly) * (h as f32 / w as f32);
                let dist = (dx * dx + dy * dy).sqrt();
                if dist < rad * 3.0 {
                    let glow = (-((dist / rad).powi(2))).exp();
                    r += lc[0] * glow * 1.15;
                    g += lc[1] * glow * 1.15;
                    b += lc[2] * glow * 1.15;
                }
            }

            if is_bw_scene {
                let gray = luma(clamp01(r), clamp01(g), clamp01(b));
                let beam = if (fx + fy * 0.7 - 0.95).abs() < 0.16 {
                    0.36
                } else {
                    0.0
                };
                r = clamp01(gray + beam);
                g = clamp01(gray + beam);
                b = clamp01(gray + beam);
            }

            let off = (y * w + x) * 4;
            pixels[off] = (clamp01(r) * 255.0) as u8;
            pixels[off + 1] = (clamp01(g) * 255.0) as u8;
            pixels[off + 2] = (clamp01(b) * 255.0) as u8;
            pixels[off + 3] = 255;
        }
    }

    pixels
}

/// Decodes a real PNG/JPEG image with strict memory/dimension limits (`12000px`, `128 MiB`)
/// into an RGBA buffer downscaled cleanly to fit within `max_w x max_h`.
pub fn decode_raster_to_rgba(
    bytes: &[u8],
    max_w: u32,
    max_h: u32,
) -> Result<(Vec<u8>, u32, u32), String> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|e| format!("failed to detect image format: {e}"))?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODE_DIMENSION);
    limits.max_image_height = Some(MAX_DECODE_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    reader.limits(limits);

    let img = reader
        .decode()
        .map_err(|e| format!("failed to decode raster image: {e}"))?;
    let (w, h) = (img.width(), img.height());
    let mw = max_w.max(16);
    let mh = max_h.max(16);
    let resized = if w > mw || h > mh {
        let scale = (mw as f32 / w as f32).min(mh as f32 / h as f32);
        let nw = ((w as f32 * scale).round() as u32).max(16);
        let nh = ((h as f32 * scale).round() as u32).max(16);
        img.resize_exact(nw, nh, FilterType::Triangle)
    } else {
        img
    };
    let rgba = resized.to_rgba8();
    let (rw, rh) = rgba.dimensions();
    Ok((rgba.into_raw(), rw, rh))
}

/// Runs the native Rust RAW pipeline and encodes the developed RGBA preview as PNG.
pub fn develop_rgba_to_png(
    pixels: &mut [u8],
    width: u32,
    height: u32,
    adj: &RawAdjustments,
) -> Result<(Vec<u8>, ProcessStats), String> {
    let stats = process_rgba_buffer(pixels, width, height, adj);
    let png = encode_rgba_to_png(pixels, width, height)?;
    Ok((png, stats))
}

/// Encodes an RGBA8 buffer as fast-compressed PNG bytes.
pub fn encode_rgba_to_png(pixels: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    let expected = (width as usize)
        .checked_mul(height as usize)
        .and_then(|v| v.checked_mul(4))
        .ok_or_else(|| "buffer size overflow".to_string())?;
    if pixels.len() < expected {
        return Err("invalid RGBA buffer dimensions".to_string());
    }
    let mut out = Cursor::new(Vec::with_capacity(expected / 2));
    let encoder = PngEncoder::new_with_quality(
        &mut out,
        CompressionType::Fast,
        PngFilterType::Sub,
    );
    encoder
        .write_image(&pixels[..expected], width, height, ColorType::Rgba8.into())
        .map_err(|e| format!("png encode failed: {e}"))?;
    Ok(out.into_inner())
}
