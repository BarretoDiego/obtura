#include "frame_telemetry.h"

#include <algorithm>
#include <cstdlib>

#if (defined(__ARM_NEON) || defined(__aarch64__)) && \
    !defined(OBTURA_TELEMETRY_FORCE_SCALAR)
#include <arm_neon.h>
#define OBTURA_TELEMETRY_HAVE_NEON 1
#else
#define OBTURA_TELEMETRY_HAVE_NEON 0
#endif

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

inline int clamp255(int value) {
  value = value < 0 ? 0 : value;
  return value > 255 ? 255 : value;
}

template <typename Counter>
void accumulate_row_scalar(const Plane& y, const Plane& u, const Plane& v, int row,
                           int start_col, int count,
                           Counter (*hist)[kBinsPerChannel],
                           std::int64_t& highlights, std::int64_t& shadows,
                           std::int64_t& luma_sum) {
  const auto* y_row = y.data + static_cast<std::size_t>(row * 2) * y.row_stride;
  const auto* u_row = u.data + static_cast<std::size_t>(row) * u.row_stride;
  const auto* v_row = v.data + static_cast<std::size_t>(row) * v.row_stride;
  const int y_step = y.pixel_stride * 2;
  const int u_step = u.pixel_stride;
  const int v_step = v.pixel_stride;
  std::int64_t high = highlights;
  std::int64_t low = shadows;
  std::int64_t sum = luma_sum;
  const int end_col = start_col + count;
  int col = start_col;
  for (; col + 3 < end_col; col += 4) {
    for (int k = 0; k < 4; ++k) {
      const int c = col + k;
      const int luma = y_row[static_cast<std::size_t>(c) * y_step];
      const int cb = static_cast<int>(u_row[static_cast<std::size_t>(c) * u_step]) - 128;
      const int cr = static_cast<int>(v_row[static_cast<std::size_t>(c) * v_step]) - 128;
      const int red = clamp255(luma + ((359 * cr) >> 8));
      const int green = clamp255(luma - ((88 * cb + 183 * cr) >> 8));
      const int blue = clamp255(luma + ((454 * cb) >> 8));
      ++hist[0][luma >> 2];
      ++hist[1][red >> 2];
      ++hist[2][green >> 2];
      ++hist[3][blue >> 2];
      high += luma >= 248;
      low += luma <= 7;
      sum += luma;
    }
  }
  for (; col < end_col; ++col) {
    const int luma = y_row[static_cast<std::size_t>(col) * y_step];
    const int cb = static_cast<int>(u_row[static_cast<std::size_t>(col) * u_step]) - 128;
    const int cr = static_cast<int>(v_row[static_cast<std::size_t>(col) * v_step]) - 128;
    const int red = clamp255(luma + ((359 * cr) >> 8));
    const int green = clamp255(luma - ((88 * cb + 183 * cr) >> 8));
    const int blue = clamp255(luma + ((454 * cb) >> 8));
    ++hist[0][luma >> 2];
    ++hist[1][red >> 2];
    ++hist[2][green >> 2];
    ++hist[3][blue >> 2];
    high += luma >= 248;
    low += luma <= 7;
    sum += luma;
  }
  highlights = high;
  shadows = low;
  luma_sum = sum;
}

template <typename Counter>
void accumulate_histograms_scalar(const Plane& y, const Plane& u, const Plane& v,
                                  int chroma_width, int chroma_height,
                                  Counter (*hist)[kBinsPerChannel],
                                  std::int64_t& highlights, std::int64_t& shadows,
                                  std::int64_t& luma_sum) {
  for (int row = 0; row < chroma_height; ++row) {
    accumulate_row_scalar<Counter>(y, u, v, row, 0, chroma_width, hist,
                                   highlights, shadows, luma_sum);
  }
}

#if OBTURA_TELEMETRY_HAVE_NEON

// Chunk length keeps all per-chunk vector accumulators far from overflow.
inline constexpr int kVectorChunkSamples = 16 * 1024;

