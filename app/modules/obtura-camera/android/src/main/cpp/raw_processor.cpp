#include "raw_processor.h"

#include <algorithm>
#include <cmath>
#include <vector>

namespace obtura {
namespace {

inline float clamp01(float v) {
  return v < 0.0f ? 0.0f : (v > 1.0f ? 1.0f : v);
}

inline float clampf(float v, float lo, float hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

inline float smoothstep(float edge0, float edge1, float x) {
  const float t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3.0f - 2.0f * t);
}

inline void hue_to_rgb(float hue_deg, float& r, float& g, float& b) {
  float h = std::fmod(hue_deg, 360.0f);
  if (h < 0.0f) h += 360.0f;
  const float c = 1.0f;
  const float x = 1.0f - std::fabs(std::fmod(h / 60.0f, 2.0f) - 1.0f);
  if (h < 60.0f) {
    r = c; g = x; b = 0.0f;
  } else if (h < 120.0f) {
    r = x; g = c; b = 0.0f;
  } else if (h < 180.0f) {
    r = 0.0f; g = c; b = x;
  } else if (h < 240.0f) {
    r = 0.0f; g = x; b = c;
  } else if (h < 300.0f) {
    r = x; g = 0.0f; b = c;
  } else {
    r = c; g = 0.0f; b = x;
  }
}

inline std::uint32_t hash_u32(std::uint32_t x) {
  x ^= x >> 16;
  x *= 0x7feb352dU;
  x ^= x >> 15;
  x *= 0x846ca68bU;
  x ^= x >> 16;
  return x;
}

inline float hash_signed(int x, int y, std::uint32_t seed) {
  const std::uint32_t h = hash_u32(
      static_cast<std::uint32_t>(x) * 374761393U ^
      static_cast<std::uint32_t>(y) * 668265263U ^ seed);
  return (static_cast<float>(h & 0xFFFFU) / 32767.5f) - 1.0f;
}

void box_blur_separable(
    std::vector<float>& buf,
    std::vector<float>& scratch,
    int w,
    int h,
    int radius) {
  if (radius <= 0 || w <= 1 || h <= 1) return;
  const int r = std::min(radius, std::max(w, h) - 1);

  // Horizontal pass
  for (int y = 0; y < h; ++y) {
    const int row = y * w;
    float sum = 0.0f;
    int count = 0;
    for (int x = 0; x <= std::min(r, w - 1); ++x) {
      sum += buf[row + x];
      ++count;
    }
    for (int x = 0; x < w; ++x) {
      scratch[row + x] = sum / static_cast<float>(count);
      const int remove_x = x - r;
      if (remove_x >= 0) {
        sum -= buf[row + remove_x];
        --count;
      }
      const int add_x = x + r + 1;
      if (add_x < w) {
        sum += buf[row + add_x];
        ++count;
      }
    }
  }

  // Vertical pass
  for (int x = 0; x < w; ++x) {
    float sum = 0.0f;
    int count = 0;
    for (int y = 0; y <= std::min(r, h - 1); ++y) {
      sum += scratch[y * w + x];
      ++count;
    }
    for (int y = 0; y < h; ++y) {
      buf[y * w + x] = sum / static_cast<float>(count);
      const int remove_y = y - r;
      if (remove_y >= 0) {
        sum -= scratch[remove_y * w + x];
        --count;
      }
      const int add_y = y + r + 1;
      if (add_y < h) {
        sum += scratch[add_y * w + x];
        ++count;
      }
    }
  }
}

inline bool is_neutral(const RawParams& p) {
  return std::fabs(p.exposure_ev) < 1e-4f &&
         std::fabs(p.contrast) < 1e-4f &&
         std::fabs(p.highlights) < 1e-4f &&
         std::fabs(p.shadows) < 1e-4f &&
         std::fabs(p.whites) < 1e-4f &&
         std::fabs(p.blacks) < 1e-4f &&
         std::fabs(p.filmic_curve) < 1e-4f &&
         std::fabs(p.temp_shift) < 1e-4f &&
         std::fabs(p.tint_shift) < 1e-4f &&
         std::fabs(p.vibrance) < 1e-4f &&
         std::fabs(p.saturation) < 1e-4f &&
         std::fabs(p.color_chrome) < 1e-4f &&
         !p.monochrome &&
         std::fabs(p.split_shadow_strength) < 1e-4f &&
         std::fabs(p.split_highlight_strength) < 1e-4f &&
         std::fabs(p.clarity) < 1e-4f &&
         std::fabs(p.grain_amount) < 1e-4f &&
         std::fabs(p.halation) < 1e-4f &&
         std::fabs(p.bloom) < 1e-4f &&
         std::fabs(p.vignette) < 1e-4f &&
         std::fabs(p.fade_blacks) < 1e-4f &&
         std::fabs(p.chromatic_aberration) < 1e-4f;
}

}  // namespace

bool process_argb_image(
    std::uint32_t* argb_pixels,
    int width,
    int height,
    const RawParams& p,
    RawHistogramStats& out_stats) {
  if (argb_pixels == nullptr || width <= 0 || height <= 0) {
    return false;
  }

  out_stats.luma.fill(0);
  out_stats.red.fill(0);
  out_stats.green.fill(0);
  out_stats.blue.fill(0);

  const std::size_t total = static_cast<std::size_t>(width) * static_cast<std::size_t>(height);

  // Fast histogram-only path when adjustments are completely neutral
  if (is_neutral(p)) {
    std::uint32_t clipped = 0;
    std::uint32_t crushed = 0;
    for (std::size_t i = 0; i < total; ++i) {
      const std::uint32_t px = argb_pixels[i];
      const std::uint32_t r8 = (px >> 16) & 0xFFU;
      const std::uint32_t g8 = (px >> 8) & 0xFFU;
      const std::uint32_t b8 = px & 0xFFU;
      const std::uint32_t l8 = (54U * r8 + 183U * g8 + 19U * b8) >> 8;
      out_stats.red[r8 >> 2]++;
      out_stats.green[g8 >> 2]++;
      out_stats.blue[b8 >> 2]++;
      out_stats.luma[l8 >> 2]++;
      if (l8 >= 245U) ++clipped;
      if (l8 <= 10U) ++crushed;
    }
    out_stats.clipped_highlights_pct = (100.0f * static_cast<float>(clipped)) / static_cast<float>(total);
    out_stats.crushed_shadows_pct = (100.0f * static_cast<float>(crushed)) / static_cast<float>(total);
    return true;
  }

  // Precompute parameters
  const float exp_gain = std::pow(2.0f, clampf(p.exposure_ev, -3.0f, 3.0f));
  const float temp = clampf(p.temp_shift, -100.0f, 100.0f) / 100.0f;
  const float tint = clampf(p.tint_shift, -100.0f, 100.0f) / 100.0f;
  float wb_r = clampf(1.0f + temp * 0.28f + tint * 0.10f, 0.45f, 1.75f);
  float wb_g = clampf(1.0f - tint * 0.18f, 0.45f, 1.75f);
  float wb_b = clampf(1.0f - temp * 0.28f + tint * 0.10f, 0.45f, 1.75f);
  const float wb_norm = 1.0f / (0.2126f * wb_r + 0.7152f * wb_g + 0.0722f * wb_b);
  wb_r *= wb_norm;
  wb_g *= wb_norm;
  wb_b *= wb_norm;

  const float hl_amt = clampf(p.highlights, -100.0f, 100.0f) / 100.0f;
  const float sh_amt = clampf(p.shadows, -100.0f, 100.0f) / 100.0f;
  const float wh_amt = clampf(p.whites, -100.0f, 100.0f) / 100.0f;
  const float bl_amt = clampf(p.blacks, -100.0f, 100.0f) / 100.0f;
  const float filmic = clampf(p.filmic_curve, 0.0f, 100.0f) / 100.0f;
  const float fade = clampf(p.fade_blacks, 0.0f, 100.0f) / 100.0f;
  const float contrast_k = 1.0f + (clampf(p.contrast, -100.0f, 100.0f) / 100.0f) * 0.75f;
  const float vib_amt = clampf(p.vibrance, -100.0f, 100.0f) / 100.0f;
  const float sat_amt = clampf(p.saturation, -100.0f, 100.0f) / 100.0f;
  const float chrome_amt = clampf(p.color_chrome, 0.0f, 100.0f) / 100.0f;
  const float clarity_amt = clampf(p.clarity, -100.0f, 100.0f) / 100.0f;
  const float halation_amt = clampf(p.halation, 0.0f, 100.0f) / 100.0f;
  const float bloom_amt = clampf(p.bloom, 0.0f, 100.0f) / 100.0f;
  const float grain_amt = clampf(p.grain_amount, 0.0f, 100.0f) / 100.0f;
  const float grain_rough = clampf(p.grain_roughness, 0.0f, 100.0f) / 100.0f;
  const float vig_amt = clampf(p.vignette, -100.0f, 100.0f) / 100.0f;

  // B&W optical Wratten channel mixer weights
  float bw_r = 0.299f, bw_g = 0.587f, bw_b = 0.114f;
  if (p.monochrome) {
    switch (p.bw_filter) {
      case BwFilter::Red:
        bw_r = 0.64f; bw_g = 0.28f; bw_b = 0.08f; break;
      case BwFilter::Orange:
        bw_r = 0.50f; bw_g = 0.38f; bw_b = 0.12f; break;
      case BwFilter::Yellow:
        bw_r = 0.38f; bw_g = 0.48f; bw_b = 0.14f; break;
      case BwFilter::Green:
        bw_r = 0.18f; bw_g = 0.64f; bw_b = 0.18f; break;
      case BwFilter::None:
      default:
        break;
    }
  }

  float sh_tr = 0.0f, sh_tg = 0.0f, sh_tb = 0.0f;
  const float sh_str = clampf(p.split_shadow_strength, 0.0f, 100.0f) / 100.0f;
  if (sh_str > 0.001f) {
    hue_to_rgb(p.split_shadow_hue, sh_tr, sh_tg, sh_tb);
  }
  float hl_tr = 0.0f, hl_tg = 0.0f, hl_tb = 0.0f;
  const float hl_str = clampf(p.split_highlight_strength, 0.0f, 100.0f) / 100.0f;
  if (hl_str > 0.001f) {
    hue_to_rgb(p.split_highlight_hue, hl_tr, hl_tg, hl_tb);
  }

  // Optional 1/4-res spatial buffers for Clarity, Highlight Halation, and Pro-Mist Bloom
  const bool need_spatial =
      std::fabs(clarity_amt) > 0.02f || halation_amt > 0.02f || bloom_amt > 0.02f;
  const int ds = (std::max(width, height) > 512) ? 4 : (std::max(width, height) > 128 ? 2 : 1);
  const int sw = std::max(1, (width + ds - 1) / ds);
  const int sh = std::max(1, (height + ds - 1) / ds);

  std::vector<float> luma_low;
  std::vector<float> highlight_glow;
  if (need_spatial) {
    luma_low.assign(static_cast<std::size_t>(sw) * static_cast<std::size_t>(sh), 0.0f);
    highlight_glow.assign(static_cast<std::size_t>(sw) * static_cast<std::size_t>(sh), 0.0f);
    std::vector<float> counts(static_cast<std::size_t>(sw) * static_cast<std::size_t>(sh), 0.0f);

    for (int y = 0; y < height; ++y) {
      const int sy = y / ds;
      const std::size_t src_row = static_cast<std::size_t>(y) * static_cast<std::size_t>(width);
      const std::size_t dst_row = static_cast<std::size_t>(sy) * static_cast<std::size_t>(sw);
      for (int x = 0; x < width; ++x) {
        const std::uint32_t px = argb_pixels[src_row + static_cast<std::size_t>(x)];
        const float r = static_cast<float>((px >> 16) & 0xFFU) * (1.0f / 255.0f);
        const float g = static_cast<float>((px >> 8) & 0xFFU) * (1.0f / 255.0f);
        const float b = static_cast<float>(px & 0xFFU) * (1.0f / 255.0f);
        const float l = 0.2126f * r + 0.7152f * g + 0.0722f * b;
        const std::size_t di = dst_row + static_cast<std::size_t>(x / ds);
        luma_low[di] += l;
        // True highlight extraction: only genuinely bright highlights (neon, lamps, sky) trigger glow
        const float peak = std::max(0.0f, (l * exp_gain) - 0.76f) / 0.24f;
        highlight_glow[di] += clamp01(peak * peak);
        counts[di] += 1.0f;
      }
    }
    for (std::size_t i = 0; i < counts.size(); ++i) {
      const float inv = counts[i] > 0.0f ? (1.0f / counts[i]) : 0.0f;
      luma_low[i] *= inv;
      highlight_glow[i] *= inv;
    }

    std::vector<float> scratch(luma_low.size(), 0.0f);
    if (std::fabs(clarity_amt) > 0.02f) {
      const int r_clarity = std::max(1, std::min(6, std::max(sw, sh) / 36));
      box_blur_separable(luma_low, scratch, sw, sh, r_clarity);
    }
    if (halation_amt > 0.02f || bloom_amt > 0.02f) {
      const int r_glow = std::max(2, std::min(14, std::max(sw, sh) / 18));
      box_blur_separable(highlight_glow, scratch, sw, sh, r_glow);
      box_blur_separable(highlight_glow, scratch, sw, sh, r_glow);
    }
  }

  const int grain_cell =
      p.grain_size == GrainSize::Coarse ? 3 : (p.grain_size == GrainSize::Medium ? 2 : 1);
  const float inv_w = width > 1 ? (2.0f / static_cast<float>(width - 1)) : 0.0f;
  const float inv_h = height > 1 ? (2.0f / static_cast<float>(height - 1)) : 0.0f;

  std::uint32_t clipped_count = 0;
  std::uint32_t crushed_count = 0;

  for (int y = 0; y < height; ++y) {
    const float ny = static_cast<float>(y) * inv_h - 1.0f;
    const float ny2 = ny * ny;
    const int sy = need_spatial ? std::min(sh - 1, y / ds) : 0;
    const std::size_t srow = static_cast<std::size_t>(sy) * static_cast<std::size_t>(sw);
    const std::size_t row = static_cast<std::size_t>(y) * static_cast<std::size_t>(width);

    for (int x = 0; x < width; ++x) {
      const std::uint32_t px = argb_pixels[row + static_cast<std::size_t>(x)];
      const std::uint32_t a8 = (px >> 24) & 0xFFU;
      float r = static_cast<float>((px >> 16) & 0xFFU) * (1.0f / 255.0f);
      float g = static_cast<float>((px >> 8) & 0xFFU) * (1.0f / 255.0f);
      float b = static_cast<float>(px & 0xFFU) * (1.0f / 255.0f);

      const float orig_luma = 0.2126f * r + 0.7152f * g + 0.0722f * b;

      // 1. Exposure gain + WB shift (preserve highlight headroom > 1.0 until filmic shoulder)
      r *= exp_gain * wb_r;
      g *= exp_gain * wb_g;
      b *= exp_gain * wb_b;

      // 2. Luminance-masked Highlights Recovery & Shadows Lift
      float luma = 0.2126f * r + 0.7152f * g + 0.0722f * b;
      const float shadow_mask = 1.0f - smoothstep(0.05f, 0.55f, luma);
      const float highlight_mask = smoothstep(0.45f, 0.98f, luma);

      if (std::fabs(sh_amt) > 0.001f) {
        const float lift = sh_amt * 0.38f * shadow_mask;
        r += lift;
        g += lift;
        b += lift;
      }
      if (std::fabs(hl_amt) > 0.001f) {
        const float rec = hl_amt * 0.42f * highlight_mask;
        r += rec;
        g += rec;
        b += rec;
      }

      // 3. Whites & Blacks
      if (std::fabs(wh_amt) > 0.001f) {
        const float w_mask = smoothstep(0.60f, 1.05f, luma);
        const float w_delta = wh_amt * 0.28f * w_mask;
        r += w_delta; g += w_delta; b += w_delta;
      }
      if (std::fabs(bl_amt) > 0.001f) {
        const float b_mask = 1.0f - smoothstep(0.0f, 0.35f, luma);
        const float b_delta = bl_amt * 0.24f * b_mask;
        r += b_delta; g += b_delta; b += b_delta;
      }

      // Soft highlight rolloff before contrast
      auto soft_roll = [filmic](float c) -> float {
        c = std::max(0.0f, c);
        if (filmic > 0.001f) {
          // Smooth filmic toe + shoulder S-curve
          const float shoulder = c / (1.0f + c * (0.28f * filmic));
          const float s = clamp01(shoulder);
          const float scurve = s * s * (3.0f - 2.0f * s);
          return s * (1.0f - filmic * 0.45f) + scurve * (filmic * 0.45f);
        }
        return clamp01(c);
      };
      r = soft_roll(r);
      g = soft_roll(g);
      b = soft_roll(b);

      // 4. Mid-gray contrast
      if (std::fabs(contrast_k - 1.0f) > 0.001f) {
        r = clamp01((r - 0.5f) * contrast_k + 0.5f);
        g = clamp01((g - 0.5f) * contrast_k + 0.5f);
        b = clamp01((b - 0.5f) * contrast_k + 0.5f);
      }

      // 5. Local Clarity (micro-contrast around midtones)
      if (need_spatial && std::fabs(clarity_amt) > 0.02f) {
        const int sx = std::min(sw - 1, x / ds);
        const float blur_l = luma_low[srow + static_cast<std::size_t>(sx)];
        const float detail = (orig_luma - blur_l) * clarity_amt * 0.55f;
        const float mid_mask = 1.0f - std::fabs(orig_luma * 2.0f - 1.0f);
        const float d = detail * (0.35f + 0.65f * mid_mask);
        r = clamp01(r + d);
        g = clamp01(g + d);
        b = clamp01(b + d);
      }

      // 6. Monochrome Wratten Mixer OR Vibrance + Saturation + Fujifilm Color Chrome
      luma = 0.2126f * r + 0.7152f * g + 0.0722f * b;
      if (p.monochrome) {
        const float mono = clamp01(bw_r * r + bw_g * g + bw_b * b);
        r = mono;
        g = mono;
        b = mono;
        luma = mono;
      } else {
        const float max_c = std::max(r, std::max(g, b));
        const float min_c = std::min(r, std::min(g, b));
        const float chroma = max_c - min_c;

        // Vibrance boosts muted colors more than already saturated colors
        const float eff_sat = 1.0f + sat_amt * 0.85f + vib_amt * 0.65f * (1.0f - chroma);
        if (std::fabs(eff_sat - 1.0f) > 0.001f) {
          r = clamp01(luma + (r - luma) * eff_sat);
          g = clamp01(luma + (g - luma) * eff_sat);
          b = clamp01(luma + (b - luma) * eff_sat);
        }

        // Fujifilm Color Chrome: deepens luminance of richly saturated pigments
        if (chrome_amt > 0.001f && chroma > 0.12f) {
          const float darken = 1.0f - chrome_amt * 0.30f * smoothstep(0.12f, 0.85f, chroma);
          r *= darken;
          g *= darken;
          b *= darken;
          luma = 0.2126f * r + 0.7152f * g + 0.0722f * b;
        }
      }

      // 7. Luminance-Masked Split Toning (shadows only in darks, highlights only in brights)
      if (sh_str > 0.001f) {
        const float w_sh = (1.0f - smoothstep(0.08f, 0.52f, luma)) * sh_str * 0.26f;
        r = clamp01(r * (1.0f - w_sh) + sh_tr * w_sh * (0.25f + luma));
        g = clamp01(g * (1.0f - w_sh) + sh_tg * w_sh * (0.25f + luma));
        b = clamp01(b * (1.0f - w_sh) + sh_tb * w_sh * (0.25f + luma));
      }
      if (hl_str > 0.001f) {
        const float w_hl = smoothstep(0.50f, 0.94f, luma) * hl_str * 0.22f;
        r = clamp01(r * (1.0f - w_hl) + hl_tr * w_hl);
        g = clamp01(g * (1.0f - w_hl) + hl_tg * w_hl);
        b = clamp01(b * (1.0f - w_hl) + hl_tb * w_hl);
      }

      // 8. True Pixel-Selective Halation (CineStill 800T) & Pro-Mist Bloom
      if (need_spatial && (halation_amt > 0.02f || bloom_amt > 0.02f)) {
        const int sx = std::min(sw - 1, x / ds);
        const float glow = highlight_glow[srow + static_cast<std::size_t>(sx)];
        if (glow > 0.005f) {
          if (halation_amt > 0.02f) {
            const float h_gain = glow * halation_amt * 0.58f * (1.0f - 0.55f * luma);
            r = clamp01(r + h_gain * 1.00f);
            g = clamp01(g + h_gain * 0.24f);
            b = clamp01(b + h_gain * 0.08f);
          }
          if (bloom_amt > 0.02f) {
            const float b_gain = glow * bloom_amt * 0.34f;
            r = clamp01(r + b_gain * 1.00f);
            g = clamp01(g + b_gain * 0.96f);
            b = clamp01(b + b_gain * 0.88f);
          }
        }
      }

      // 9. Fade Matte Blacks
      if (fade > 0.001f) {
        const float floor_v = fade * 0.14f;
        r = floor_v + r * (1.0f - floor_v);
        g = floor_v + g * (1.0f - floor_v);
        b = floor_v + b * (1.0f - floor_v);
      }

      // 10. Luminance-Modulated Organic Film Grain
      if (grain_amt > 0.005f) {
        const int gx = x / grain_cell;
        const int gy = y / grain_cell;
        const float n1 = hash_signed(gx, gy, 0x9E3779B9U);
        const float n2 = hash_signed(gx + 17, gy - 13, 0x85EBCA6BU);
        const float noise = n1 * (1.0f - grain_rough * 0.4f) + n2 * (grain_rough * 0.4f);
        const float mid_weight = 0.35f + 0.65f * (1.0f - std::fabs(luma * 2.0f - 1.0f));
        const float delta = noise * grain_amt * 0.11f * mid_weight;
        r = clamp01(r + delta);
        g = clamp01(g + delta);
        b = clamp01(b + delta);
      }

      // 11. Optical Radial Vignette
      if (std::fabs(vig_amt) > 0.005f) {
        const float nx = static_cast<float>(x) * inv_w - 1.0f;
        const float dist2 = nx * nx + ny2; // 0 at center, 2 at corners
        const float falloff = smoothstep(0.32f, 1.95f, dist2);
        const float v_mult = clampf(1.0f + vig_amt * 0.78f * falloff, 0.18f, 1.45f);
        r = clamp01(r * v_mult);
        g = clamp01(g * v_mult);
        b = clamp01(b * v_mult);
      }

      const std::uint32_t r8 = static_cast<std::uint32_t>(r * 255.0f + 0.5f);
      const std::uint32_t g8 = static_cast<std::uint32_t>(g * 255.0f + 0.5f);
      const std::uint32_t b8 = static_cast<std::uint32_t>(b * 255.0f + 0.5f);
      const std::uint32_t l8 = (54U * r8 + 183U * g8 + 19U * b8) >> 8;

      argb_pixels[row + static_cast<std::size_t>(x)] =
          (a8 << 24) | (r8 << 16) | (g8 << 8) | b8;

      out_stats.red[r8 >> 2]++;
      out_stats.green[g8 >> 2]++;
      out_stats.blue[b8 >> 2]++;
      out_stats.luma[l8 >> 2]++;
      if (l8 >= 245U) ++clipped_count;
      if (l8 <= 10U) ++crushed_count;
    }
  }

  out_stats.clipped_highlights_pct =
      (100.0f * static_cast<float>(clipped_count)) / static_cast<float>(total);
  out_stats.crushed_shadows_pct =
      (100.0f * static_cast<float>(crushed_count)) / static_cast<float>(total);
  return true;
}

}  // namespace obtura
