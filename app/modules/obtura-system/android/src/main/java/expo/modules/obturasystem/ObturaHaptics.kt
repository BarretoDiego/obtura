package expo.modules.obturasystem

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import java.util.Locale

/**
 * Universal mechanical camera haptic synthesizer.
 *
 * Adapts automatically to ANY Android device's haptic hardware:
 * 1. Flagship X-axis / linear resonant actuators (Galaxy S24/S24+/S24 Ultra, Pixel, OnePlus,
 *    Sony, Xiaomi): uses Android `VibrationEffect.Composition` primitives (`PRIMITIVE_LOW_TICK`,
 *    `PRIMITIVE_TICK`, `PRIMITIVE_CLICK`, `PRIMITIVE_THUD`) routed via
 *    `VibrationAttributes.USAGE_HARDWARE_FEEDBACK` (API 33+) so mechanical camera actuation works
 *    reliably even when global system touch-keyboard vibration (`USAGE_TOUCH`) is disabled.
 * 2. Amplitude-controlled actuators: crisp sculpted sub-25ms waveforms.
 * 3. Standard Android devices: predefined `EFFECT_*` or clean `createOneShot` fallback.
 */
object ObturaHaptics {

  private fun getVibrator(context: Context): Vibrator? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
      manager?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }

  /**
   * Dispatches a VibrationEffect on the dedicated physical-hardware feedback channel.
   * On Android 13+ (API 33+), `USAGE_HARDWARE_FEEDBACK` routes through the hardware actuation
   * intensity setting instead of `USAGE_TOUCH` (which Samsung One UI often sets to OFF by default).
   */
  private fun vibrateHardwareChannel(vibrator: Vibrator, effect: VibrationEffect) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val attrs = VibrationAttributes.Builder()
        .setUsage(VibrationAttributes.USAGE_HARDWARE_FEEDBACK)
        .build()
      vibrator.vibrate(effect, attrs)
    } else {
      @Suppress("DEPRECATION")
      val audioAttrs = AudioAttributes.Builder()
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .build()
      @Suppress("DEPRECATION")
      vibrator.vibrate(effect, audioAttrs)
    }
  }

  fun inspectHardwareProfile(context: Context): Map<String, Any?> {
    val vibrator = getVibrator(context)
    val hasVibrator = vibrator?.hasVibrator() == true
    val hasAmplitude = hasVibrator && vibrator!!.hasAmplitudeControl()

    val primitiveNames = mutableListOf<String>()
    if (hasVibrator && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val checks = listOf(
        VibrationEffect.Composition.PRIMITIVE_TICK to "tick",
        VibrationEffect.Composition.PRIMITIVE_CLICK to "click",
        VibrationEffect.Composition.PRIMITIVE_LOW_TICK to "low_tick",
        VibrationEffect.Composition.PRIMITIVE_THUD to "thud",
        VibrationEffect.Composition.PRIMITIVE_QUICK_RISE to "quick_rise",
      )
      for ((prim, label) in checks) {
        if (runCatching { vibrator!!.areAllPrimitivesSupported(prim) }.getOrDefault(false)) {
          primitiveNames.add(label)
        }
      }
    }

    val tier = when {
      !hasVibrator -> "none"
      primitiveNames.size >= 2 -> "lra_primitives"
      hasAmplitude -> "amplitude_waveform"
      else -> "predefined"
    }

    val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    val hasRotation =
      sm?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null ||
        sm?.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR) != null
    val hasLight = sm?.getDefaultSensor(Sensor.TYPE_LIGHT) != null

    val systemTouchEnabled = runCatching {
      Settings.System.getInt(context.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) != 0
    }.getOrDefault(true)

    return mapOf(
      "hasVibrator" to hasVibrator,
      "hasAmplitudeControl" to hasAmplitude,
      "supportsPrimitives" to (primitiveNames.isNotEmpty()),
      "supportedPrimitives" to primitiveNames,
      "hapticTier" to tier,
      "hapticChannel" to if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        "USAGE_HARDWARE_FEEDBACK"
      } else {
        "USAGE_ASSISTANCE_SONIFICATION"
      },
      "systemTouchEnabled" to systemTouchEnabled,
      "hasRotationSensor" to hasRotation,
      "hasAmbientLightSensor" to hasLight,
      "manufacturer" to Build.MANUFACTURER,
      "deviceModel" to Build.MODEL,
      "sdkInt" to Build.VERSION.SDK_INT,
    )
  }

  fun play(context: Context, styleRaw: String): Boolean {
    val vibrator = getVibrator(context) ?: return false
    if (!vibrator.hasVibrator()) return false

    val style = styleRaw.lowercase(Locale.ROOT)

    // Tier 1: Hardware LRA Composition Primitives (API 30+ / Galaxy S24+ X-axis linear motor)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val composed = buildPrimitiveComposition(vibrator, style)
      if (composed != null) {
        return try {
          vibrateHardwareChannel(vibrator, composed)
          true
        } catch (_: Throwable) {
          playFallback(vibrator, style)
        }
      }
    }

    return playFallback(vibrator, style)
  }

  private fun buildPrimitiveComposition(vibrator: Vibrator, style: String): VibrationEffect? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val supports = { p: Int ->
      runCatching { vibrator.areAllPrimitivesSupported(p) }.getOrDefault(false)
    }

    val hasTick = supports(VibrationEffect.Composition.PRIMITIVE_TICK)
    val hasClick = supports(VibrationEffect.Composition.PRIMITIVE_CLICK)
    val hasLowTick = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      supports(VibrationEffect.Composition.PRIMITIVE_LOW_TICK)
    val hasThud = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      supports(VibrationEffect.Composition.PRIMITIVE_THUD)

    if (!hasTick && !hasClick && !hasLowTick) return null

    val comp = VibrationEffect.startComposition()
    when (style) {
      "tick", "dial_tick" -> {
        if (hasLowTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.72f)
        } else if (hasTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.65f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.58f)
        }
      }
      "detent", "dial_major", "recipe_detent" -> {
        if (hasTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.95f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.88f)
        }
      }
      "dial_limit" -> {
        if (hasClick && hasThud) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.85f, 18)
        } else if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 1.0f)
        }
      }
      // Crisp two-stage spring half-press (avoids sluggish 150ms QUICK_RISE on Samsung LRA)
      "shutter_half" -> {
        if (hasTick && hasLowTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.76f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.56f, 14)
        } else if (hasTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.75f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.68f)
        }
      }
      // Signature dual-curtain mechanical shutter clack (curtain 1 open + 22ms + curtain 2 close)
      "shutter", "shutter_release" -> {
        if (hasClick && hasThud) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.88f, 22)
        } else if (hasClick && hasTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.85f, 24)
        } else if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 1.0f)
        }
      }
      // Weighty metal bayonet click when switching lenses (0.6x / 1x / 3x / Dual)
      "lens_bayonet" -> {
        if (hasLowTick && hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.78f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f, 30)
        } else if (hasTick && hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.75f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f, 30)
        } else if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.95f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.95f)
        }
      }
      "lock", "level_lock" -> {
        if (hasTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.85f)
        } else if (hasLowTick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.82f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.75f)
        }
      }
      "save_confirm" -> {
        if (hasTick && hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.78f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f, 46)
        } else if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.90f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f, 48)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.92f)
        }
      }
      "error_bump" -> {
        if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.95f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.95f, 54)
        } else if (hasThud) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.90f)
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.90f, 54)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.92f)
        }
      }
      else -> {
        if (hasClick) {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.85f)
        } else {
          comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.85f)
        }
      }
    }
    return comp.compose()
  }

  private fun playFallback(vibrator: Vibrator, style: String): Boolean {
    return try {
      if (vibrator.hasAmplitudeControl()) {
        val effect = when (style) {
          "tick", "dial_tick", "level_lock" ->
            VibrationEffect.createOneShot(10L, 145)
          "detent", "dial_major", "recipe_detent" ->
            VibrationEffect.createOneShot(15L, 210)
          "dial_limit" ->
            VibrationEffect.createOneShot(22L, 245)
          "shutter_half" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 8L, 16L, 11L), intArrayOf(0, 120, 0, 185), -1)
          "shutter", "shutter_release" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 18L, 24L, 22L), intArrayOf(0, 255, 0, 200), -1)
          "lens_bayonet" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 12L, 28L, 18L), intArrayOf(0, 175, 0, 245), -1)
          "save_confirm" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 12L, 46L, 18L), intArrayOf(0, 180, 0, 245), -1)
          "error_bump" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 20L, 54L, 20L), intArrayOf(0, 230, 0, 230), -1)
          "lock" ->
            VibrationEffect.createWaveform(longArrayOf(0L, 12L, 28L, 12L), intArrayOf(0, 165, 0, 200), -1)
          else ->
            VibrationEffect.createOneShot(15L, 195)
        }
        vibrateHardwareChannel(vibrator, effect)
        return true
      }

      val predefined = when (style) {
        "tick", "dial_tick", "level_lock" -> VibrationEffect.EFFECT_TICK
        "shutter", "shutter_release", "dial_limit" -> VibrationEffect.EFFECT_HEAVY_CLICK
        "lock", "save_confirm", "lens_bayonet", "error_bump" -> VibrationEffect.EFFECT_DOUBLE_CLICK
        else -> VibrationEffect.EFFECT_CLICK
      }
      vibrateHardwareChannel(vibrator, VibrationEffect.createPredefined(predefined))
      true
    } catch (_: Throwable) {
      val ms = when (style) {
        "tick", "dial_tick" -> 10L
        "shutter", "shutter_release" -> 30L
        else -> 16L
      }
      runCatching {
        vibrateHardwareChannel(
          vibrator,
          VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE),
        )
      }
      true
    }
  }
}
