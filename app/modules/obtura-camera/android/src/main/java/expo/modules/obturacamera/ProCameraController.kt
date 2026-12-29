package expo.modules.obturacamera

import android.graphics.Rect
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.params.MeteringRectangle
import android.hardware.camera2.params.RggbChannelVector
import android.view.Surface
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Full manual Camera2 CaptureRequest builder and exposure/focus/WB controller.
 *
 * Handles:
 * - Manual ISO & Shutter Speed (`CONTROL_AE_MODE_OFF`) clamped to hardware sensor ranges
 * - Manual Focus in meters -> diopters (`CONTROL_AF_MODE_OFF` + `LENS_FOCUS_DISTANCE`)
 * - Manual White Balance Kelvin (2200K-10000K) + Tint -> `RggbChannelVector` (`COLOR_CORRECTION_GAINS`)
 * - Exposure Compensation (`CONTROL_AE_EXPOSURE_COMPENSATION`)
 * - Tap-to-Focus / Tap-to-Meter `MeteringRectangle`
 * - Optical Image Stabilization (`LENS_OPTICAL_STABILIZATION_MODE`), Noise Reduction, Edge Mode
 * - Auto Exposure Bracketing (AEB) multi-request bursts (`-1EV/0/+1EV` and `-2EV/0/+2EV`)
 */
class ProCameraController {

  data class ProCameraSettings(
    val lensId: String = "wide",
    val secondaryLensId: String? = null,
    val concurrentMode: Boolean = false,
    val iso: Int? = null,
    val shutterSpeedSec: Double? = null,
    val evCompensation: Double = 0.0,
    val focusDistanceMeters: Double? = null,
    val whiteBalanceKelvin: Int? = null,
    val whiteBalanceTint: Double = 0.0,
    val oisEnabled: Boolean = true,
    val noiseReductionMode: String = "high_quality",
    val edgeMode: String = "fast",
    val captureFormat: String = "raw_plus_jpeg",
    val bracketingMode: String = "off",
    val aspectRatio: String = "4:3",
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "lensId" to lensId,
      "secondaryLensId" to secondaryLensId,
      "concurrentMode" to concurrentMode,
      "iso" to iso,
      "shutterSpeedSec" to shutterSpeedSec,
      "evCompensation" to evCompensation,
      "focusDistanceMeters" to focusDistanceMeters,
      "whiteBalanceKelvin" to whiteBalanceKelvin,
      "whiteBalanceTint" to whiteBalanceTint,
      "oisEnabled" to oisEnabled,
      "noiseReductionMode" to noiseReductionMode,
      "edgeMode" to edgeMode,
      "captureFormat" to captureFormat,
      "bracketingMode" to bracketingMode,
      "aspectRatio" to aspectRatio,
    )

