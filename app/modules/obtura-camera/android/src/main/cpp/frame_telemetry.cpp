#include "frame_telemetry.h"

#include <algorithm>
#include <cstdlib>

namespace obtura {
namespace {

bool contains_plane(const Plane& plane, int width, int height) {
  if (plane.data == nullptr || plane.row_stride <= 0 || plane.pixel_stride <= 0) {
    return false;
  }
  const auto last_column = static_cast<std::uint64_t>(width - 1) * plane.pixel_stride;
  const auto last_row = static_cast<std::uint64_t>(height - 1) * plane.row_stride;
  return last_column < static_cast<std::uint64_t>(plane.row_stride) &&
         last_row + last_column < plane.size;
}

const std::uint8_t* row_start(const Plane& plane, int row) {
  return plane.data + static_cast<std::size_t>(row) * plane.row_stride;
}

}  // namespace

bool analyze_yuv_frame(int width, int height, const Plane& y, const Plane& u,
                       const Plane& v, FrameTelemetry& output) {
  if (width <= 0 || height <= 0) {
    return false;
  }
  const int chroma_width = width / 2 + width % 2;
  const int chroma_height = height / 2 + height % 2;
  if (!contains_plane(y, width, height) ||
      !contains_plane(u, chroma_width, chroma_height) ||
      !contains_plane(v, chroma_width, chroma_height)) {
    return false;
  }

  output.fill(0);
  for (int row = 0; row < chroma_height; ++row) {
    const auto* y_row = row_start(y, row * 2);
    const auto* u_row = row_start(u, row);
    const auto* v_row = row_start(v, row);
    for (int col = 0; col < chroma_width; ++col) {
      const auto luma = static_cast<int>(y_row[static_cast<std::size_t>(col) * 2 * y.pixel_stride]);
      const int cb = u_row[static_cast<std::size_t>(col) * u.pixel_stride] - 128;
      const int cr = v_row[static_cast<std::size_t>(col) * v.pixel_stride] - 128;
      // Arithmetic shift matches Kotlin's signed shr for negative chroma products.
      const int red = std::clamp(luma + ((359 * cr) >> 8), 0, 255);
      const int green = std::clamp(luma - ((88 * cb + 183 * cr) >> 8), 0, 255);
      const int blue = std::clamp(luma + ((454 * cb) >> 8), 0, 255);
      ++output[luma / 4];
      ++output[kBinsPerChannel + red / 4];
      ++output[2 * kBinsPerChannel + green / 4];
      ++output[3 * kBinsPerChannel + blue / 4];
      output[kHighlights] += luma >= 248;
      output[kShadows] += luma <= 7;
      output[kLumaSum] += luma;
    }
  }
  output[kSamples] = static_cast<std::int64_t>(chroma_width) * chroma_height;

  const int left = std::max(1, width / 4);
  const int right = std::min(width - 2, static_cast<int>(3LL * width / 4));
  const int top = std::max(1, height / 4);
  const int bottom = std::min(height - 2, static_cast<int>(3LL * height / 4));
  for (int row = top; row < bottom; row += 2) {
    const auto* before = row_start(y, row - 1);
    const auto* current = row_start(y, row);
    const auto* after = row_start(y, row + 1);
    for (int col = left; col < right; col += 2) {
      const auto prev = static_cast<std::size_t>(col - 1) * y.pixel_stride;
      const auto center = prev + y.pixel_stride;
      const auto next = center + y.pixel_stride;
      const int dx = before[next] - before[prev] + 2 * (current[next] - current[prev])
                   + after[next] - after[prev];
      const int dy = after[prev] - before[prev] + 2 * (after[center] - before[center])
                   + after[next] - before[next];
      output[kGradientSum] += std::abs(dx) + std::abs(dy);
      ++output[kGradients];
    }
  }
  return true;
}

}  // namespace obtura
