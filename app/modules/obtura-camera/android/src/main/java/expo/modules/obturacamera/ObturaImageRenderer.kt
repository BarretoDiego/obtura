package expo.modules.obturacamera

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.ColorSpace
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import androidx.exifinterface.media.ExifInterface
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * High-speed native Android photo renderer backed by C++20 (`raw_processor.cpp`).
 *
 * Supports:
 * - `"preview"` mode: fast <=960px edge decode + C++ RAW/Film pipeline (~15-30ms) into cacheDir
 *   for instant real-time Lab RAW slider & recipe previews.
 * - `"save"` / `"save_copy"` mode: full-resolution (up to 4096px) decode preserving EXIF
 *   orientation, C++ pixel rendering, atomic persistence in `filesDir/obtura-captures/`,
 *   EXIF metadata copy, SHA-256 digest, and optional publication to Android Gallery (`MediaStore`).
 */
object ObturaImageRenderer {

  private const val PREVIEW_MAX_EDGE = 960
  private const val EXPORT_MAX_EDGE = 4096

  fun renderEditedPhoto(
    context: Context,
    sourceUri: String,
    adjustmentsJson: String,
    mode: String,
    saveToGallery: Boolean,
  ): Map<String, Any?> {
    val started = SystemClock.elapsedRealtime()
    val params = parseAdjustmentsToFloatArray(adjustmentsJson)
    val isPreview = mode == "preview"
    val maxEdge = if (isPreview) PREVIEW_MAX_EDGE else EXPORT_MAX_EDGE

    val sourceFile = resolveLocalFile(sourceUri)
    val decoderSource = when {
      sourceFile != null -> {
        require(sourceFile.isFile) { "Arquivo de foto não encontrado: $sourceUri" }
        ImageDecoder.createSource(sourceFile)
      }
      sourceUri.startsWith("content://") -> {
        ImageDecoder.createSource(context.contentResolver, Uri.parse(sourceUri))
      }
      else -> throw IllegalArgumentException("URI de imagem não suportada: $sourceUri")
    }

    val bitmap = ImageDecoder.decodeBitmap(decoderSource) { decoder, info, _ ->
      decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      decoder.isMutableRequired = true
      decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
      val w = info.size.width
      val h = info.size.height
      val edge = max(w, h)
      if (edge > maxEdge && edge > 0) {
        val scale = maxEdge.toFloat() / edge.toFloat()
        decoder.setTargetSize(
          (w * scale).roundToInt().coerceAtLeast(1),
          (h * scale).roundToInt().coerceAtLeast(1),
        )
      }
    }

    try {
      val width = bitmap.width
      val height = bitmap.height
      val pixels = IntArray(width * height)
      bitmap.getPixels(pixels, 0, width, 0, 0, width, height)

      val histFlat = IntArray(256)
      val clipOut = FloatArray(2)
      val processedNative = NativeRawProcessor.isAvailable &&
        NativeRawProcessor.processPixels(pixels, width, height, params, histFlat, clipOut)

      if (!processedNative) {
        processPixelsKotlinFallback(pixels, width, height, params, histFlat, clipOut)
      }

      bitmap.setPixels(pixels, 0, width, 0, 0, width, height)

      val outFile = if (isPreview) {
        val dir = File(context.cacheDir, "obtura-lab-preview").apply { mkdirs() }
        pruneOldPreviews(dir, keepCount = 6)
        File(dir, "preview_${System.currentTimeMillis()}.jpg")
      } else {
        val dir = File(context.filesDir, "obtura-captures").apply { mkdirs() }
        val prefix = if (mode == "save_copy") "OBT_COPY" else "OBT_EDIT"
        File(dir, "${prefix}_${System.currentTimeMillis()}.jpg")
      }

      val tmpFile = File(outFile.parentFile, "${outFile.name}.tmp")
      val jpegQuality = if (isPreview) 88 else 95
      try {
        FileOutputStream(tmpFile).use { out ->
          check(bitmap.compress(Bitmap.CompressFormat.JPEG, jpegQuality, out)) {
            "Falha ao codificar JPEG editado."
          }
        }
        if (!tmpFile.renameTo(outFile)) {
          tmpFile.copyTo(outFile, overwrite = true)
          tmpFile.delete()
        }
      } catch (e: Exception) {
        tmpFile.delete()
        outFile.delete()
        throw e
      }

      if (!isPreview && sourceFile != null) {
        copySafeExifMetadata(sourceFile, outFile)
      }

      val sha256 = computeSha256(outFile)
      val galleryUri = if (!isPreview && saveToGallery) {
        publishToMediaStore(context, outFile, outFile.name)?.toString()
      } else {
        null
      }

      val lumaNorm = normalizeHistogram(histFlat, 0)
      val redNorm = normalizeHistogram(histFlat, 64)
      val greenNorm = normalizeHistogram(histFlat, 128)
      val blueNorm = normalizeHistogram(histFlat, 192)
      val elapsedMs = SystemClock.elapsedRealtime() - started

      return mapOf(
        "uri" to Uri.fromFile(outFile).toString(),
        "filePath" to outFile.absolutePath,
        "galleryUri" to galleryUri,
        "width" to width,
        "height" to height,
        "sizeBytes" to outFile.length(),
        "sha256" to sha256,
        "elapsedMs" to elapsedMs,
        "engine" to if (processedNative) "cpp" else "kotlin",
        "lumaHistogram" to lumaNorm,
        "redHistogram" to redNorm,
        "greenHistogram" to greenNorm,
        "blueHistogram" to blueNorm,
        "clippedHighlightsPct" to (clipOut[0].toDouble() * 10.0).roundToInt() / 10.0,
        "crushedShadowsPct" to (clipOut[1].toDouble() * 10.0).roundToInt() / 10.0,
      )
    } finally {
      bitmap.recycle()
    }
  }

