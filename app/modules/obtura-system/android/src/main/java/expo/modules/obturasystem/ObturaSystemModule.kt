package expo.modules.obturasystem

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Parcelable
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
import androidx.core.os.bundleOf
import androidx.exifinterface.media.ExifInterface
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.lang.ref.WeakReference
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.roundToInt

/**
 * Obtura Android System & Hardware Integration Expo Module.
 *
 * Bridges:
 * - System Camera intents (Lock screen, Double-press Side Key, 3rd-party IMAGE_CAPTURE)
 * - Default Camera inspection & Android Default Apps settings launcher
 * - Hardware shutter keys (Volume Up/Down, Camera, HeadsetHook / S Pen remote)
 * - Leica-inspired mechanical haptics via Android predefined VibrationEffects
 * - Scoped Storage MediaStore JPEG + RAW DNG persistence with complete ExifInterface tags
 * - Home Screen App Widgets state sync & in-app pinning
 * - WorkManager background Tailscale/Headscale sync scheduling
 * - Sensor.TYPE_ROTATION_VECTOR dual-axis electronic level & EXIF orientation telemetry
 */
class ObturaSystemModule : Module(), SensorEventListener {
  @Volatile
  private var hardwareShutterMode: String = MODE_SHUTTER

  private var sensorManager: SensorManager? = null
  private var rotationSensor: Sensor? = null
  private var lightSensor: Sensor? = null
  private var orientationActive: Boolean = false
  private var lastOrientationEmitMs: Long = 0L
  private var orientationIntervalMs: Long = 50L

  private val rotationMatrix = FloatArray(9)
  private val orientationAngles = FloatArray(3)
  private var smoothedPitchDeg: Float = 0f
  private var smoothedRollDeg: Float = 0f
  private var smoothedAzimuthDeg: Float = 0f
  private var smoothedLux: Float? = null
  private var wasLevel: Boolean = false
  private var lastLevelLockHapticMs: Long = 0L

