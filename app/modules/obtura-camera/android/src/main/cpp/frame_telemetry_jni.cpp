#include <jni.h>
#include <algorithm>

#include "frame_telemetry.h"

namespace {

obtura::Plane make_plane(JNIEnv* env, jobject buffer, jint limit, jint row, jint pixel) {
  const auto* data = static_cast<const std::uint8_t*>(env->GetDirectBufferAddress(buffer));
  const jlong capacity = env->GetDirectBufferCapacity(buffer);
  if (data == nullptr || limit <= 0 || limit > capacity) {
    return {nullptr, 0, 0, 0};
  }
  return {data, static_cast<std::size_t>(limit), row, pixel};
}

}  // namespace

extern "C" JNIEXPORT jboolean JNICALL
Java_expo_modules_obturacamera_NativeFrameTelemetry_accumulate(
    JNIEnv* env, jobject, jint width, jint height, jobject y_buffer, jint y_limit,
    jint y_row, jint y_pixel, jobject u_buffer, jint u_limit, jint u_row, jint u_pixel,
    jobject v_buffer, jint v_limit, jint v_row, jint v_pixel, jlongArray result) {
  obtura::FrameTelemetry stats;
  if (env->GetArrayLength(result) != static_cast<jsize>(stats.size())) {
    return JNI_FALSE;
  }
  const auto y = make_plane(env, y_buffer, y_limit, y_row, y_pixel);
  const auto u = make_plane(env, u_buffer, u_limit, u_row, u_pixel);
  const auto v = make_plane(env, v_buffer, v_limit, v_row, v_pixel);
  if (!obtura::analyze_yuv_frame(width, height, y, u, v, stats)) {
    return JNI_FALSE;
  }

  std::array<jlong, stats.size()> java_stats;
  std::copy(stats.begin(), stats.end(), java_stats.begin());
  env->SetLongArrayRegion(result, 0, static_cast<jsize>(java_stats.size()), java_stats.data());
  return JNI_TRUE;
}
