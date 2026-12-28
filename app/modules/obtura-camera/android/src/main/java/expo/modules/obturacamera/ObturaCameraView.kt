package expo.modules.obturacamera

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Outline
import android.graphics.SurfaceTexture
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
import kotlin.math.roundToInt

/**
 * ExpoView rendering the primary Camera2 preview `TextureView` plus an optional secondary
 * `TextureView` for concurrent dual-camera preview (PiP overlay or 50/50 split layout).
 *
 * Handles aspect-ratio Matrix transforms and forwards tap-to-focus/meter coordinates.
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
    addView(previewFrame, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.MATCH_PARENT,
    ))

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

    primaryTexture.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
      override fun onSurfaceTextureAvailable(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
        surfaceTexture.setDefaultBufferSize(1920, 1440)
        primarySurface?.release()
        primarySurface = Surface(surfaceTexture)
        applyAspectTransform(primaryTexture, width, height)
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

    primaryTexture.setOnTouchListener { view, event ->
      if (event.action == MotionEvent.ACTION_UP && view.width > 0 && view.height > 0) {
        val nx = (event.x / view.width.toFloat()).toDouble().coerceIn(0.0, 1.0)
        val ny = (event.y / view.height.toFloat()).toDouble().coerceIn(0.0, 1.0)
        onTapFocus(mapOf("x" to nx, "y" to ny))
      }
      true
    }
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
    val targetRatio = when (aspectRatio) {
      "16:9" -> 16.0 / 9.0
      "3:2" -> 3.0 / 2.0
      "1:1" -> 1.0
      else -> 4.0 / 3.0
    }

    val bufferAspect = 4.0 / 3.0
    val viewAspect = viewHeight.toDouble() / viewWidth.toDouble()
    val matrix = Matrix()
    var scaleX = 1.0f
    var scaleY = 1.0f

    if (viewAspect > targetRatio) {
      scaleY = (bufferAspect / viewAspect).toFloat().coerceIn(0.5f, 2.0f)
    } else {
      scaleX = (viewAspect / bufferAspect).toFloat().coerceIn(0.5f, 2.0f)
    }

    matrix.setScale(scaleX, scaleY, viewWidth / 2f, viewHeight / 2f)
    textureView.setTransform(matrix)
  }

  private fun notifySurfaceChange() {
    ObturaCameraModule.activeEngine?.attachPreviewSurfaces(
      primary = primarySurface,
      secondary = if (concurrentMode) secondarySurface else null,
    )
  }
}
