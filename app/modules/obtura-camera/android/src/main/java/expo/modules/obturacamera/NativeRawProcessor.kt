package expo.modules.obturacamera

import android.util.Log

/**
 * JNI bridge into `libobtura_telemetry.so` (`raw_processor.cpp`) for native C++20 RAW & Film
 * Recipe pixel rendering and 64-bin RGB/Luma histogram extraction.
 */
internal object NativeRawProcessor {
  private const val TAG = "ObturaRawProcessor"

  val isAvailable: Boolean = try {
    System.loadLibrary("obtura_telemetry")
    true
  } catch (error: UnsatisfiedLinkError) {
    Log.w(TAG, "libobtura_telemetry unavailable for RAW renderer", error)
    false
  }

  external fun processPixels(
    pixels: IntArray,
    width: Int,
    height: Int,
    params: FloatArray,
    histOutput: IntArray,
    clipOutput: FloatArray,
  ): Boolean
}
