package expo.modules.obturasystem

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Centralized SharedPreferences & EncryptedSharedPreferences helper for Obtura widgets,
 * Quick Settings Tile, hardware shutter settings, and background Tailscale/Headscale sync.
 */
internal object ObturaSystemStore {
  const val PREFS_WIDGET_STATE = "obtura_system_widget_state"
  const val PREFS_SYNC_ENCRYPTED = "obtura_system_sync_secure"
  const val ACTION_REFRESH_WIDGETS = "org.selfstream.obtura.ACTION_REFRESH_WIDGETS"
  const val SYNC_NOTIFICATION_CHANNEL_ID = "obtura_tailscale_sync"

  // Widget state keys
  const val KEY_MISSION_ID = "mission_id"
  const val KEY_MISSION_TITLE = "mission_title"
  const val KEY_MISSION_PRESET = "mission_preset"
  const val KEY_LOCATION_LABEL = "location_label"
  const val KEY_LIGHT_PHASE_LABEL = "light_phase_label"
  const val KEY_LIGHT_WINDOW_LABEL = "light_window_label"
  const val KEY_LIGHT_COUNTDOWN = "light_countdown"
  const val KEY_SYNC_QUEUE_COUNT = "sync_queue_count"
  const val KEY_TAILSCALE_STATUS = "tailscale_status"
  const val KEY_LAST_SHOT_COUNT = "last_shot_count"
  const val KEY_HARDWARE_SHUTTER_MODE = "hardware_shutter_mode"
  const val KEY_UPDATED_AT = "updated_at"

  // Secure sync keys (no hardcoded personal endpoints or tokens)
  const val KEY_SYNC_SERVER_URL = "sync_server_url"
  const val KEY_SYNC_BEARER_TOKEN = "sync_bearer_token"
  const val KEY_SYNC_DEVICE_ID = "sync_device_id"
  const val KEY_SYNC_QUEUE_DIR = "sync_queue_dir"

  data class WidgetSnapshot(
    val missionId: String,
    val missionTitle: String,
    val missionPreset: String,
    val locationLabel: String,
    val lightPhaseLabel: String,
    val lightWindowLabel: String,
    val lightCountdown: String,
    val syncQueueCount: Int,
    val tailscaleStatus: String,
    val lastShotCount: Int,
    val updatedAt: Long,
  )

