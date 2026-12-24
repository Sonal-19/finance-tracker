import CoreImage
import ExpoModulesCore
import UIKit

public class FtQrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtQr")

    Function("rows") { (text: String, level: String) -> [String] in
      try qrRows(text, level: level)
    }
  }
}

private final class QrException: Exception {
  override var reason: String { "Couldn't make a QR code of this text" }
}

private func qrRows(_ text: String, level: String) throws -> [String] {
  guard let filter = CIFilter(name: "CIQRCodeGenerator") else { throw QrException() }
  filter.setValue(Data(text.utf8), forKey: "inputMessage")
  filter.setValue(level, forKey: "inputCorrectionLevel")
  guard let output = filter.outputImage,
    let image = CIContext().createCGImage(output, from: output.extent)
  else { throw QrException() }

  let w = image.width, h = image.height
  var gray = [UInt8](repeating: 255, count: w * h)
  let drawn = gray.withUnsafeMutableBytes { buf -> Bool in
    guard let ctx = CGContext(
      data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
    else { return false }
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    return true
  }
  guard drawn else { throw QrException() }

  let dark = { (x: Int, y: Int) in gray[y * w + x] < 128 }
  guard let start = (0..<min(w, h)).first(where: { dark($0, $0) }) else { throw QrException() }
  let n = w - 2 * start
  return (0..<n).map { y in
    String((0..<n).map { x in dark(start + x, start + y) ? "1" : "0" })
  }
}
