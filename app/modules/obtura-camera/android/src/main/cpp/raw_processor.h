#pragma once

#include <array>
#include <cstdint>

namespace obtura {

enum class BwFilter : int {
  None = 0,
  Red = 1,
  Orange = 2,
  Yellow = 3,
  Green = 4,
};

enum class GrainSize : int {
  Fine = 0,
  Medium = 1,
  Coarse = 2,
};

struct RawParams {
  float exposure_ev = 0.0f;           // -3.0 .. +3.0
  float contrast = 0.0f;              // -100 .. +100
  float highlights = 0.0f;            // -100 .. +100
  float shadows = 0.0f;               // -100 .. +100
  float whites = 0.0f;                // -100 .. +100
  float blacks = 0.0f;                // -100 .. +100
  float filmic_curve = 0.0f;          // 0 .. 100
  float temp_shift = 0.0f;            // -100 .. +100
  float tint_shift = 0.0f;            // -100 .. +100
  float vibrance = 0.0f;              // -100 .. +100
  float saturation = 0.0f;            // -100 .. +100
  float color_chrome = 0.0f;          // 0 .. 100
  bool monochrome = false;
  BwFilter bw_filter = BwFilter::None;
  float split_shadow_hue = 0.0f;      // 0 .. 360
  float split_shadow_strength = 0.0f; // 0 .. 100
  float split_highlight_hue = 0.0f;   // 0 .. 360
  float split_highlight_strength = 0.0f; // 0 .. 100
  float clarity = 0.0f;               // -100 .. +100
  float grain_amount = 0.0f;          // 0 .. 100
  GrainSize grain_size = GrainSize::Fine;
  float grain_roughness = 0.0f;       // 0 .. 100
  float halation = 0.0f;              // 0 .. 100
  float bloom = 0.0f;                 // 0 .. 100
  float vignette = 0.0f;              // -100 .. +100
  float fade_blacks = 0.0f;           // 0 .. 100
  float chromatic_aberration = 0.0f;  // 0 .. 100
};

struct RawHistogramStats {
  std::array<std::uint32_t, 64> luma{};
  std::array<std::uint32_t, 64> red{};
  std::array<std::uint32_t, 64> green{};
  std::array<std::uint32_t, 64> blue{};
  float clipped_highlights_pct = 0.0f;
  float crushed_shadows_pct = 0.0f;
};

/**
 * Processes an in-place ARGB_8888 pixel buffer (`0xAARRGGBB` in host uint32_t as returned by
 * Android `Bitmap.getPixels` / `setPixels`) with the full 27-parameter Obtura RAW & Film Recipe
 * pipeline, computing 64-bin Luma/RGB histograms and clipping telemetry in the final pass.
 */
bool process_argb_image(
    std::uint32_t* argb_pixels,
    int width,
    int height,
    const RawParams& params,
    RawHistogramStats& out_stats);

}  // namespace obtura
