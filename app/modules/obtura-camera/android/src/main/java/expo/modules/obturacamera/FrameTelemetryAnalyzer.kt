package expo.modules.obturacamera

import android.graphics.ImageFormat
import android.media.Image
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.view.Surface
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.log2
import kotlin.math.min

private const val BINS_PER_CHANNEL = 64
private const val SAMPLE_COUNT = 4 * BINS_PER_CHANNEL
private const val HIGHLIGHT_COUNT = SAMPLE_COUNT + 1
private const val SHADOW_COUNT = SAMPLE_COUNT + 2
private const val LUMA_SUM = SAMPLE_COUNT + 3
private const val GRADIENT_SUM = SAMPLE_COUNT + 4
private const val GRADIENT_COUNT = SAMPLE_COUNT + 5

private object NativeFrameTelemetry {
  @Volatile private var available = runCatching { System.loadLibrary("obtura_telemetry") }.isSuccess

  fun tryAccumulate(image: Image, planes: Array<Image.Plane>, result: LongArray): Boolean {
    if (!available) return false
    val y = planes[0]
    val u = planes[1]
    val v = planes[2]
    val yBuffer = y.buffer
    val uBuffer = u.buffer
    val vBuffer = v.buffer
    return try {
      accumulate(
        image.width, image.height,
        yBuffer, yBuffer.limit(), y.rowStride, y.pixelStride,
        uBuffer, uBuffer.limit(), u.rowStride, u.pixelStride,
        vBuffer, vBuffer.limit(), v.rowStride, v.pixelStride,
        result,
      )
    } catch (_: UnsatisfiedLinkError) {
      available = false
      false
    }
  }

  private external fun accumulate(
    width: Int, height: Int,
    yBuffer: ByteBuffer, yLimit: Int, yRow: Int, yPixel: Int,
    uBuffer: ByteBuffer, uLimit: Int, uRow: Int, uPixel: Int,
    vBuffer: ByteBuffer, vLimit: Int, vRow: Int, vPixel: Int,
    result: LongArray,
  ): Boolean
}

/**
 * Off-main-thread YUV_420_888 telemetry analyzer.
 *
 * Computes 64-bin Luma + RGB histograms, Zebra highlight clipping %, shadow crushing %,
 * and Sobel edge sharpness score (Focus Peaking metric) on downsampled frames at ~15 Hz
 * without blocking the Camera2 preview pipeline.
 */
