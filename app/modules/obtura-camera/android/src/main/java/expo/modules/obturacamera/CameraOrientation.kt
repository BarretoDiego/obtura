package expo.modules.obturacamera

import android.hardware.camera2.CameraCharacteristics
import android.view.Surface

internal fun displayRotationDegrees(rotation: Int?): Int = when (rotation) {
  Surface.ROTATION_90 -> 90
  Surface.ROTATION_180 -> 180
  Surface.ROTATION_270 -> 270
  else -> 0
}

internal fun imageOrientationDegrees(
  characteristics: CameraCharacteristics,
  displayDegrees: Int,
): Int {
  val sensorDegrees = characteristics.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0
  val isFront = characteristics.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
  val correction = if (isFront) displayDegrees else -displayDegrees
  return (sensorDegrees + correction + 360) % 360
}
