package expo.modules.obturavision

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PortraitToneTest {
  @Test
  fun shadowLiftTracksPortraitMaskAndFeathersBoundary() {
    val original = 0xff403020.toInt()
    val mask = PortraitMask(floatArrayOf(1f, 0f, 1f, 0f), 2, 2)
    val pixels = IntArray(8) { original }

    mask.applyTo(pixels, 4, 2)

    assertTrue(pixels[0] > pixels[1])
    assertTrue(pixels[1] > original)
    assertEquals(original, pixels[2])
    assertEquals(original, pixels[3])
    assertEquals(pixels[0], pixels[4])
  }

  @Test
  fun highlightsAndAlphaArePreserved() {
    val white = 0x7fffffff
    val shadow = 0x7f403020

    assertEquals(white, liftPortraitShadows(white, 1f))
    assertEquals(0x7f, liftPortraitShadows(shadow, 1f) ushr 24)
    assertEquals(shadow, liftPortraitShadows(shadow, Float.NaN))
  }

  @Test
  fun isolatedArtifactsAndLowConfidenceDoNotCountAsPortraits() {
    val confidence = FloatArray(400) { 0.44f }
    confidence[0] = 0.99f
    assertFalse(PortraitMask(confidence, 20, 20).hasSubject())

    confidence.fill(0.92f, 20, 40)
    assertTrue(PortraitMask(confidence, 20, 20).hasSubject())
  }
}
