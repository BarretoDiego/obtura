package expo.modules.obturacamera

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureFailure
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * Manages single-camera, Android 11+ concurrent dual-device (`CameraManager.concurrentCameraIds`),
 * and Logical Multi-Camera physical sub-stream (`OutputConfiguration.setPhysicalCameraId`)
 * preview + still capture sessions.
 */
class ConcurrentCameraEngine(
  private val context: Context,
  private val controller: ProCameraController,
  private val telemetryAnalyzer: FrameTelemetryAnalyzer,
  private val onCameraError: (code: String, message: String) -> Unit,
  private val onCaptureProgress: (stage: String, completed: Int, total: Int) -> Unit,
) {
  private val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
  private val cameraThread = HandlerThread("obtura-camera-engine").apply { start() }
  private val cameraHandler = Handler(cameraThread.looper)
  /** Dedicated thread exclusively for Camera2 open/session/capture callbacks so cameraHandler never deadlocks. */
  private val callbackThread = HandlerThread("ObturaCameraCallbacks").apply { start() }
  private val callbackHandler = Handler(callbackThread.looper)
  private val ioThread = HandlerThread("obtura-capture-io").apply { start() }
  private val ioHandler = Handler(ioThread.looper)
  private val sessionExecutor: ExecutorService = Executors.newSingleThreadExecutor { Thread(it, "obtura-session") }
  private val rawCapture = RawDngCapture(context, ioHandler)

  private val stateLock = Any()
  private val sessionGeneration = AtomicInteger(0)

  private var capabilities: S24HardwareProfile.Capabilities = S24HardwareProfile.inspect(context)
  @Volatile var currentSettings: ProCameraController.ProCameraSettings = ProCameraController.ProCameraSettings()
    private set

  private var primaryPreviewSurface: Surface? = null
  private var secondaryPreviewSurface: Surface? = null

  // Primary active camera pipeline
  private var primaryDevice: CameraDevice? = null
  private var primarySession: CameraCaptureSession? = null
  private var primaryCharacteristics: CameraCharacteristics? = null
  private var primaryCaptureSlot: RawDngCapture.CaptureSlot? = null
  private var activePrimaryLens: S24HardwareProfile.LensProfile? = null

  // Secondary pipeline (either independent concurrent device OR logical multi-cam substream)
  private var secondaryDevice: CameraDevice? = null
  private var secondarySession: CameraCaptureSession? = null
  private var secondaryCharacteristics: CameraCharacteristics? = null
  private var secondaryCaptureSlot: RawDngCapture.CaptureSlot? = null
  private var activeSecondaryLens: S24HardwareProfile.LensProfile? = null
  private var activeConcurrentMode: String = "single" // "single" | "concurrent_device" | "logical_substream"

  fun getCapabilities(): S24HardwareProfile.Capabilities {
    capabilities = S24HardwareProfile.inspect(context)
    return capabilities
  }

  fun attachPreviewSurfaces(primary: Surface?, secondary: Surface?) {
    synchronized(stateLock) {
      primaryPreviewSurface = primary
      secondaryPreviewSurface = secondary
    }
    if (primary != null) {
      cameraHandler.post { reopenSessionInternal() }
    } else {
      cameraHandler.post { closeAllInternal() }
    }
  }

  fun applySettings(newSettings: ProCameraController.ProCameraSettings): ProCameraController.ProCameraSettings {
    val previous = currentSettings
    currentSettings = newSettings

    val topologyChanged = previous.lensId != newSettings.lensId ||
      previous.secondaryLensId != newSettings.secondaryLensId ||
      previous.concurrentMode != newSettings.concurrentMode ||
      (previous.captureFormat == "jpeg") != (newSettings.captureFormat == "jpeg")

    cameraHandler.post {
      if (topologyChanged || primaryDevice == null) {
        reopenSessionInternal()
      } else {
        updateRepeatingRequestsInternal()
      }
    }
    return currentSettings
  }

  fun setTapFocusAndMeter(normalizedX: Double, normalizedY: Double, lockAe: Boolean = false) {
    cameraHandler.post {
      val device = primaryDevice ?: return@post
      val session = primarySession ?: return@post
      val chars = primaryCharacteristics ?: return@post
      val surface = primaryPreviewSurface ?: return@post

      controller.setTapFocusAndMeter(normalizedX, normalizedY, chars)
      try {
        val triggerRequest = controller.buildTapFocusTriggerRequest(
          cameraDevice = device,
          previewTargets = listOf(surface, telemetryAnalyzer.surface),
          settings = currentSettings,
          characteristics = chars,
          lockAe = lockAe,
        )
        session.capture(triggerRequest, controller.previewMetadataCallback, callbackHandler)
        updateRepeatingRequestsInternal()
      } catch (e: Exception) {
        onCameraError("ERR_TAP_FOCUS", e.message ?: "Tap focus failed")
      }
    }
  }

  /**
   * Captures still photo(s): supports Single JPEG, RAW DNG, RAW+JPEG, AEB Exposure Bracketing
   * (`-1EV/0/+1EV`, `-2EV/0/+2EV`), and synchronized Dual/Concurrent capture!
   */
  fun capturePhoto(displayRotation: Int): List<RawDngCapture.CapturedItem> {
    val groupId = UUID.randomUUID().toString()
    val settings = currentSettings
    val expectJpeg = settings.captureFormat == "jpeg" || settings.captureFormat == "raw_plus_jpeg"
    val expectRaw = settings.captureFormat == "raw_dng" || settings.captureFormat == "raw_plus_jpeg"

    val pDevice = primaryDevice ?: throw IllegalStateException("Primary camera device is not open")
    val pSession = primarySession ?: throw IllegalStateException("Primary capture session is not ready")
    val pChars = primaryCharacteristics ?: throw IllegalStateException("Primary characteristics missing")
    val pSlot = primaryCaptureSlot ?: throw IllegalStateException("Primary capture slot missing")

    val primaryTargets = buildList {
      if (expectJpeg) add(pSlot.jpegReader.surface)
      if (expectRaw && pSlot.rawReader != null) add(pSlot.rawReader.surface)
    }
    if (primaryTargets.isEmpty()) {
      throw IllegalStateException("No capture surfaces configured")
    }

    val primaryOrientation = imageOrientationDegrees(pChars, displayRotation)
    val primaryRequests = controller.buildStillCaptureRequests(
      cameraDevice = pDevice,
      captureTargets = primaryTargets,
      settings = settings,
      characteristics = pChars,
      jpegOrientation = primaryOrientation,
    )

    val evOffsets = primaryRequests.map { it.first }
    val hasSecondary = activeConcurrentMode != "single" && secondaryCaptureSlot != null
    val totalSteps = primaryRequests.size + (if (hasSecondary) 1 else 0)
    val completedCounter = AtomicInteger(0)

    onCaptureProgress("starting", 0, totalSteps)

    val primaryTracker = rawCapture.prepareBatch(
      slot = pSlot,
      expectJpeg = expectJpeg,
      expectRaw = expectRaw,
      evOffsets = evOffsets,
      kelvin = settings.whiteBalanceKelvin,
      groupId = groupId,
      orientationDegrees = primaryOrientation,
    )

    // Optional synchronized secondary capture (independent concurrent device OR logical substream)
    var secondaryTracker: RawDngCapture.BatchTracker? = null
    val sSlot = secondaryCaptureSlot
    val sChars = secondaryCharacteristics
    if (hasSecondary && sSlot != null && sChars != null) {
      val sTargets = listOf(sSlot.jpegReader.surface)
      secondaryTracker = rawCapture.prepareBatch(
        slot = sSlot,
        expectJpeg = true,
        expectRaw = false,
        evOffsets = listOf(0.0),
        kelvin = settings.whiteBalanceKelvin,
        groupId = groupId,
      )

      val sDevice = if (activeConcurrentMode == "concurrent_device") secondaryDevice else pDevice
      val sSession = if (activeConcurrentMode == "concurrent_device") secondarySession else pSession
      if (sDevice != null && sSession != null) {
        val sRequest = controller.buildStillCaptureRequests(
          cameraDevice = sDevice,
          captureTargets = sTargets,
          settings = settings.copy(bracketingMode = "off", captureFormat = "jpeg"),
          characteristics = sChars,
          jpegOrientation = imageOrientationDegrees(sChars, displayRotation),
        ).first().second

        val sTrackerRef = secondaryTracker
        sSession.capture(
          sRequest,
          object : CameraCaptureSession.CaptureCallback() {
            override fun onCaptureStarted(
              session: CameraCaptureSession,
              request: CaptureRequest,
              timestamp: Long,
              frameNumber: Long,
            ) {
              sTrackerRef.onCaptureStarted(0, timestamp)
            }

            override fun onCaptureCompleted(
              session: CameraCaptureSession,
              request: CaptureRequest,
              result: TotalCaptureResult,
            ) {
              sTrackerRef.onCaptureCompleted(0, result)
              onCaptureProgress("capturing", completedCounter.incrementAndGet(), totalSteps)
            }

            override fun onCaptureFailed(
              session: CameraCaptureSession,
              request: CaptureRequest,
              failure: CaptureFailure,
            ) {
              sTrackerRef.cancel("Secondary Camera2 capture failed (reason=${failure.reason})")
              onCameraError("ERR_SECONDARY_CAPTURE_FAILED", "Secondary capture failed (reason=${failure.reason})")
            }
          },
          callbackHandler,
        )
      }
    }

    val captureCallback = object : CameraCaptureSession.CaptureCallback() {
      override fun onCaptureStarted(
        session: CameraCaptureSession,
        request: CaptureRequest,
        timestamp: Long,
        frameNumber: Long,
      ) {
        val idx = (request.tag as? Int) ?: 0
        primaryTracker.onCaptureStarted(idx, timestamp)
      }

      override fun onCaptureCompleted(
        session: CameraCaptureSession,
        request: CaptureRequest,
        result: TotalCaptureResult,
      ) {
        val idx = (request.tag as? Int) ?: 0
        primaryTracker.onCaptureCompleted(idx, result)
        onCaptureProgress("capturing", completedCounter.incrementAndGet(), totalSteps)
      }

      override fun onCaptureFailed(
        session: CameraCaptureSession,
        request: CaptureRequest,
        failure: CaptureFailure,
      ) {
        primaryTracker.cancel("Camera2 capture failed (reason=${failure.reason})")
        onCameraError("ERR_CAPTURE_FAILED", "Camera2 capture failed (reason=${failure.reason})")
      }
    }

    if (primaryRequests.size > 1) {
      pSession.captureBurst(primaryRequests.map { it.second }, captureCallback, callbackHandler)
    } else {
      pSession.capture(primaryRequests.first().second, captureCallback, callbackHandler)
    }

    onCaptureProgress("writing", completedCounter.get(), totalSteps)
    val results = mutableListOf<RawDngCapture.CapturedItem>()
    try {
      results.addAll(primaryTracker.awaitAll())
      secondaryTracker?.let { results.addAll(it.awaitAll()) }
    } catch (e: Exception) {
      primaryTracker.cancel(e.message)
      secondaryTracker?.cancel(e.message)
      throw e
    }
    onCaptureProgress("complete", totalSteps, totalSteps)
    return results
  }

  fun currentLensProfile(): S24HardwareProfile.LensProfile? = activePrimaryLens

  fun release() {
    sessionGeneration.incrementAndGet()
    cameraHandler.post { closeAllInternal() }
    runCatching { cameraThread.quitSafely() }
    runCatching { callbackThread.quitSafely() }
    runCatching { ioThread.quitSafely() }
    runCatching { sessionExecutor.shutdownNow() }
  }

  @SuppressLint("MissingPermission")
  private fun reopenSessionInternal() {
    closeAllInternal()
    val generation = sessionGeneration.incrementAndGet()

    val primarySurface = primaryPreviewSurface ?: return
    val settings = currentSettings
    val caps = getCapabilities()
    val primaryLens = caps.findLens(settings.lensId) ?: run {
      onCameraError("ERR_NO_CAMERA", "No Camera2 lens available on this device")
      return
    }
    activePrimaryLens = primaryLens

    val secondaryLens = if (settings.concurrentMode && settings.secondaryLensId != null && secondaryPreviewSurface != null) {
      caps.findLens(settings.secondaryLensId)
    } else {
      null
    }

    val pair = if (secondaryLens != null) {
      caps.findConcurrentPair(primaryLens.id, secondaryLens.id)
    } else {
      null
    }

    try {
      when {
        pair != null && pair.mode == "logical_substream" && pair.logicalCameraId != null && secondaryLens != null -> {
          activeConcurrentMode = "logical_substream"
          activeSecondaryLens = secondaryLens
          openLogicalMultiCamSession(
            logicalCameraId = pair.logicalCameraId,
            primaryLens = primaryLens,
            secondaryLens = secondaryLens,
            primarySurface = primarySurface,
            secondarySurface = secondaryPreviewSurface!!,
            generation = generation,
          )
        }
        pair != null && pair.mode == "concurrent_device" && secondaryLens != null -> {
          activeConcurrentMode = "concurrent_device"
          activeSecondaryLens = secondaryLens
          openSingleDeviceSession(primaryLens, primarySurface, isSecondary = false, generation = generation)
          openSingleDeviceSession(secondaryLens, secondaryPreviewSurface!!, isSecondary = true, generation = generation)
        }
        else -> {
          activeConcurrentMode = "single"
          activeSecondaryLens = null
          openSingleDeviceSession(primaryLens, primarySurface, isSecondary = false, generation = generation)
        }
      }
    } catch (e: SecurityException) {
      onCameraError("ERR_CAMERA_PERMISSION", "Camera permission denied: ${e.message}")
    } catch (e: Exception) {
      onCameraError("ERR_CAMERA_OPEN", e.message ?: "Failed to open Camera2 session")
    }
  }

  @SuppressLint("MissingPermission")
  private fun openSingleDeviceSession(
    lens: S24HardwareProfile.LensProfile,
    previewSurface: Surface,
    isSecondary: Boolean,
    generation: Int,
  ) {
    val openId = lens.logicalCameraId
    val chars = cameraManager.getCameraCharacteristics(lens.cameraId)
    val enableRaw = !isSecondary && currentSettings.captureFormat != "jpeg" && lens.rawSupported
    val slot = rawCapture.createCaptureSlot(lens, chars, enableRaw = enableRaw)

    val device = openCameraBlocking(openId, generation) ?: run {
      slot.close()
      return
    }

    val configs = mutableListOf<OutputConfiguration>()
    fun makeConfig(surface: Surface): OutputConfiguration {
      val cfg = OutputConfiguration(surface)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && lens.physicalCameraId != null && lens.physicalCameraId != openId) {
        runCatching { cfg.setPhysicalCameraId(lens.physicalCameraId) }
      }
      return cfg
    }

    configs.add(makeConfig(previewSurface))
    if (!isSecondary) {
      configs.add(makeConfig(telemetryAnalyzer.surface))
    }
    configs.add(makeConfig(slot.jpegReader.surface))
    slot.rawReader?.let { configs.add(makeConfig(it.surface)) }

    if (isSecondary) {
      secondaryDevice = device
      secondaryCharacteristics = chars
      secondaryCaptureSlot = slot
    } else {
      primaryDevice = device
      primaryCharacteristics = chars
      primaryCaptureSlot = slot
    }

    val sessionConfig = SessionConfiguration(
      SessionConfiguration.SESSION_REGULAR,
      configs,
      sessionExecutor,
      object : CameraCaptureSession.StateCallback() {
        override fun onConfigured(session: CameraCaptureSession) {
          if (sessionGeneration.get() != generation) {
            runCatching { session.close() }
            return
          }
          if (isSecondary) {
            secondarySession = session
          } else {
            primarySession = session
          }
          cameraHandler.post { updateRepeatingRequestsInternal() }
        }

        override fun onConfigureFailed(session: CameraCaptureSession) {
          if (sessionGeneration.get() != generation) return
          onCameraError("ERR_SESSION_CONFIG", "Failed to configure Camera2 session for lens ${lens.id}")
        }
      },
    )
    device.createCaptureSession(sessionConfig)
  }

  /**
   * Opens a single Logical Multi-Camera device and binds distinct physical camera IDs
   * (`OutputConfiguration.setPhysicalCameraId`) to primary and secondary preview/capture surfaces.
   */
  @SuppressLint("MissingPermission")
  private fun openLogicalMultiCamSession(
    logicalCameraId: String,
    primaryLens: S24HardwareProfile.LensProfile,
    secondaryLens: S24HardwareProfile.LensProfile,
    primarySurface: Surface,
    secondarySurface: Surface,
    generation: Int,
  ) {
    val pChars = cameraManager.getCameraCharacteristics(primaryLens.cameraId)
    val sChars = cameraManager.getCameraCharacteristics(secondaryLens.cameraId)
    val enableRaw = currentSettings.captureFormat != "jpeg" && primaryLens.rawSupported
    val pSlot = rawCapture.createCaptureSlot(primaryLens, pChars, enableRaw = enableRaw)
    val sSlot = rawCapture.createCaptureSlot(secondaryLens, sChars, enableRaw = false, maxImages = 2)

    val device = openCameraBlocking(logicalCameraId, generation) ?: run {
      pSlot.close()
      sSlot.close()
      return
    }

    val configs = mutableListOf<OutputConfiguration>()
    fun physicalConfig(surface: Surface, physicalId: String?): OutputConfiguration {
      val cfg = OutputConfiguration(surface)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && physicalId != null) {
        cfg.setPhysicalCameraId(physicalId)
      }
      return cfg
    }

    configs.add(physicalConfig(primarySurface, primaryLens.physicalCameraId))
    configs.add(physicalConfig(telemetryAnalyzer.surface, primaryLens.physicalCameraId))
    configs.add(physicalConfig(pSlot.jpegReader.surface, primaryLens.physicalCameraId))
    pSlot.rawReader?.let { configs.add(physicalConfig(it.surface, primaryLens.physicalCameraId)) }

    configs.add(physicalConfig(secondarySurface, secondaryLens.physicalCameraId))
    configs.add(physicalConfig(sSlot.jpegReader.surface, secondaryLens.physicalCameraId))

    primaryDevice = device
    primaryCharacteristics = pChars
    primaryCaptureSlot = pSlot
    secondaryCharacteristics = sChars
    secondaryCaptureSlot = sSlot

    val sessionConfig = SessionConfiguration(
      SessionConfiguration.SESSION_REGULAR,
      configs,
      sessionExecutor,
      object : CameraCaptureSession.StateCallback() {
        override fun onConfigured(session: CameraCaptureSession) {
          if (sessionGeneration.get() != generation) {
            runCatching { session.close() }
            return
          }
          primarySession = session
          cameraHandler.post { updateRepeatingRequestsInternal() }
        }

        override fun onConfigureFailed(session: CameraCaptureSession) {
          if (sessionGeneration.get() != generation) return
          // Graceful fallback to single camera if HAL refuses simultaneous logical streams
          onCameraError(
            "WARN_LOGICAL_FALLBACK",
            "Logical multi-camera substream rejected; falling back to single lens ${primaryLens.id}",
          )
          cameraHandler.post {
            if (sessionGeneration.get() != generation) return@post
            activeConcurrentMode = "single"
            closeAllInternal()
            val fallbackGen = sessionGeneration.incrementAndGet()
            openSingleDeviceSession(primaryLens, primarySurface, isSecondary = false, generation = fallbackGen)
          }
        }
      },
    )
    device.createCaptureSession(sessionConfig)
  }

  private fun updateRepeatingRequestsInternal() {
    val pDevice = primaryDevice ?: return
    val pSession = primarySession ?: return
    val pChars = primaryCharacteristics ?: return
    val pSurface = primaryPreviewSurface ?: return

    try {
      val builder = pDevice.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
      builder.addTarget(pSurface)
      builder.addTarget(telemetryAnalyzer.surface)
      val secPreviewSurface = secondaryPreviewSurface
      if (activeConcurrentMode == "logical_substream" && secPreviewSurface != null) {
        builder.addTarget(secPreviewSurface)
      }
      controller.applyToRequestBuilder(builder, currentSettings, pChars, isStillCapture = false)
      pSession.setRepeatingRequest(builder.build(), controller.previewMetadataCallback, callbackHandler)
    } catch (e: Exception) {
      onCameraError("ERR_PREVIEW_REQUEST", e.message ?: "Failed to update preview request")
    }

    if (activeConcurrentMode == "concurrent_device") {
      val sDevice = secondaryDevice ?: return
      val sSession = secondarySession ?: return
      val sChars = secondaryCharacteristics ?: return
      val sSurface = secondaryPreviewSurface ?: return
      try {
        val sBuilder = sDevice.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
        sBuilder.addTarget(sSurface)
        controller.applyToRequestBuilder(
          sBuilder,
          currentSettings.copy(iso = null, shutterSpeedSec = null, focusDistanceMeters = null),
          sChars,
          isStillCapture = false,
        )
        sSession.setRepeatingRequest(sBuilder.build(), null, callbackHandler)
      } catch (e: Exception) {
        onCameraError("ERR_SECONDARY_PREVIEW", e.message ?: "Failed to update secondary preview")
      }
    }
  }

  /**
   * Opens a Camera2 device delivering `StateCallback` on the dedicated [callbackHandler] thread
   * so awaiting the latch on [cameraHandler] can never deadlock.
   *
   * Uses [timedOutOrCancelled] and [expectedGeneration] so any late `onOpened` arriving after a
   * timeout or `closeAllInternal()`/`release()` immediately closes the device without leaking it.
   */
  @SuppressLint("MissingPermission")
  private fun openCameraBlocking(cameraId: String, expectedGeneration: Int): CameraDevice? {
    val latch = CountDownLatch(1)
    val openedRef = AtomicReference<CameraDevice?>(null)
    val timedOutOrCancelled = AtomicBoolean(false)

    cameraManager.openCamera(
      cameraId,
      object : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
          if (timedOutOrCancelled.get() || sessionGeneration.get() != expectedGeneration) {
            runCatching { camera.close() }
            latch.countDown()
            return
          }
          openedRef.set(camera)
          latch.countDown()
          // Close race window if cancellation/timeout occurred concurrently with set()
          if (timedOutOrCancelled.get() || sessionGeneration.get() != expectedGeneration) {
            openedRef.getAndSet(null)?.let { runCatching { it.close() } }
          }
        }

        override fun onDisconnected(camera: CameraDevice) {
          openedRef.compareAndSet(camera, null)
          runCatching { camera.close() }
          onCameraError("ERR_CAMERA_DISCONNECTED", "Camera $cameraId disconnected")
          latch.countDown()
        }

        override fun onError(camera: CameraDevice, error: Int) {
          openedRef.compareAndSet(camera, null)
          runCatching { camera.close() }
          onCameraError("ERR_CAMERA_DEVICE", "Camera $cameraId error code=$error")
          latch.countDown()
        }
      },
      callbackHandler,
    )

    val completed = try {
      latch.await(5, TimeUnit.SECONDS)
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }

    if (!completed || sessionGeneration.get() != expectedGeneration) {
      timedOutOrCancelled.set(true)
      openedRef.getAndSet(null)?.let { runCatching { it.close() } }
      if (!completed) {
        onCameraError("ERR_CAMERA_OPEN_TIMEOUT", "Timed out waiting to open camera $cameraId")
      }
      return null
    }

    return openedRef.get()
  }

  private fun closeAllInternal() {
    sessionGeneration.incrementAndGet()
    runCatching { primarySession?.close() }
    runCatching { secondarySession?.close() }
    runCatching { primaryDevice?.close() }
    runCatching { secondaryDevice?.close() }
    runCatching { primaryCaptureSlot?.close() }
    runCatching { secondaryCaptureSlot?.close() }
    primarySession = null
    secondarySession = null
    primaryDevice = null
    secondaryDevice = null
    primaryCaptureSlot = null
    secondaryCaptureSlot = null
    primaryCharacteristics = null
    secondaryCharacteristics = null
  }
}
