#include <cassert>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <vector>

#include "../raw_processor.h"

static std::uint32_t make_argb(int r, int g, int b) {
  return 0xFF000000U | (static_cast<std::uint32_t>(r) << 16) |
         (static_cast<std::uint32_t>(g) << 8) | static_cast<std::uint32_t>(b);
}

int main() {
  // 1. Neutral identity preserves exact pixels and computes accurate histogram
  {
    std::vector<std::uint32_t> px(64 * 64, make_argb(120, 140, 160));
    const auto orig = px;
    obtura::RawParams p;
    obtura::RawHistogramStats stats;
    assert(obtura::process_argb_image(px.data(), 64, 64, p, stats));
    assert(px == orig);
    std::uint32_t sum = 0;
    for (auto b : stats.luma) sum += b;
    assert(sum == 64U * 64U);
  }

  // 2. Exposure EV brightens midtones
  {
    std::vector<std::uint32_t> px(32 * 32, make_argb(80, 80, 80));
    obtura::RawParams p;
    p.exposure_ev = 1.0f;
    obtura::RawHistogramStats stats;
    assert(obtura::process_argb_image(px.data(), 32, 32, p, stats));
    const int r = static_cast<int>((px[0] >> 16) & 0xFFU);
    assert(r > 140);
  }

  // 3. Monochrome with Red Wratten filter makes R==G==B and darkens blue sky vs red brick
  {
    std::vector<std::uint32_t> px(2, 0);
    px[0] = make_argb(200, 40, 40);  // red
    px[1] = make_argb(40, 60, 210);  // blue sky
    obtura::RawParams p;
    p.monochrome = true;
    p.bw_filter = obtura::BwFilter::Red;
    obtura::RawHistogramStats stats;
    assert(obtura::process_argb_image(px.data(), 2, 1, p, stats));
    const int r0 = (px[0] >> 16) & 0xFF;
    const int g0 = (px[0] >> 8) & 0xFF;
    const int b0 = px[0] & 0xFF;
    const int r1 = (px[1] >> 16) & 0xFF;
    assert(r0 == g0 && g0 == b0);
    assert(r0 > r1 + 50);
  }

  // 4. Pixel-selective Halation blooms red-orange around bright lamp, NOT on dark scenes without lamps
  {
    const int W = 48, H = 48;
    std::vector<std::uint32_t> dark_only(W * H, make_argb(18, 20, 24));
    std::vector<std::uint32_t> with_lamp(W * H, make_argb(18, 20, 24));
    for (int y = 20; y < 28; ++y) {
      for (int x = 20; x < 28; ++x) {
        with_lamp[y * W + x] = make_argb(255, 255, 255);
      }
    }
    obtura::RawParams p;
    p.halation = 80.0f;
    obtura::RawHistogramStats s1, s2;
    assert(obtura::process_argb_image(dark_only.data(), W, H, p, s1));
    assert(obtura::process_argb_image(with_lamp.data(), W, H, p, s2));
    // Adjacent pixel to lamp gets warm red halation glow
    const int adj_r = (with_lamp[24 * W + 18] >> 16) & 0xFF;
    const int adj_b = with_lamp[24 * W + 18] & 0xFF;
    const int dark_r = (dark_only[24 * W + 18] >> 16) & 0xFF;
    assert(adj_r > dark_r + 12);
    assert(adj_r > adj_b + 8);
  }

  // 5. Negative vignette darkens corners relative to center
  {
    const int W = 64, H = 64;
    std::vector<std::uint32_t> px(W * H, make_argb(180, 180, 180));
    obtura::RawParams p;
    p.vignette = -70.0f;
    obtura::RawHistogramStats stats;
    assert(obtura::process_argb_image(px.data(), W, H, p, stats));
    const int center_r = (px[(H / 2) * W + (W / 2)] >> 16) & 0xFF;
    const int corner_r = (px[0] >> 16) & 0xFF;
    assert(center_r > corner_r + 30);
  }

  std::cout << "raw_processor_test: ALL 5 C++ TESTS PASSED\n";
  return 0;
}
