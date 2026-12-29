#include <jni.h>
#include <cstdint>
#include <vector>

#include "raw_processor.h"

extern "C" JNIEXPORT jboolean JNICALL
Java_expo_modules_obturacamera_NativeRawProcessor_processPixels(
    JNIEnv* env,
    jobject,
    jintArray pixels_array,
    jint width,
    jint height,
    jfloatArray params_array,
    jintArray hist_output,
    jfloatArray clip_output) {
  if (pixels_array == nullptr || params_array == nullptr || hist_output == nullptr ||
      clip_output == nullptr || width <= 0 || height <= 0) {
    return JNI_FALSE;
  }

  const jsize pixel_count = env->GetArrayLength(pixels_array);
  if (pixel_count != width * height || env->GetArrayLength(params_array) < 27 ||
      env->GetArrayLength(hist_output) < 256 || env->GetArrayLength(clip_output) < 2) {
    return JNI_FALSE;
  }

  jfloat raw_p[27];
  env->GetFloatArrayRegion(params_array, 0, 27, raw_p);

  obtura::RawParams params;
  params.exposure_ev = raw_p[0];
  params.contrast = raw_p[1];
  params.highlights = raw_p[2];
  params.shadows = raw_p[3];
  params.whites = raw_p[4];
  params.blacks = raw_p[5];
  params.filmic_curve = raw_p[6];
  params.temp_shift = raw_p[7];
  params.tint_shift = raw_p[8];
  params.vibrance = raw_p[9];
  params.saturation = raw_p[10];
  params.color_chrome = raw_p[11];
  params.monochrome = raw_p[12] >= 0.5f;
  params.bw_filter = static_cast<obtura::BwFilter>(static_cast<int>(raw_p[13] + 0.5f));
  params.split_shadow_hue = raw_p[14];
  params.split_shadow_strength = raw_p[15];
  params.split_highlight_hue = raw_p[16];
  params.split_highlight_strength = raw_p[17];
  params.clarity = raw_p[18];
  params.grain_amount = raw_p[19];
  params.grain_size = static_cast<obtura::GrainSize>(static_cast<int>(raw_p[20] + 0.5f));
  params.grain_roughness = raw_p[21];
  params.halation = raw_p[22];
  params.bloom = raw_p[23];
  params.vignette = raw_p[24];
  params.fade_blacks = raw_p[25];
  params.chromatic_aberration = raw_p[26];

  jboolean is_copy = JNI_FALSE;
  jint* pixels = env->GetIntArrayElements(pixels_array, &is_copy);
  if (pixels == nullptr) {
    return JNI_FALSE;
  }

  obtura::RawHistogramStats stats;
  const bool ok = obtura::process_argb_image(
      reinterpret_cast<std::uint32_t*>(pixels), width, height, params, stats);

  env->ReleaseIntArrayElements(pixels_array, pixels, ok ? 0 : JNI_ABORT);
  if (!ok) {
    return JNI_FALSE;
  }

  jint hist_flat[256];
  for (int i = 0; i < 64; ++i) {
    hist_flat[i] = static_cast<jint>(stats.luma[i]);
    hist_flat[64 + i] = static_cast<jint>(stats.red[i]);
    hist_flat[128 + i] = static_cast<jint>(stats.green[i]);
    hist_flat[192 + i] = static_cast<jint>(stats.blue[i]);
  }
  env->SetIntArrayRegion(hist_output, 0, 256, hist_flat);

  jfloat clips[2] = {stats.clipped_highlights_pct, stats.crushed_shadows_pct};
  env->SetFloatArrayRegion(clip_output, 0, 2, clips);
  return JNI_TRUE;
}
