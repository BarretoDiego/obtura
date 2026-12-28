package expo.modules.obturasystem

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.net.Uri
import android.widget.RemoteViews

/**
 * 4x2 Home Screen Widget: Displays São Paulo Golden/Blue Hour light window,
 * active photography mission, and one-tap "Abrir Missão no Visor" launcher.
 */
class ObturaMissionLightWidget : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray,
  ) {
    for (appWidgetId in appWidgetIds) {
      updateWidget(context, appWidgetManager, appWidgetId)
    }
  }

  companion object {
    fun updateWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
    ) {
      val state = ObturaSystemStore.readWidgetSnapshot(context)
      val views = RemoteViews(context.packageName, R.layout.widget_obtura_mission_light)

      val phaseHeader = "${state.locationLabel.uppercase()} · ${state.lightPhaseLabel.uppercase()}"
      views.setTextViewText(R.id.widget_light_phase, phaseHeader)
      views.setTextViewText(R.id.widget_light_window, state.lightWindowLabel)
      views.setTextViewText(R.id.widget_mission_title, state.missionTitle)
      views.setTextViewText(R.id.widget_mission_subtitle, state.lightCountdown)

      val shotsLabel = if (state.lastShotCount == 1) "1 foto" else "${state.lastShotCount} fotos"
      views.setTextViewText(R.id.widget_mission_shots, shotsLabel)

      val missionDeepLink = Uri.Builder()
        .scheme("obtura")
        .authority("camera")
        .appendQueryParameter("mode", "mission")
        .appendQueryParameter("mission", state.missionId)
        .appendQueryParameter("preset", state.missionPreset)
        .appendQueryParameter("source", "widget_mission")
        .build()
        .toString()

      val openMissionIntent = ObturaSystemStore.buildDeepLinkPendingIntent(
        context,
        missionDeepLink,
        2001,
      )
      views.setOnClickPendingIntent(R.id.widget_btn_open_mission, openMissionIntent)
      views.setOnClickPendingIntent(R.id.widget_mission_root, openMissionIntent)

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
