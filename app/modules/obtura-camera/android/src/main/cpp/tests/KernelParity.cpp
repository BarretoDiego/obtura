#include "frame_telemetry.h"

#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <random>
#include <vector>

namespace {

using obtura::FrameTelemetry;
using obtura::Plane;

void print_case(const char* name, int width, int height, const Plane& y,
                const Plane& u, const Plane& v) {
  FrameTelemetry out;
  out.fill(-1);
  const bool ok = obtura::analyze_yuv_frame(width, height, y, u, v, out);
  std::printf("%s ok=%d", name, ok ? 1 : 0);
  for (const std::int64_t value : out) {
    std::printf(" %lld", static_cast<long long>(value));
  }
  std::printf("\n");
}

std::vector<std::uint8_t> make_bytes(std::size_t size, std::uint32_t seed) {
  std::mt19937 rng(seed);
  std::vector<std::uint8_t> bytes(size);
  for (auto& byte : bytes) {
    byte = static_cast<std::uint8_t>(rng());
  }
  return bytes;
}

std::size_t plane_capacity(int width, int height, int row_stride, int pixel_stride) {
  return static_cast<std::size_t>(height - 1) * row_stride +
         static_cast<std::size_t>(width - 1) * pixel_stride + 1;
}

void add_planar(const char* name, int width, int height, int y_row, int y_pixel,
                int uv_row, int uv_pixel, std::uint32_t seed) {
  const int cw = width / 2 + width % 2;
  const int ch = height / 2 + height % 2;
  auto y = make_bytes(plane_capacity(width, height, y_row, y_pixel), seed);
  auto u = make_bytes(plane_capacity(cw, ch, uv_row, uv_pixel), seed + 1);
  auto v = make_bytes(plane_capacity(cw, ch, uv_row + 7, uv_pixel), seed + 2);
  const Plane py{y.data(), y.size(), y_row, y_pixel};
  const Plane pu{u.data(), u.size(), uv_row, uv_pixel};
  const Plane pv{v.data(), v.size(), uv_row + 7, uv_pixel};
  print_case(name, width, height, py, pu, pv);
}

void add_interleaved(const char* name, int width, int height, int y_row, int uv_row,
                     std::uint32_t seed) {
  const int cw = width / 2 + width % 2;
  const int ch = height / 2 + height % 2;
  auto y = make_bytes(plane_capacity(width, height, y_row, 1), seed);
  // V starts at byte 0 and U at byte 1 of the shared buffer (semi-planar NV21-like).
  const std::size_t uv_size =
      static_cast<std::size_t>(ch - 1) * uv_row +
      static_cast<std::size_t>(cw - 1) * 2 + 2;
  auto uv = make_bytes(uv_size, seed + 1);
  const Plane py{y.data(), y.size(), y_row, 1};
  const Plane pu{uv.data() + 1, uv.size() - 1, uv_row, 2};
  const Plane pv{uv.data(), uv.size(), uv_row, 2};
  print_case(name, width, height, py, pu, pv);
}

}  // namespace

int main() {
  add_planar("dense-33x17-planar", 33, 17, 33, 1, 17, 1, 11);
  add_planar("dense-1x1", 1, 1, 1, 1, 1, 1, 5);
  add_planar("dense-16x16", 16, 16, 16, 1, 8, 1, 23);
  add_planar("padded-320x240-planar", 320, 240, 320 + 24, 1,
             (320 + 1) / 2 + 12, 1, 29);
  add_planar("odd-321x241-yps2-uvp1", 321, 241, 321 * 2 + 24, 2,
             (321 + 1) / 2 + 4, 1, 71);
  add_planar("odd-321x241-uvp2", 321, 241, 321 + 24, 1,
             (321 + 1) / 2 * 2 + 4, 2, 73);
  add_planar("odd-127x95-planar", 127, 95, 127 + 5, 1, 64 + 3, 1, 14);
  add_planar("planar-33x17-uvp2", 33, 17, 33 + 4, 1, 17 * 2 + 3, 2, 91);
  add_interleaved("interleaved-320x240", 320, 240, 320 + 16, 320 + 16, 52);
  add_interleaved("interleaved-64x66", 64, 66, 64, 64, 61);
  add_interleaved("interleaved-33x17", 33, 17, 33, 33, 67);

  // A truncated plane must be rejected without writing telemetry.
  auto y = make_bytes(plane_capacity(33, 17, 33, 1), 3);
  auto u = make_bytes(plane_capacity(17, 9, 17, 1), 4);
  auto v = make_bytes(plane_capacity(17, 9, 17, 1), 6);
  const Plane py{y.data(), 10, 33, 1};
  const Plane pu{u.data(), u.size(), 17, 1};
  const Plane pv{v.data(), v.size(), 17, 1};
  print_case("truncated-y", 33, 17, py, pu, pv);
  return 0;
}