class FrameTelemetryAnalyzer(
  private val width: Int = 320,
  private val height: Int = 240,
  private val minIntervalMs: Long = 66L, // ~15 Hz
) {
  data class TelemetryFrame(
    val timestampMs: Long,
    val lumaHistogram: List<Double>,
    val redHistogram: List<Double>,
    val greenHistogram: List<Double>,
    val blueHistogram: List<Double>,
    val highlightClippingPct: Double,
    val shadowCrushingPct: Double,
    val focusSharpnessScore: Double,
    val meanLuma: Double,
  ) {
    fun toMap(
      lensId: String,
      effectiveIso: Int,
      effectiveShutterSec: Double,
      aperture: Double,
      effectiveKelvin: Int,
      focusDistanceMeters: Double?,
      hyperfocalMeters: Double,
    ): Map<String, Any?> {
      val estimatedEv100 = if (effectiveShutterSec > 0.0 && effectiveIso > 0) {
        log2((aperture * aperture) / effectiveShutterSec) - log2(effectiveIso.toDouble() / 100.0)
      } else {
        10.0
      }
      return mapOf(
        "timestampMs" to timestampMs,
        "lensId" to lensId,
        "lumaHistogram" to lumaHistogram,
        "redHistogram" to redHistogram,
        "greenHistogram" to greenHistogram,
        "blueHistogram" to blueHistogram,
        "highlightClippingPct" to highlightClippingPct,
        "shadowCrushingPct" to shadowCrushingPct,
        "focusSharpnessScore" to focusSharpnessScore,
        "meanLuma" to meanLuma,
        "effectiveIso" to effectiveIso,
        "effectiveShutterSec" to effectiveShutterSec,
        "effectiveAperture" to aperture,
        "effectiveKelvin" to effectiveKelvin,
        "focusDistanceMeters" to focusDistanceMeters,
        "hyperfocalMeters" to hyperfocalMeters,
        "estimatedEv100" to (Math.round(estimatedEv100 * 100.0) / 100.0),
      )
    }
  }

  private val thread = HandlerThread("obtura-telemetry-analyzer").apply { start() }
  private val handler = Handler(thread.looper)
  private val reader: ImageReader = ImageReader.newInstance(width, height, ImageFormat.YUV_420_888, 2)
  private val running = AtomicBoolean(false)
  // The analyzer's HandlerThread owns this buffer. Published frames hold independent lists.
  private val telemetryStats = LongArray(GRADIENT_COUNT + 1)
  @Volatile private var lastEmitMs = 0L
  @Volatile private var listener: ((TelemetryFrame) -> Unit)? = null

  val surface: Surface
    get() = reader.surface

  init {
    reader.setOnImageAvailableListener({ r ->
      val image = r.acquireLatestImage() ?: return@setOnImageAvailableListener
      try {
        if (!running.get()) return@setOnImageAvailableListener
        val now = SystemClock.elapsedRealtime()
        if (now - lastEmitMs < minIntervalMs) return@setOnImageAvailableListener
        lastEmitMs = now

        val frame = analyzeYuvImage(image)
        listener?.invoke(frame)
      } catch (_: Exception) {
        // Never allow telemetry exceptions to interrupt Camera2 image release
      } finally {
        image.close()
      }
    }, handler)
  }

  fun start(onTelemetry: (TelemetryFrame) -> Unit) {
    listener = onTelemetry
    running.set(true)
  }

  fun stop() {
    running.set(false)
    listener = null
  }

  fun release() {
    stop()
    runCatching { reader.close() }
    runCatching { thread.quitSafely() }
  }

  private fun analyzeYuvImage(image: Image): TelemetryFrame {
    val planes = image.planes
    if (!NativeFrameTelemetry.tryAccumulate(image, planes, telemetryStats)) {
      accumulateOnJvm(image, planes, telemetryStats)
    }
    return buildFrame(telemetryStats)
  }

  private fun accumulateOnJvm(image: Image, planes: Array<Image.Plane>, stats: LongArray) {
    stats.fill(0L)
    val yPlane = planes[0]
    val uPlane = planes[1]
    val vPlane = planes[2]

    val yBuf = yPlane.buffer
    val uBuf = uPlane.buffer
    val vBuf = vPlane.buffer

    val yRowStride = yPlane.rowStride
    val yPixelStride = yPlane.pixelStride
    val uRowStride = uPlane.rowStride
    val uPixelStride = uPlane.pixelStride
    val vRowStride = vPlane.rowStride
    val vPixelStride = vPlane.pixelStride

    val imgW = image.width
    val imgH = image.height

    var sampleCount = 0
    var highlightCount = 0
    var shadowCount = 0
    var lumaSum = 0L

    val yLimit = yBuf.limit()
    val uLimit = uBuf.limit()
    val vLimit = vBuf.limit()

    // Sample every 2nd pixel across rows & cols for sub-2ms CPU budget
    val step = 2
    var row = 0
    while (row < imgH) {
      val yRowOffset = row * yRowStride
      val uRowOffset = (row shr 1) * uRowStride
      val vRowOffset = (row shr 1) * vRowStride
      var col = 0
      while (col < imgW) {
        val yIdx = yRowOffset + col * yPixelStride
        val uIdx = uRowOffset + (col shr 1) * uPixelStride
        val vIdx = vRowOffset + (col shr 1) * vPixelStride
        if (yIdx >= yLimit || uIdx >= uLimit || vIdx >= vLimit) {
          col += step
          continue
        }

        val yVal = (yBuf.get(yIdx).toInt() and 0xFF)
        val uVal = (uBuf.get(uIdx).toInt() and 0xFF) - 128
        val vVal = (vBuf.get(vIdx).toInt() and 0xFF) - 128

        // Fast integer BT.601 YUV -> RGB
        val r = (yVal + ((359 * vVal) shr 8)).coerceIn(0, 255)
        val g = (yVal - ((88 * uVal + 183 * vVal) shr 8)).coerceIn(0, 255)
        val b = (yVal + ((454 * uVal) shr 8)).coerceIn(0, 255)

        stats[yVal ushr 2]++
        stats[BINS_PER_CHANNEL + (r ushr 2)]++
        stats[2 * BINS_PER_CHANNEL + (g ushr 2)]++
        stats[3 * BINS_PER_CHANNEL + (b ushr 2)]++

        if (yVal >= 248) highlightCount++
        if (yVal <= 7) shadowCount++
        lumaSum += yVal
        sampleCount++
        col += step
      }
      row += step
    }

    // Sobel edge sharpness score over central 50% ROI (focus peaking / AF confirmation)
    val roiLeft = (imgW / 4).coerceAtLeast(1)
    val roiRight = (imgW * 3 / 4).coerceAtMost(imgW - 2)
    val roiTop = (imgH / 4).coerceAtLeast(1)
    val roiBottom = (imgH * 3 / 4).coerceAtMost(imgH - 2)

    var gradientSum = 0L
    var gradientCount = 0
    var y = roiTop
    while (y < roiBottom) {
      val rPrev = (y - 1) * yRowStride
      val rCurr = y * yRowStride
      val rNext = (y + 1) * yRowStride
      var x = roiLeft
      while (x < roiRight) {
        val cPrev = (x - 1) * yPixelStride
        val cCurr = x * yPixelStride
        val cNext = (x + 1) * yPixelStride
        if (rNext + cNext >= yLimit) {
          x += 2
          continue
        }

        val tl = yBuf.get(rPrev + cPrev).toInt() and 0xFF
        val tc = yBuf.get(rPrev + cCurr).toInt() and 0xFF
        val tr = yBuf.get(rPrev + cNext).toInt() and 0xFF
        val ml = yBuf.get(rCurr + cPrev).toInt() and 0xFF
        val mr = yBuf.get(rCurr + cNext).toInt() and 0xFF
        val bl = yBuf.get(rNext + cPrev).toInt() and 0xFF
        val bc = yBuf.get(rNext + cCurr).toInt() and 0xFF
        val br = yBuf.get(rNext + cNext).toInt() and 0xFF

        val gx = -tl + tr - 2 * ml + 2 * mr - bl + br
        val gy = -tl - 2 * tc - tr + bl + 2 * bc + br
        gradientSum += abs(gx) + abs(gy)
        gradientCount++
        x += 2
      }
      y += 2
    }

    stats[SAMPLE_COUNT] = sampleCount.toLong()
    stats[HIGHLIGHT_COUNT] = highlightCount.toLong()
    stats[SHADOW_COUNT] = shadowCount.toLong()
    stats[LUMA_SUM] = lumaSum
    stats[GRADIENT_SUM] = gradientSum
    stats[GRADIENT_COUNT] = gradientCount.toLong()
  }

  private fun buildFrame(stats: LongArray): TelemetryFrame {
    val safeSamples = stats[SAMPLE_COUNT].coerceAtLeast(1L).toDouble()
    val gradientCount = stats[GRADIENT_COUNT]
    val meanGrad = if (gradientCount > 0) stats[GRADIENT_SUM].toDouble() / gradientCount else 0.0
    // Normalize Sobel gradient energy to 0..100 sharpness score
    val sharpness = min(100.0, (meanGrad / 160.0) * 100.0)

    fun normalizeBins(start: Int): List<Double> {
      var peak = 1L
      for (bin in start until start + BINS_PER_CHANNEL) {
        peak = maxOf(peak, stats[bin])
      }
      return List(BINS_PER_CHANNEL) { bin ->
        Math.round((stats[start + bin].toDouble() / peak) * 1000.0) / 1000.0
      }
    }

    return TelemetryFrame(
      timestampMs = System.currentTimeMillis(),
      lumaHistogram = normalizeBins(0),
      redHistogram = normalizeBins(BINS_PER_CHANNEL),
      greenHistogram = normalizeBins(2 * BINS_PER_CHANNEL),
      blueHistogram = normalizeBins(3 * BINS_PER_CHANNEL),
      highlightClippingPct = Math.round((stats[HIGHLIGHT_COUNT] / safeSamples) * 10000.0) / 100.0,
      shadowCrushingPct = Math.round((stats[SHADOW_COUNT] / safeSamples) * 10000.0) / 100.0,
      focusSharpnessScore = Math.round(sharpness * 10.0) / 10.0,
      meanLuma = Math.round((stats[LUMA_SUM] / (safeSamples * 255.0)) * 1000.0) / 1000.0,
    )
  }
}
