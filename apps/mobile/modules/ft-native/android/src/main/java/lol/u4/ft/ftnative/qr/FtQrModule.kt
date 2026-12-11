package lol.u4.ft.ftnative.qr

import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.google.zxing.qrcode.encoder.Encoder
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** QR codes as a grid of modules, so JS draws them in any style at any size. JS: `FtQr` (src/qr.ts). */
class FtQrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtQr")

    Function("rows") { text: String, level: String ->
      val matrix = Encoder.encode(
        text,
        ErrorCorrectionLevel.valueOf(level),
        mapOf(EncodeHintType.CHARACTER_SET to "UTF-8"),
      ).matrix
      List(matrix.height) { y ->
        buildString { for (x in 0 until matrix.width) append(if (matrix.get(x, y).toInt() == 1) '1' else '0') }
      }
    }
  }
}
