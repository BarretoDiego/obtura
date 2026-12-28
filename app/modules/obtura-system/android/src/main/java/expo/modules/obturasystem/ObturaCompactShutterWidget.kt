package expo.modules.obturasystem

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews

/**
 * 2x1 Home Screen Widget: Ultra-fast one-handed Street Snap shutter launcher
 * designed for cycling and street photography in São Paulo.
 */
class ObturaCompactShutterWidget : AppWidgetProvider() {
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
      val views = RemoteViews(context.packageName, R.layout.widget_obtura_compact_shutter)

      val subtitle = if (state.syncQueueCount > 0) {
        "2.5m · ${state.syncQueueCount} na fila"
      } else {
        context.getString(R.string.obtura_widget_compact_sub)
      }
      views.setTextViewText(R.id.widget_compact_subtitle, subtitle)

      val launchIntent = ObturaSystemStore.buildDeepLinkPendingIntent(
        context,
        "obtura://camera?preset=street-snap-day&mode=snap&source=widget_compact",
        3001,
      )
      views.setOnClickPendingIntent(R.id.widget_compact_root, launchIntent)
      views.setOnClickPendingIntent(R.id.widget_compact_shutter_dot, launchIntent)

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
