package expo.modules.obturasystem

import android.app.Activity
import android.content.Context
import android.content.pm.ActivityInfo

object ObturaScreenOrientation {
  private const val PREFS = "obtura_screen"
  private const val MODE = "orientation"

  fun preference(context: Context): String =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(MODE, "auto") ?: "auto"

  fun restore(activity: Activity) {
    apply(activity, preference(activity))
  }

  fun save(activity: Activity, mode: String): Boolean {
    if (!apply(activity, mode)) return false
    activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(MODE, mode).apply()
    return true
  }

  private fun apply(activity: Activity, mode: String): Boolean {
    val orientation = when (mode) {
      "auto" -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
      "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
      "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
      else -> return false
    }
    activity.requestedOrientation = orientation
    return true
  }
}