  override fun definition() = ModuleDefinition {
    Name("ObturaSystem")

    Events(
      EVENT_HARDWARE_SHUTTER,
      EVENT_ORIENTATION_TELEMETRY,
      EVENT_LAUNCH_INTENT_UPDATED,
    )

    OnCreate {
      activeInstanceRef = WeakReference(this@ObturaSystemModule)
      val ctx = appContext.reactContext
      if (ctx != null) {
        hardwareShutterMode = ObturaSystemStore.widgetPrefs(ctx)
          .getString(ObturaSystemStore.KEY_HARDWARE_SHUTTER_MODE, MODE_SHUTTER)
          ?: MODE_SHUTTER
      }
    }

    OnNewIntent { intent ->
      val parsed = parseActivityIntent(intent)
      sendEvent(EVENT_LAUNCH_INTENT_UPDATED, parsed)
    }

    OnDestroy {
      stopOrientationTelemetryInternal()
      if (activeInstanceRef?.get() === this@ObturaSystemModule) {
        activeInstanceRef = null
      }
    }

    Function("getScreenOrientationMode") {
      ObturaScreenOrientation.preference(requireContext())
    }

    AsyncFunction("setScreenOrientationMode") { mode: String ->
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      ObturaScreenOrientation.save(activity, mode)
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)

    Function("getLaunchCameraIntent") {
      val intent = appContext.currentActivity?.intent
      parseActivityIntent(intent)
    }

    AsyncFunction("completeExternalImageCapture") { fileUri: String ->
      completeExternalCaptureInternal(fileUri)
    }

    Function("cancelExternalImageCapture") {
      val activity = appContext.currentActivity ?: return@Function false
      activity.setResult(Activity.RESULT_CANCELED)
      activity.finish()
      true
    }

    Function("getDefaultCameraStatus") {
      getDefaultCameraStatusInternal()
    }

    Function("openDefaultCameraSettings") {
      openDefaultCameraSettingsInternal()
    }

    Function("setHardwareShutterMode") { mode: String ->
      val normalized = normalizeShutterMode(mode)
      hardwareShutterMode = normalized
      appContext.reactContext?.let { ctx ->
        ObturaSystemStore.widgetPrefs(ctx)
          .edit()
          .putString(ObturaSystemStore.KEY_HARDWARE_SHUTTER_MODE, normalized)
          .apply()
      }
      normalized
    }

    Function("getHardwareShutterMode") {
      hardwareShutterMode
    }

    Function("getHardwareFeedbackProfile") {
      ObturaHaptics.inspectHardwareProfile(requireContext())
    }

    Function("triggerMechanicalHaptic") { style: String ->
      triggerMechanicalHapticInternal(style)
    }

    AsyncFunction("saveToMediaStoreWithExif") { options: Map<String, Any?> ->
      saveToMediaStoreWithExifInternal(options)
    }

    Function("updateWidgetsState") { state: Map<String, Any?> ->
      val ctx = requireContext()
      ObturaSystemStore.writeWidgetSnapshot(ctx, state)
      ObturaSystemStore.broadcastWidgetRefresh(ctx)
      true
    }

    AsyncFunction("requestPinWidget") { widgetType: String ->
      requestPinWidgetInternal(widgetType)
    }

    Function("configureTailscaleSyncCredentials") { config: Map<String, Any?> ->
      val ctx = requireContext()
      val prefs = ObturaSystemStore.encryptedSyncPrefs(ctx).edit()
      if (config.containsKey("serverUrl")) {
        val url = (config["serverUrl"] as? String)?.trim()
        if (url.isNullOrEmpty()) prefs.remove(ObturaSystemStore.KEY_SYNC_SERVER_URL)
        else prefs.putString(ObturaSystemStore.KEY_SYNC_SERVER_URL, url)
      }
      if (config.containsKey("bearerToken")) {
        val token = (config["bearerToken"] as? String)?.trim()
        if (token.isNullOrEmpty()) prefs.remove(ObturaSystemStore.KEY_SYNC_BEARER_TOKEN)
        else prefs.putString(ObturaSystemStore.KEY_SYNC_BEARER_TOKEN, token)
      }
      if (config.containsKey("deviceId")) {
        val deviceId = (config["deviceId"] as? String)?.trim()
        if (deviceId.isNullOrEmpty()) prefs.remove(ObturaSystemStore.KEY_SYNC_DEVICE_ID)
        else prefs.putString(ObturaSystemStore.KEY_SYNC_DEVICE_ID, deviceId)
      }
      if (config.containsKey("queueDir")) {
        val dir = (config["queueDir"] as? String)?.trim()
        if (dir.isNullOrEmpty()) prefs.remove(ObturaSystemStore.KEY_SYNC_QUEUE_DIR)
        else prefs.putString(ObturaSystemStore.KEY_SYNC_QUEUE_DIR, dir)
      }
      prefs.apply()
      true
    }

    AsyncFunction("scheduleBackgroundTailscaleSync") { config: Map<String, Any?> ->
      scheduleBackgroundTailscaleSyncInternal(config)
    }

    AsyncFunction("cancelBackgroundTailscaleSync") {
      val wm = WorkManager.getInstance(requireContext())
      wm.cancelUniqueWork(ObturaTailscaleSyncWorker.UNIQUE_ONE_TIME_WORK)
      wm.cancelUniqueWork(ObturaTailscaleSyncWorker.UNIQUE_PERIODIC_WORK)
      true
    }

    Function("startOrientationTelemetry") { intervalMs: Int? ->
      startOrientationTelemetryInternal(intervalMs ?: 50)
    }

    Function("stopOrientationTelemetry") {
      stopOrientationTelemetryInternal()
      true
    }

    Function("checkEcosystemAppInstalled") { packageName: String ->
      isPackageInstalled(packageName)
    }

    Function("openEcosystemUri") { uriString: String ->
      openEcosystemUriInternal(uriString)
    }
  }

  private fun requireContext(): Context =
    appContext.reactContext ?: appContext.currentActivity
      ?: throw IllegalStateException("Android Context unavailable in ObturaSystemModule")

