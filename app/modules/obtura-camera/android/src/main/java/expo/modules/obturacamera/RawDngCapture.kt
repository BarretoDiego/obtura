package expo.modules.obturacamera

import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.DngCreator
import android.hardware.camera2.TotalCaptureResult
import android.media.Image
import android.media.ImageReader
import android.os.Handler
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.roundToInt

/**
 * Dual-surface JPEG + RAW_SENSOR (.dng) capture manager.
 *
 * Uses Android Camera2 `DngCreator` to write true 12/16-bit DNG files paired with their matching
 * `TotalCaptureResult` by sensor timestamp, preserves EXIF orientation and camera metadata, and
 * computes a SHA-256 digest for every persisted asset.
 */
class RawDngCapture(
  private val context: Context,
  private val ioHandler: Handler,
) {
  data class CapturedItem(
    val id: String,
    val uri: String,
    val filePath: String,
    val format: String, // "jpeg" | "raw_dng"
    val mimeType: String,
    val lensId: String,
    val width: Int,
    val height: Int,
    val sizeBytes: Long,
    val sha256: String,
    val iso: Int,
    val shutterSpeedSec: Double,
    val aperture: Double,
    val focalLengthMm: Double,
    val equiv35mm: Int,
    val whiteBalanceKelvin: Int?,
    val evOffset: Double,
    val capturedAtIso: String,
    val groupId: String,
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "id" to id,
      "uri" to uri,
      "filePath" to filePath,
      "format" to format,
      "mimeType" to mimeType,
      "lensId" to lensId,
      "width" to width,
      "height" to height,
      "sizeBytes" to sizeBytes,
      "sha256" to sha256,
      "iso" to iso,
      "shutterSpeedSec" to shutterSpeedSec,
      "aperture" to aperture,
      "focalLengthMm" to focalLengthMm,
      "equiv35mm" to equiv35mm,
      "whiteBalanceKelvin" to whiteBalanceKelvin,
      "evOffset" to evOffset,
      "capturedAtIso" to capturedAtIso,
      "groupId" to groupId,
    )
  }

  class CaptureSlot(
    val lens: S24HardwareProfile.LensProfile,
    val characteristics: CameraCharacteristics,
    val jpegReader: ImageReader,
    val rawReader: ImageReader?,
  ) {
    fun close() {
      runCatching { jpegReader.close() }
      runCatching { rawReader?.close() }
    }
  }

  private class PendingFrame(
    val expectedRaw: Boolean,
    val expectedJpeg: Boolean,
    val lens: S24HardwareProfile.LensProfile,
    val characteristics: CameraCharacteristics,
    val evOffset: Double,
    val kelvin: Int?,
    val groupId: String,
    val orientationDegrees: Int,
  ) {
    val latch = CountDownLatch(
      (if (expectedJpeg) 1 else 0) + (if (expectedRaw) 1 else 0)
    )
    @Volatile var captureResult: TotalCaptureResult? = null
    @Volatile var jpegBytes: ByteArray? = null
    @Volatile var jpegWidth: Int = 0
    @Volatile var jpegHeight: Int = 0
    @Volatile var rawImage: Image? = null
    val results = mutableListOf<CapturedItem>()
  }

  private val pendingByTimestamp = ConcurrentHashMap<Long, PendingFrame>()
  private val outputDir: File by lazy {
    File(context.filesDir, "obtura-captures").apply { mkdirs() }
  }

  fun createCaptureSlot(
    lens: S24HardwareProfile.LensProfile,
    characteristics: CameraCharacteristics,
    enableRaw: Boolean,
    maxImages: Int = 4,
  ): CaptureSlot {
    val jpegReader = ImageReader.newInstance(
      lens.maxWidth.coerceAtLeast(640),
      lens.maxHeight.coerceAtLeast(480),
      ImageFormat.JPEG,
      maxImages,
    )
    val rawReader = if (enableRaw && lens.rawSupported && lens.rawWidth != null && lens.rawHeight != null) {
      ImageReader.newInstance(
        lens.rawWidth,
        lens.rawHeight,
        ImageFormat.RAW_SENSOR,
        maxImages,
      )
    } else {
      null
    }
    return CaptureSlot(lens, characteristics, jpegReader, rawReader)
  }

  /**
   * Registers listeners on [slot]'s JPEG and optional RAW_SENSOR readers to capture one or more
   * frames (single or AEB burst) and returns a handle that waits until files are written and hashed.
   */
  fun prepareBatch(
    slot: CaptureSlot,
    expectJpeg: Boolean,
    expectRaw: Boolean,
    evOffsets: List<Double>,
    kelvin: Int?,
    groupId: String,
    orientationDegrees: Int = 90,
  ): BatchTracker {
    val tracker = BatchTracker(
      slot = slot,
      expectJpeg = expectJpeg,
      expectRaw = expectRaw && slot.rawReader != null,
      evOffsets = evOffsets,
      kelvin = kelvin,
      groupId = groupId,
      orientationDegrees = orientationDegrees,
    )

    slot.jpegReader.setOnImageAvailableListener({ reader ->
      val image = reader.acquireNextImage() ?: return@setOnImageAvailableListener
      try {
        if (tracker.isCancelled()) return@setOnImageAvailableListener
        val ts = image.timestamp
        val buffer = image.planes[0].buffer
        val bytes = ByteArray(buffer.remaining())
        buffer.get(bytes)
        tracker.onJpegArrived(ts, bytes, image.width, image.height)
      } finally {
        image.close()
      }
    }, ioHandler)

    slot.rawReader?.setOnImageAvailableListener({ reader ->
      val image = reader.acquireNextImage() ?: return@setOnImageAvailableListener
      if (tracker.isCancelled()) {
        image.close()
        return@setOnImageAvailableListener
      }
      val ts = image.timestamp
      if (!tracker.onRawArrived(ts, image)) {
        image.close()
      }
    }, ioHandler)

    return tracker
  }

  inner class BatchTracker(
    private val slot: CaptureSlot,
    private val expectJpeg: Boolean,
    private val expectRaw: Boolean,
    private val evOffsets: List<Double>,
    private val kelvin: Int?,
    private val groupId: String,
    private val orientationDegrees: Int,
  ) {
    private val framesByIndex = ConcurrentHashMap<Int, PendingFrame>()
    private val timestampToIndex = ConcurrentHashMap<Long, Int>()
    private val orphanedJpeg = ConcurrentHashMap<Long, Triple<ByteArray, Int, Int>>()
    private val orphanedRaw = ConcurrentHashMap<Long, Image>()
    private val cancelled = AtomicBoolean(false)
    private val failureReason = AtomicReference<String?>(null)
    private val lock = Any()

    init {
      evOffsets.forEachIndexed { idx, ev ->
        framesByIndex[idx] = PendingFrame(
          expectedRaw = expectRaw,
          expectedJpeg = expectJpeg,
          lens = slot.lens,
          characteristics = slot.characteristics,
          evOffset = ev,
          kelvin = kelvin,
          groupId = groupId,
          orientationDegrees = orientationDegrees,
        )
      }
    }

    fun isCancelled(): Boolean = cancelled.get()

    /**
     * Marks this batch cancelled/completed so any late-arriving `Image` or `TotalCaptureResult`
     * is immediately dropped & closed, and frees all currently buffered native `Image`s.
     */
    fun cancel(reason: String? = null) {
      if (reason != null) {
        failureReason.compareAndSet(null, reason)
      }
      cancelled.set(true)
      synchronized(lock) {
        for (frame in framesByIndex.values) {
          runCatching { frame.rawImage?.close() }
          frame.rawImage = null
          frame.jpegBytes = null
          while (frame.latch.count > 0) {
            frame.latch.countDown()
          }
        }
        orphanedRaw.values.forEach { runCatching { it.close() } }
        orphanedRaw.clear()
        orphanedJpeg.clear()
        timestampToIndex.keys.forEach { pendingByTimestamp.remove(it) }
      }
    }

    fun onCaptureStarted(frameIndex: Int, timestamp: Long) {
      synchronized(lock) {
        if (cancelled.get()) return
        val frame = framesByIndex[frameIndex] ?: return
        timestampToIndex[timestamp] = frameIndex
        pendingByTimestamp[timestamp] = frame

        orphanedJpeg.remove(timestamp)?.let { (bytes, w, h) ->
          frame.jpegBytes = bytes
          frame.jpegWidth = w
          frame.jpegHeight = h
          tryPersistJpegLocked(frame)
        }
        orphanedRaw.remove(timestamp)?.let { rawImg ->
          frame.rawImage = rawImg
          tryPersistRawLocked(frame)
        }
      }
    }

    fun onCaptureCompleted(frameIndex: Int, result: TotalCaptureResult) {
      synchronized(lock) {
        if (cancelled.get()) return
        val frame = framesByIndex[frameIndex] ?: return
        frame.captureResult = result
        result.get(CaptureResult.SENSOR_TIMESTAMP)?.let { ts ->
          timestampToIndex.putIfAbsent(ts, frameIndex)
          pendingByTimestamp.putIfAbsent(ts, frame)
          orphanedJpeg.remove(ts)?.let { (bytes, w, h) ->
            frame.jpegBytes = bytes
            frame.jpegWidth = w
            frame.jpegHeight = h
          }
          orphanedRaw.remove(ts)?.let { rawImg ->
            frame.rawImage = rawImg
          }
        }
        tryPersistJpegLocked(frame)
        tryPersistRawLocked(frame)
      }
    }

    internal fun onJpegArrived(timestamp: Long, bytes: ByteArray, width: Int, height: Int) {
      synchronized(lock) {
        if (cancelled.get()) return
        val idx = timestampToIndex[timestamp]
        val frame = idx?.let { framesByIndex[it] } ?: pendingByTimestamp[timestamp]
        if (frame == null) {
          orphanedJpeg[timestamp] = Triple(bytes, width, height)
          return
        }
        frame.jpegBytes = bytes
        frame.jpegWidth = width
        frame.jpegHeight = height
        tryPersistJpegLocked(frame)
      }
    }

    internal fun onRawArrived(timestamp: Long, image: Image): Boolean {
      synchronized(lock) {
        if (cancelled.get()) return false
        val idx = timestampToIndex[timestamp]
        val frame = idx?.let { framesByIndex[it] } ?: pendingByTimestamp[timestamp]
        if (frame == null) {
          orphanedRaw[timestamp] = image
          return true
        }
        frame.rawImage = image
        tryPersistRawLocked(frame)
        return true
      }
    }

    private fun tryPersistJpegLocked(frame: PendingFrame) {
      if (!frame.expectedJpeg || cancelled.get()) return
      val bytes = frame.jpegBytes ?: return
      val result = frame.captureResult ?: return
      frame.jpegBytes = null
      try {
        val item = persistJpeg(frame, bytes, frame.jpegWidth, frame.jpegHeight, result)
        frame.results.add(item)
      } catch (e: Exception) {
        failureReason.compareAndSet(null, "JPEG persist failed: ${e.message}")
      } finally {
        frame.latch.countDown()
      }
    }

    private fun tryPersistRawLocked(frame: PendingFrame) {
      if (!frame.expectedRaw || cancelled.get()) return
      val raw = frame.rawImage ?: return
      val result = frame.captureResult ?: return
      frame.rawImage = null
      try {
        val item = persistDng(frame, raw, result)
        frame.results.add(item)
      } catch (e: Exception) {
        failureReason.compareAndSet(null, "RAW DNG persist failed: ${e.message}")
      } finally {
        runCatching { raw.close() }
        frame.latch.countDown()
      }
    }

    fun awaitAll(timeoutMs: Long = 15_000L): List<CapturedItem> {
      val deadline = System.currentTimeMillis() + timeoutMs
      val collected = mutableListOf<CapturedItem>()
      var timedOut = false

      for (idx in evOffsets.indices) {
        val frame = framesByIndex[idx] ?: continue
        val remaining = (deadline - System.currentTimeMillis()).coerceAtLeast(0L)
        val completed = try {
          if (remaining > 0L) {
            frame.latch.await(remaining, TimeUnit.MILLISECONDS)
          } else {
            frame.latch.count == 0L
          }
        } catch (_: InterruptedException) {
          Thread.currentThread().interrupt()
          false
        }

        if (!completed) {
          timedOut = true
          break
        }
      }

      val expectedPerFrame = (if (expectJpeg) 1 else 0) + (if (expectRaw) 1 else 0)
      val expectedTotal = evOffsets.size * expectedPerFrame
      var missingFormatDetail: String? = null

      synchronized(lock) {
        if (!timedOut && !cancelled.get()) {
          for (idx in evOffsets.indices) {
            val frame = framesByIndex[idx] ?: continue
            val hasJpeg = frame.results.any { it.format == "jpeg" }
            val hasRaw = frame.results.any { it.format == "raw_dng" }
            if (frame.expectedJpeg && !hasJpeg) {
              missingFormatDetail = "missing JPEG for frame $idx"
            } else if (frame.expectedRaw && !hasRaw) {
              missingFormatDetail = "missing RAW DNG for frame $idx"
            }
            collected.addAll(frame.results)
          }
        }
      }

      // Mark cancelled/complete and clean up all held/orphaned native Image buffers so late frames close immediately.
      val failMsg = failureReason.get()
      cancel()

      if (timedOut || failMsg != null || missingFormatDetail != null || collected.size < expectedTotal) {
        val detail = when {
          timedOut -> "timed out after ${timeoutMs}ms"
          failMsg != null -> failMsg
          missingFormatDetail != null -> missingFormatDetail!!
          else -> "expected $expectedTotal assets, got ${collected.size}"
        }
        throw IllegalStateException("RAW/JPEG capture timed out or incomplete ($detail)")
      }

      return collected
    }
  }

  private fun persistJpeg(
    frame: PendingFrame,
    bytes: ByteArray,
    width: Int,
    height: Int,
    result: TotalCaptureResult,
  ): CapturedItem {
    val file = File(outputDir, buildFilename(frame.lens.id, frame.evOffset, "jpg"))
    FileOutputStream(file).use { it.write(bytes) }

    runCatching {
      val exif = ExifInterface(file.absolutePath)
      exif.setAttribute(ExifInterface.TAG_SOFTWARE, "Obtura (org.selfstream.obtura)")
      exif.setAttribute(ExifInterface.TAG_ORIENTATION, exifOrientation(frame.orientationDegrees).toString())
      exif.saveAttributes()
    }

    val sha256 = computeSha256(file)
    return buildItem(
      file = file,
      format = "jpeg",
      mimeType = "image/jpeg",
      width = width,
      height = height,
      sha256 = sha256,
      frame = frame,
      result = result,
    )
  }

  private fun persistDng(
    frame: PendingFrame,
    rawImage: Image,
    result: TotalCaptureResult,
  ): CapturedItem {
    val file = File(outputDir, buildFilename(frame.lens.id, frame.evOffset, "dng"))
    DngCreator(frame.characteristics, result).use { dngCreator ->
      dngCreator.setOrientation(exifOrientation(frame.orientationDegrees))
      dngCreator.setDescription("Captured by Obtura (org.selfstream.obtura) lens=${frame.lens.id}")
      FileOutputStream(file).use { stream ->
        dngCreator.writeImage(stream, rawImage)
      }
    }
    val sha256 = computeSha256(file)
    return buildItem(
      file = file,
      format = "raw_dng",
      mimeType = "image/x-adobe-dng",
      width = rawImage.width,
      height = rawImage.height,
      sha256 = sha256,
      frame = frame,
      result = result,
    )
  }

  private fun buildItem(
    file: File,
    format: String,
    mimeType: String,
    width: Int,
    height: Int,
    sha256: String,
    frame: PendingFrame,
    result: TotalCaptureResult,
  ): CapturedItem {
    val iso = result.get(CaptureResult.SENSOR_SENSITIVITY) ?: 100
    val expNs = result.get(CaptureResult.SENSOR_EXPOSURE_TIME) ?: 16_666_666L
    val aperture = result.get(CaptureResult.LENS_APERTURE)?.toDouble() ?: frame.lens.aperture
    val focalMm = result.get(CaptureResult.LENS_FOCAL_LENGTH)?.toDouble() ?: frame.lens.focalLengthMm

    return CapturedItem(
      id = UUID.randomUUID().toString(),
      uri = "file://${file.absolutePath}",
      filePath = file.absolutePath,
      format = format,
      mimeType = mimeType,
      lensId = frame.lens.id,
      width = width,
      height = height,
      sizeBytes = file.length(),
      sha256 = sha256,
      iso = iso,
      shutterSpeedSec = expNs.toDouble() / 1_000_000_000.0,
      aperture = (aperture * 100.0).roundToInt() / 100.0,
      focalLengthMm = (focalMm * 100.0).roundToInt() / 100.0,
      equiv35mm = frame.lens.equiv35mm,
      whiteBalanceKelvin = frame.kelvin,
      evOffset = frame.evOffset,
      capturedAtIso = Instant.now().toString(),
      groupId = frame.groupId,
    )
  }

  private fun buildFilename(lensId: String, evOffset: Double, ext: String): String {
    val stamp = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_SSS", Locale.US)
      .withZone(ZoneOffset.UTC)
      .format(Instant.now())
    val evTag = when {
      evOffset > 0.05 -> "_p${(evOffset * 10).roundToInt()}ev"
      evOffset < -0.05 -> "_m${(-evOffset * 10).roundToInt()}ev"
      else -> ""
    }
    return "OBT_${stamp}_${lensId}${evTag}.${ext}"
  }

  private fun exifOrientation(degrees: Int): Int = when (((degrees % 360) + 360) % 360) {
    90 -> ExifInterface.ORIENTATION_ROTATE_90
    180 -> ExifInterface.ORIENTATION_ROTATE_180
    270 -> ExifInterface.ORIENTATION_ROTATE_270
    else -> ExifInterface.ORIENTATION_NORMAL
  }

  private fun computeSha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buf = ByteArray(16 * 1024)
      while (true) {
        val read = input.read(buf)
        if (read <= 0) break
        digest.update(buf, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}
