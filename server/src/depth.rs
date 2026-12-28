//! Synthetic defocus from a user-supplied relative depth map.

use std::io::Cursor;

use image::imageops::FilterType;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits, RgbaImage};
use serde::Deserialize;

use crate::raw_engine::encode_rgba_to_png;

pub const MAX_MAP_BYTES: usize = 16 * 1024 * 1024;
pub const MAX_SOURCE_BYTES: u64 = 48 * 1024 * 1024;
const MAX_SOURCE_PIXELS: u64 = 55_000_000;
const MAX_EDGE: u32 = 1600;
const MAX_RADIUS: usize = 32;
const KERNEL_SAMPLES: usize = 48;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    focus: f32,
    focus_band: f32,
    radius: u8,
    near_is_white: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            focus: 0.25,
            focus_band: 0.06,
            radius: 20,
            near_is_white: false,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), &'static str> {
        if !(0.0..=1.0).contains(&self.focus)
            || !(0.0..=0.25).contains(&self.focus_band)
            || usize::from(self.radius) > MAX_RADIUS
        {
            return Err("Ajustes fora dos limites de foco, faixa ou raio.");
        }
        Ok(())
    }
}

/// Render a standalone PNG. The source and map are never modified or persisted.
pub fn develop(photo: &[u8], map: &[u8], settings: &Settings) -> Result<Vec<u8>, String> {
    settings.validate()?;
    if !matches!(image::guess_format(map), Ok(ImageFormat::Png)) {
        return Err("Importe um mapa PNG em escala de cinza.".into());
    }
    let photo = decode(photo)?;
    let (width, height) = (photo.width(), photo.height());
    let photo = if width.max(height) > MAX_EDGE {
        photo.resize(MAX_EDGE, MAX_EDGE, FilterType::Triangle)
    } else {
        photo
    }
    .into_rgba8();
    let map = decode(map)?;
    let (map_width, map_height) = (map.width(), map.height());
    if (u64::from(width) * u64::from(map_height)).abs_diff(u64::from(height) * u64::from(map_width))
        > u64::from(width.max(height))
    {
        return Err("O mapa precisa ter a mesma proporção e orientação da foto.".into());
    }

    let depth = match map {
        DynamicImage::ImageLuma8(gray) => normalize(
            image::imageops::resize(&gray, photo.width(), photo.height(), FilterType::Nearest)
                .into_raw(),
            255.,
            settings.near_is_white,
        ),
        DynamicImage::ImageLuma16(gray) => normalize(
            image::imageops::resize(&gray, photo.width(), photo.height(), FilterType::Nearest)
                .into_raw(),
            65535.,
            settings.near_is_white,
        ),
        _ => return Err("Use PNG em escala de cinza de 8 ou 16 bits, sem transparência.".into()),
    };
    let output = render(&photo, &depth, settings);
    encode_rgba_to_png(output.as_raw(), output.width(), output.height())
}

fn normalize<T: Into<f32>>(values: Vec<T>, maximum: f32, invert: bool) -> Vec<f32> {
    values
        .into_iter()
        .map(|value| {
            let depth = value.into() / maximum;
            if invert {
                1.0 - depth
            } else {
                depth
            }
        })
        .collect()
}

fn decode(bytes: &[u8]) -> Result<DynamicImage, String> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|error| error.to_string())?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(12_000);
    limits.max_image_height = Some(12_000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|error| error.to_string())?;
    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > MAX_SOURCE_PIXELS {
        return Err("A imagem excede o limite de 55 megapixels.".into());
    }
    let orientation = decoder.orientation().map_err(|error| error.to_string())?;
    let mut decoded = DynamicImage::from_decoder(decoder).map_err(|error| error.to_string())?;
    decoded.apply_orientation(orientation);
    Ok(decoded)
}

fn disk_kernels(max_radius: usize) -> Vec<Vec<(i32, i32)>> {
    (0..=max_radius)
        .map(|radius| {
            if radius <= 4 {
                let radius = radius as i32;
                return (-radius..=radius)
                    .flat_map(|y| (-radius..=radius).map(move |x| (x, y)))
                    .filter(|(x, y)| x * x + y * y <= radius * radius)
                    .collect();
            }

            // A fixed number of taps keeps the render cost bounded on large apertures.
            (0..KERNEL_SAMPLES)
                .map(|i| {
                    let distance = radius as f32 * (i as f32 / (KERNEL_SAMPLES - 1) as f32).sqrt();
                    let angle = i as f32 * 2.399_963_1; // Golden angle in radians.
                    (
                        (distance * angle.cos()).round() as i32,
                        (distance * angle.sin()).round() as i32,
                    )
                })
                .collect()
        })
        .collect()
}

fn linear_light(value: f32) -> f32 {
    if value <= 0.04045 {
        value / 12.92
    } else {
        ((value + 0.055) / 1.055).powf(2.4)
    }
}

fn display_byte(value: f32) -> u8 {
    let srgb = if value <= 0.003_130_8 {
        value * 12.92
    } else {
        1.055 * value.powf(1.0 / 2.4) - 0.055
    };
    (srgb * 255.0).round() as u8
}

fn render(photo: &RgbaImage, depth: &[f32], settings: &Settings) -> RgbaImage {
    let mut output = photo.clone();
    let max_radius = usize::from(settings.radius);
    let kernels = disk_kernels(max_radius);
    let linear: [f32; 256] = std::array::from_fn(|i| linear_light(i as f32 / 255.));
    let width = photo.width() as i32;
    let height = photo.height() as i32;
    let max_distance = settings.focus.max(1.0 - settings.focus) - settings.focus_band;

    for (index, pixel) in output.pixels_mut().enumerate() {
        let current_depth = depth[index];
        let distance = ((current_depth - settings.focus).abs() - settings.focus_band).max(0.);
        let radius = (max_radius as f32 * distance / max_distance).round() as usize;
        if radius == 0 || pixel[3] == 0 {
            continue;
        }
        let x = (index % width as usize) as i32;
        let y = (index / width as usize) as i32;
        let mut color = [0.; 3];
        let mut total = 0.;
        for &(dx, dy) in &kernels[radius] {
            let sx = x + dx;
            let sy = y + dy;
            if sx < 0 || sx >= width || sy < 0 || sy >= height {
                continue;
            }
            let other_depth = depth[(sy * width + sx) as usize];
            // Reject a sharp subject on the opposite side of a depth discontinuity.
            let depth_weight = (1. - ((other_depth - current_depth).abs() / 0.12)).max(0.);
            let sample = photo.get_pixel(sx as u32, sy as u32);
            let weight = depth_weight * depth_weight * (f32::from(sample[3]) / 255.);
            for channel in 0..3 {
                color[channel] += weight * linear[sample[channel] as usize];
            }
            total += weight;
        }

        // The center is in every kernel; transparent centers are handled above.
        for channel in 0..3 {
            pixel[channel] = display_byte(color[channel] / total);
        }
    }
    output
}
