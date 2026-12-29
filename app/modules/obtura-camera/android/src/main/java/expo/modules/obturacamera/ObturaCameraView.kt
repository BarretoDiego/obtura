package expo.modules.obturacamera

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RenderEffect
import android.graphics.Shader
import android.graphics.SurfaceTexture
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.LinearLayout
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * ExpoView rendering the primary Camera2 preview `TextureView` plus an optional secondary
 * `TextureView` for concurrent dual-camera preview (PiP overlay or 50/50 split layout).
 *
 * Applies the selected film/RAW look live over the camera stream (GPU color matrix plus
 * optical overlays for split toning, halation, bloom, grain and vignette) and forwards
 * tap-to-focus/meter coordinates.
 */
@SuppressLint("ViewConstructor")
class ObturaCameraView(
  context: Context,
  appContext: AppContext,
) : ExpoView(context, appContext) {

  val onTapFocus by EventDispatcher()
  val onPreviewReady by EventDispatcher()

  override val shouldUseAndroidLayout = true

  private val previewFrame = FrameLayout(context)
  private val primaryTexture = TextureView(context)
  private val secondaryTexture = TextureView(context)
  private val lookOverlay = LookOverlayView(context)
  private var currentLook = PreviewLook()

  private val displayManager = context.getSystemService(DisplayManager::class.java)
  private val displayListener = object : DisplayManager.DisplayListener {
    override fun onDisplayAdded(displayId: Int) = Unit
    override fun onDisplayRemoved(displayId: Int) = Unit
    override fun onDisplayChanged(displayId: Int) {
      if (displayId == display?.displayId) {
        applyAspectTransform(primaryTexture, primaryTexture.width, primaryTexture.height)
        applyAspectTransform(secondaryTexture, secondaryTexture.width, secondaryTexture.height)
      }
    }
  }

  private var primarySurface: Surface? = null
  private var secondarySurface: Surface? = null

  var concurrentMode: Boolean = false
    set(value) {
      if (field == value) return
      field = value
      updateLayoutMode()
      notifySurfaceChange()
    }

  var concurrentLayout: String = "pip" // "pip" | "split"
    set(value) {
      field = value
      updateLayoutMode()
    }

  var aspectRatio: String = "4:3"
    set(value) {
      field = value
      applyAspectTransform(primaryTexture, primaryTexture.width, primaryTexture.height)
    }

  init {
    setBackgroundColor(Color.BLACK)
    addView(
      previewFrame,
      LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.MATCH_PARENT,
      ),
    )

    previewFrame.addView(
      primaryTexture,
      FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT,
      ),
    )

    secondaryTexture.visibility = View.GONE
    secondaryTexture.outlineProvider = object : ViewOutlineProvider() {
      override fun getOutline(view: View, outline: Outline) {
        val radius = if (concurrentLayout == "pip") 28f else 0f
        outline.setRoundRect(0, 0, view.width, view.height, radius)
      }
    }
    secondaryTexture.clipToOutline = true

    previewFrame.addView(
      secondaryTexture,
      FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT,
      ),
    )

    lookOverlay.isClickable = false
    lookOverlay.isFocusable = false
    previewFrame.addView(
      lookOverlay,
      FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT,
      ),
    )

    primaryTexture.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
      override fun onSurfaceTextureAvailable(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
        surfaceTexture.setDefaultBufferSize(1920, 1440)
        primarySurface?.release()
        primarySurface = Surface(surfaceTexture)
        applyAspectTransform(primaryTexture, width, height)
        applyLookToTextures(currentLook)
        notifySurfaceChange()
        onPreviewReady(mapOf("width" to width, "height" to height, "concurrent" to concurrentMode))
      }

      override fun onSurfaceTextureSizeChanged(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
        applyAspectTransform(primaryTexture, width, height)
      }

      override fun onSurfaceTextureDestroyed(surfaceTexture: SurfaceTexture): Boolean {
        primarySurface?.release()
        primarySurface = null
        notifySurfaceChange()
        return true
      }

      override fun onSurfaceTextureUpdated(surfaceTexture: SurfaceTexture) = Unit
    }

    secondaryTexture.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
      override fun onSurfaceTextureAvailable(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
        surfaceTexture.setDefaultBufferSize(1280, 960)
        secondarySurface?.release()
        secondarySurface = Surface(surfaceTexture)
        applyAspectTransform(secondaryTexture, width, height)
        applyLookToTextures(currentLook)
        notifySurfaceChange()
      }

      override fun onSurfaceTextureSizeChanged(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
        applyAspectTransform(secondaryTexture, width, height)
      }

      override fun onSurfaceTextureDestroyed(surfaceTexture: SurfaceTexture): Boolean {
        secondarySurface?.release()
        secondarySurface = null
        notifySurfaceChange()
        return true
      }

      override fun onSurfaceTextureUpdated(surfaceTexture: SurfaceTexture) = Unit
    }

    previewFrame.setOnTouchListener { view, event ->
      if (event.action == MotionEvent.ACTION_UP && view.width > 0 && view.height > 0) {
        val nx = (event.x / view.width.toFloat()).toDouble().coerceIn(0.0, 1.0)
        val ny = (event.y / view.height.toFloat()).toDouble().coerceIn(0.0, 1.0)
        onTapFocus(mapOf("x" to nx, "y" to ny))
      }
      true
    }
  }

  /** Live look sent from JS (`JSON.stringify({ adjustments })`). */
  fun applyLookJson(json: String) {
    val look = parseLook(json)
    currentLook = look
    applyLookToTextures(look)
    lookOverlay.setLook(look)
  }

  private fun applyLookToTextures(look: PreviewLook) {
    val lookFilter = buildLookColorFilter(look)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val effect = lookFilter?.let { RenderEffect.createColorFilterEffect(it) }
      primaryTexture.setRenderEffect(effect)
      secondaryTexture.setRenderEffect(effect)
    } else {
      val paint = lookFilter?.let { filter ->
        Paint().apply { colorFilter = filter }
      }
      primaryTexture.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
      secondaryTexture.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
    }
    primaryTexture.invalidate()
    secondaryTexture.invalidate()
    previewFrame.invalidate()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    displayManager.registerDisplayListener(displayListener, Handler(Looper.getMainLooper()))
  }

  override fun onDetachedFromWindow() {
    displayManager.unregisterDisplayListener(displayListener)
    super.onDetachedFromWindow()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    updateLayoutMode()
  }

  private fun updateLayoutMode() {
    val w = width
    val h = height
    if (!concurrentMode) {
      primaryTexture.layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT,
      )
      secondaryTexture.visibility = View.GONE
      return
    }

    secondaryTexture.visibility = View.VISIBLE
    if (concurrentLayout == "split" && h > 0) {
      val halfH = h / 2
      primaryTexture.layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        halfH,
        Gravity.TOP,
      )
      secondaryTexture.layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        h - halfH,
        Gravity.BOTTOM,
      )
    } else if (w > 0 && h > 0) {
      primaryTexture.layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT,
      )
      val pipW = (w * 0.30f).roundToInt().coerceAtLeast(180)
      val pipH = (pipW * 4f / 3f).roundToInt()
      val margin = (w * 0.04f).roundToInt().coerceAtLeast(24)
      val params = FrameLayout.LayoutParams(pipW, pipH, Gravity.TOP or Gravity.END)
      params.setMargins(margin, margin, margin, margin)
      secondaryTexture.layoutParams = params
    }
    secondaryTexture.invalidateOutline()
  }

  private fun applyAspectTransform(textureView: TextureView, viewWidth: Int, viewHeight: Int) {
    if (viewWidth <= 0 || viewHeight <= 0) return
    val rotation = displayRotationDegrees(display?.rotation)
    val isLandscape = rotation % 180 != 0
    // Camera2's TextureView transform accounts for sensor orientation; compensate the display
    // rotation and center-crop the 4:3 stream without stretching it.
    val targetWidth = if (isLandscape) viewHeight else viewWidth
    val targetHeight = if (isLandscape) viewWidth else viewHeight
    val scale = maxOf(targetWidth / 3f, targetHeight / 4f)
    val centerX = viewWidth / 2f
    val centerY = viewHeight / 2f
    val matrix = Matrix().apply {
      setScale(3f * scale / viewWidth, 4f * scale / viewHeight, centerX, centerY)
      postRotate(-rotation.toFloat(), centerX, centerY)
    }
    textureView.setTransform(matrix)
  }

  private fun notifySurfaceChange() {
    ObturaCameraModule.activeEngine?.attachPreviewSurfaces(
      primary = primarySurface,
      secondary = if (concurrentMode) secondarySurface else null,
    )
  }

  private fun parseLook(json: String): PreviewLook {
    return try {
      val root = JSONObject(json)
      val a = root.optJSONObject("adjustments") ?: root
      PreviewLook(
        exposureEv = a.optDouble("exposureEv", 0.0).toFloat(),
        contrast = a.optDouble("contrast", 0.0).toFloat(),
        highlights = a.optDouble("highlights", 0.0).toFloat(),
        shadows = a.optDouble("shadows", 0.0).toFloat(),
        whites = a.optDouble("whites", 0.0).toFloat(),
        blacks = a.optDouble("blacks", 0.0).toFloat(),
        tempShift = a.optDouble("tempShift", 0.0).toFloat(),
        tintShift = a.optDouble("tintShift", 0.0).toFloat(),
        vibrance = a.optDouble("vibrance", 0.0).toFloat(),
        saturation = a.optDouble("saturation", 0.0).toFloat(),
        monochrome = a.optBoolean("monochrome", false),
        bwFilter = a.optString("bwFilter", "none"),
        clarity = a.optDouble("clarity", 0.0).toFloat(),
        grainAmount = a.optDouble("grainAmount", 0.0).toFloat(),
        halation = a.optDouble("halation", 0.0).toFloat(),
        bloom = a.optDouble("bloom", 0.0).toFloat(),
        vignette = a.optDouble("vignette", 0.0).toFloat(),
        fadeBlacks = a.optDouble("fadeBlacks", 0.0).toFloat(),
        splitShadowHue = a.optDouble("splitShadowHue", 0.0).toFloat(),
        splitShadowStrength = a.optDouble("splitShadowStrength", 0.0).toFloat(),
        splitHighlightHue = a.optDouble("splitHighlightHue", 0.0).toFloat(),
        splitHighlightStrength = a.optDouble("splitHighlightStrength", 0.0).toFloat(),
      )
    } catch (_: Exception) {
      PreviewLook()
    }
  }

  private fun buildLookColorFilter(look: PreviewLook): ColorMatrixColorFilter? {
    val isIdentity =
      abs(look.exposureEv) < 0.005f &&
        abs(look.contrast) < 0.005f &&
        abs(look.highlights) < 0.005f &&
        abs(look.shadows) < 0.005f &&
        abs(look.whites) < 0.005f &&
        abs(look.blacks) < 0.005f &&
        abs(look.tempShift) < 0.005f &&
        abs(look.tintShift) < 0.005f &&
        abs(look.vibrance) < 0.005f &&
        abs(look.saturation) < 0.005f &&
        abs(look.clarity) < 0.005f &&
        abs(look.fadeBlacks) < 0.005f &&
        !look.monochrome
    if (isIdentity) return null

    val exposure = 2.0.pow(look.exposureEv.coerceIn(-3f, 3f).toDouble()).toFloat()
    val contrastFactor =
      1f + (look.contrast / 100f) * 0.75f + (look.clarity / 100f) * 0.22f
    val fade = look.fadeBlacks / 100f
    val factor = (exposure * contrastFactor * (1f - fade * 0.22f)).coerceIn(0.04f, 8f)
    val offset =
      127.5f * (1f - factor) +
        (look.whites / 100f) * 18f +
        (look.blacks / 100f) * 18f +
        (look.shadows / 100f) * 16f -
        (look.highlights / 100f) * 14f +
        fade * 24f

    val temp = look.tempShift / 100f
    val tint = look.tintShift / 100f
    // Fold subtle split-toning shadow/highlight bias cleanly into the GPU ColorMatrix
    // instead of drawing muddy full-screen alpha rectangles over the preview.
    var splitR = 0f
    var splitG = 0f
    var splitB = 0f
    if (look.splitShadowStrength > 1f) {
      val shRgb = Color.HSVToColor(floatArrayOf(normalizeHueStatic(look.splitShadowHue), 0.5f, 1f))
      val amt = (look.splitShadowStrength / 100f) * 14f
      splitR += ((Color.red(shRgb) / 255f) - 0.5f) * amt
      splitG += ((Color.green(shRgb) / 255f) - 0.5f) * amt
      splitB += ((Color.blue(shRgb) / 255f) - 0.5f) * amt
    }
    if (look.splitHighlightStrength > 1f) {
      val hlRgb = Color.HSVToColor(floatArrayOf(normalizeHueStatic(look.splitHighlightHue), 0.4f, 1f))
      val amt = (look.splitHighlightStrength / 100f) * 12f
      splitR += ((Color.red(hlRgb) / 255f) - 0.5f) * amt
      splitG += ((Color.green(hlRgb) / 255f) - 0.5f) * amt
      splitB += ((Color.blue(hlRgb) / 255f) - 0.5f) * amt
    }
    val rScale = (1f + temp * 0.24f + tint * 0.06f).coerceAtLeast(0.05f)
    val gScale = (1f - tint * 0.14f).coerceAtLeast(0.05f)
    val bScale = (1f - temp * 0.24f + tint * 0.06f).coerceAtLeast(0.05f)

    val m = FloatArray(20)
    if (look.monochrome) {
      val weights = when (look.bwFilter) {
        "red" -> floatArrayOf(0.62f, 0.30f, 0.08f)
        "orange" -> floatArrayOf(0.48f, 0.40f, 0.12f)
        "yellow" -> floatArrayOf(0.36f, 0.50f, 0.14f)
        "green" -> floatArrayOf(0.18f, 0.64f, 0.18f)
        else -> floatArrayOf(0.299f, 0.587f, 0.114f)
      }
      val wr = weights[0]
      val wg = weights[1]
      val wb = weights[2]
      m[0] = factor * rScale * wr
      m[1] = factor * rScale * wg
      m[2] = factor * rScale * wb
      m[4] = offset + splitR
      m[5] = factor * gScale * wr
      m[6] = factor * gScale * wg
      m[7] = factor * gScale * wb
      m[9] = offset + splitG
      m[10] = factor * bScale * wr
      m[11] = factor * bScale * wg
      m[12] = factor * bScale * wb
      m[14] = offset + splitB
    } else {
      val sat = (1f + (look.saturation / 100f) * 0.85f + (look.vibrance / 100f) * 0.35f)
        .coerceIn(0f, 2.2f)
      val lr = 0.213f
      val lg = 0.715f
      val lb = 0.072f
      val inv = 1f - sat
      val sr = lr * inv
      val sg = lg * inv
      val sb = lb * inv
      m[0] = factor * rScale * (sr + sat)
      m[1] = factor * rScale * sg
      m[2] = factor * rScale * sb
      m[4] = offset + splitR
      m[5] = factor * gScale * sr
      m[6] = factor * gScale * (sg + sat)
      m[7] = factor * gScale * sb
      m[9] = offset + splitG
      m[10] = factor * bScale * sr
      m[11] = factor * bScale * sg
      m[12] = factor * bScale * (sb + sat)
      m[14] = offset + splitB
    }
    m[3] = 0f
    m[8] = 0f
    m[13] = 0f
    m[15] = 0f
    m[16] = 0f
    m[17] = 0f
    m[18] = 1f
    m[19] = 0f
    return ColorMatrixColorFilter(ColorMatrix(m))
  }

  private data class PreviewLook(
    val exposureEv: Float = 0f,
    val contrast: Float = 0f,
    val highlights: Float = 0f,
    val shadows: Float = 0f,
    val whites: Float = 0f,
    val blacks: Float = 0f,
    val tempShift: Float = 0f,
    val tintShift: Float = 0f,
    val vibrance: Float = 0f,
    val saturation: Float = 0f,
    val monochrome: Boolean = false,
    val bwFilter: String = "none",
    val clarity: Float = 0f,
    val grainAmount: Float = 0f,
    val halation: Float = 0f,
    val bloom: Float = 0f,
    val vignette: Float = 0f,
    val fadeBlacks: Float = 0f,
    val splitShadowHue: Float = 0f,
    val splitShadowStrength: Float = 0f,
    val splitHighlightHue: Float = 0f,
    val splitHighlightStrength: Float = 0f,
  )

  private inner class LookOverlayView(context: Context) : View(context) {
    private var look = PreviewLook()
    private val noiseBitmap = createNoiseBitmap()
    private var grainShader: BitmapShader? = null
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    fun setLook(next: PreviewLook) {
      if (look == next) return
      look = next
      invalidate()
    }

    private fun createNoiseBitmap(): Bitmap {
      val size = 96
      val pixels = IntArray(size * size)
      val random = java.util.Random(1337)
      for (index in pixels.indices) {
        val value = if (random.nextBoolean()) 255 else 0
        val alpha = 24 + random.nextInt(46)
        pixels[index] = Color.argb(alpha, value, value, value)
      }
      return Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    }

    override fun onDraw(canvas: Canvas) {
      val w = width.toFloat()
      val h = height.toFloat()
      if (w <= 0f || h <= 0f) return

      // Subtle organic film grain overlay (true pixel-selective halation & split-toning are
      // baked accurately on capture and in Lab RAW by the native C++20 RAW renderer).
      if (look.grainAmount > 0.5f) {
        val shader = grainShader
          ?: BitmapShader(noiseBitmap, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
            .also { grainShader = it }
        paint.color = Color.WHITE
        paint.shader = shader
        paint.alpha = ((look.grainAmount / 100f) * 84f).toInt().coerceIn(0, 84)
        canvas.drawRect(0f, 0f, w, h, paint)
      }

      val vignette = abs(look.vignette) / 100f
      if (vignette > 0.005f) {
        val alpha = (vignette * 0.78f * 255f).roundToInt().coerceIn(0, 200)
        paint.color = Color.WHITE
        paint.shader = RadialGradient(
          w / 2f,
          h / 2f,
          maxOf(w, h) * 0.72f,
          intArrayOf(Color.TRANSPARENT, Color.TRANSPARENT, Color.argb(alpha, 4, 5, 7)),
          floatArrayOf(0f, 0.50f, 1f),
          Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, paint)
      }
      paint.shader = null
    }

    private fun normalizeHue(hue: Float): Float = normalizeHueStatic(hue)
  }

  private fun normalizeHueStatic(hue: Float): Float {
    val mod = hue % 360f
    return if (mod < 0f) mod + 360f else mod
  }
}
