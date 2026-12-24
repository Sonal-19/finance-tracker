import ExpoModulesCore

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
