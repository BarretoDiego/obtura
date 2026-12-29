package expo.modules.obturacamera

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

/**
 * Expo Module `ObturaCamera`: bridges Android Camera2 manual controls, RAW/DNG capture,
 * AEB bracketing, concurrent multi-camera streams, and real-time YUV telemetry to TypeScript.
 */
class ObturaCameraModule : Module() {
  private val controller = ProCameraController()
  private val worker = Executors.newSingleThreadExecutor { Thread(it, "obtura-module-worker") }
  private val renderWorker = Executors.newSingleThreadExecutor { Thread(it, "obtura-render-worker") }

  private var telemetryAnalyzer: FrameTelemetryAnalyzer? = null
  private var engine: ConcurrentCameraEngine? = null

  private val context: Context
    get() = appContext.reactContext
      ?: throw CodedException("ERR_OBTURA_CONTEXT", "React context unavailable", null)

  @Synchronized
  private fun ensureEngine(): ConcurrentCameraEngine {
    engine?.let { return it }
    val analyzer = FrameTelemetryAnalyzer()
    telemetryAnalyzer = analyzer
    val created = ConcurrentCameraEngine(
      context = context,
      controller = controller,
      telemetryAnalyzer = analyzer,
      onCameraError = { code, message ->
        sendEvent("onCameraError", mapOf("code" to code, "message" to message))
      },
      onCaptureProgress = { stage, completed, total ->
        sendEvent(
          "onCaptureProgress",
          mapOf("stage" to stage, "completed" to completed, "total" to total),
        )
      },
    )
    engine = created
    activeEngine = created
    return created
  }

  override fun definition() = ModuleDefinition {
    Name("ObturaCamera")

    Events("onTelemetry", "onCameraError", "onCaptureProgress")

    AsyncFunction("getCameraCapabilities") { promise: Promise ->
      worker.execute {
        try {
          val caps = ensureEngine().getCapabilities()
          promise.resolve(caps.toMap())
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_CAPABILITIES", e.message ?: "Failed to inspect Camera2 hardware", e))
        }
      }
    }

    AsyncFunction("applyCameraSettings") { settingsMap: Map<String, Any?>, promise: Promise ->
      worker.execute {
        try {
          val eng = ensureEngine()
          val parsed = ProCameraController.ProCameraSettings.fromMap(settingsMap, eng.currentSettings)
          val applied = eng.applySettings(parsed)
          promise.resolve(applied.toMap())
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_SETTINGS", e.message ?: "Failed to apply Camera2 settings", e))
        }
      }
    }

    AsyncFunction("setTapFocusAndMeter") { x: Double, y: Double, lockAe: Boolean, promise: Promise ->
      worker.execute {
        try {
          ensureEngine().setTapFocusAndMeter(x, y, lockAe)
          promise.resolve(mapOf("x" to x, "y" to y, "lockAe" to lockAe))
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_TAP_FOCUS", e.message ?: "Failed to set tap focus", e))
        }
      }
    }

    AsyncFunction("capturePhoto") { promise: Promise ->
      worker.execute {
        try {
          val rotation = appContext.currentActivity?.display?.rotation
          val items = ensureEngine().capturePhoto(displayRotationDegrees(rotation))
          promise.resolve(items.map { it.toMap() })
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_CAPTURE", e.message ?: "Photo capture failed", e))
        }
      }
    }

    AsyncFunction("startTelemetry") { promise: Promise ->
      worker.execute {
        try {
          val eng = ensureEngine()
          val analyzer = telemetryAnalyzer
            ?: throw IllegalStateException("Telemetry analyzer unavailable")
          analyzer.start { frame ->
            val lens = eng.currentLensProfile()
            val settings = eng.currentSettings
            val iso = settings.iso ?: controller.lastAutoIso
            val shutterSec = settings.shutterSpeedSec
              ?: (controller.lastAutoExposureNs.toDouble() / 1_000_000_000.0)
            val aperture = lens?.aperture ?: controller.lastAperture.toDouble()
            val kelvin = settings.whiteBalanceKelvin ?: 5500
            val focusMeters = settings.focusDistanceMeters
              ?: if (controller.lastFocusDiopters > 0.001f) {
                1.0 / controller.lastFocusDiopters.toDouble()
              } else {
                null
              }
            val hyperfocalMeters = if (lens != null && lens.hyperfocalDistanceDiopters > 0.001) {
              1.0 / lens.hyperfocalDistanceDiopters
            } else {
              2.4
            }

            sendEvent(
              "onTelemetry",
              frame.toMap(
                lensId = lens?.id ?: settings.lensId,
                effectiveIso = iso,
                effectiveShutterSec = shutterSec,
                aperture = aperture,
                effectiveKelvin = kelvin,
                focusDistanceMeters = focusMeters,
                hyperfocalMeters = hyperfocalMeters,
              ),
            )
          }
          promise.resolve(true)
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_TELEMETRY_START", e.message ?: "Failed to start telemetry", e))
        }
      }
    }

    AsyncFunction("stopTelemetry") { promise: Promise ->
      worker.execute {
        telemetryAnalyzer?.stop()
        promise.resolve(true)
      }
    }

    AsyncFunction("renderEditedPhoto") { sourceUri: String, adjustmentsJson: String, mode: String, saveToGallery: Boolean, promise: Promise ->
      renderWorker.execute {
        try {
          val result = ObturaImageRenderer.renderEditedPhoto(
            context = context,
            sourceUri = sourceUri,
            adjustmentsJson = adjustmentsJson,
            mode = mode,
            saveToGallery = saveToGallery,
          )
          promise.resolve(result)
        } catch (e: Exception) {
          promise.reject(
            CodedException("ERR_RENDER_PHOTO", e.message ?: "Falha ao processar a foto.", e),
          )
        }
      }
    }

    AsyncFunction("publishPhotoToGallery") { sourceUri: String, displayName: String?, promise: Promise ->
      renderWorker.execute {
        try {
          val galleryUri = ObturaImageRenderer.publishPhotoToGallery(context, sourceUri, displayName)
          promise.resolve(galleryUri)
        } catch (e: Exception) {
          promise.reject(
            CodedException("ERR_PUBLISH_GALLERY", e.message ?: "Falha ao salvar na galeria.", e),
          )
        }
      }
    }

    View(ObturaCameraView::class) {
      Events("onTapFocus", "onPreviewReady")

      Prop("concurrentMode") { view: ObturaCameraView, enabled: Boolean ->
        view.concurrentMode = enabled
      }

      Prop("concurrentLayout") { view: ObturaCameraView, layout: String ->
        view.concurrentLayout = layout
      }

      Prop("aspectRatio") { view: ObturaCameraView, ratio: String ->
        view.aspectRatio = ratio
      }

      Prop("lookJson") { view: ObturaCameraView, json: String ->
        view.applyLookJson(json)
      }
    }

    OnDestroy {
      telemetryAnalyzer?.release()
      engine?.release()
      if (activeEngine === engine) {
        activeEngine = null
      }
      telemetryAnalyzer = null
      engine = null
      worker.shutdownNow()
      renderWorker.shutdownNow()
    }
  }

  companion object {
    @Volatile
    internal var activeEngine: ConcurrentCameraEngine? = null
  }
}
