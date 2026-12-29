package expo.modules.obturavision

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.ColorSpace
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt

class ObturaVisionModule : Module() {
  private val context: Context
    get() = checkNotNull(appContext.reactContext?.applicationContext) { "Contexto Android indisponível." }

  override fun definition() = ModuleDefinition {
    Name("ObturaVision")

    AsyncFunction("improvePortrait") { uri: String ->
      improvePortrait(context, uri)
    }

    AsyncFunction("savePortraitCopy") { uri: String ->
      saveCopy(context, fileIn(uri, previewDir(context))).toString()
    }

    AsyncFunction("discardPortraitPreview") { uri: String ->
      fileIn(uri, previewDir(context)).delete()
    }
  }

  private fun improvePortrait(context: Context, uri: String): Map<String, Any> {
    val source = fileIn(uri, File(context.filesDir, "obtura-captures"))
    require(source.isFile && source.extension.lowercase() in setOf("jpg", "jpeg", "png")) {
      "Selecione um JPEG ou PNG disponível no Rolo."
    }

    val started = SystemClock.elapsedRealtime()
    val bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(source)) { decoder, info, _ ->
      decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      decoder.isMutableRequired = true
      decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
      val width = info.size.width
      val height = info.size.height
      val scale = MAX_EDGE.toFloat() / maxOf(width, height)
      if (scale < 1f) {
        decoder.setTargetSize(
          (width * scale).roundToInt().coerceAtLeast(1),
          (height * scale).roundToInt().coerceAtLeast(1),
        )
      }
    }

    try {
      val model = context.assets.open(MODEL_PATH).use { it.readBytes() }
      val modelBuffer = ByteBuffer.allocateDirect(model.size).order(ByteOrder.nativeOrder())
      modelBuffer.put(model).rewind()
      val options = ImageSegmenter.ImageSegmenterOptions.builder()
        .setBaseOptions(BaseOptions.builder().setModelAssetBuffer(modelBuffer).build())
        .setRunningMode(RunningMode.IMAGE)
        .setOutputCategoryMask(false)
        .setOutputConfidenceMasks(true)
        .build()

      val mask = segment(context, bitmap, options)

      if (!mask.hasSubject()) {
        return mapOf("status" to "no_subject")
      }

      val width = bitmap.width
      val height = bitmap.height
      val pixels = IntArray(width * height)
      bitmap.getPixels(pixels, 0, width, 0, 0, width, height)
      mask.applyTo(pixels, width, height)
      bitmap.setPixels(pixels, 0, width, 0, 0, width, height)
      val previewDir = previewDir(context)
      check(previewDir.isDirectory || previewDir.mkdirs()) { "Cache de prévias indisponível." }
      val preview = File.createTempFile("retrato-", ".jpg", previewDir)
      try {
        preview.outputStream().use { output ->
          check(bitmap.compress(Bitmap.CompressFormat.JPEG, 95, output)) {
            "Não foi possível codificar a prévia."
          }
        }
      } catch (error: Exception) {
        preview.delete()
        throw error
      }
      return mapOf(
        "status" to "ready",
        "uri" to Uri.fromFile(preview).toString(),
        "width" to width,
        "height" to height,
        "elapsedMs" to SystemClock.elapsedRealtime() - started,
      )
    } finally {
      bitmap.recycle()
    }
  }

  private fun segment(
    context: Context,
    original: Bitmap,
    options: ImageSegmenter.ImageSegmenterOptions,
  ): PortraitMask {
    val inputScale = INFERENCE_EDGE.toFloat() / maxOf(original.width, original.height)
    val inputBitmap = if (inputScale < 1f) {
      Bitmap.createScaledBitmap(
        original,
        (original.width * inputScale).roundToInt().coerceAtLeast(1),
        (original.height * inputScale).roundToInt().coerceAtLeast(1),
        true,
      )
    } else {
      original.copy(Bitmap.Config.ARGB_8888, false)
    }
    // Closing MPImage releases its Bitmap. Keep the decoded original for the final render.
    return BitmapImageBuilder(inputBitmap).build().use { input ->
      ImageSegmenter.createFromOptions(context, options).use { segmenter ->
        val masks = segmenter.segment(input).confidenceMasks().orElseThrow {
          IllegalStateException("A segmentação não produziu um mapa de confiança.")
        }
        try {
          // This bundled model has one confidence channel, labeled `selfie`.
          val person = masks.single()
          val confidence = FloatArray(person.width * person.height)
          ByteBufferExtractor.extract(person)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .get(confidence)
          PortraitMask(confidence, person.width, person.height)
        } finally {
          masks.forEach { it.close() }
        }
      }
    }
  }

  private fun previewDir(context: Context) = File(context.cacheDir, "obtura-portrait")

  private fun fileIn(uri: String, directory: File): File {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == null || parsed.scheme == "file") { "Use uma foto local do Obtura." }
    val path = if (parsed.scheme == "file") parsed.path else uri
    val file = File(requireNotNull(path)).canonicalFile
    require(file.parentFile == directory.canonicalFile) { "Arquivo fora da pasta do Obtura." }
    return file
  }

  private fun saveCopy(context: Context, source: File): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, "Obtura-Retrato-${System.currentTimeMillis()}.jpg")
      put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
      put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Obtura")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val destination = checkNotNull(resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)) {
      "A galeria não conseguiu criar a cópia."
    }
    try {
      source.inputStream().use { input ->
        checkNotNull(resolver.openOutputStream(destination)).use { output -> input.copyTo(output) }
      }
      val ready = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
      check(resolver.update(destination, ready, null, null) == 1) { "Não foi possível publicar a cópia." }
      return destination
    } catch (error: Exception) {
      runCatching { resolver.delete(destination, null, null) }
      throw error
    }
  }

  companion object {
    private const val MODEL_PATH = "selfie_segmenter.tflite"
    private const val MAX_EDGE = 2048
    private const val INFERENCE_EDGE = 640
  }
}
