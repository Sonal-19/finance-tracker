package lol.u4.ft.ftnative

import android.app.Activity
import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import androidx.activity.result.PickVisualMediaRequest
import androidx.core.content.FileProvider
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/**
 * The Android half of `modules/ft-native`: the same JS names as
 * FtNativeModule.swift, so the scan screen, crop editor, attachments and the
 * share-sheet code run unchanged. Receipt work is in ReceiptKit.kt; the
 * iPhone-only parts (Live Activities, Foundation Models) answer "not here".
 */
class FtNativeModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  private var pending: Pair<Int, Promise>? = null
  private var sharedName: String? = null
  private var sounds: Sounds? = null

  override fun definition() = ModuleDefinition {
    Name("FtNative")

    // ── Sounds (Sounds.kt) ───────────────────────────────────────────────
    Function("playSound") { name: String ->
      val s = sounds ?: Sounds(ctx.applicationContext).also { sounds = it }
      s.play(name)
    }
    OnDestroy {
      sounds?.release()
      sounds = null
    }

    // ── iPhone-only, answered as "not available" ──────────────────────────
    Function("setSession") { _: String?, _: String, _: String -> }
    Function("areActivitiesEnabled") { false }
    Function("activeActivityId") { null as String? }
    AsyncFunction("updateActivity") { _: Map<String, Any?> -> false }
    AsyncFunction("endActivity") { }
    AsyncFunction("appIcon") { null as String? }
    Function("aiStatus") { "unsupported" }
    Function("aiPrewarm") { }
    AsyncFunction("aiReadReceipt") { _: String -> null as String? }

    // ── Photos ───────────────────────────────────────────────────────────
    Function("canScanDocuments") {
      GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx) ==
        ConnectionResult.SUCCESS
    }

    // ML Kit's document scanner (Play services): finds the paper, crops
    // and straightens it, no CAMERA permission needed.
    AsyncFunction("scanDocument") { promise: Promise ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction promise.reject("E_NO_ACTIVITY", "The app isn't in front", null)
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(false)
        .setPageLimit(4)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
        .build()
      GmsDocumentScanning.getClient(options)
        .getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          settle(null)
          pending = REQ_SCAN to promise
          try {
            activity.startIntentSenderForResult(sender, REQ_SCAN, null, 0, 0, 0)
          } catch (e: Exception) {
            pending = null
            promise.reject("E_SCAN", e.message ?: "Couldn't open the scanner", e)
          }
        }
        .addOnFailureListener { e ->
          promise.reject("E_SCAN", e.message ?: "Couldn't open the scanner", e)
        }
    }

    // The system Photo Picker (no storage permission).
    AsyncFunction("pickPhoto") { promise: Promise ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction promise.reject("E_NO_ACTIVITY", "The app isn't in front", null)
      val intent = ActivityResultContracts.PickVisualMedia().createIntent(
        activity,
        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
      settle(null)
      pending = REQ_PICK to promise
      activity.startActivityForResult(intent, REQ_PICK)
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      val (code, promise) = pending ?: return@OnActivityResult
      if (payload.requestCode != code) return@OnActivityResult
      pending = null
      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve(null)
        return@OnActivityResult
      }
      val data = payload.data
      Thread {
        try {
          when (code) {
            REQ_SCAN -> {
              val pages = GmsDocumentScanningResult.fromActivityResultIntent(data)
                ?.pages.orEmpty()
              if (pages.isEmpty()) return@Thread promise.resolve(null)
              val bitmaps = pages.map { ReceiptFiles.decode(ctx, it.imageUri.toString()) }
              val one = ReceiptFiles.stitch(bitmaps)
              try {
                promise.resolve(ReceiptFiles.save(ctx, one))
              } finally {
                bitmaps.forEach { if (it !== one) it.recycle() }
                one.recycle()
              }
            }
            REQ_PICK -> {
              val uri = data?.data ?: return@Thread promise.resolve(null)
              promise.resolve(ReceiptFiles.prepare(ctx, uri.toString()))
            }
          }
        } catch (e: Exception) {
          promise.reject("E_PHOTO", e.message ?: "Couldn't use that photo", e)
        }
      }.start()
    }

    AsyncFunction("prepareImage") { uri: String -> ReceiptFiles.prepare(ctx, uri) }
    AsyncFunction("recognizeText") { uri: String -> ReceiptOcr.read(ctx, uri) }
    AsyncFunction("detectReceipt") { uri: String ->
      try {
        ReceiptCrop.detect(ctx, uri)
      } catch (_: Exception) {
        null
      }
    }
    AsyncFunction("uprightTurns") { uri: String ->
      try {
        ReceiptOcr.uprightTurns(ctx, uri)
      } catch (_: Exception) {
        0
      }
    }
    AsyncFunction("cropImage") { uri: String, quad: List<Double>, turns: Int ->
      ReceiptCrop.crop(ctx, uri, quad, turns)
    }
    Function("removeReceiptImage") { uri: String -> ReceiptFiles.remove(ctx, uri) }
    Function("sweepReceiptImages") { keep: List<String> -> ReceiptFiles.sweep(ctx, keep) }

    // ── Quick Settings ─────────────────────────────────────────────────
    // Android 13+: the system asks "Add tile?" on the app's behalf.
    // Resolves "added" / "already" / "declined" / "unsupported".
    AsyncFunction("addQuickTile") { which: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) return@AsyncFunction promise.resolve("unsupported")
      val (cls, label, icon) = when (which) {
        "scan" -> Triple(ScanReceiptTile::class.java, R.string.ft_tile_scan, R.drawable.ft_tile_scan)
        else -> Triple(AddExpenseTile::class.java, R.string.ft_tile_add, R.drawable.ft_tile_add)
      }
      val sbm = ctx.getSystemService(StatusBarManager::class.java)
        ?: return@AsyncFunction promise.resolve("unsupported")
      sbm.requestAddTileService(
        ComponentName(ctx, cls),
        ctx.getString(label),
        Icon.createWithResource(ctx, icon),
        ctx.mainExecutor,
      ) { result ->
        promise.resolve(
          when (result) {
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED -> "added"
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED -> "already"
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_NOT_ADDED -> "declined"
            else -> "unsupported"
          })
      }
    }

    // ── Store updates (Google Play in-app updates) ──────────────────────
    // null when Play can't answer: installed from somewhere else (debug,
    // sideloaded APK), offline, or no Play Store on the phone.
    AsyncFunction("appUpdateInfo") { promise: Promise ->
      AppUpdateManagerFactory.create(ctx).appUpdateInfo
        .addOnSuccessListener { info ->
          val availability = info.updateAvailability()
          promise.resolve(
            mapOf(
              "available" to (availability == UpdateAvailability.UPDATE_AVAILABLE ||
                // An immediate update that was started and interrupted.
                availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS),
              "immediateAllowed" to info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE),
              "versionCode" to info.availableVersionCode(),
            ))
        }
        .addOnFailureListener { promise.resolve(null) }
    }
    // Play's full-screen "Update" flow; on success Play restarts the app, so
    // "ok" may never arrive. "cancelled" = backed out, "unavailable" = Play
    // won't run it (then open the store page instead).
    AsyncFunction("startAppUpdate") { promise: Promise ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction promise.resolve("unavailable")
      val manager = AppUpdateManagerFactory.create(ctx)
      manager.appUpdateInfo
        .addOnSuccessListener { info ->
          if (!info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
            promise.resolve("unavailable")
            return@addOnSuccessListener
          }
          manager.startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE))
            .addOnSuccessListener { code ->
              promise.resolve(
                when (code) {
                  Activity.RESULT_OK -> "ok"
                  Activity.RESULT_CANCELED -> "cancelled"
                  else -> "failed"
                })
            }
            .addOnFailureListener { promise.resolve("failed") }
        }
        .addOnFailureListener { promise.resolve("unavailable") }
    }

    // ── Sharing out (share card) ─────────────────────────────────────────
    // React Native's Share takes only text on Android: the picture goes as
    // a content:// stream from our FileProvider (cache/ only), with the text
    // as EXTRA_TEXT, so WhatsApp & co. get the photo with its caption.
    AsyncFunction("shareImage") { uri: String?, text: String? ->
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      val intent = Intent(Intent.ACTION_SEND)
      val file = uri?.let { File(Uri.parse(it).path ?: return@let null) }?.takeIf { it.exists() }
      if (file != null) {
        val content = FileProvider.getUriForFile(activity, "${activity.packageName}.ftnative.share", file)
        intent.type = "image/jpeg"
        intent.putExtra(Intent.EXTRA_STREAM, content)
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      } else intent.type = "text/plain"
      if (!text.isNullOrEmpty()) intent.putExtra(Intent.EXTRA_TEXT, text)
      if (file == null && text.isNullOrEmpty()) return@AsyncFunction false
      activity.startActivity(Intent.createChooser(intent, null))
      true
    }.runOnQueue(Queues.MAIN)

    // ── Share sheet ("Share → SpentOwl" with a photo or PDF) ─────────────
    // MainActivity takes ACTION_SEND / SEND_MULTIPLE (plugins/with-android.js). The
    // photo is copied in at once (the read grant ends with the activity)
    // and its file name waits here for `takeSharedImage`.
    OnNewIntent { intent -> takeShare(intent) }
    Function("takeSharedImage") {
      appContext.currentActivity?.intent?.let { takeShare(it) }
      val name = sharedName
      sharedName = null
      name
    }
  }

  private fun settle(value: Any?) {
    pending?.second?.resolve(value)
    pending = null
  }

  private fun takeShare(intent: Intent) {
    val action = intent.action
    if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
    // Handled once, even when the activity keeps this intent.
    intent.action = Intent.ACTION_MAIN
    // Payment apps often share the receipt with a line of text, typed
    // text/plain or */*: the text is ignored. The first image is read as a
    // receipt; else the first PDF is attached to a new entry.
    val streams = sharedStreams(intent, action)
    val image = streams.firstOrNull { isImage(it) }
    val pdf = if (image == null) streams.firstOrNull { isPdf(it) } else null
    val uri = image ?: pdf
    if (uri == null) {
      toast("Share a photo or PDF of the receipt to add it.")
      return
    }
    if (pdf != null && (sizeOf(pdf) ?: 0L) > MAX_ATTACHMENT_BYTES) {
      toast("That PDF is over 10 MB, the most an entry can attach.")
      return
    }
    try {
      val dir = File(ctx.filesDir, "SharedReceipts").apply { mkdirs() }
      dir.listFiles()?.forEach { it.delete() }
      // A PDF keeps its own name (shown on the entry), made file-safe.
      val name = if (pdf != null) {
        val base = (displayName(pdf) ?: "Receipt").removeSuffix(".pdf").removeSuffix(".PDF")
          .replace(Regex("[^A-Za-z0-9_-]+"), "_").trim('_').take(60).ifEmpty { "Receipt" }
        "${UUID.randomUUID()}--$base.pdf"
      } else "${UUID.randomUUID()}.img"
      val out = File(dir, name)
      ctx.contentResolver.openInputStream(uri)?.use { input ->
        out.outputStream().use { input.copyTo(it) }
      } ?: return
      // A provider that didn't say its size: checked once copied.
      if (pdf != null && out.length() > MAX_ATTACHMENT_BYTES) {
        out.delete()
        toast("That PDF is over 10 MB, the most an entry can attach.")
        return
      }
      sharedName = name
    } catch (e: Exception) {
      // Unreadable share: nothing to open.
      android.util.Log.w("FtNative", "Couldn't read the shared file", e)
    }
  }

  private fun toast(text: String) =
    android.widget.Toast.makeText(ctx, text, android.widget.Toast.LENGTH_LONG).show()

  private fun isPdf(uri: Uri): Boolean {
    val type = try { ctx.contentResolver.getType(uri) } catch (_: Exception) { null }
    if (type != null && type != "application/octet-stream") return type == "application/pdf"
    return try {
      ctx.contentResolver.openInputStream(uri)?.use {
        val head = ByteArray(5)
        it.read(head) == 5 && String(head, Charsets.US_ASCII) == "%PDF-"
      } ?: false
    } catch (_: Exception) {
      false
    }
  }

  private fun queryColumn(uri: Uri, column: String): Any? = try {
    ctx.contentResolver.query(uri, arrayOf(column), null, null, null)?.use { c ->
      if (!c.moveToFirst()) null
      else when (c.getType(0)) {
        android.database.Cursor.FIELD_TYPE_INTEGER -> c.getLong(0)
        android.database.Cursor.FIELD_TYPE_STRING -> c.getString(0)
        else -> null
      }
    }
  } catch (_: Exception) {
    null
  }

  private fun displayName(uri: Uri): String? =
    (queryColumn(uri, android.provider.OpenableColumns.DISPLAY_NAME) as? String)
      ?: uri.lastPathSegment?.substringAfterLast('/')

  private fun sizeOf(uri: Uri): Long? =
    queryColumn(uri, android.provider.OpenableColumns.SIZE) as? Long

  /** Every file in the share: EXTRA_STREAM (one or a list), then ClipData. */
  private fun sharedStreams(intent: Intent, action: String): List<Uri> {
    val out = mutableListOf<Uri>()
    if (action == Intent.ACTION_SEND_MULTIPLE) {
      val list: List<Uri>? = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
      }
      list?.let { out.addAll(it) }
    } else {
      val one: Uri? = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableExtra(Intent.EXTRA_STREAM)
      }
      one?.let { out.add(it) }
    }
    intent.clipData?.let { clip ->
      for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { out.add(it) }
    }
    return out.distinct()
  }

  /** By the provider's type, else by reading the file's header (some apps
   * send no type, or one their provider doesn't know). */
  private fun isImage(uri: Uri): Boolean {
    val type = try { ctx.contentResolver.getType(uri) } catch (_: Exception) { null }
    if (type != null && type != "application/octet-stream") return type.startsWith("image/")
    return try {
      val opts = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
      ctx.contentResolver.openInputStream(uri)?.use {
        android.graphics.BitmapFactory.decodeStream(it, null, opts)
      }
      opts.outWidth > 0 && opts.outHeight > 0
    } catch (_: Exception) {
      false
    }
  }

  companion object {
    private const val REQ_SCAN = 0x5c41
    private const val REQ_PICK = 0x5c42
    /** The API's per-file limit (attachment-service.ts MAX_ATTACHMENT_BYTES). */
    private const val MAX_ATTACHMENT_BYTES = 10L * 1024 * 1024
  }
}