  private fun parseActivityIntent(intent: Intent?): Map<String, Any?> {
    val action = intent?.action ?: Intent.ACTION_MAIN
    val dataUri = intent?.data

    val isSecureLockScreen = action == MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE ||
      action == MediaStore.ACTION_IMAGE_CAPTURE_SECURE

    val isThirdPartyCaptureRequest = action == MediaStore.ACTION_IMAGE_CAPTURE ||
      action == MediaStore.ACTION_IMAGE_CAPTURE_SECURE

    val outputParcelable: Uri? = intent?.let {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        it.getParcelableExtra(MediaStore.EXTRA_OUTPUT, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        it.getParcelableExtra<Parcelable>(MediaStore.EXTRA_OUTPUT) as? Uri
      }
    }

    var requestedPreset = dataUri?.getQueryParameter("preset")
    var requestedMode = dataUri?.getQueryParameter("mode")
    var requestedFormat = dataUri?.getQueryParameter("format")
    val requestedMission = dataUri?.getQueryParameter("mission")
    val launchSource = dataUri?.getQueryParameter("source")

    // Default fast-draw street preset when opened directly via lock screen or hardware camera intent
    if (requestedPreset == null && (
        action == MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA ||
          action == MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE
        )
    ) {
      requestedMode = requestedMode ?: "snap"
    }

    return mapOf(
      "action" to action,
      "isSecureLockScreen" to isSecureLockScreen,
      "isThirdPartyCaptureRequest" to isThirdPartyCaptureRequest,
      "outputUri" to outputParcelable?.toString(),
      "requestedPreset" to requestedPreset,
      "requestedMode" to requestedMode,
      "requestedFormat" to requestedFormat,
      "requestedMission" to requestedMission,
      "source" to launchSource,
      "rawUri" to dataUri?.toString(),
    )
  }

  private fun completeExternalCaptureInternal(fileUriString: String): Boolean {
    val activity = appContext.currentActivity ?: return false
    val sourceUri = resolveUri(fileUriString)
    val launchIntent = activity.intent
    val extraOutputUri: Uri? = launchIntent?.let {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        it.getParcelableExtra(MediaStore.EXTRA_OUTPUT, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        it.getParcelableExtra<Parcelable>(MediaStore.EXTRA_OUTPUT) as? Uri
      }
    }

    val resultIntent = Intent()

    if (extraOutputUri != null) {
      val inputStream = openInputStreamForUri(activity, sourceUri)
        ?: throw IllegalArgumentException("Unable to read captured image from $fileUriString")
      inputStream.use { input ->
        activity.contentResolver.openOutputStream(extraOutputUri, "w")?.use { output ->
          input.copyTo(output, bufferSize = 32 * 1024)
          output.flush()
        } ?: throw IllegalStateException("Unable to open EXTRA_OUTPUT stream for $extraOutputUri")
      }
      resultIntent.data = extraOutputUri
      resultIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    } else {
      // Standard Android ACTION_IMAGE_CAPTURE contract when caller omits EXTRA_OUTPUT:
      // return a compact thumbnail Bitmap in extra "data" to stay below Binder transaction limits.
      val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      openInputStreamForUri(activity, sourceUri)?.use {
        BitmapFactory.decodeStream(it, null, boundsOpts)
      }
      val maxDim = maxOf(boundsOpts.outWidth, boundsOpts.outHeight).coerceAtLeast(1)
      var sampleSize = 1
      while (maxDim / sampleSize > 512) {
        sampleSize *= 2
      }
      val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
      val thumbnail = openInputStreamForUri(activity, sourceUri)?.use {
        BitmapFactory.decodeStream(it, null, decodeOpts)
      }
      if (thumbnail != null) {
        resultIntent.putExtra("data", thumbnail)
      }
    }

    activity.setResult(Activity.RESULT_OK, resultIntent)
    activity.finish()
    return true
  }