  fun widgetPrefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_WIDGET_STATE, Context.MODE_PRIVATE)

  fun encryptedSyncPrefs(context: Context): SharedPreferences {
    val appContext = context.applicationContext
    return try {
      val masterKey = MasterKey.Builder(appContext)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()
      EncryptedSharedPreferences.create(
        appContext,
        PREFS_SYNC_ENCRYPTED,
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
      )
    } catch (_: Throwable) {
      // Fallback only if Keystore is unavailable on a custom ROM/emulator.
      appContext.getSharedPreferences(PREFS_SYNC_ENCRYPTED, Context.MODE_PRIVATE)
    }
  }

  fun readWidgetSnapshot(context: Context): WidgetSnapshot {
    val prefs = widgetPrefs(context)
    return WidgetSnapshot(
      missionId = prefs.getString(KEY_MISSION_ID, "sp-golden-street") ?: "sp-golden-street",
      missionTitle = prefs.getString(KEY_MISSION_TITLE, "Luz Rasante · Rua SP") ?: "Luz Rasante · Rua SP",
      missionPreset = prefs.getString(KEY_MISSION_PRESET, "street-snap-day") ?: "street-snap-day",
      locationLabel = prefs.getString(KEY_LOCATION_LABEL, "São Paulo") ?: "São Paulo",
      lightPhaseLabel = prefs.getString(KEY_LIGHT_PHASE_LABEL, "GOLDEN HOUR") ?: "GOLDEN HOUR",
      lightWindowLabel = prefs.getString(KEY_LIGHT_WINDOW_LABEL, "17:20 – 18:05") ?: "17:20 – 18:05",
      lightCountdown = prefs.getString(KEY_LIGHT_COUNTDOWN, "Pronto para clicar · Foco 2.5m")
        ?: "Pronto para clicar · Foco 2.5m",
      syncQueueCount = prefs.getInt(KEY_SYNC_QUEUE_COUNT, 0),
      tailscaleStatus = prefs.getString(KEY_TAILSCALE_STATUS, "offline") ?: "offline",
      lastShotCount = prefs.getInt(KEY_LAST_SHOT_COUNT, 0),
      updatedAt = prefs.getLong(KEY_UPDATED_AT, System.currentTimeMillis()),
    )
  }

  fun writeWidgetSnapshot(context: Context, values: Map<String, Any?>) {
    val editor = widgetPrefs(context).edit()
    (values["missionId"] as? String)?.let { editor.putString(KEY_MISSION_ID, it) }
    (values["activeMissionTitle"] as? String ?: values["missionTitle"] as? String)?.let {
      editor.putString(KEY_MISSION_TITLE, it)
    }
    (values["missionPreset"] as? String)?.let { editor.putString(KEY_MISSION_PRESET, it) }
    (values["locationLabel"] as? String)?.let { editor.putString(KEY_LOCATION_LABEL, it) }
    (values["lightPhaseLabel"] as? String)?.let { editor.putString(KEY_LIGHT_PHASE_LABEL, it) }
    (values["lightWindowLabel"] as? String)?.let { editor.putString(KEY_LIGHT_WINDOW_LABEL, it) }
    (values["lightCountdown"] as? String)?.let { editor.putString(KEY_LIGHT_COUNTDOWN, it) }
    (values["syncQueueCount"] as? Number)?.let { editor.putInt(KEY_SYNC_QUEUE_COUNT, it.toInt().coerceAtLeast(0)) }
    (values["tailscaleStatus"] as? String)?.let { editor.putString(KEY_TAILSCALE_STATUS, it) }
    (values["lastShotCount"] as? Number)?.let { editor.putInt(KEY_LAST_SHOT_COUNT, it.toInt().coerceAtLeast(0)) }
    editor.putLong(KEY_UPDATED_AT, System.currentTimeMillis())
    editor.apply()
  }

  fun formatSyncBadge(status: String, queueCount: Int): String {
    return when (status.lowercase()) {
      "connected", "synced", "online" -> {
        if (queueCount > 0) "Homelab · $queueCount na fila" else "Homelab · Sync OK"
      }
      "syncing" -> {
        if (queueCount > 0) "Sincronizando ($queueCount)…" else "Sincronizando…"
      }
      "paired_idle", "idle" -> {
        if (queueCount > 0) "Fila local · $queueCount" else "Malha em espera"
      }
      "error" -> "Sync pausado · $queueCount"
      else -> {
        if (queueCount > 0) "Offline · $queueCount na fila" else "Modo Local"
      }
    }
  }

  fun buildDeepLinkPendingIntent(
    context: Context,
    deepLink: String,
    requestCode: Int,
  ): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getActivity(context, requestCode, intent, flags)
  }

  fun broadcastWidgetRefresh(context: Context) {
    val appContext = context.applicationContext
    val manager = AppWidgetManager.getInstance(appContext)
    val providers = listOf(
      ObturaQuickShootWidget::class.java,
      ObturaMissionLightWidget::class.java,
      ObturaCompactShutterWidget::class.java,
    )
    for (providerClass in providers) {
      val component = ComponentName(appContext, providerClass)
      val appWidgetIds = manager.getAppWidgetIds(component)
      if (appWidgetIds.isNotEmpty()) {
        val updateIntent = Intent(appContext, providerClass).apply {
          action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
          putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, appWidgetIds)
        }
        appContext.sendBroadcast(updateIntent)
      }
    }
  }

  fun isAtLeastApi(apiLevel: Int): Boolean = Build.VERSION.SDK_INT >= apiLevel
}
