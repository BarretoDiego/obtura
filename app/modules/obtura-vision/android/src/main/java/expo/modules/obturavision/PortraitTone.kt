package expo.modules.obturavision

import kotlin.math.floor
import kotlin.math.roundToInt

internal class PortraitMask(
  private val confidence: FloatArray,
  private val maskWidth: Int,
  private val maskHeight: Int,
) {
  init {
    require(maskWidth > 0 && maskHeight > 0)
    require(confidence.size.toLong() == maskWidth.toLong() * maskHeight)
  }

  fun hasSubject(): Boolean {
    val sampleStep = (confidence.size / 16_384).coerceAtLeast(1)
    var strong = 0
    var total = 0
    for (index in confidence.indices step sampleStep) {
      if (confidence[index] >= 0.7f) strong++
      total++
    }
    return strong >= maxOf(4, total / 100)
  }

  fun applyTo(pixels: IntArray, width: Int, height: Int) {
    require(width > 0 && height > 0 && pixels.size.toLong() == width.toLong() * height)
    val xScale = maskWidth.toFloat() / width
    val yScale = maskHeight.toFloat() / height
    for (y in 0 until height) {
      val maskY = ((y + 0.5f) * yScale - 0.5f).coerceIn(0f, maskHeight - 1f)
      val top = floor(maskY).toInt()
      val bottom = (top + 1).coerceAtMost(maskHeight - 1)
      val yMix = maskY - top
      for (x in 0 until width) {
        val maskX = ((x + 0.5f) * xScale - 0.5f).coerceIn(0f, maskWidth - 1f)
        val left = floor(maskX).toInt()
        val right = (left + 1).coerceAtMost(maskWidth - 1)
        val xMix = maskX - left
        val topValue = mix(confidence[top * maskWidth + left], confidence[top * maskWidth + right], xMix)
        val bottomValue = mix(confidence[bottom * maskWidth + left], confidence[bottom * maskWidth + right], xMix)
        val probability = mix(topValue, bottomValue, yMix)
        val index = y * width + x
        pixels[index] = liftPortraitShadows(pixels[index], probability)
      }
    }
  }

  private fun mix(from: Float, to: Float, amount: Float): Float = from + (to - from) * amount
}

internal fun liftPortraitShadows(argb: Int, personConfidence: Float): Int {
  if (!personConfidence.isFinite() || personConfidence <= 0.35f) return argb
  val red = (argb ushr 16) and 255
  val green = (argb ushr 8) and 255
  val blue = argb and 255

  // Feather uncertain edges and taper the exposure lift as a channel approaches white.
  val edge = ((personConfidence - 0.35f) / 0.5f).coerceAtMost(1f)
  val subject = edge * edge * (3f - 2f * edge)
  val brightest = maxOf(red, green, blue) / 255f
  val headroom = 1f - brightest
  val gain = 1f + 0.65f * subject * headroom * headroom
  val newRed = (red * gain).roundToInt()
  val newGreen = (green * gain).roundToInt()
  val newBlue = (blue * gain).roundToInt()
  return (argb and -0x1000000) or (newRed shl 16) or (newGreen shl 8) or newBlue
}
