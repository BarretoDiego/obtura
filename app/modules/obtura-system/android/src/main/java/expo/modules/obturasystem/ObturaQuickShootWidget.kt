package expo.modules.obturasystem

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews

/**
 * 4x2 Home Screen Widget: Quick Shoot launcher for Street Snap, Night SP 800T, Dual-Cam,
 * and RAW+JPEG, plus live Homelab Tailscale sync badge.
 */
class ObturaQuickShootWidget : AppWidgetProvider() {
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
      val views = RemoteViews(context.packageName, R.layout.widget_obtura_quick_shoot)

      views.setTextViewText(
        R.id.widget_quick_sync_badge,
        ObturaSystemStore.formatSyncBadge(state.tailscaleStatus, state.syncQueueCount),
      )

      views.setOnClickPendingIntent(
        R.id.widget_btn_street_snap,
        ObturaSystemStore.buildDeepLinkPendingIntent(
          context,
          "obtura://camera?preset=street-snap-day&mode=snap&source=widget_quick",
          1001,
        ),
      )
      views.setOnClickPendingIntent(
        R.id.widget_btn_night_sp,
        ObturaSystemStore.buildDeepLinkPendingIntent(
          context,
          "obtura://camera?preset=sp-night-neon&mode=manual&source=widget_quick",
          1002,
        ),
      )
      views.setOnClickPendingIntent(
        R.id.widget_btn_dual_cam,
        ObturaSystemStore.buildDeepLinkPendingIntent(
          context,
          "obtura://camera?mode=dual&source=widget_quick",
          1003,
        ),
      )
      views.setOnClickPendingIntent(
        R.id.widget_btn_raw_jpeg,
        ObturaSystemStore.buildDeepLinkPendingIntent(
          context,
          "obtura://camera?format=raw%2Bjpeg&mode=pro&source=widget_quick",
          1004,
        ),
      )

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