inline void rgb_bins_8(uint8x8_t luma8, uint8x8_t u8, uint8x8_t v8,
                       uint8x8_t& r_bin, uint8x8_t& g_bin, uint8x8_t& b_bin) {
  const int16x8_t luma = vreinterpretq_s16_u16(vmovl_u8(luma8));
  const int16x8_t cb = vsubq_s16(vreinterpretq_s16_u16(vmovl_u8(u8)), vdupq_n_s16(128));
  const int16x8_t cr = vsubq_s16(vreinterpretq_s16_u16(vmovl_u8(v8)), vdupq_n_s16(128));

  // Exact identities using arithmetic shift floor:
  //   (359 * cr) >> 8 == cr + ((103 * cr) >> 8)
  //   (88 * cb + 183 * cr) >> 8 == cr + ((88 * cb - 73 * cr) >> 8)
  //   (454 * cb) >> 8 == cb + ((198 * cb) >> 8)
  // All intermediates fit in signed 16-bit lanes without overflow.
  const int16x8_t r = vminq_s16(
      vmaxq_s16(vaddq_s16(vaddq_s16(luma, cr),
                          vshrq_n_s16(vmulq_s16(cr, vdupq_n_s16(103)), 8)),
                vdupq_n_s16(0)),
      vdupq_n_s16(255));
  const int16x8_t g = vminq_s16(
      vmaxq_s16(vsubq_s16(vsubq_s16(luma, cr),
                          vshrq_n_s16(vsubq_s16(vmulq_s16(cb, vdupq_n_s16(88)),
                                                vmulq_s16(cr, vdupq_n_s16(73))),
                                      8)),
                vdupq_n_s16(0)),
      vdupq_n_s16(255));
  const int16x8_t b = vminq_s16(
      vmaxq_s16(vaddq_s16(vaddq_s16(luma, cb),
                          vshrq_n_s16(vmulq_s16(cb, vdupq_n_s16(198)), 8)),
                vdupq_n_s16(0)),
      vdupq_n_s16(255));

  r_bin = vmovn_u16(vreinterpretq_u16_s16(vshrq_n_s16(r, 2)));
  g_bin = vmovn_u16(vreinterpretq_u16_s16(vshrq_n_s16(g, 2)));
  b_bin = vmovn_u16(vreinterpretq_u16_s16(vshrq_n_s16(b, 2)));
}

template <int Lane>
inline void update_bins_lane(std::uint32_t* luma_hist, std::uint32_t* red_hist,
                             std::uint32_t* green_hist, std::uint32_t* blue_hist,
                             uint8x16_t luma_bins, uint8x16_t red_bins,
                             uint8x16_t green_bins, uint8x16_t blue_bins) {
  ++luma_hist[vgetq_lane_u8(luma_bins, Lane)];
  ++red_hist[vgetq_lane_u8(red_bins, Lane)];
  ++green_hist[vgetq_lane_u8(green_bins, Lane)];
  ++blue_hist[vgetq_lane_u8(blue_bins, Lane)];
}