  private fun getDefaultCameraStatusInternal(): Map<String, Any?> {
    val ctx = requireContext()
    val pm = ctx.packageManager
    val captureIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
    val resolveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.resolveActivity(
        captureIntent,
        PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong()),
      )
    } else {
      @Suppress("DEPRECATION")
      pm.resolveActivity(captureIntent, PackageManager.MATCH_DEFAULT_ONLY)
    }

    val resolvedPkg = resolveInfo?.activityInfo?.packageName
    val resolvedLabel = resolveInfo?.loadLabel(pm)?.toString()
    val isDefault = resolvedPkg == ctx.packageName

    return mapOf(
      "isDefaultCamera" to isDefault,
      "currentDefaultPackage" to resolvedPkg,
      "currentDefaultLabel" to resolvedLabel,
      "packageName" to ctx.packageName,
      "canOpenDefaultAppsSettings" to true,
      "lockScreenReady" to true,
    )
  }

  private fun openDefaultCameraSettingsInternal(): Boolean {
    val ctx = appContext.currentActivity ?: requireContext()
    val candidates = listOf(
      Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS),
      Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.fromParts("package", ctx.packageName, null)
      },
    )

    for (intent in candidates) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (intent.resolveActivity(ctx.packageManager) != null) {
        ctx.startActivity(intent)
        return true
      }
    }
    return false
  }

  private fun triggerMechanicalHapticInternal(style: String): Boolean {
    return ObturaHaptics.play(requireContext(), style)
  }

  private fun saveToMediaStoreWithExifInternal(options: Map<String, Any?>): Map<String, Any?> {
    val ctx = requireContext()
    val jpegSource = options["jpegUri"] as? String
    val rawSource = options["rawDngUri"] as? String
    if (jpegSource.isNullOrBlank() && rawSource.isNullOrBlank()) {
      throw IllegalArgumentException("At least one of jpegUri or rawDngUri must be provided")
    }

    val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
    val baseName = (options["fileName"] as? String)?.takeIf { it.isNotBlank() }
      ?: "OBT_$timestamp"

    val jpegContentUri = if (!jpegSource.isNullOrBlank()) {
      insertMediaStoreItem(
        context = ctx,
        sourceUriString = jpegSource,
        displayName = if (baseName.endsWith(".jpg", ignoreCase = true) || baseName.endsWith(".jpeg", ignoreCase = true)) {
          baseName
        } else {
          "$baseName.jpg"
        },
        mimeType = "image/jpeg",
        relativePath = "${Environment.DIRECTORY_DCIM}/Obtura",
        exifOptions = options,
        applyExif = true,
      )
    } else null

    val rawContentUri = if (!rawSource.isNullOrBlank()) {
      val rawBase = baseName.removeSuffix(".jpg").removeSuffix(".jpeg")
      insertMediaStoreItem(
        context = ctx,
        sourceUriString = rawSource,
        displayName = if (rawBase.endsWith(".dng", ignoreCase = true)) rawBase else "$rawBase.dng",
        mimeType = "image/x-adobe-dng",
        relativePath = "${Environment.DIRECTORY_DCIM}/Obtura/RAW",
        exifOptions = options,
        applyExif = false,
      )
    } else null

    return mapOf(
      "jpegContentUri" to jpegContentUri?.toString(),
      "rawContentUri" to rawContentUri?.toString(),
      "displayName" to baseName,
      "savedAt" to System.currentTimeMillis(),
    )
  }

  private fun insertMediaStoreItem(
    context: Context,
    sourceUriString: String,
    displayName: String,
    mimeType: String,
    relativePath: String,
    exifOptions: Map<String, Any?>,
    applyExif: Boolean,
  ): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, displayName)
      put(MediaStore.Images.Media.MIME_TYPE, mimeType)
      put(MediaStore.Images.Media.RELATIVE_PATH, relativePath)
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }

    val targetUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
      ?: throw IllegalStateException("Failed to create MediaStore entry for $displayName")

    try {
      val srcUri = resolveUri(sourceUriString)
      val inputStream = openInputStreamForUri(context, srcUri)
        ?: throw IllegalArgumentException("Source file unreadable: $sourceUriString")

      inputStream.use { input ->
        resolver.openOutputStream(targetUri, "w")?.use { output ->
          input.copyTo(output, bufferSize = 64 * 1024)
          output.flush()
        } ?: throw IllegalStateException("Failed to open output stream for $targetUri")
      }

      if (applyExif) {
        resolver.openFileDescriptor(targetUri, "rw")?.use { pfd ->
          val exif = ExifInterface(pfd.fileDescriptor)
          applyExifTags(exif, exifOptions)
          exif.saveAttributes()
        }
      }

      val completedValues = ContentValues().apply {
        put(MediaStore.Images.Media.IS_PENDING, 0)
      }
      resolver.update(targetUri, completedValues, null, null)
      return targetUri
    } catch (error: Throwable) {
      resolver.delete(targetUri, null, null)
      throw error
    }
  }

  private fun applyExifTags(exif: ExifInterface, options: Map<String, Any?>) {
    exif.setAttribute(ExifInterface.TAG_SOFTWARE, "Obtura · SelfStream Hub")
    exif.setAttribute(ExifInterface.TAG_MAKE, (options["make"] as? String) ?: Build.MANUFACTURER)
    exif.setAttribute(ExifInterface.TAG_MODEL, (options["model"] as? String) ?: Build.MODEL)

    val exifDate = SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US).format(Date())
    exif.setAttribute(ExifInterface.TAG_DATETIME, exifDate)
    exif.setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, exifDate)
    exif.setAttribute(ExifInterface.TAG_DATETIME_DIGITIZED, exifDate)

    (options["iso"] as? Number)?.toInt()?.takeIf { it > 0 }?.let { iso ->
      exif.setAttribute(ExifInterface.TAG_PHOTOGRAPHIC_SENSITIVITY, iso.toString())
      exif.setAttribute(ExifInterface.TAG_ISO_SPEED, iso.toString())
    }

    (options["exposureTimeSeconds"] as? Number)?.toDouble()?.takeIf { it > 0.0 }?.let { expSec ->
      exif.setAttribute(ExifInterface.TAG_EXPOSURE_TIME, expSec.toString())
    }

    (options["apertureFNumber"] as? Number)?.toDouble()?.takeIf { it > 0.0 }?.let { fNum ->
      exif.setAttribute(ExifInterface.TAG_F_NUMBER, fNum.toString())
    }

    (options["focalLengthMm"] as? Number)?.toDouble()?.takeIf { it > 0.0 }?.let { focal ->
      val scaled = (focal * 100.0).roundToInt()
      exif.setAttribute(ExifInterface.TAG_FOCAL_LENGTH, "$scaled/100")
    }

    (options["focalLength35mm"] as? Number)?.toInt()?.takeIf { it > 0 }?.let { eq35 ->
      exif.setAttribute(ExifInterface.TAG_FOCAL_LENGTH_IN_35MM_FILM, eq35.toString())
    }

    (options["lensModel"] as? String)?.takeIf { it.isNotBlank() }?.let { lens ->
      exif.setAttribute(ExifInterface.TAG_LENS_MODEL, lens)
    }

    (options["whiteBalanceMode"] as? String)?.let { wb ->
      val code = if (wb.equals("auto", ignoreCase = true)) {
        ExifInterface.WHITE_BALANCE_AUTO.toString()
      } else {
        ExifInterface.WHITE_BALANCE_MANUAL.toString()
      }
      exif.setAttribute(ExifInterface.TAG_WHITE_BALANCE, code)
    }

    (options["orientationDegrees"] as? Number)?.toInt()?.let { deg ->
      val exifOrientation = when (((deg % 360) + 360) % 360) {
        90 -> ExifInterface.ORIENTATION_ROTATE_90
        180 -> ExifInterface.ORIENTATION_ROTATE_180
        270 -> ExifInterface.ORIENTATION_ROTATE_270
        else -> ExifInterface.ORIENTATION_NORMAL
      }
      exif.setAttribute(ExifInterface.TAG_ORIENTATION, exifOrientation.toString())
    }

    val lat = (options["gpsLatitude"] as? Number)?.toDouble()
    val lon = (options["gpsLongitude"] as? Number)?.toDouble()
    if (lat != null && lon != null && lat in -90.0..90.0 && lon in -180.0..180.0) {
      exif.setLatLong(lat, lon)
      (options["gpsAltitude"] as? Number)?.toDouble()?.let { alt ->
        exif.setAltitude(alt)
      }
    }

    // Structured Obtura metadata (mission, LUT, preset, Kelvin, dual-cam pairing)
    val commentPayload = JSONObject().apply {
      put("app", "obtura")
      (options["missionId"] as? String)?.let { put("missionId", it) }
      (options["missionTitle"] as? String)?.let { put("missionTitle", it) }
      (options["lutName"] as? String)?.let { put("lut", it) }
      (options["presetId"] as? String)?.let { put("preset", it) }
      (options["whiteBalanceKelvin"] as? Number)?.toInt()?.let { put("kelvin", it) }
      (options["dualPairId"] as? String)?.let { put("dualPairId", it) }
      (options["userComment"] as? String)?.let { put("note", it) }
    }
    exif.setAttribute(ExifInterface.TAG_USER_COMMENT, commentPayload.toString())
  }

  private fun requestPinWidgetInternal(widgetType: String): Map<String, Any?> {
    val ctx = requireContext()
    val manager = AppWidgetManager.getInstance(ctx)
    val providerClass = when (widgetType.lowercase(Locale.ROOT)) {
      "quick_shoot" -> ObturaQuickShootWidget::class.java
      "mission_light" -> ObturaMissionLightWidget::class.java
      "compact_shutter" -> ObturaCompactShutterWidget::class.java
      else -> throw IllegalArgumentException("Unsupported widgetType: $widgetType")
    }

    if (!manager.isRequestPinAppWidgetSupported) {
      return mapOf(
        "supported" to false,
        "requested" to false,
        "widgetType" to widgetType,
      )
    }

    val provider = ComponentName(ctx, providerClass)
    val callbackIntent = Intent(ctx, providerClass).apply {
      action = ObturaSystemStore.ACTION_REFRESH_WIDGETS
    }
    val successCallback = PendingIntent.getBroadcast(
      ctx,
      providerClass.hashCode(),
      callbackIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val requested = manager.requestPinAppWidget(provider, null, successCallback)
    return mapOf(
      "supported" to true,
      "requested" to requested,
      "widgetType" to widgetType,
    )
  }

  private fun scheduleBackgroundTailscaleSyncInternal(config: Map<String, Any?>): Map<String, Any?> {
    val ctx = requireContext()
    val workManager = WorkManager.getInstance(ctx)

    val requireUnmetered = (config["requireUnmetered"] as? Boolean) ?: false
    val requireCharging = (config["requireCharging"] as? Boolean) ?: false
    val requireBatteryNotLow = (config["requireBatteryNotLow"] as? Boolean) ?: true
    val expedited = (config["expedited"] as? Boolean) ?: false
    val periodicMinutes = (config["periodicIntervalMinutes"] as? Number)?.toLong()
    val serverUrl = (config["serverUrl"] as? String)?.trim()
    val queueDir = (config["queueDir"] as? String)?.trim()

    val constraints = Constraints.Builder()
      .setRequiredNetworkType(
        if (requireUnmetered) NetworkType.UNMETERED else NetworkType.CONNECTED,
      )
      .setRequiresCharging(requireCharging)
      .setRequiresBatteryNotLow(requireBatteryNotLow)
      .build()

    val input = workDataOf(
      ObturaTailscaleSyncWorker.INPUT_SERVER_URL to serverUrl,
      ObturaTailscaleSyncWorker.INPUT_QUEUE_DIR to queueDir,
    )

    val oneTimeBuilder = OneTimeWorkRequestBuilder<ObturaTailscaleSyncWorker>()
      .setConstraints(constraints)
      .setInputData(input)
      .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)

    if (expedited && !requireCharging) {
      oneTimeBuilder.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
    }

    val oneTimeRequest = oneTimeBuilder.build()
    workManager.enqueueUniqueWork(
      ObturaTailscaleSyncWorker.UNIQUE_ONE_TIME_WORK,
      ExistingWorkPolicy.REPLACE,
      oneTimeRequest,
    )

    var periodicId: String? = null
    if (periodicMinutes != null && periodicMinutes >= 15L) {
      val periodicRequest = PeriodicWorkRequestBuilder<ObturaTailscaleSyncWorker>(
        periodicMinutes,
        TimeUnit.MINUTES,
      )
        .setConstraints(constraints)
        .setInputData(input)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 60, TimeUnit.SECONDS)
        .build()

      workManager.enqueueUniquePeriodicWork(
        ObturaTailscaleSyncWorker.UNIQUE_PERIODIC_WORK,
        ExistingPeriodicWorkPolicy.UPDATE,
        periodicRequest,
      )
      periodicId = periodicRequest.id.toString()
    }

    return mapOf(
      "scheduled" to true,
      "workId" to oneTimeRequest.id.toString(),
      "periodicWorkId" to periodicId,
      "requireUnmetered" to requireUnmetered,
      "requireCharging" to requireCharging,
    )
  }

  private fun startOrientationTelemetryInternal(intervalMs: Int): Boolean {
    val ctx = requireContext()
    orientationIntervalMs = intervalMs.coerceIn(16, 1000).toLong()
    val manager = sensorManager
      ?: (ctx.getSystemService(Context.SENSOR_SERVICE) as? SensorManager)
      ?: return false
    sensorManager = manager

    val sensor = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
      ?: manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
      ?: return false
    rotationSensor = sensor
    lightSensor = manager.getDefaultSensor(Sensor.TYPE_LIGHT)

    if (orientationActive) {
      manager.unregisterListener(this)
    }
    orientationActive = manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
    lightSensor?.let { ls ->
      manager.registerListener(this, ls, SensorManager.SENSOR_DELAY_NORMAL)
    }
    return orientationActive
  }

  private fun stopOrientationTelemetryInternal() {
    if (orientationActive) {
      sensorManager?.unregisterListener(this)
      orientationActive = false
    }
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (!orientationActive) return
    if (event.sensor.type == Sensor.TYPE_LIGHT) {
      val rawLux = event.values.firstOrNull() ?: return
      val prev = smoothedLux
      smoothedLux = if (prev == null) rawLux else (prev * 0.75f + rawLux * 0.25f)
      return
    }
    val now = System.currentTimeMillis()
    if (now - lastOrientationEmitMs < orientationIntervalMs) return
    lastOrientationEmitMs = now

    SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)
    SensorManager.getOrientation(rotationMatrix, orientationAngles)

    val rawAzimuth = ((Math.toDegrees(orientationAngles[0].toDouble()) + 360.0) % 360.0).toFloat()
    val rawPitch = Math.toDegrees(orientationAngles[1].toDouble()).toFloat()
    val rawRoll = Math.toDegrees(orientationAngles[2].toDouble()).toFloat()

    // Exponential low-pass smoothing for crisp horizon bubble stability
    val alpha = 0.25f
    smoothedPitchDeg += alpha * (rawPitch - smoothedPitchDeg)
    smoothedRollDeg += alpha * (rawRoll - smoothedRollDeg)
    smoothedAzimuthDeg = rawAzimuth

    val exifRotation = computeExifRotationDegrees(smoothedPitchDeg, smoothedRollDeg)
    val horizonAngle = when (exifRotation) {
      90 -> smoothedPitchDeg
      270 -> -smoothedPitchDeg
      else -> smoothedRollDeg
    }
    val isLevel = abs(horizonAngle) <= 1.2f
    if (isLevel && !wasLevel && (now - lastLevelLockHapticMs) > 1500L) {
      lastLevelLockHapticMs = now
      appContext.reactContext?.let { ctx ->
        ObturaHaptics.play(ctx, "level_lock")
      }
    }
    wasLevel = isLevel

    sendEvent(
      EVENT_ORIENTATION_TELEMETRY,
      bundleOf(
        "pitchDeg" to (smoothedPitchDeg * 10f).roundToInt() / 10.0,
        "rollDeg" to (smoothedRollDeg * 10f).roundToInt() / 10.0,
        "azimuthDeg" to (smoothedAzimuthDeg * 10f).roundToInt() / 10.0,
        "horizonDeg" to (horizonAngle * 10f).roundToInt() / 10.0,
        "isLevel" to isLevel,
        "exifOrientationDegrees" to exifRotation,
        "ambientLux" to smoothedLux?.let { (it * 10.0).roundToInt() / 10.0 },
        "timestamp" to now,
      ),
    )
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    // No-op
  }

  private fun computeExifRotationDegrees(pitchDeg: Float, rollDeg: Float): Int {
    // Determine dominant device orientation from pitch & roll
    val angle = Math.toDegrees(atan2(rollDeg.toDouble(), -pitchDeg.toDouble()))
    return when {
      angle >= -45.0 && angle < 45.0 -> 0
      angle >= 45.0 && angle < 135.0 -> 90
      angle >= -135.0 && angle < -45.0 -> 270
      else -> 180
    }
  }

  private fun handleHardwareKeyEventInternal(keyCode: Int, repeatCount: Int): Boolean {
    val mode = hardwareShutterMode
    if (mode == MODE_DISABLED) return false

    val keyName = when (keyCode) {
      KeyEvent.KEYCODE_VOLUME_UP -> "VOLUME_UP"
      KeyEvent.KEYCODE_VOLUME_DOWN -> "VOLUME_DOWN"
      KeyEvent.KEYCODE_CAMERA -> "CAMERA"
      KeyEvent.KEYCODE_HEADSETHOOK -> "HEADSETHOOK"
      KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "SPEN_REMOTE"
      else -> return false
    }

    val action = when (mode) {
      MODE_SHUTTER -> {
        if (repeatCount > 0) return true // consume repeat to avoid accidental volume HUD
        "capture"
      }
      MODE_BURST -> {
        if (repeatCount == 0) "capture" else "burst_tick"
      }
      MODE_EV -> when (keyCode) {
        KeyEvent.KEYCODE_VOLUME_UP -> "ev_up"
        KeyEvent.KEYCODE_VOLUME_DOWN -> "ev_down"
        else -> if (repeatCount == 0) "capture" else return true
      }
      else -> return false
    }

    sendEvent(
      EVENT_HARDWARE_SHUTTER,
      bundleOf(
        "action" to action,
        "keyCode" to keyCode,
        "keyName" to keyName,
        "repeatCount" to repeatCount,
        "mode" to mode,
        "timestamp" to System.currentTimeMillis(),
      ),
    )
    return true
  }

  private fun isPackageInstalled(packageName: String): Boolean {
    val pm = requireContext().packageManager
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getPackageInfo(packageName, 0)
      }
      true
    } catch (_: PackageManager.NameNotFoundException) {
      false
    }
  }

  private fun openEcosystemUriInternal(uriString: String): Boolean {
    val ctx = appContext.currentActivity ?: requireContext()
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    return try {
      ctx.startActivity(intent)
      true
    } catch (_: Throwable) {
      false
    }
  }

  private fun resolveUri(uriString: String): Uri =
    if (uriString.startsWith("/")) Uri.fromFile(File(uriString)) else Uri.parse(uriString)

  private fun openInputStreamForUri(context: Context, uri: Uri): InputStream? {
    return when (uri.scheme) {
      "file", null -> uri.path?.let { FileInputStream(File(it)) }
      else -> context.contentResolver.openInputStream(uri)
    }
  }

  private fun normalizeShutterMode(mode: String): String = when (mode.lowercase(Locale.ROOT)) {
    MODE_SHUTTER, MODE_BURST, MODE_EV, MODE_DISABLED -> mode.lowercase(Locale.ROOT)
    else -> MODE_SHUTTER
  }

  companion object {
    const val MODE_SHUTTER = "shutter"
    const val MODE_BURST = "burst"
    const val MODE_EV = "ev"
    const val MODE_DISABLED = "disabled"

    const val EVENT_HARDWARE_SHUTTER = "onHardwareShutter"
    const val EVENT_ORIENTATION_TELEMETRY = "onOrientationTelemetry"
    const val EVENT_LAUNCH_INTENT_UPDATED = "onLaunchIntentUpdated"

    @Volatile
    private var activeInstanceRef: WeakReference<ObturaSystemModule>? = null

    /**
     * Called from MainActivity.onKeyDown (injected via withObturaAndroidSystem Expo Config Plugin).
     * Returns true when Obtura consumes the hardware Volume/Camera/S Pen key event.
     */
    @JvmStatic
    fun dispatchHardwareKeyEvent(keyCode: Int, repeatCount: Int = 0): Boolean {
      val instance = activeInstanceRef?.get() ?: return false
      return instance.handleHardwareKeyEventInternal(keyCode, repeatCount)
    }

    /**
     * Optional helper called from MainActivity.onNewIntent so warm launches from Widgets
     * or Quick Settings Tile immediately notify JS.
     */
    @JvmStatic
    fun notifyNewIntent(intent: Intent?) {
      val instance = activeInstanceRef?.get() ?: return
      val parsed = instance.parseActivityIntent(intent)
      instance.sendEvent(EVENT_LAUNCH_INTENT_UPDATED, parsed)
    }
  }
}