  fun publishPhotoToGallery(context: Context, sourceUri: String, displayName: String?): String? {
    val file = resolveLocalFile(sourceUri) ?: return null
    if (!file.isFile) return null
    val name = displayName?.takeIf { it.isNotBlank() } ?: file.name
    return publishToMediaStore(context, file, name)?.toString()
  }

  private fun publishToMediaStore(context: Context, source: File, displayName: String): Uri? {
    return try {
      val resolver = context.contentResolver
      val safeName = if (displayName.lowercase().endsWith(".jpg") || displayName.lowercase().endsWith(".jpeg")) {
        displayName
      } else {
        "$displayName.jpg"
      }
      val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, safeName)
        put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_DCIM}/Obtura")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
      val dest = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return null
      try {
        source.inputStream().use { input ->
          resolver.openOutputStream(dest)?.use { output -> input.copyTo(output) }
            ?: throw IllegalStateException("Não foi possível abrir saída do MediaStore")
        }
        val ready = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
        resolver.update(dest, ready, null, null)
        dest
      } catch (e: Exception) {
        runCatching { resolver.delete(dest, null, null) }
        null
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun copySafeExifMetadata(source: File, dest: File) {
    runCatching {
      val srcExif = ExifInterface(source.absolutePath)
      val dstExif = ExifInterface(dest.absolutePath)
      val tags = listOf(
        ExifInterface.TAG_MAKE,
        ExifInterface.TAG_MODEL,
        ExifInterface.TAG_DATETIME_ORIGINAL,
        ExifInterface.TAG_EXPOSURE_TIME,
        ExifInterface.TAG_F_NUMBER,
        ExifInterface.TAG_PHOTOGRAPHIC_SENSITIVITY,
        ExifInterface.TAG_FOCAL_LENGTH,
        ExifInterface.TAG_FOCAL_LENGTH_IN_35MM_FILM,
        ExifInterface.TAG_WHITE_BALANCE,
        ExifInterface.TAG_GPS_LATITUDE,
        ExifInterface.TAG_GPS_LATITUDE_REF,
        ExifInterface.TAG_GPS_LONGITUDE,
        ExifInterface.TAG_GPS_LONGITUDE_REF,
        ExifInterface.TAG_GPS_ALTITUDE,
        ExifInterface.TAG_GPS_ALTITUDE_REF,
      )
      for (tag in tags) {
        srcExif.getAttribute(tag)?.let { dstExif.setAttribute(tag, it) }
      }
      // Pixels are already decoded upright by ImageDecoder
      dstExif.setAttribute(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL.toString(),
      )
      dstExif.setAttribute(ExifInterface.TAG_SOFTWARE, "Obtura RAW Lab")
      dstExif.saveAttributes()
    }
  }

  private fun parseAdjustmentsToFloatArray(json: String): FloatArray {
    val arr = FloatArray(27)
    try {
      val root = JSONObject(json)
      val a = root.optJSONObject("adjustments") ?: root
      arr[0] = a.optDouble("exposureEv", 0.0).toFloat()
      arr[1] = a.optDouble("contrast", 0.0).toFloat()
      arr[2] = a.optDouble("highlights", 0.0).toFloat()
      arr[3] = a.optDouble("shadows", 0.0).toFloat()
      arr[4] = a.optDouble("whites", 0.0).toFloat()
      arr[5] = a.optDouble("blacks", 0.0).toFloat()
      arr[6] = a.optDouble("filmicCurve", 0.0).toFloat()
      arr[7] = a.optDouble("tempShift", 0.0).toFloat()
      arr[8] = a.optDouble("tintShift", 0.0).toFloat()
      arr[9] = a.optDouble("vibrance", 0.0).toFloat()
      arr[10] = a.optDouble("saturation", 0.0).toFloat()
      arr[11] = a.optDouble("colorChrome", 0.0).toFloat()
      arr[12] = if (a.optBoolean("monochrome", false)) 1f else 0f
      arr[13] = when (a.optString("bwFilter", "none")) {
        "red" -> 1f
        "orange" -> 2f
        "yellow" -> 3f
        "green" -> 4f
        else -> 0f
      }
      arr[14] = a.optDouble("splitShadowHue", 0.0).toFloat()
      arr[15] = a.optDouble("splitShadowStrength", 0.0).toFloat()
      arr[16] = a.optDouble("splitHighlightHue", 0.0).toFloat()
      arr[17] = a.optDouble("splitHighlightStrength", 0.0).toFloat()
      arr[18] = a.optDouble("clarity", 0.0).toFloat()
      arr[19] = a.optDouble("grainAmount", 0.0).toFloat()
      arr[20] = when (a.optString("grainSize", "fine")) {
        "medium" -> 1f
        "coarse" -> 2f
        else -> 0f
      }
      arr[21] = a.optDouble("grainRoughness", 0.0).toFloat()
      arr[22] = a.optDouble("halation", 0.0).toFloat()
      arr[23] = a.optDouble("bloom", 0.0).toFloat()
      arr[24] = a.optDouble("vignette", 0.0).toFloat()
      arr[25] = a.optDouble("fadeBlacks", 0.0).toFloat()
      arr[26] = a.optDouble("chromaticAberration", 0.0).toFloat()
    } catch (_: Exception) {
      // Keep neutral defaults
    }
    return arr
  }

  private fun normalizeHistogram(flat: IntArray, offset: Int): List<Double> {
    var peak = 1
    for (i in 0 until 64) {
      val v = flat[offset + i]
      if (v > peak) peak = v
    }
    val inv = 1.0 / peak.toDouble()
    return List(64) { i -> ((flat[offset + i] * inv) * 1000.0).roundToInt() / 1000.0 }
  }

  private fun pruneOldPreviews(dir: File, keepCount: Int) {
    runCatching {
      val files = dir.listFiles()?.sortedByDescending { it.lastModified() } ?: return
      if (files.size > keepCount) {
        files.drop(keepCount).forEach { it.delete() }
      }
    }
  }

  private fun resolveLocalFile(uri: String): File? {
    if (uri.startsWith("file://")) {
      val path = Uri.parse(uri).path ?: return null
      return File(path)
    }
    if (uri.startsWith("/")) {
      return File(uri)
    }
    return null
  }

  private fun computeSha256(file: File): String {
    val md = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buf = ByteArray(16 * 1024)
      while (true) {
        val read = input.read(buf)
        if (read <= 0) break
        md.update(buf, 0, read)
      }
    }
    return md.digest().joinToString("") { "%02x".format(it) }
  }