template <int UStride, int VStride>
void accumulate_row_neon(const Plane& y, const Plane& u, const Plane& v, int row,
                         int chroma_width, const std::uint8_t* y_end,
                         const std::uint8_t* u_end, const std::uint8_t* v_end,
                         std::uint32_t hist[8][kBinsPerChannel],
                         std::int64_t& highlights, std::int64_t& shadows,
                         std::int64_t& luma_sum) {
  const auto* y_row = y.data + static_cast<std::size_t>(row * 2) * y.row_stride;
  const auto* u_row = u.data + static_cast<std::size_t>(row) * u.row_stride;
  const auto* v_row = v.data + static_cast<std::size_t>(row) * v.row_stride;
  const std::size_t y_avail =
      std::min(static_cast<std::size_t>(y.row_stride),
               static_cast<std::size_t>(y_end - y_row));
  const std::size_t u_avail =
      std::min(static_cast<std::size_t>(u.row_stride),
               static_cast<std::size_t>(u_end - u_row));
  const std::size_t v_avail =
      std::min(static_cast<std::size_t>(v.row_stride),
               static_cast<std::size_t>(v_end - v_row));

  int max_start = chroma_width - 16;
  constexpr std::size_t kULoad = 16 * UStride;
  constexpr std::size_t kVLoad = 16 * VStride;
  if (max_start < 0 || y_avail < 32 || u_avail < kULoad || v_avail < kVLoad) {
    max_start = -1;
  } else {
    const int max_y = static_cast<int>((y_avail - 32) / 2);
    const int max_u = static_cast<int>(u_avail / UStride) - 16;
    const int max_v = static_cast<int>(v_avail / VStride) - 16;
    max_start = std::min(std::min(max_start, max_y), std::min(max_u, max_v));
  }
  const int vector_limit = max_start >= 0 ? (max_start / 16 + 1) * 16 : 0;

  auto* h0 = hist[0];
  auto* h1 = hist[1];
  auto* h2 = hist[2];
  auto* h3 = hist[3];
  auto* h4 = hist[4];
  auto* h5 = hist[5];
  auto* h6 = hist[6];
  auto* h7 = hist[7];
  std::int64_t high = highlights;
  std::int64_t low = shadows;
  std::int64_t sum = luma_sum;

  for (int chunk_start = 0; chunk_start < vector_limit;
       chunk_start += kVectorChunkSamples) {
    const int chunk_end = std::min(vector_limit, chunk_start + kVectorChunkSamples);
    const uint8x16_t c247 = vdupq_n_u8(247);
    const uint8x16_t c8 = vdupq_n_u8(8);
    const uint8x16_t c1 = vdupq_n_u8(1);
    uint16x8_t high_acc = vdupq_n_u16(0);
    uint16x8_t low_acc = vdupq_n_u16(0);
    uint32x4_t sum_acc = vdupq_n_u32(0);

    for (int col = chunk_start; col < chunk_end; col += 16) {
      const uint8x16x2_t y_pair = vld2q_u8(y_row + 2 * col);
      const uint8x16_t luma16 = y_pair.val[0];
      uint8x16_t u16vec;
      uint8x16_t v16vec;
      if constexpr (UStride == 1) {
        u16vec = vld1q_u8(u_row + col);
      } else {
        u16vec = vld2q_u8(u_row + 2 * col).val[0];
      }
      if constexpr (VStride == 1) {
        v16vec = vld1q_u8(v_row + col);
      } else {
        v16vec = vld2q_u8(v_row + 2 * col).val[0];
      }
      uint8x8_t r_lo, g_lo, b_lo, r_hi, g_hi, b_hi;
      rgb_bins_8(vget_low_u8(luma16), vget_low_u8(u16vec), vget_low_u8(v16vec),
                 r_lo, g_lo, b_lo);
      rgb_bins_8(vget_high_u8(luma16), vget_high_u8(u16vec), vget_high_u8(v16vec),
                 r_hi, g_hi, b_hi);

      const uint8x16_t luma_bins = vshrq_n_u8(luma16, 2);
      const uint8x16_t high_mask = vminq_u8(vqsubq_u8(luma16, c247), c1);
      const uint8x16_t low_mask = vminq_u8(vqsubq_u8(c8, luma16), c1);
      high_acc = vpadalq_u8(high_acc, high_mask);
      low_acc = vpadalq_u8(low_acc, low_mask);
      const uint16x8_t luma_lo = vmovl_u8(vget_low_u8(luma16));
      const uint16x8_t luma_hi = vmovl_u8(vget_high_u8(luma16));
      sum_acc = vpadalq_u16(sum_acc, vaddq_u16(luma_lo, luma_hi));

      const uint8x16_t r_bins = vcombine_u8(r_lo, r_hi);
      const uint8x16_t g_bins = vcombine_u8(g_lo, g_hi);
      const uint8x16_t b_bins = vcombine_u8(b_lo, b_hi);
      update_bins_lane<0>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<1>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<2>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<3>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<4>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<5>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<6>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<7>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<8>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<9>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<10>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<11>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<12>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<13>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<14>(h0, h1, h2, h3, luma_bins, r_bins, g_bins, b_bins);
      update_bins_lane<15>(h4, h5, h6, h7, luma_bins, r_bins, g_bins, b_bins);
    }

    std::uint16_t high_lanes[8];
    std::uint16_t low_lanes[8];
    std::uint32_t sum_lanes[4];
    vst1q_u16(high_lanes, high_acc);
    vst1q_u16(low_lanes, low_acc);
    vst1q_u32(sum_lanes, sum_acc);
    for (int i = 0; i < 8; ++i) {
      high += high_lanes[i];
      low += low_lanes[i];
    }
    for (int i = 0; i < 4; ++i) {
      sum += sum_lanes[i];
    }
  }
  highlights = high;
  shadows = low;
  luma_sum = sum;

  if (vector_limit < chroma_width) {
    accumulate_row_scalar<std::uint32_t>(y, u, v, row, vector_limit,
                                         chroma_width - vector_limit, hist,
                                         highlights, shadows, luma_sum);
  }
}

inline int16x8_t widen_low(uint8x16_t x) {
  return vreinterpretq_s16_u16(vmovl_u8(vget_low_u8(x)));
}

inline int16x8_t widen_high(uint8x16_t x) {
  return vreinterpretq_s16_u16(vmovl_u8(vget_high_u8(x)));
}

inline void sobel_block_8(int16x8_t bprev, int16x8_t bcenter, int16x8_t bnext,
                          int16x8_t cprev, int16x8_t cnext,
                          int16x8_t aprev, int16x8_t acenter, int16x8_t anext,
                          int32x4_t& acc) {
  const int16x8_t dx = vaddq_s16(
      vaddq_s16(vsubq_s16(bnext, bprev), vshlq_n_s16(vsubq_s16(cnext, cprev), 1)),
      vsubq_s16(anext, aprev));
  const int16x8_t dy = vaddq_s16(
      vaddq_s16(vsubq_s16(aprev, bprev), vshlq_n_s16(vsubq_s16(acenter, bcenter), 1)),
      vsubq_s16(anext, bnext));
  const int16x8_t sum = vaddq_s16(vabsq_s16(dx), vabsq_s16(dy));
  acc = vpadalq_s16(acc, sum);
}

