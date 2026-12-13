package lol.u4.ft.ftnative.receipts

import android.app.Activity
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Receipt photos on the device: ML Kit document scanner, the system Photo
 * Picker, OCR, paper detection and crop (ReceiptKit.kt). JS: `FtReceipts`
 * (src/receipts.ts), same names as FtReceiptsModule.swift.
 */
class FtReceiptsModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  private var pending: Pair<Int, Promise>? = null

  override fun definition() = ModuleDefinition {
    Name("FtReceipts")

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

    // Files (Storage Access Framework): a PDF or an image, no permission.
    AsyncFunction("pickFile") { promise: Promise ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction promise.reject("E_NO_ACTIVITY", "The app isn't in front", null)
      val intent = android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(android.content.Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(android.content.Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "image/*"))
      }
      settle(null)
      pending = REQ_FILE to promise
      activity.startActivityForResult(intent, REQ_FILE)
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
            REQ_FILE -> {
              val uri = data?.data ?: return@Thread promise.resolve(null)
              val type = ctx.contentResolver.getType(uri)
              promise.resolve(
                if (type == "application/pdf") ReceiptFiles.copyPdf(ctx, uri)
                else ReceiptFiles.prepare(ctx, uri.toString()))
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
  }

  private fun settle(value: Any?) {
    pending?.second?.resolve(value)
    pending = null
  }

  companion object {
    private const val REQ_SCAN = 0x5c41
    private const val REQ_PICK = 0x5c42
    private const val REQ_FILE = 0x5c43
  }
}
