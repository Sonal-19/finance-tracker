import ExpoModulesCore
import UIKit

/// Receipt photos on the device: camera, picker, OCR, paper detection and
/// crop (ReceiptKit.swift). JS: `FtReceipts` (src/receipts.ts).
public class FtReceiptsModule: Module {
  private func resolveImage(_ result: Result<UIImage?, Error>, _ promise: Promise) {
    switch result {
    case .failure(let error):
      promise.reject("ERR_SCAN", error.localizedDescription)
    case .success(nil):
      promise.resolve(nil)
    case .success(let image?):
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try ReceiptImage.save(image))
        } catch {
          promise.reject("ERR_SCAN", error.localizedDescription)
        }
      }
    }
  }

  public func definition() -> ModuleDefinition {
    Name("FtReceipts")

    Function("canScanDocuments") { () -> Bool in
      DocumentCamera.isSupported
    }

    /// VisionKit document camera → saved upright JPEG, or nil when cancelled.
    AsyncFunction("scanDocument") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the camera from")
      }
      DocumentCamera.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

    /// The system photo picker → saved upright JPEG, or nil when cancelled.
    AsyncFunction("pickPhoto") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the picker from")
      }
      PhotoPicker.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

    /// The Files picker: a PDF (copied as `<uuid>--<name>.pdf`, ≤ 10 MB) or
    /// an image (saved upright as JPEG) under Documents/receipts; nil when
    /// cancelled.
    AsyncFunction("pickFile") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_FILE", "Nothing to show Files from")
      }
      FilePicker.present(from: host) { result in
        switch result {
        case .failure(let error): promise.reject("ERR_FILE", error.localizedDescription)
        case .success(let file): promise.resolve(file)
        }
      }
    }.runOnQueue(.main)

    /// Any image file (HEIC too) → upright JPEG under Documents/receipts.
    AsyncFunction("prepareImage") { (uri: String) -> [String: Any] in
      try ReceiptImage.prepare(uri)
    }

    AsyncFunction("recognizeText") { (uri: String) -> [String: Any] in
      try await ReceiptOCR.read(uri)
    }

    /// The paper's four corners on a saved photo, or nil.
    AsyncFunction("detectReceipt") { (uri: String) -> [Double]? in
      ReceiptCrop.detect(uri)
    }

    /// Quarter turns clockwise that make the photo upright.
    AsyncFunction("uprightTurns") { (uri: String) -> Int in
      ReceiptCrop.uprightTurns(uri)
    }

    /// Turns, then flattens four corners into a new saved photo.
    AsyncFunction("cropImage") { (uri: String, quad: [Double], turns: Int) -> [String: Any] in
      try ReceiptCrop.crop(uri, quad: quad, turns: turns)
    }

    Function("removeReceiptImage") { (uri: String) in
      ReceiptImage.remove(uri)
    }

    Function("sweepReceiptImages") { (keep: [String]) in
      ReceiptImage.sweep(keep: keep)
    }
  }
}
