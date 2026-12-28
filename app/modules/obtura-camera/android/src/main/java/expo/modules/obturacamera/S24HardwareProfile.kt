package expo.modules.obturacamera

import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.os.Build
import android.util.Size
import kotlin.math.hypot
import kotlin.math.roundToInt

/**
 * Enumerates Camera2 logical and physical lenses, computes true 35mm-equivalent focal lengths
 * from sensor physical dimensions, detects RAW/DNG + OIS + manual sensor ranges, and discovers
 * both Android 11+ concurrent camera device sets and logical multi-camera physical pairs.
 *
 * Tuned for Samsung Galaxy S24 family (SM-S921x / SM-S926x / SM-S928x) with graceful fallback
 * on any Android 11+ device.
 */
object S24HardwareProfile {
  private const val FULL_FRAME_DIAGONAL_MM = 43.2666153

  data class LensProfile(
    val id: String,
    val label: String,
    val cameraId: String,
    val logicalCameraId: String,
    val physicalCameraId: String?,
    val facing: String,
    val focalLengthMm: Double,
    val equiv35mm: Int,
    val aperture: Double,
    val sensorWidthMm: Double,
    val sensorHeightMm: Double,
    val maxWidth: Int,
    val maxHeight: Int,
    val megapixels: Double,
    val rawSupported: Boolean,
    val rawWidth: Int?,
    val rawHeight: Int?,
    val manualSensorSupported: Boolean,
    val isoMin: Int,
    val isoMax: Int,
    val exposureMinSec: Double,
    val exposureMaxSec: Double,
    val minFocusDistanceDiopters: Double,
    val hyperfocalDistanceDiopters: Double,
    val oisSupported: Boolean,
    val hardwareLevel: String,
    val aeCompMinEv: Double,
    val aeCompMaxEv: Double,
    val aeCompStepEv: Double,
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "id" to id,
      "label" to label,
      "cameraId" to cameraId,
      "logicalCameraId" to logicalCameraId,
      "physicalCameraId" to physicalCameraId,
      "facing" to facing,
      "focalLengthMm" to focalLengthMm,
      "equiv35mm" to equiv35mm,
      "aperture" to aperture,
      "sensorWidthMm" to sensorWidthMm,
      "sensorHeightMm" to sensorHeightMm,
      "maxWidth" to maxWidth,
      "maxHeight" to maxHeight,
      "megapixels" to megapixels,
      "rawSupported" to rawSupported,
      "rawWidth" to rawWidth,
      "rawHeight" to rawHeight,
      "manualSensorSupported" to manualSensorSupported,
      "isoRange" to listOf(isoMin, isoMax),
      "exposureRangeSec" to listOf(exposureMinSec, exposureMaxSec),
      "minFocusDistanceMeters" to if (minFocusDistanceDiopters > 0.0001) {
        (1.0 / minFocusDistanceDiopters)
      } else {
        null
      },
      "minFocusDistanceDiopters" to minFocusDistanceDiopters,
      "hyperfocalDistanceDiopters" to hyperfocalDistanceDiopters,
      "oisSupported" to oisSupported,
      "hardwareLevel" to hardwareLevel,
      "aeCompRangeEv" to listOf(aeCompMinEv, aeCompMaxEv),
      "aeCompStepEv" to aeCompStepEv,
    )
  }

  data class ConcurrentPairInfo(
    val id: String,
    val primaryLensId: String,
    val secondaryLensId: String,
    val primaryCameraId: String,
    val secondaryCameraId: String,
    val mode: String, // "concurrent_device" | "logical_substream"
    val logicalCameraId: String?,
    val label: String,
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "id" to id,
      "primaryLensId" to primaryLensId,
      "secondaryLensId" to secondaryLensId,
      "primaryCameraId" to primaryCameraId,
      "secondaryCameraId" to secondaryCameraId,
      "mode" to mode,
      "logicalCameraId" to logicalCameraId,
      "label" to label,
    )
  }

  data class Capabilities(
    val platform: String,
    val isSimulated: Boolean,
    val deviceManufacturer: String,
    val deviceModel: String,
    val isGalaxyS24Family: Boolean,
    val apiLevel: Int,
    val hardwareLevel: String,
    val supportsRaw: Boolean,
    val supportsManualSensor: Boolean,
    val supportsConcurrentCameras: Boolean,
    val lenses: List<LensProfile>,
    val concurrentPairs: List<ConcurrentPairInfo>,
  ) {
    fun findLens(lensId: String): LensProfile? = lenses.firstOrNull { it.id == lensId }
      ?: lenses.firstOrNull { it.id == "wide" }
      ?: lenses.firstOrNull()

    fun findConcurrentPair(primaryLensId: String, secondaryLensId: String): ConcurrentPairInfo? =
      concurrentPairs.firstOrNull {
        (it.primaryLensId == primaryLensId && it.secondaryLensId == secondaryLensId) ||
          (it.primaryLensId == secondaryLensId && it.secondaryLensId == primaryLensId)
      }

    fun toMap(): Map<String, Any?> = mapOf(
      "platform" to platform,
      "isSimulated" to isSimulated,
      "deviceManufacturer" to deviceManufacturer,
      "deviceModel" to deviceModel,
      "isGalaxyS24Family" to isGalaxyS24Family,
      "apiLevel" to apiLevel,
      "hardwareLevel" to hardwareLevel,
      "supportsRaw" to supportsRaw,
      "supportsManualSensor" to supportsManualSensor,
      "supportsConcurrentCameras" to supportsConcurrentCameras,
      "lenses" to lenses.map { it.toMap() },
      "concurrentPairs" to concurrentPairs.map { it.toMap() },
    )
  }

  private data class RawCandidate(
    val cameraId: String,
    val logicalCameraId: String,
    val physicalCameraId: String?,
    val facing: Int,
    val focalLengthMm: Double,
    val equiv35mm: Int,
    val aperture: Double,
    val sensorWidthMm: Double,
    val sensorHeightMm: Double,
    val maxJpegSize: Size,
    val maxRawSize: Size?,
    val rawSupported: Boolean,
    val manualSensorSupported: Boolean,
    val isoMin: Int,
    val isoMax: Int,
    val exposureMinSec: Double,
    val exposureMaxSec: Double,
    val minFocusDiopters: Double,
    val hyperfocalDiopters: Double,
    val oisSupported: Boolean,
    val hardwareLevel: String,
    val hardwareRank: Int,
    val aeCompMinEv: Double,
    val aeCompMaxEv: Double,
    val aeCompStepEv: Double,
  )

  fun inspect(context: Context): Capabilities {
    val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    val candidates = mutableListOf<RawCandidate>()
    val seenIds = mutableSetOf<String>()

    val logicalIds = try {
      manager.cameraIdList.toList()
    } catch (_: Exception) {
      emptyList()
    }

    for (logicalId in logicalIds) {
      val logicalChars = safeCharacteristics(manager, logicalId) ?: continue
      val physicalIds = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        logicalChars.physicalCameraIds.orEmpty()
      } else {
        emptySet()
      }

      if (physicalIds.isNotEmpty()) {
        for (physId in physicalIds) {
          val physChars = safeCharacteristics(manager, physId) ?: continue
          val candidate = extractCandidate(
            cameraId = physId,
            logicalCameraId = logicalId,
            physicalCameraId = physId,
            chars = physChars,
            fallbackLogicalChars = logicalChars,
          )
          if (seenIds.add("phys:$logicalId:$physId")) {
            candidates.add(candidate)
          }
        }
      }

      val logicalCandidate = extractCandidate(
        cameraId = logicalId,
        logicalCameraId = logicalId,
        physicalCameraId = null,
        chars = logicalChars,
        fallbackLogicalChars = null,
      )
      if (seenIds.add("logical:$logicalId")) {
        candidates.add(logicalCandidate)
      }
    }

    val mappedLenses = mapSemanticLenses(candidates)
    val concurrentPairs = discoverConcurrentPairs(manager, mappedLenses)
    val bestLevel = mappedLenses.maxByOrNull { hardwareRank(it.hardwareLevel) }?.hardwareLevel ?: "LIMITED"

    val model = Build.MODEL.orEmpty()
    val manufacturer = Build.MANUFACTURER.orEmpty()
    val isS24 = manufacturer.equals("samsung", ignoreCase = true) &&
      (model.startsWith("SM-S921", ignoreCase = true) ||
        model.startsWith("SM-S926", ignoreCase = true) ||
        model.startsWith("SM-S928", ignoreCase = true) ||
        model.contains("S24", ignoreCase = true))

    return Capabilities(
      platform = "android",
      isSimulated = false,
      deviceManufacturer = manufacturer.ifBlank { "Android" },
      deviceModel = model.ifBlank { "Android Camera2 Device" },
      isGalaxyS24Family = isS24,
      apiLevel = Build.VERSION.SDK_INT,
      hardwareLevel = bestLevel,
      supportsRaw = mappedLenses.any { it.rawSupported },
      supportsManualSensor = mappedLenses.any { it.manualSensorSupported },
      supportsConcurrentCameras = concurrentPairs.isNotEmpty(),
      lenses = mappedLenses,
      concurrentPairs = concurrentPairs,
    )
  }

  private fun safeCharacteristics(manager: CameraManager, cameraId: String): CameraCharacteristics? =
    try {
      manager.getCameraCharacteristics(cameraId)
    } catch (_: Exception) {
      null
    }

  private fun extractCandidate(
    cameraId: String,
    logicalCameraId: String,
    physicalCameraId: String?,
    chars: CameraCharacteristics,
    fallbackLogicalChars: CameraCharacteristics?,
  ): RawCandidate {
    val facing = chars.get(CameraCharacteristics.LENS_FACING) ?: CameraCharacteristics.LENS_FACING_BACK
    val focalLengthMm = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)
      ?.firstOrNull()?.toDouble() ?: 4.8
    val sensorSize = chars.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
    val sensorW = sensorSize?.width?.toDouble()?.takeIf { it > 0.5 } ?: 6.4
    val sensorH = sensorSize?.height?.toDouble()?.takeIf { it > 0.5 } ?: 4.8
    val sensorDiag = hypot(sensorW, sensorH)
    val cropFactor = if (sensorDiag > 0.5) FULL_FRAME_DIAGONAL_MM / sensorDiag else 5.0
    val equiv35mm = (focalLengthMm * cropFactor).roundToInt().coerceIn(10, 400)

    val aperture = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES)
      ?.firstOrNull()?.toDouble() ?: 2.0

    val capabilities = chars.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)
      ?.toSet().orEmpty()
    val fallbackCapabilities = fallbackLogicalChars
      ?.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)?.toSet().orEmpty()

    val rawCapable = capabilities.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW) ||
      (physicalCameraId != null && fallbackCapabilities.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW))
    val manualCapable = capabilities.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR) ||
      fallbackCapabilities.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR)

    val streamMap = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
    val jpegSizes = streamMap?.getOutputSizes(ImageFormat.JPEG).orEmpty()
    val maxJpeg = jpegSizes.maxByOrNull { it.width.toLong() * it.height.toLong() } ?: Size(4000, 3000)

    val rawSizes = streamMap?.getOutputSizes(ImageFormat.RAW_SENSOR).orEmpty()
    val maxRaw = rawSizes.maxByOrNull { it.width.toLong() * it.height.toLong() }

    val isoRange = chars.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE)
      ?: fallbackLogicalChars?.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE)
    val isoMin = isoRange?.lower ?: 50
    val isoMax = isoRange?.upper ?: 3200

    val expRange = chars.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE)
      ?: fallbackLogicalChars?.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE)
    val expMinSec = (expRange?.lower ?: 100_000L).toDouble() / 1_000_000_000.0
    val expMaxSec = (expRange?.upper ?: 30_000_000_000L).toDouble() / 1_000_000_000.0

    val minFocus = chars.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE)?.toDouble() ?: 0.0
    val hyperfocal = chars.get(CameraCharacteristics.LENS_INFO_HYPERFOCAL_DISTANCE)?.toDouble() ?: 0.0

    val oisModes = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION) ?: intArrayOf()
    val oisSupported = oisModes.contains(CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON)

    val hwLevelCode = chars.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL)
      ?: CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LIMITED
    val hwLevelName = hardwareLevelName(hwLevelCode)

    val aeRange = chars.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)
    val aeStep = chars.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP)?.toDouble() ?: (1.0 / 3.0)
    val aeMinEv = (aeRange?.lower ?: -12) * aeStep
    val aeMaxEv = (aeRange?.upper ?: 12) * aeStep

    return RawCandidate(
      cameraId = cameraId,
      logicalCameraId = logicalCameraId,
      physicalCameraId = physicalCameraId,
      facing = facing,
      focalLengthMm = (focalLengthMm * 100.0).roundToInt() / 100.0,
      equiv35mm = equiv35mm,
      aperture = (aperture * 100.0).roundToInt() / 100.0,
      sensorWidthMm = (sensorW * 100.0).roundToInt() / 100.0,
      sensorHeightMm = (sensorH * 100.0).roundToInt() / 100.0,
      maxJpegSize = maxJpeg,
      maxRawSize = maxRaw,
      rawSupported = rawCapable && maxRaw != null,
      manualSensorSupported = manualCapable,
      isoMin = isoMin,
      isoMax = isoMax,
      exposureMinSec = expMinSec,
      exposureMaxSec = expMaxSec,
      minFocusDiopters = minFocus,
      hyperfocalDiopters = hyperfocal,
      oisSupported = oisSupported,
      hardwareLevel = hwLevelName,
      hardwareRank = hardwareRank(hwLevelName),
      aeCompMinEv = (aeMinEv * 10.0).roundToInt() / 10.0,
      aeCompMaxEv = (aeMaxEv * 10.0).roundToInt() / 10.0,
      aeCompStepEv = (aeStep * 1000.0).roundToInt() / 1000.0,
    )
  }

  /**
   * Maps discovered rear/front cameras to semantic IDs: ultrawide, wide, tele3x, front.
   * Prefers direct RAW/manual-capable lenses with highest resolution and hardware level.
   */
  private fun mapSemanticLenses(candidates: List<RawCandidate>): List<LensProfile> {
    if (candidates.isEmpty()) return emptyList()

    val rear = candidates.filter { it.facing == CameraCharacteristics.LENS_FACING_BACK }
    val front = candidates.filter { it.facing == CameraCharacteristics.LENS_FACING_FRONT }

    fun score(c: RawCandidate): Long {
      var s = c.hardwareRank.toLong() * 10_000_000L
      if (c.rawSupported) s += 5_000_000L
      if (c.manualSensorSupported) s += 2_000_000L
      if (c.oisSupported) s += 1_000_000L
      if (c.physicalCameraId == null) s += 500_000L // Prefer directly openable camera when specs tie
      s += (c.maxJpegSize.width.toLong() * c.maxJpegSize.height.toLong()) / 10_000L
      return s
    }

    val chosen = linkedMapOf<String, RawCandidate>()

    val ultrawide = rear.filter { it.equiv35mm in 10..19 }.maxByOrNull { score(it) }
    val wide = rear.filter { it.equiv35mm in 20..42 }.maxByOrNull { score(it) }
    val tele = rear.filter { it.equiv35mm >= 48 }.maxByOrNull { score(it) }
    val selfie = front.maxByOrNull { score(it) }

    if (ultrawide != null) chosen["ultrawide"] = ultrawide
    if (wide != null) chosen["wide"] = wide
    if (tele != null) chosen["tele3x"] = tele

    // Graceful fallback for generic non-S24 Android devices whose focal length metadata differs
    if (!chosen.containsKey("wide") && rear.isNotEmpty()) {
      chosen["wide"] = rear.maxBy { score(it) }
    }
    if (selfie != null) chosen["front"] = selfie

    val orderedIds = listOf("ultrawide", "wide", "tele3x", "front")
    return orderedIds.mapNotNull { id ->
      val c = chosen[id] ?: return@mapNotNull null
      val mp = ((c.maxJpegSize.width.toDouble() * c.maxJpegSize.height.toDouble()) / 1_000_000.0 * 10.0)
        .roundToInt() / 10.0
      val label = when (id) {
        "ultrawide" -> "Ultra Wide ${c.equiv35mm}mm"
        "wide" -> "Wide ${c.equiv35mm}mm"
        "tele3x" -> "Tele 3x ${c.equiv35mm}mm"
        "front" -> "Front ${c.equiv35mm}mm"
        else -> "${c.equiv35mm}mm"
      }
      LensProfile(
        id = id,
        label = label,
        cameraId = c.cameraId,
        logicalCameraId = c.logicalCameraId,
        physicalCameraId = c.physicalCameraId,
        facing = if (c.facing == CameraCharacteristics.LENS_FACING_FRONT) "front" else "back",
        focalLengthMm = c.focalLengthMm,
        equiv35mm = c.equiv35mm,
        aperture = c.aperture,
        sensorWidthMm = c.sensorWidthMm,
        sensorHeightMm = c.sensorHeightMm,
        maxWidth = c.maxJpegSize.width,
        maxHeight = c.maxJpegSize.height,
        megapixels = mp,
        rawSupported = c.rawSupported,
        rawWidth = c.maxRawSize?.width,
        rawHeight = c.maxRawSize?.height,
        manualSensorSupported = c.manualSensorSupported,
        isoMin = c.isoMin,
        isoMax = c.isoMax,
        exposureMinSec = c.exposureMinSec,
        exposureMaxSec = c.exposureMaxSec,
        minFocusDistanceDiopters = c.minFocusDiopters,
        hyperfocalDistanceDiopters = c.hyperfocalDiopters,
        oisSupported = c.oisSupported,
        hardwareLevel = c.hardwareLevel,
        aeCompMinEv = c.aeCompMinEv,
        aeCompMaxEv = c.aeCompMaxEv,
        aeCompStepEv = c.aeCompStepEv,
      )
    }
  }

  private fun discoverConcurrentPairs(
    manager: CameraManager,
    lenses: List<LensProfile>,
  ): List<ConcurrentPairInfo> {
    val pairs = mutableListOf<ConcurrentPairInfo>()
    val seenKeys = mutableSetOf<String>()
    val byLogicalId = lenses.groupBy { it.logicalCameraId }
    val byCameraId = lenses.associateBy { it.cameraId }

    // 1. Android 11+ CameraManager.getConcurrentCameraIds() independent concurrent CameraDevice pairs
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val concurrentSets = try {
        manager.concurrentCameraIds
      } catch (_: Exception) {
        emptySet()
      }

      for (idSet in concurrentSets) {
        val ids = idSet.toList()
        for (i in ids.indices) {
          for (j in i + 1 until ids.size) {
            val lensA = byCameraId[ids[i]] ?: byLogicalId[ids[i]]?.firstOrNull() ?: continue
            val lensB = byCameraId[ids[j]] ?: byLogicalId[ids[j]]?.firstOrNull() ?: continue
            if (lensA.id == lensB.id) continue

            val (primary, secondary) = orderPair(lensA, lensB)
            val key = "${primary.id}+${secondary.id}"
            if (seenKeys.add(key)) {
              pairs.add(
                ConcurrentPairInfo(
                  id = key,
                  primaryLensId = primary.id,
                  secondaryLensId = secondary.id,
                  primaryCameraId = primary.logicalCameraId,
                  secondaryCameraId = secondary.logicalCameraId,
                  mode = "concurrent_device",
                  logicalCameraId = null,
                  label = "${primary.label} + ${secondary.label} (Dual Device)",
                )
              )
            }
          }
        }
      }
    }

    // 2. Logical Multi-Camera physical sub-stream pairs (OutputConfiguration.setPhysicalCameraId)
    for ((logicalId, group) in byLogicalId) {
      val physicalMembers = group.filter { it.physicalCameraId != null }
      if (physicalMembers.size < 2) continue
      for (i in physicalMembers.indices) {
        for (j in i + 1 until physicalMembers.size) {
          val (primary, secondary) = orderPair(physicalMembers[i], physicalMembers[j])
          val key = "${primary.id}+${secondary.id}"
          if (seenKeys.add(key)) {
            pairs.add(
              ConcurrentPairInfo(
                id = key,
                primaryLensId = primary.id,
                secondaryLensId = secondary.id,
                primaryCameraId = primary.physicalCameraId!!,
                secondaryCameraId = secondary.physicalCameraId!!,
                mode = "logical_substream",
                logicalCameraId = logicalId,
                label = "${primary.label} + ${secondary.label} (Multi-Cam)",
              )
            )
          }
        }
      }
    }

    return pairs
  }

  private fun orderPair(a: LensProfile, b: LensProfile): Pair<LensProfile, LensProfile> {
    if (a.id == "wide") return a to b
    if (b.id == "wide") return b to a
    if (a.facing == "back" && b.facing == "front") return a to b
    if (b.facing == "back" && a.facing == "front") return b to a
    return if (a.equiv35mm <= b.equiv35mm) a to b else b to a
  }

  private fun hardwareLevelName(code: Int): String = when (code) {
    CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_3 -> "LEVEL_3"
    CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_FULL -> "FULL"
    CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LIMITED -> "LIMITED"
    CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LEGACY -> "LEGACY"
    CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_EXTERNAL -> "EXTERNAL"
    else -> "LIMITED"
  }

  private fun hardwareRank(name: String): Int = when (name) {
    "LEVEL_3" -> 5
    "FULL" -> 4
    "LIMITED" -> 3
    "EXTERNAL" -> 2
    else -> 1
  }
}