  private fun processPixelsKotlinFallback(
    pixels: IntArray,
    width: Int,
    height: Int,
    p: FloatArray,
    hist: IntArray,
    clipOut: FloatArray,
  ) {
    val expGain = 2.0.pow(p[0].coerceIn(-3f, 3f).toDouble()).toFloat()
    val contrastK = 1f + (p[1].coerceIn(-100f, 100f) / 100f) * 0.75f
    val satK = 1f + (p[10].coerceIn(-100f, 100f) / 100f) * 0.85f
    val mono = p[12] >= 0.5f
    var clipped = 0
    var crushed = 0
    val total = max(1, width * height)

    for (i in pixels.indices) {
      val px = pixels[i]
      val a = (px ushr 24) and 0xFF
      var r = (((px ushr 16) and 0xFF) / 255f) * expGain
      var g = (((px ushr 8) and 0xFF) / 255f) * expGain
      var b = ((px and 0xFF) / 255f) * expGain
      r = ((r - 0.5f) * contrastK + 0.5f).coerceIn(0f, 1f)
      g = ((g - 0.5f) * contrastK + 0.5f).coerceIn(0f, 1f)
      b = ((b - 0.5f) * contrastK + 0.5f).coerceIn(0f, 1f)
      val l = (0.2126f * r + 0.7152f * g + 0.0722f * b).coerceIn(0f, 1f)
      if (mono) {
        r = l; g = l; b = l
      } else if (abs(satK - 1f) > 0.01f) {
        r = (l + (r - l) * satK).coerceIn(0f, 1f)
        g = (l + (g - l) * satK).coerceIn(0f, 1f)
        b = (l + (b - l) * satK).coerceIn(0f, 1f)
      }
      val r8 = (r * 255f + 0.5f).toInt().coerceIn(0, 255)
      val g8 = (g * 255f + 0.5f).toInt().coerceIn(0, 255)
      val b8 = (b * 255f + 0.5f).toInt().coerceIn(0, 255)
      val l8 = ((54 * r8 + 183 * g8 + 19 * b8) ushr 8).coerceIn(0, 255)
      pixels[i] = (a shl 24) or (r8 shl 16) or (g8 shl 8) or b8
      hist[l8 ushr 2]++
      hist[64 + (r8 ushr 2)]++
      hist[128 + (g8 ushr 2)]++
      hist[192 + (b8 ushr 2)]++
      if (l8 >= 245) clipped++
      if (l8 <= 10) crushed++
    }
    clipOut[0] = (100f * clipped) / total.toFloat()
    clipOut[1] = (100f * crushed) / total.toFloat()
  }
}
