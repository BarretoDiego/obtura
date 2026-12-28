package expo.modules.obturasystem

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.os.Build
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * WorkManager CoroutineWorker that synchronizes pending Obtura captures with the
 * Obtura Rust Companion Server over Tailscale / Headscale HTTPS:
 *
 * 1. Enforces HTTPS for all non-loopback `serverUrl` endpoints (cleartext HTTP is rejected
 *    except for `localhost` / `127.0.0.1` / `[::1]` during local development).
 * 2. Calls `POST <serverUrl>/v1/sync/check` with `{"hashes": ["<sha256>"]}` and
 *    `Authorization: Bearer <token>` to skip already-persisted captures without re-uploading.
 * 3. Uploads missing captures to `POST <serverUrl>/v1/sync/upload` as `application/json`
 *    matching `SyncUploadRequest` (`id`, `sha256`, `capturedAt`, `deviceName`, `lensId`,
 *    `format`, `imageContentType`, `imageBase64`, optional `rawBase64`, optional
 *    `secondaryBase64`, and sidecar metadata fields) using `Base64.NO_WRAP`.
 * 4. Removes an item from the pending queue ONLY after the server confirms persistence
 *    (present in `/v1/sync/check` `existing` array, or `200`/`201` with valid `capture`
 *    payload from `/v1/sync/upload`).
 */
