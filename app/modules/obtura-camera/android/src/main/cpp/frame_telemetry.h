#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace obtura {

struct Plane {
  const std::uint8_t* data;
  std::size_t size;
  int row_stride;
  int pixel_stride;
};

inline constexpr std::size_t kBinsPerChannel = 64;
inline constexpr std::size_t kSamples = 4 * kBinsPerChannel;
inline constexpr std::size_t kHighlights = kSamples + 1;
inline constexpr std::size_t kShadows = kSamples + 2;
inline constexpr std::size_t kLumaSum = kSamples + 3;
inline constexpr std::size_t kGradientSum = kSamples + 4;
inline constexpr std::size_t kGradients = kSamples + 5;
using FrameTelemetry = std::array<std::int64_t, kSamples + 6>;

// Invalid or incomplete planes return false before dereferencing their bytes.
bool analyze_yuv_frame(int width, int height, const Plane& y, const Plane& u,
                       const Plane& v, FrameTelemetry& output);

}  // namespace obtura