inline void load_sobel_row(const std::uint8_t* row_ptr, int col, uint8x16_t& prev,
                           uint8x16_t& center, uint8x16_t& next) {
  const std::uint8_t* p = row_ptr + col - 1;
  const uint8x16x2_t pair = vld2q_u8(p);
  prev = pair.val[0];
  center = pair.val[1];
  next = vextq_u8(prev, vdupq_n_u8(p[32]), 1);
}
#endif

void accumulate_histograms_dispatch(const Plane& y, const Plane& u, const Plane& v,
                                    int chroma_width, int chroma_height,
                                    std::uint32_t hist[8][kBinsPerChannel],
                                    std::int64_t& highlights, std::int64_t& shadows,
                                    std::int64_t& luma_sum) {
#if OBTURA_TELEMETRY_HAVE_NEON
  if (y.pixel_stride == 1 && u.pixel_stride == 1 && v.pixel_stride == 1) {
    const std::uint8_t* y_end = y.data + y.size;
    const std::uint8_t* u_end = u.data + u.size;
    const std::uint8_t* v_end = v.data + v.size;
    for (int row = 0; row < chroma_height; ++row) {
      accumulate_row_neon<1, 1>(y, u, v, row, chroma_width, y_end, u_end, v_end,
                                hist, highlights, shadows, luma_sum);
    }
    return;
  }
  if (y.pixel_stride == 1 && u.pixel_stride == 2 && v.pixel_stride == 2) {
    const std::uint8_t* y_end = y.data + y.size;
    const std::uint8_t* u_end = u.data + u.size;
    const std::uint8_t* v_end = v.data + v.size;
    for (int row = 0; row < chroma_height; ++row) {
      accumulate_row_neon<2, 2>(y, u, v, row, chroma_width, y_end, u_end, v_end,
                                hist, highlights, shadows, luma_sum);
    }
    return;
  }
#endif
  accumulate_histograms_scalar<std::uint32_t>(y, u, v, chroma_width, chroma_height,
                                               hist, highlights, shadows, luma_sum);
}

void accumulate_sobel_scalar(const Plane& y, int width, int height,
                             std::int64_t& gradient_sum, std::int64_t& gradients) {
  const int left = std::max(1, width / 4);
  const int right = std::min(width - 2, static_cast<int>(3LL * width / 4));
  const int top = std::max(1, height / 4);
  const int bottom = std::min(height - 2, static_cast<int>(3LL * height / 4));
  if (right <= left || bottom <= top) {
    gradient_sum = 0;
    gradients = 0;
    return;
  }
  const int cols = (right - left + 1) / 2;
  const int rows = (bottom - top + 1) / 2;
  gradients = static_cast<std::int64_t>(cols) * rows;
  const int ps = y.pixel_stride;
  std::int64_t sum = 0;
  for (int row = top; row < bottom; row += 2) {
    const auto* before = y.data + static_cast<std::size_t>(row - 1) * y.row_stride;
    const auto* current = before + y.row_stride;
    const auto* after = current + y.row_stride;
    int col = left;
    for (; col + 7 < right; col += 8) {
      for (int k = 0; k < 4; ++k) {
        const std::size_t prev = static_cast<std::size_t>(col - 1 + k * 2) * ps;
        const std::size_t center = prev + ps;
        const std::size_t next = center + ps;
        const int dx = before[next] - before[prev] + 2 * (current[next] - current[prev])
                     + after[next] - after[prev];
        const int dy = after[prev] - before[prev] + 2 * (after[center] - before[center])
                     + after[next] - before[next];
        sum += std::abs(dx) + std::abs(dy);
      }
    }
    for (; col < right; col += 2) {
      const std::size_t prev = static_cast<std::size_t>(col - 1) * ps;
      const std::size_t center = prev + ps;
      const std::size_t next = center + ps;
      const int dx = before[next] - before[prev] + 2 * (current[next] - current[prev])
                   + after[next] - after[prev];
      const int dy = after[prev] - before[prev] + 2 * (after[center] - before[center])
                   + after[next] - before[next];
      sum += std::abs(dx) + std::abs(dy);
    }
  }
  gradient_sum = sum;
}

