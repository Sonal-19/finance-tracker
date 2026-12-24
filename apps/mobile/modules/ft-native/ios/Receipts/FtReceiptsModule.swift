import ExpoModulesCore
import UIKit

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

    AsyncFunction("scanDocument") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the camera from")
      }
      DocumentCamera.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

    AsyncFunction("pickPhoto") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the picker from")
      }
      PhotoPicker.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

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

    AsyncFunction("prepareImage") { (uri: String) -> [String: Any] in
      try ReceiptImage.prepare(uri)
    }

    AsyncFunction("recognizeText") { (uri: String) -> [String: Any] in
      try await ReceiptOCR.read(uri)
    }

    AsyncFunction("detectReceipt") { (uri: String) -> [Double]? in
      ReceiptCrop.detect(uri)
    }

    AsyncFunction("uprightTurns") { (uri: String) -> Int in
      ReceiptCrop.uprightTurns(uri)
    }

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
