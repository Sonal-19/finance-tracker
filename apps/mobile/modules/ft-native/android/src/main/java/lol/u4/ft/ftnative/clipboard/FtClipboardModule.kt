package lol.u4.ft.ftnative.clipboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FtClipboardModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtClipboard")

    Function("setString") { text: String ->
      val ctx = appContext.reactContext?.applicationContext ?: return@Function
      val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      cm.setPrimaryClip(ClipData.newPlainText("SpentOwl", text))
    }
  }
}
