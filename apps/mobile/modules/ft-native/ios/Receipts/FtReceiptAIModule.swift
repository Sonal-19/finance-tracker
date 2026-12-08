import ExpoModulesCore

/// Reading a receipt with Apple's on-device Foundation Models (ReceiptAI in
/// ReceiptKit.swift). JS: `FtReceiptAI` (src/receipt-ai.ts). iPhone only:
/// Android reads receipts on the API.
public class FtReceiptAIModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtReceiptAI")

    Function("aiStatus") { () -> String in
      ReceiptAI.status
    }

    Function("aiPrewarm") {
      ReceiptAI.prewarm()
    }

    AsyncFunction("aiReadReceipt") { (input: String) -> String? in
      try await ReceiptAI.read(input)
    }
  }
}
