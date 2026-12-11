package lol.u4.ft.ftnative.snapshot

import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/** A view drawn into a JPEG (share cards). JS: `FtSnapshot` (src/snapshot.ts). */
class FtSnapshotModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtSnapshot")

    AsyncFunction("capture") { view: View, quality: Double ->
      val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
      view.draw(Canvas(bitmap))
      val dir = appContext.reactContext?.cacheDir ?: throw IllegalStateException("No cache directory")
      val file = File(dir, "snapshot-${UUID.randomUUID()}.jpg")
      file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, (quality * 100).toInt(), it) }
      bitmap.recycle()
      Uri.fromFile(file).toString()
    }.runOnQueue(Queues.MAIN)
  }
}