    companion object {
      fun fromMap(map: Map<String, Any?>, previous: ProCameraSettings = ProCameraSettings()): ProCameraSettings {
        fun optInt(key: String, fallback: Int?): Int? {
          if (!map.containsKey(key)) return fallback
          val v = map[key] ?: return null
          return (v as? Number)?.toInt()
        }

        fun optDouble(key: String, fallback: Double?): Double? {
          if (!map.containsKey(key)) return fallback
          val v = map[key] ?: return null
          return (v as? Number)?.toDouble()
        }

        return ProCameraSettings(
          lensId = (map["lensId"] as? String) ?: previous.lensId,
          secondaryLensId = if (map.containsKey("secondaryLensId")) {
            map["secondaryLensId"] as? String
          } else {
            previous.secondaryLensId
          },
          concurrentMode = (map["concurrentMode"] as? Boolean) ?: previous.concurrentMode,
          iso = optInt("iso", previous.iso),
          shutterSpeedSec = optDouble("shutterSpeedSec", previous.shutterSpeedSec),
          evCompensation = (optDouble("evCompensation", previous.evCompensation) ?: 0.0).coerceIn(-3.0, 3.0),
          focusDistanceMeters = optDouble("focusDistanceMeters", previous.focusDistanceMeters),
          whiteBalanceKelvin = optInt("whiteBalanceKelvin", previous.whiteBalanceKelvin)?.coerceIn(2200, 10000),
          whiteBalanceTint = (optDouble("whiteBalanceTint", previous.whiteBalanceTint) ?: 0.0).coerceIn(-50.0, 50.0),
          oisEnabled = (map["oisEnabled"] as? Boolean) ?: previous.oisEnabled,
          noiseReductionMode = (map["noiseReductionMode"] as? String) ?: previous.noiseReductionMode,
          edgeMode = (map["edgeMode"] as? String) ?: previous.edgeMode,
          captureFormat = when (val fmt = (map["captureFormat"] as? String) ?: previous.captureFormat) {
            "raw+jpeg" -> "raw_plus_jpeg"
            "raw" -> "raw_dng"
            else -> fmt
          },
          bracketingMode = (map["bracketingMode"] as? String) ?: previous.bracketingMode,
          aspectRatio = (map["aspectRatio"] as? String) ?: previous.aspectRatio,
        )
      }
    }
  }

  @Volatile var lastAutoIso: Int = 100
    private set

  @Volatile var lastAutoExposureNs: Long = 16_666_666L
    private set

  @Volatile var lastFocusDiopters: Float = 0.4f
    private set

  @Volatile var lastAperture: Float = 1.8f
    private set

  @Volatile var lastAfState: Int = CaptureResult.CONTROL_AF_STATE_INACTIVE
    private set

  @Volatile var lastAeState: Int = CaptureResult.CONTROL_AE_STATE_INACTIVE
    private set

  @Volatile var activeMeteringRect: MeteringRectangle? = null
    private set

  val previewMetadataCallback = object : CameraCaptureSession.CaptureCallback() {
    override fun onCaptureCompleted(
      session: CameraCaptureSession,
      request: CaptureRequest,
      result: TotalCaptureResult,
    ) {
      result.get(CaptureResult.SENSOR_SENSITIVITY)?.let { lastAutoIso = it }
      result.get(CaptureResult.SENSOR_EXPOSURE_TIME)?.let { lastAutoExposureNs = it }
      result.get(CaptureResult.LENS_FOCUS_DISTANCE)?.let { lastFocusDiopters = it }
      result.get(CaptureResult.LENS_APERTURE)?.let { lastAperture = it }
      result.get(CaptureResult.CONTROL_AF_STATE)?.let { lastAfState = it }
      result.get(CaptureResult.CONTROL_AE_STATE)?.let { lastAeState = it }
    }
  }

  /**
   * Applies all manual/auto controls to a Camera2 CaptureRequest.Builder, clamping every value
   * safely to the hardware ranges exposed by [characteristics].
   */
  fun applyToRequestBuilder(
    builder: CaptureRequest.Builder,
    settings: ProCameraSettings,
    characteristics: CameraCharacteristics,
    evOffsetOverride: Double = 0.0,
    isStillCapture: Boolean = false,
  ) {
    builder.set(CaptureRequest.CONTROL_MODE, CameraMetadata.CONTROL_MODE_AUTO)

    // 1. Exposure: Manual ISO/Shutter vs Auto AE + EV Compensation
    val isManualExposure = settings.iso != null || settings.shutterSpeedSec != null
    val isoRange = characteristics.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE)
    val expRange = characteristics.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE)
    val maxFrameDuration = characteristics.get(CameraCharacteristics.SENSOR_INFO_MAX_FRAME_DURATION)

    if (isManualExposure) {
      builder.set(CaptureRequest.CONTROL_AE_MODE, CameraMetadata.CONTROL_AE_MODE_OFF)

      val baseIso = settings.iso ?: lastAutoIso
      val baseExpNs = settings.shutterSpeedSec
        ?.let { (it * 1_000_000_000.0).toLong() }
        ?: lastAutoExposureNs

      // Apply AEB EV offset in manual mode by scaling exposure time first, then spilling to ISO
      var targetExpNs = (baseExpNs.toDouble() * 2.0.pow(evOffsetOverride)).toLong()
      var targetIso = baseIso

      val minExp = expRange?.lower ?: 100_000L
      val maxExp = expRange?.upper ?: 30_000_000_000L
      if (targetExpNs > maxExp) {
        val ratio = targetExpNs.toDouble() / maxExp.toDouble()
        targetExpNs = maxExp
        targetIso = (targetIso * ratio).roundToInt()
      } else if (targetExpNs < minExp) {
        val ratio = targetExpNs.toDouble() / minExp.toDouble()
        targetExpNs = minExp
        targetIso = (targetIso * ratio).roundToInt()
      }

      val clampedIso = if (isoRange != null) {
        targetIso.coerceIn(isoRange.lower, isoRange.upper)
      } else {
        targetIso.coerceIn(50, 3200)
      }
      val clampedExpNs = targetExpNs.coerceIn(minExp, maxExp)

      builder.set(CaptureRequest.SENSOR_SENSITIVITY, clampedIso)
      builder.set(CaptureRequest.SENSOR_EXPOSURE_TIME, clampedExpNs)

      if (maxFrameDuration != null) {
        val frameDuration = (clampedExpNs + 5_000_000L).coerceAtMost(maxFrameDuration)
        builder.set(CaptureRequest.SENSOR_FRAME_DURATION, frameDuration)
      }
    } else {
      builder.set(CaptureRequest.CONTROL_AE_MODE, CameraMetadata.CONTROL_AE_MODE_ON)
      val aeRange = characteristics.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)
      val aeStep = characteristics.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP)?.toDouble()
      if (aeRange != null && aeStep != null && aeStep > 0.0) {
        val totalEv = settings.evCompensation + evOffsetOverride
        val steps = (totalEv / aeStep).roundToInt().coerceIn(aeRange.lower, aeRange.upper)
        builder.set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION, steps)
      }
    }

    // 2. Focus: Manual Focus Distance (meters -> diopters) vs Continuous AF
    val minFocusDiopters = characteristics.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE) ?: 0f
    if (settings.focusDistanceMeters != null && minFocusDiopters > 0f) {
      builder.set(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_OFF)
      val diopters = metersToDiopters(settings.focusDistanceMeters, minFocusDiopters)
      builder.set(CaptureRequest.LENS_FOCUS_DISTANCE, diopters)
    } else {
      val afModes = characteristics.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: intArrayOf()
      val afMode = when {
        afModes.contains(CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE) ->
          CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE
        afModes.contains(CameraMetadata.CONTROL_AF_MODE_AUTO) ->
          CameraMetadata.CONTROL_AF_MODE_AUTO
        else -> CameraMetadata.CONTROL_AF_MODE_OFF
      }
      builder.set(CaptureRequest.CONTROL_AF_MODE, afMode)
    }

    // 3. White Balance: Manual Kelvin (2200K-10000K) + Tint -> RggbChannelVector
    if (settings.whiteBalanceKelvin != null) {
      builder.set(CaptureRequest.CONTROL_AWB_MODE, CameraMetadata.CONTROL_AWB_MODE_OFF)
      builder.set(
        CaptureRequest.COLOR_CORRECTION_MODE,
        CameraMetadata.COLOR_CORRECTION_MODE_TRANSFORM_MATRIX,
      )
      builder.set(
        CaptureRequest.COLOR_CORRECTION_GAINS,
        kelvinToRggbChannelVector(settings.whiteBalanceKelvin, settings.whiteBalanceTint),
      )
    } else {
      builder.set(CaptureRequest.CONTROL_AWB_MODE, CameraMetadata.CONTROL_AWB_MODE_AUTO)
      builder.set(
        CaptureRequest.COLOR_CORRECTION_MODE,
        if (isStillCapture) {
          CameraMetadata.COLOR_CORRECTION_MODE_HIGH_QUALITY
        } else {
          CameraMetadata.COLOR_CORRECTION_MODE_FAST
        },
      )
    }

    // 4. Metering regions from tap-to-focus / tap-to-meter
    activeMeteringRect?.let { rect ->
      val maxAfRegions = characteristics.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AF) ?: 0
      val maxAeRegions = characteristics.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AE) ?: 0
      if (maxAfRegions > 0 && settings.focusDistanceMeters == null) {
        builder.set(CaptureRequest.CONTROL_AF_REGIONS, arrayOf(rect))
      }
      if (maxAeRegions > 0 && !isManualExposure) {
        builder.set(CaptureRequest.CONTROL_AE_REGIONS, arrayOf(rect))
      }
    }

    // 5. Optical Image Stabilization (OIS)
    val oisModes = characteristics.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION) ?: intArrayOf()
    if (oisModes.contains(CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON)) {
      builder.set(
        CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE,
        if (settings.oisEnabled) {
          CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON
        } else {
          CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_OFF
        },
      )
    }

    // 6. Noise Reduction & Edge Enhancement
    val nrModes = characteristics.get(CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES) ?: intArrayOf()
    val desiredNr = when (settings.noiseReductionMode) {
      "off" -> CameraMetadata.NOISE_REDUCTION_MODE_OFF
      "minimal" -> CameraMetadata.NOISE_REDUCTION_MODE_MINIMAL
      "fast" -> CameraMetadata.NOISE_REDUCTION_MODE_FAST
      else -> if (isStillCapture) {
        CameraMetadata.NOISE_REDUCTION_MODE_HIGH_QUALITY
      } else {
        CameraMetadata.NOISE_REDUCTION_MODE_FAST
      }
    }
    if (nrModes.contains(desiredNr)) {
      builder.set(CaptureRequest.NOISE_REDUCTION_MODE, desiredNr)
    }

    val edgeModes = characteristics.get(CameraCharacteristics.EDGE_AVAILABLE_EDGE_MODES) ?: intArrayOf()
    val desiredEdge = when (settings.edgeMode) {
      "off" -> CameraMetadata.EDGE_MODE_OFF
      "high_quality" -> CameraMetadata.EDGE_MODE_HIGH_QUALITY
      else -> CameraMetadata.EDGE_MODE_FAST
    }
    if (edgeModes.contains(desiredEdge)) {
      builder.set(CaptureRequest.EDGE_MODE, desiredEdge)
    }
  }

  /**
   * Computes a sensor-space MeteringRectangle from normalized viewport coordinates [0..1].
   */
  fun setTapFocusAndMeter(
    normalizedX: Double,
    normalizedY: Double,
    characteristics: CameraCharacteristics,
  ): MeteringRectangle? {
    val activeArray: Rect = characteristics.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)
      ?: return null
    val nx = normalizedX.coerceIn(0.05, 0.95)
    val ny = normalizedY.coerceIn(0.05, 0.95)

    val halfSizeW = (activeArray.width() * 0.08).roundToInt().coerceAtLeast(32)
    val halfSizeH = (activeArray.height() * 0.08).roundToInt().coerceAtLeast(32)
    val cx = (activeArray.left + nx * activeArray.width()).roundToInt()
    val cy = (activeArray.top + ny * activeArray.height()).roundToInt()

    val left = (cx - halfSizeW).coerceIn(activeArray.left, activeArray.right - 2)
    val top = (cy - halfSizeH).coerceIn(activeArray.top, activeArray.bottom - 2)
    val right = (cx + halfSizeW).coerceIn(left + 2, activeArray.right)
    val bottom = (cy + halfSizeH).coerceIn(top + 2, activeArray.bottom)

    val rect = MeteringRectangle(
      left,
      top,
      right - left,
      bottom - top,
      MeteringRectangle.METERING_WEIGHT_MAX - 1,
    )
    activeMeteringRect = rect
    return rect
  }

  /**
   * Builds a one-shot AF trigger request (and optional AE precapture) for tap-to-focus.
   */
  fun buildTapFocusTriggerRequest(
    cameraDevice: CameraDevice,
    previewTargets: List<Surface>,
    settings: ProCameraSettings,
    characteristics: CameraCharacteristics,
    lockAe: Boolean = false,
  ): CaptureRequest {
    val builder = cameraDevice.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
    previewTargets.forEach { builder.addTarget(it) }
    applyToRequestBuilder(builder, settings, characteristics, isStillCapture = false)
    if (settings.focusDistanceMeters == null) {
      builder.set(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_AUTO)
      builder.set(CaptureRequest.CONTROL_AF_TRIGGER, CameraMetadata.CONTROL_AF_TRIGGER_START)
    }
    if (lockAe && settings.iso == null && settings.shutterSpeedSec == null) {
      builder.set(CaptureRequest.CONTROL_AE_LOCK, true)
    }
    return builder.build()
  }

  /**
   * Builds a single capture request or an AEB Exposure Bracketing burst (`-1EV/0/+1EV` or `-2EV/0/+2EV`).
   */
  fun buildStillCaptureRequests(
    cameraDevice: CameraDevice,
    captureTargets: List<Surface>,
    settings: ProCameraSettings,
    characteristics: CameraCharacteristics,
    jpegOrientation: Int = 90,
  ): List<Pair<Double, CaptureRequest>> {
    val evOffsets = when (settings.bracketingMode) {
      "aeb_1ev" -> listOf(-1.0, 0.0, 1.0)
      "aeb_2ev" -> listOf(-2.0, 0.0, 2.0)
      else -> listOf(0.0)
    }

    return evOffsets.mapIndexed { index, evOffset ->
      val builder = cameraDevice.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE)
      captureTargets.forEach { builder.addTarget(it) }
      applyToRequestBuilder(
        builder = builder,
        settings = settings,
        characteristics = characteristics,
        evOffsetOverride = evOffset,
        isStillCapture = true,
      )
      builder.set(CaptureRequest.JPEG_ORIENTATION, jpegOrientation)
      builder.set(CaptureRequest.JPEG_QUALITY, 96.toByte())
      builder.setTag(index)
      evOffset to builder.build()
    }
  }

  companion object {
    /**
     * Converts focus distance in meters to Camera2 diopters (`1 / meters`, `0f` for infinity).
     */
    fun metersToDiopters(meters: Double, maxDiopters: Float): Float {
      if (!meters.isFinite() || meters <= 0.0 || meters >= 500.0) return 0f
      val diopters = (1.0 / meters).toFloat()
      return diopters.coerceIn(0f, maxDiopters)
    }

    /**
     * Converts manual White Balance Kelvin (2200K-10000K) and green/magenta Tint (-50..+50)
     * into Camera2 `RggbChannelVector` gains matching Obtura's TypeScript `kelvinToRgbGains`.
     *
     * Follows photographer WB convention:
     * - Higher Kelvin target (e.g. 8000K shade) boosts Red and reduces Blue (warmer look in daylight).
     * - Lower Kelvin target (e.g. 2800K tungsten) boosts Blue and reduces Red (cooler look in daylight).
     * - Neutral daylight (5500K, tint 0) yields ~[1.0, 1.0, 1.0, 1.0] normalized around green.
     */
    fun kelvinToRggbChannelVector(kelvin: Int, tint: Double = 0.0): RggbChannelVector {
      val k = kelvin.coerceIn(2200, 10000).toDouble()
      val t = tint.coerceIn(-50.0, 50.0)

      val illuminant = planckianRgb(k)
      val refDaylight = planckianRgb(5500.0)

      // Inverse illuminant ratio relative to 5500K reference
      val invR = refDaylight[0] / illuminant[0].coerceAtLeast(0.05)
      val invG = refDaylight[1] / illuminant[1].coerceAtLeast(0.05)
      val invB = refDaylight[2] / illuminant[2].coerceAtLeast(0.05)

      // Tint: +magenta reduces green gain relative to R/B; -green boosts green gain
      val tintScale = 2.0.pow(-t / 100.0)
      val rawR = invR / invG
      val rawG = 1.0 * tintScale
      val rawB = invB / invG

      val minChannel = minOf(rawR, rawG, rawB).coerceAtLeast(0.25)
      val r = (rawR / minChannel).toFloat().coerceIn(0.5f, 4.0f)
      val g = (rawG / minChannel).toFloat().coerceIn(0.5f, 4.0f)
      val b = (rawB / minChannel).toFloat().coerceIn(0.5f, 4.0f)
      return RggbChannelVector(r, g, g, b)
    }

    /**
     * Tanner Helland Planckian locus RGB approximation (normalized 0..1).
     */
    private fun planckianRgb(kelvin: Double): DoubleArray {
      val temp = kelvin / 100.0
      val red = if (temp <= 66.0) {
        255.0
      } else {
        (329.698727446 * (temp - 60.0).pow(-0.1332047592)).coerceIn(0.0, 255.0)
      }
      val green = if (temp <= 66.0) {
        (99.4708025861 * ln(temp) - 161.1195681661).coerceIn(0.0, 255.0)
      } else {
        (288.1221695283 * (temp - 60.0).pow(-0.0755148492)).coerceIn(0.0, 255.0)
      }
      val blue = when {
        temp >= 66.0 -> 255.0
        temp <= 19.0 -> 0.0
        else -> (138.5177312231 * ln(temp - 10.0) - 305.0447927307).coerceIn(0.0, 255.0)
      }
      return doubleArrayOf(red / 255.0, green / 255.0, blue / 255.0)
    }
  }
}