class ObturaTailscaleSyncWorker(
  appContext: Context,
  workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {

  override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
    val securePrefs = ObturaSystemStore.encryptedSyncPrefs(applicationContext)
    val serverBaseUrl = (inputData.getString(INPUT_SERVER_URL)
      ?: securePrefs.getString(ObturaSystemStore.KEY_SYNC_SERVER_URL, null))
      ?.trim()
      ?.trimEnd('/')

    val bearerToken = securePrefs.getString(ObturaSystemStore.KEY_SYNC_BEARER_TOKEN, null)?.trim()
    val deviceId = securePrefs.getString(ObturaSystemStore.KEY_SYNC_DEVICE_ID, null)?.trim()
    val queueDirPath = inputData.getString(INPUT_QUEUE_DIR)
      ?: securePrefs.getString(ObturaSystemStore.KEY_SYNC_QUEUE_DIR, null)
      ?: File(applicationContext.filesDir, "obtura-sync-queue").absolutePath

    val queueDir = File(queueDirPath)
    if (!queueDir.exists()) {
      updateWidgetSyncState("paired_idle", 0)
      return@withContext Result.success(
        workDataOf(
          OUTPUT_UPLOADED_COUNT to 0,
          OUTPUT_DEDUPLICATED_COUNT to 0,
          OUTPUT_PENDING_COUNT to 0,
        ),
      )
    }

    val pendingManifests = queueDir.listFiles { file ->
      file.isFile && file.name.endsWith(".obtura-sync.json")
    }?.sortedBy { it.lastModified() } ?: emptyList()

    if (pendingManifests.isEmpty()) {
      updateWidgetSyncState(if (serverBaseUrl.isNullOrBlank()) "offline" else "synced", 0)
      return@withContext Result.success(
        workDataOf(
          OUTPUT_UPLOADED_COUNT to 0,
          OUTPUT_DEDUPLICATED_COUNT to 0,
          OUTPUT_PENDING_COUNT to 0,
        ),
      )
    }

    if (serverBaseUrl.isNullOrBlank() || bearerToken.isNullOrBlank()) {
      updateWidgetSyncState("offline", pendingManifests.size)
      return@withContext Result.success(
        workDataOf(
          OUTPUT_UPLOADED_COUNT to 0,
          OUTPUT_DEDUPLICATED_COUNT to 0,
          OUTPUT_PENDING_COUNT to pendingManifests.size,
          OUTPUT_REASON to "not_paired",
        ),
      )
    }

    if (!isAllowedEndpointUrl(serverBaseUrl)) {
      updateWidgetSyncState("error", pendingManifests.size)
      return@withContext Result.failure(
        workDataOf(
          OUTPUT_PENDING_COUNT to pendingManifests.size,
          OUTPUT_REASON to "insecure_endpoint",
        ),
      )
    }

    ensureNotificationChannel()
    runCatching {
      setForeground(createForegroundInfo(pendingManifests.size))
    }

    updateWidgetSyncState("syncing", pendingManifests.size)

    var uploadedCount = 0
    var deduplicatedCount = 0
    var transientFailure = false
    var payloadFailure = false
    var remainingCount = pendingManifests.size

    for (manifestFile in pendingManifests) {
      if (isStopped) {
        transientFailure = true
        break
      }

      val outcome = runCatching {
        syncManifestItem(
          serverBaseUrl = serverBaseUrl,
          bearerToken = bearerToken,
          fallbackDeviceName = deviceId ?: defaultDeviceName(),
          manifestFile = manifestFile,
        )
      }.getOrElse { UploadOutcome.TRANSIENT_ERROR }

      when (outcome) {
        UploadOutcome.UPLOADED -> {
          manifestFile.delete()
          uploadedCount++
          remainingCount = (remainingCount - 1).coerceAtLeast(0)
          updateWidgetSyncState(if (remainingCount == 0) "synced" else "syncing", remainingCount)
        }
        UploadOutcome.ALREADY_EXISTS -> {
          manifestFile.delete()
          deduplicatedCount++
          remainingCount = (remainingCount - 1).coerceAtLeast(0)
          updateWidgetSyncState(if (remainingCount == 0) "synced" else "syncing", remainingCount)
        }
        UploadOutcome.SKIP_MISSING -> {
          manifestFile.delete()
          remainingCount = (remainingCount - 1).coerceAtLeast(0)
          updateWidgetSyncState(if (remainingCount == 0) "synced" else "syncing", remainingCount)
        }
        UploadOutcome.AUTH_ERROR -> {
          updateWidgetSyncState("error", remainingCount)
          return@withContext Result.failure(
            workDataOf(
              OUTPUT_UPLOADED_COUNT to uploadedCount,
              OUTPUT_DEDUPLICATED_COUNT to deduplicatedCount,
              OUTPUT_PENDING_COUNT to remainingCount,
              OUTPUT_REASON to "auth_rejected",
            ),
          )
        }
        UploadOutcome.PAYLOAD_ERROR -> {
          // Do NOT delete unpersisted capture from pending queue on server rejection.
          payloadFailure = true
        }
        UploadOutcome.TRANSIENT_ERROR -> {
          transientFailure = true
        }
      }
    }

    if (transientFailure) {
      updateWidgetSyncState("paired_idle", remainingCount)
      return@withContext Result.retry()
    }

    if (payloadFailure) {
      updateWidgetSyncState("error", remainingCount)
      return@withContext Result.failure(
        workDataOf(
          OUTPUT_UPLOADED_COUNT to uploadedCount,
          OUTPUT_DEDUPLICATED_COUNT to deduplicatedCount,
          OUTPUT_PENDING_COUNT to remainingCount,
          OUTPUT_REASON to "server_rejected_payload",
        ),
      )
    }

    updateWidgetSyncState("synced", remainingCount)
    Result.success(
      workDataOf(
        OUTPUT_UPLOADED_COUNT to uploadedCount,
        OUTPUT_DEDUPLICATED_COUNT to deduplicatedCount,
        OUTPUT_PENDING_COUNT to remainingCount,
      ),
    )
  }

  private enum class UploadOutcome {
    UPLOADED,
    ALREADY_EXISTS,
    SKIP_MISSING,
    AUTH_ERROR,
    PAYLOAD_ERROR,
    TRANSIENT_ERROR,
  }

  private enum class CheckOutcome {
    EXISTING,
    MISSING,
    AUTH_ERROR,
    TRANSIENT_ERROR,
  }

  private fun syncManifestItem(
    serverBaseUrl: String,
    bearerToken: String,
    fallbackDeviceName: String,
    manifestFile: File,
  ): UploadOutcome {
    val manifest = JSONObject(manifestFile.readText(Charsets.UTF_8))

    // Load primary image bytes either from file path or pre-encoded base64 in manifest
    val primaryPath = manifest.optString("filePath", "")
      .ifBlank { manifest.optString("imagePath", "") }
      .ifBlank { manifest.optString("jpegPath", "") }

    val primaryBytes: ByteArray = when {
      primaryPath.isNotBlank() -> {
        val file = File(primaryPath)
        if (!file.exists() || !file.isFile) {
          return UploadOutcome.SKIP_MISSING
        }
        file.readBytes()
      }
      manifest.optString("imageBase64", "").isNotBlank() -> {
        Base64.decode(manifest.getString("imageBase64"), Base64.DEFAULT)
      }
      else -> return UploadOutcome.SKIP_MISSING
    }

    if (primaryBytes.isEmpty()) {
      return UploadOutcome.SKIP_MISSING
    }

    // Always hash the exact primary image bytes being uploaded so /v1/sync/check and
    // /v1/sync/upload match the Companion server's SHA-256 verification.
    val sha256 = computeSha256Hex(primaryBytes)

    // Step 1: Check Companion deduplication endpoint POST /v1/sync/check
    when (checkHashExistsOnServer(serverBaseUrl, bearerToken, sha256)) {
      CheckOutcome.EXISTING -> return UploadOutcome.ALREADY_EXISTS
      CheckOutcome.AUTH_ERROR -> return UploadOutcome.AUTH_ERROR
      CheckOutcome.TRANSIENT_ERROR -> return UploadOutcome.TRANSIENT_ERROR
      CheckOutcome.MISSING -> {
        // Proceed to upload
      }
    }

    // Step 2: Build Rust Companion SyncUploadRequest JSON payload
    val uploadPayload = buildSyncUploadPayload(
      manifest = manifest,
      manifestFile = manifestFile,
      primaryBytes = primaryBytes,
      sha256 = sha256,
      fallbackDeviceName = fallbackDeviceName,
    )

    // Step 3: POST <serverUrl>/v1/sync/upload as application/json
    val response = postJson(
      urlString = "$serverBaseUrl$SYNC_UPLOAD_PATH",
      bearerToken = bearerToken,
      bodyJson = uploadPayload.toString(),
      connectTimeoutMs = 15_000,
      readTimeoutMs = 90_000,
    )

    return when {
      response.statusCode == HttpURLConnection.HTTP_OK ||
        response.statusCode == HttpURLConnection.HTTP_CREATED -> {
        if (confirmUploadPersisted(response.body, sha256)) {
          UploadOutcome.UPLOADED
        } else {
          // Server returned 2xx without confirming persisted capture record; do not drop item.
          UploadOutcome.TRANSIENT_ERROR
        }
      }
      response.statusCode == HttpURLConnection.HTTP_UNAUTHORIZED ||
        response.statusCode == HttpURLConnection.HTTP_FORBIDDEN -> UploadOutcome.AUTH_ERROR
      response.statusCode in 400..499 -> UploadOutcome.PAYLOAD_ERROR
      else -> UploadOutcome.TRANSIENT_ERROR
    }
  }

  private fun checkHashExistsOnServer(
    serverBaseUrl: String,
    bearerToken: String,
    sha256: String,
  ): CheckOutcome {
    val requestBody = JSONObject().apply {
      put("hashes", JSONArray().put(sha256))
    }

    val response = postJson(
      urlString = "$serverBaseUrl$SYNC_CHECK_PATH",
      bearerToken = bearerToken,
      bodyJson = requestBody.toString(),
      connectTimeoutMs = 15_000,
      readTimeoutMs = 20_000,
    )

    return when {
      response.statusCode == HttpURLConnection.HTTP_OK -> {
        val parsed = runCatching { JSONObject(response.body) }.getOrNull()
          ?: return CheckOutcome.TRANSIENT_ERROR
        val existing = parsed.optJSONArray("existing")
        if (existing != null) {
          for (i in 0 until existing.length()) {
            if (existing.optString(i, "").equals(sha256, ignoreCase = true)) {
              return CheckOutcome.EXISTING
            }
          }
        }
        CheckOutcome.MISSING
      }
      response.statusCode == HttpURLConnection.HTTP_UNAUTHORIZED ||
        response.statusCode == HttpURLConnection.HTTP_FORBIDDEN -> CheckOutcome.AUTH_ERROR
      else -> CheckOutcome.TRANSIENT_ERROR
    }
  }

  private fun buildSyncUploadPayload(
    manifest: JSONObject,
    manifestFile: File,
    primaryBytes: ByteArray,
    sha256: String,
    fallbackDeviceName: String,
  ): JSONObject {
    val payload = JSONObject()

    val captureId = manifest.optString("id", "")
      .ifBlank { manifest.optString("captureId", "") }
      .ifBlank { manifestFile.name.removeSuffix(".obtura-sync.json") }
    val capturedAt = manifest.optString("capturedAt", "")
      .ifBlank { manifest.optString("capturedAtIso", "") }
      .ifBlank { currentIsoUtc() }
    val deviceName = manifest.optString("deviceName", "")
      .ifBlank { fallbackDeviceName }
    val lensId = manifest.optString("lensId", "").ifBlank { "wide_24mm" }
    val imageContentType = manifest.optString("imageContentType", "")
      .ifBlank { manifest.optString("mimeType", "") }
      .ifBlank { "image/jpeg" }

    // Optional RAW DNG attachment (from file path on disk or inline base64)
    val rawBase64 = resolveOptionalAttachmentBase64(
      manifest = manifest,
      inlineKey = "rawBase64",
      pathKeys = listOf("rawFilePath", "rawDngPath", "rawPath"),
    )

    // Optional Dual-Cam secondary attachment (from file path on disk or inline base64)
    val secondaryBase64 = resolveOptionalAttachmentBase64(
      manifest = manifest,
      inlineKey = "secondaryBase64",
      pathKeys = listOf("secondaryFilePath", "secondaryPath"),
    )

    val format = manifest.optString("format", "")
      .ifBlank { manifest.optString("captureFormat", "") }
      .ifBlank { if (rawBase64 != null) "RAW+JPG" else "JPG" }

    payload.put("id", captureId)
    payload.put("sha256", sha256)
    payload.put("capturedAt", capturedAt)
    payload.put("deviceName", deviceName)
    payload.put("lensId", lensId)
    payload.put("format", format)
    payload.put("imageContentType", imageContentType)
    payload.put("imageBase64", Base64.encodeToString(primaryBytes, Base64.NO_WRAP))

    if (rawBase64 != null) {
      payload.put("rawBase64", rawBase64)
    }
    if (secondaryBase64 != null) {
      payload.put("secondaryBase64", secondaryBase64)
      val secondaryContentType = manifest.optString("secondaryContentType", "").ifBlank { "image/jpeg" }
      payload.put("secondaryContentType", secondaryContentType)
    }

    // Forward all optional SyncUploadRequest sidecar metadata fields supported by the Rust Companion
    for (field in OPTIONAL_SIDECAR_FIELDS) {
      if (manifest.has(field) && !manifest.isNull(field)) {
        payload.put(field, manifest.get(field))
      }
    }

    return payload
  }

  private fun resolveOptionalAttachmentBase64(
    manifest: JSONObject,
    inlineKey: String,
    pathKeys: List<String>,
  ): String? {
    for (key in pathKeys) {
      val path = manifest.optString(key, "").trim()
      if (path.isNotBlank()) {
        val file = File(path)
        if (file.exists() && file.isFile && file.length() > 0L) {
          return Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
        }
      }
    }
    val inline = manifest.optString(inlineKey, "").trim()
    return inline.ifBlank { null }
  }

  private fun confirmUploadPersisted(responseBody: String, expectedSha256: String): Boolean {
    if (responseBody.isBlank()) return false
    val json = runCatching { JSONObject(responseBody) }.getOrNull() ?: return false
    val capture = json.optJSONObject("capture") ?: return false
    val persistedId = capture.optString("id", "").trim()
    val persistedHash = capture.optString("sha256", "").trim()
    return persistedId.isNotEmpty() &&
      (persistedHash.isEmpty() || persistedHash.equals(expectedSha256, ignoreCase = true))
  }

  private data class HttpResponse(
    val statusCode: Int,
    val body: String,
  )

  private fun postJson(
    urlString: String,
    bearerToken: String,
    bodyJson: String,
    connectTimeoutMs: Int,
    readTimeoutMs: Int,
  ): HttpResponse {
    val payloadBytes = bodyJson.toByteArray(Charsets.UTF_8)
    val connection = (URL(urlString).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      doOutput = true
      doInput = true
      connectTimeout = connectTimeoutMs
      readTimeout = readTimeoutMs
      useCaches = false
      setRequestProperty("Authorization", "Bearer $bearerToken")
      setRequestProperty("Content-Type", "application/json; charset=utf-8")
      setRequestProperty("Accept", "application/json")
      setFixedLengthStreamingMode(payloadBytes.size)
    }

    return try {
      BufferedOutputStream(connection.outputStream).use { out ->
        out.write(payloadBytes)
        out.flush()
      }

      val statusCode = connection.responseCode
      val stream = if (statusCode in 200..399) connection.inputStream else connection.errorStream
      val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
      HttpResponse(statusCode = statusCode, body = body)
    } finally {
      connection.disconnect()
    }
  }

  private fun computeSha256Hex(bytes: ByteArray): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
    val sb = StringBuilder(digest.size * 2)
    for (b in digest) {
      sb.append(String.format(Locale.US, "%02x", b))
    }
    return sb.toString()
  }

  private fun currentIsoUtc(): String {
    val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    return formatter.format(Date())
  }

  private fun defaultDeviceName(): String {
    val manufacturer = Build.MANUFACTURER?.trim().orEmpty()
    val model = Build.MODEL?.trim().orEmpty()
    return when {
      manufacturer.isBlank() && model.isBlank() -> "Android Device"
      model.startsWith(manufacturer, ignoreCase = true) -> model
      else -> "$manufacturer $model".trim()
    }
  }

  private fun updateWidgetSyncState(status: String, pendingCount: Int) {
    ObturaSystemStore.writeWidgetSnapshot(
      applicationContext,
      mapOf(
        "tailscaleStatus" to status,
        "syncQueueCount" to pendingCount,
      ),
    )
    ObturaSystemStore.broadcastWidgetRefresh(applicationContext)
  }

  private fun ensureNotificationChannel() {
    val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return
    val existing = manager.getNotificationChannel(ObturaSystemStore.SYNC_NOTIFICATION_CHANNEL_ID)
    if (existing == null) {
      val channel = NotificationChannel(
        ObturaSystemStore.SYNC_NOTIFICATION_CHANNEL_ID,
        applicationContext.getString(R.string.obtura_sync_channel_name),
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = applicationContext.getString(R.string.obtura_sync_channel_desc)
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun createForegroundInfo(pendingCount: Int): ForegroundInfo {
    val notification = NotificationCompat.Builder(
      applicationContext,
      ObturaSystemStore.SYNC_NOTIFICATION_CHANNEL_ID,
    )
      .setSmallIcon(R.drawable.ic_obtura_tile)
      .setContentTitle(applicationContext.getString(R.string.obtura_sync_notif_title))
      .setContentText("Enviando $pendingCount captura(s) pela malha Tailscale…")
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()

    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ForegroundInfo(
        SYNC_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
      )
    } else {
      ForegroundInfo(SYNC_NOTIFICATION_ID, notification)
    }
  }

  companion object {
    const val UNIQUE_ONE_TIME_WORK = "obtura_tailscale_sync_once"
    const val UNIQUE_PERIODIC_WORK = "obtura_tailscale_sync_periodic"
    const val INPUT_SERVER_URL = "serverUrl"
    const val INPUT_QUEUE_DIR = "queueDir"
    const val OUTPUT_UPLOADED_COUNT = "uploadedCount"
    const val OUTPUT_DEDUPLICATED_COUNT = "deduplicatedCount"
    const val OUTPUT_PENDING_COUNT = "pendingCount"
    const val OUTPUT_REASON = "reason"

    const val SYNC_CHECK_PATH = "/v1/sync/check"
    const val SYNC_UPLOAD_PATH = "/v1/sync/upload"
    private const val SYNC_NOTIFICATION_ID = 8601

    private val LOOPBACK_HOSTS = setOf("127.0.0.1", "localhost", "::1", "[::1]")

    private val OPTIONAL_SIDECAR_FIELDS = listOf(
      "secondaryLensId",
      "equiv35mm",
      "aperture",
      "iso",
      "shutterSpeedSec",
      "whiteBalanceKelvin",
      "focusDistanceMeters",
      "evCompensation",
      "recipeId",
      "lutId",
      "missionId",
      "missionTitle",
      "locationTag",
      "styleCategory",
      "width",
      "height",
      "histogram",
      "dominantColors",
      "critiqueScore",
      "critiqueSummary",
      "metadata",
    )

    /**
     * Requires HTTPS for all non-loopback Companion URLs; permits cleartext HTTP only for
     * loopback (`localhost`, `127.0.0.1`, `[::1]`) during local testing.
     */
    internal fun isAllowedEndpointUrl(serverUrl: String): Boolean {
      val parsed = runCatching { URL(serverUrl) }.getOrNull() ?: return false
      val host = parsed.host?.trim()?.lowercase(Locale.US).orEmpty()
      if (host.isEmpty()) return false
      return when (parsed.protocol.lowercase(Locale.US)) {
        "https" -> true
        "http" -> host in LOOPBACK_HOSTS
        else -> false
      }
    }
  }
}
