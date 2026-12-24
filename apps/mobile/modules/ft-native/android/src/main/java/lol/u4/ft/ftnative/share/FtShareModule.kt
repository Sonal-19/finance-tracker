package lol.u4.ft.ftnative.share

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/**
 * Sharing out (the share card) and in ("Share → SpentOwl" with a photo,
 * PDF or text). JS: `FtShare` (src/share.ts). On iPhone sharing in is the share
 * extension, so `takeSharedImage` is Android only.
 */
class FtShareModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  private var sharedName: String? = null

  override fun definition() = ModuleDefinition {
    Name("FtShare")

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

  private fun takeShare(intent: Intent) {
    val action = intent.action
    if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
    // Handled once, even when the activity keeps this intent.
    intent.action = Intent.ACTION_MAIN
    // Payment apps often share the receipt with a line of text, typed
    // text/plain or */*. The first image is read as a receipt; else the first
    // PDF is attached to a new entry; else the text fills one in.
    val streams = sharedStreams(intent, action)
    val image = streams.firstOrNull { isImage(it) }
    val pdf = if (image == null) streams.firstOrNull { isPdf(it) } else null
    val uri = image ?: pdf
    if (uri == null) {
      if (!keepText(intent)) toast("Share a photo, PDF or text of the payment to add it.")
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
      android.util.Log.w("FtShare", "Couldn't read the shared file", e)
    }
  }

  /** Shared text as `<uuid>.txt`; false when there is none. */
  private fun keepText(intent: Intent): Boolean {
    val text = listOfNotNull(
      intent.getStringExtra(Intent.EXTRA_SUBJECT),
      intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString(),
    ).map { it.trim() }.filter { it.isNotEmpty() }.distinct().joinToString("\n").take(MAX_TEXT)
    if (text.isEmpty()) return false
    return try {
      val dir = File(ctx.filesDir, "SharedReceipts").apply { mkdirs() }
      dir.listFiles()?.forEach { it.delete() }
      val name = "${UUID.randomUUID()}.txt"
      File(dir, name).writeText(text)
      sharedName = name
      true
    } catch (e: Exception) {
      android.util.Log.w("FtShare", "Couldn't keep the shared text", e)
      false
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
    /** A payment message is short; a whole article isn't needed. */
    private const val MAX_TEXT = 4000

    /** The API's per-file limit (attachment-service.ts MAX_ATTACHMENT_BYTES). */
    private const val MAX_ATTACHMENT_BYTES = 10L * 1024 * 1024
  }
}