void accumulate_sobel(const Plane& y, int width, int height,
                      std::int64_t& gradient_sum, std::int64_t& gradients) {
#if OBTURA_TELEMETRY_HAVE_NEON
  if (y.pixel_stride == 1 && width <= 4000000) {
    const int left = std::max(1, width / 4);
    const int right = std::min(width - 2, static_cast<int>(3LL * width / 4));
    const int top = std::max(1, height / 4);
    const int bottom = std::min(height - 2, static_cast<int>(3LL * height / 4));
    if (right <= left || bottom <= top) {
      gradient_sum = 0;
      gradients = 0;
      return;
    }
    const int cols = (right - left + 1) / 2;
    const int rows = (bottom - top + 1) / 2;
    gradients = static_cast<std::int64_t>(cols) * rows;
    std::int64_t sum = 0;
    for (int row = top; row < bottom; row += 2) {
      const auto* before = y.data + static_cast<std::size_t>(row - 1) * y.row_stride;
      const auto* current = before + y.row_stride;
      const auto* after = current + y.row_stride;
      int32x4_t acc = vdupq_n_s32(0);
      int col = left;
      for (; col + 31 <= right; col += 32) {
        uint8x16_t bp, bc, bn, cp, cc, cn, ap, ac, an;
        load_sobel_row(before, col, bp, bc, bn);
        load_sobel_row(current, col, cp, cc, cn);
        load_sobel_row(after, col, ap, ac, an);
        sobel_block_8(widen_low(bp), widen_low(bc), widen_low(bn),
                      widen_low(cp), widen_low(cn),
                      widen_low(ap), widen_low(ac), widen_low(an), acc);
        sobel_block_8(widen_high(bp), widen_high(bc), widen_high(bn),
                      widen_high(cp), widen_high(cn),
                      widen_high(ap), widen_high(ac), widen_high(an), acc);
      }
      std::int32_t lane_sum[4];
      vst1q_s32(lane_sum, acc);
      sum += static_cast<std::int64_t>(lane_sum[0]) + lane_sum[1] + lane_sum[2] + lane_sum[3];
      for (; col < right; col += 2) {
        const std::size_t prev = static_cast<std::size_t>(col - 1);
        const std::size_t center = prev + 1;
        const std::size_t next = center + 1;
        const int dx = before[next] - before[prev] + 2 * (current[next] - current[prev])
                     + after[next] - after[prev];
        const int dy = after[prev] - before[prev] + 2 * (after[center] - before[center])
                     + after[next] - before[next];
        sum += std::abs(dx) + std::abs(dy);
      }
    }
    gradient_sum = sum;
    return;
  }
#endif
  accumulate_sobel_scalar(y, width, height, gradient_sum, gradients);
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

  const std::uint64_t sample_count =
      static_cast<std::uint64_t>(chroma_width) * chroma_height;
  if (sample_count > 0xffffffffULL) {
    std::int64_t hist[4][kBinsPerChannel] = {};
    std::int64_t highlights = 0, shadows = 0, luma_sum = 0;
    accumulate_histograms_scalar<std::int64_t>(y, u, v, chroma_width, chroma_height,
                                               hist, highlights, shadows, luma_sum);
    for (std::size_t ch = 0; ch < 4; ++ch) {
      for (std::size_t bin = 0; bin < kBinsPerChannel; ++bin) {
        output[ch * kBinsPerChannel + bin] = hist[ch][bin];
      }
    }
    output[kSamples] = static_cast<std::int64_t>(sample_count);
    output[kHighlights] = highlights;
    output[kShadows] = shadows;
    output[kLumaSum] = luma_sum;
  } else {
    std::uint32_t hist[8][kBinsPerChannel] = {};
    std::int64_t highlights = 0, shadows = 0, luma_sum = 0;
    accumulate_histograms_dispatch(y, u, v, chroma_width, chroma_height, hist,
                                   highlights, shadows, luma_sum);
    for (std::size_t ch = 0; ch < 4; ++ch) {
      for (std::size_t bin = 0; bin < kBinsPerChannel; ++bin) {
        output[ch * kBinsPerChannel + bin] = hist[ch][bin] + hist[ch + 4][bin];
      }
    }
    output[kSamples] = static_cast<std::int64_t>(sample_count);
    output[kHighlights] = highlights;
    output[kShadows] = shadows;
    output[kLumaSum] = luma_sum;
  }

  std::int64_t gradient_sum = 0;
  std::int64_t gradients = 0;
  accumulate_sobel(y, width, height, gradient_sum, gradients);
  output[kGradientSum] = gradient_sum;
  output[kGradients] = gradients;
  return true;
}

}  // namespace obtura
