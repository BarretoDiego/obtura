package expo.modules.obturacamera

import android.media.Image
import java.nio.ByteBuffer
import java.util.Locale
import kotlin.random.Random
import kotlin.system.measureNanoTime

private fun plane(width: Int, height: Int, row: Int, pixel: Int, random: Random): Image.Plane {
  // Android need not expose padding after the last row.
  val buffer = ByteBuffer.allocateDirect((height - 1) * row + (width - 1) * pixel + 1)
  for (index in 0 until buffer.capacity()) {
    buffer.put(index, random.nextInt(256).toByte())
  }
  return Image.Plane(buffer, row, pixel)
}

private fun fixture(width: Int, height: Int, yStride: Int, uStride: Int, vStride: Int): Image {
  val random = Random(29)
  val cw = (width + 1) / 2
  val ch = (height + 1) / 2
  return Image(
    width, height,
    arrayOf(
      plane(width, height, width * yStride + 24, yStride, random),
      plane(cw, ch, cw * uStride + 12, uStride, random),
      plane(cw, ch, cw * vStride + 19, vStride, random),
    ),
  )
}

private fun interleavedFixture(): Image {
  val width = 320
  val height = 240
  val y = plane(width, height, width + 16, 1, Random(52))
  val uvRow = width + 16
  val uv = ByteBuffer.allocateDirect((height / 2 - 1) * uvRow + width)
  val random = Random(54)
  for (index in 0 until uv.capacity()) uv.put(index, random.nextInt(256).toByte())
  val v = Image.Plane(uv.duplicate(), uvRow, 2)
  val u = Image.Plane(uv.duplicate().position(1).slice(), uvRow, 2)
  return Image(width, height, arrayOf(y, u, v))
}

fun main() {
  val analyzer = FrameTelemetryAnalyzer()
  val jvmMethod = FrameTelemetryAnalyzer::class.java.getDeclaredMethod(
    "accumulateOnJvm", Image::class.java, Array<Image.Plane>::class.java, LongArray::class.java,
  ).apply { isAccessible = true }
  val nativeClass = Class.forName("expo.modules.obturacamera.NativeFrameTelemetry")
  val nativeInstance = nativeClass.getDeclaredField("INSTANCE")
    .apply { isAccessible = true }.get(null)
  val nativeMethod = nativeClass.getDeclaredMethod(
    "tryAccumulate", Image::class.java, Array<Image.Plane>::class.java, LongArray::class.java,
  ).apply { isAccessible = true }

  val jvmStats = LongArray(262)
  val nativeStats = LongArray(262)
  fun jvm(image: Image) {
    jvmMethod.invoke(analyzer, image, image.planes, jvmStats)
  }
  fun native(image: Image) = nativeMethod.invoke(nativeInstance, image, image.planes, nativeStats) == true

  val interleaved = interleavedFixture()
  val planar = fixture(320, 240, 1, 1, 1)
  val fixtures = listOf(
    planar,
    interleaved,
    fixture(321, 241, 2, 1, 2),
    fixture(1, 1, 1, 1, 1),
    fixture(33, 17, 1, 1, 1),
    fixture(127, 95, 1, 1, 1),
    fixture(64, 66, 1, 2, 2),
  )
  for (image in fixtures) {
    jvm(image)
    check(native(image)) { "JNI rejected ${image.width} × ${image.height}" }
    check(jvmStats.contentEquals(nativeStats)) {
      "JNI and Kotlin disagree on ${image.width} × ${image.height}"
    }
    val expectedSamples = (image.width + 1L) / 2 * ((image.height + 1L) / 2)
    check(jvmStats[256] == expectedSamples)
  }
  val truncated = fixture(320, 240, 1, 1, 1)
  truncated.planes[0].buffer.limit(31)
  check(!native(truncated))
  jvm(truncated)
  check(jvmStats[256] == 16L)
  println("Paridade exata em ${fixtures.size} layouts e fallback confirmado para plano truncado.")

  repeat(2_000) {
    jvm(interleaved)
    check(native(interleaved))
  }
  fun report(label: String, image: Image) {
    val trialFrames = 1_000
    val jvmTimes = mutableListOf<Double>()
    val nativeTimes = mutableListOf<Double>()
    repeat(5) {
      jvmTimes += measureNanoTime { repeat(trialFrames) { jvm(image) } } / trialFrames / 1_000.0
      nativeTimes += measureNanoTime { repeat(trialFrames) { check(native(image)) } } / trialFrames / 1_000.0
    }
    val kotlinMedian = jvmTimes.sorted()[2]
    val nativeMedian = nativeTimes.sorted()[2]
    println(String.format(Locale.ROOT, "%s • Kotlin %.2f µs • JNI+C++ %.2f µs • %.2fx",
      label, kotlinMedian, nativeMedian, kotlinMedian / nativeMedian))
  }
  report("320×240 planar", planar)
  report("320×240 intercalado", interleaved)
  analyzer.release()
}
