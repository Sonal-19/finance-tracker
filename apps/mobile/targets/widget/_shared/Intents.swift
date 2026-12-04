import AppIntents
import Foundation
import WidgetKit

/**
 App Intents: Siri, Shortcuts, Spotlight, the Action button and the Control
 Center buttons. Linked into both the app and the widget extension.
 */

enum TxnKind: String, AppEnum {
  case expense, income

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Type"
  static var caseDisplayRepresentations: [TxnKind: DisplayRepresentation] = [
    .expense: DisplayRepresentation(title: "Expense", image: .init(systemName: "arrow.up.right")),
    .income: DisplayRepresentation(title: "Income", image: .init(systemName: "arrow.down.left")),
  ]

  var apiType: String { self == .expense ? "debit" : "credit" }
}

struct CategoryEntity: AppEntity {
  var id: Int
  var name: String
  var type: String

  static var typeDisplayRepresentation: TypeDisplayRepresentation = "Category"
  static var defaultQuery = CategoryQuery()

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(
      title: "\(name)", subtitle: type == "credit" ? "Income" : "Expense")
  }

  init(_ c: SnapshotCategory) {
    id = c.id
    name = c.name
    type = c.type
  }
}

/** Categories come from the snapshot the app last saved. */
struct CategoryQuery: EntityStringQuery {
  private var all: [CategoryEntity] {
    (Snapshot.load()?.categories ?? []).map(CategoryEntity.init)
  }

  func entities(for identifiers: [Int]) async throws -> [CategoryEntity] {
    all.filter { identifiers.contains($0.id) }
  }

  func entities(matching string: String) async throws -> [CategoryEntity] {
    all.filter { $0.name.localizedCaseInsensitiveContains(string) }
  }

  func suggestedEntities() async throws -> [CategoryEntity] { all }
}

enum IntentFailure: Error, CustomLocalizedStringResourceConvertible {
  case signedOut
  case noCategory
  case badAmount
  case notAnImage
  case server(String)

  var localizedStringResource: LocalizedStringResource {
    switch self {
    case .signedOut: "This needs a SpentOwl account. Open SpentOwl and sign in first."
    case .noCategory: "Open SpentOwl once so I know your categories."
    case .badAmount: "The amount has to be more than zero."
    case .notAnImage: "That isn't a photo SpentOwl can read."
    case .server(let message): "\(message)"
    }
  }
}

/** Logs a transaction straight to the API, no app launch needed. */
struct AddTransactionIntent: AppIntent {
  static var title: LocalizedStringResource = "Log Transaction"
  static var description = IntentDescription(
    "Adds an expense or income to SpentOwl without opening the app.",
    categoryName: "Transactions")

  @Parameter(title: "Amount", description: "In rupees", inclusiveRange: (0.01, 100_000_000))
  var amount: Double

  @Parameter(title: "Type", default: .expense)
  var kind: TxnKind

  @Parameter(title: "Category")
  var category: CategoryEntity?

  @Parameter(title: "Note")
  var note: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Log \(\.$kind) of ₹\(\.$amount)") {
      \.$category
      \.$note
    }
  }

  init() {}

  init(kind: TxnKind) {
    self.kind = kind
  }

  /** The picked category, else one called Other/Misc, else the first of that type. */
  private func resolveCategory(_ snapshot: Snapshot?) -> SnapshotCategory? {
    let ofType = (snapshot?.categories ?? []).filter { $0.type == kind.apiType }
    if let category { return ofType.first { $0.id == category.id } ?? SnapshotCategory(id: category.id, name: category.name, type: category.type) }
    let fallback = ["other", "others", "miscellaneous", "misc", "general"]
    return ofType.first { fallback.contains($0.name.lowercased()) } ?? ofType.first
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard FT.token != nil else { throw IntentFailure.signedOut }
    let paise = Int((amount * 100).rounded())
    guard paise > 0 else { throw IntentFailure.badAmount }
    guard let cat = resolveCategory(Snapshot.load()) else { throw IntentFailure.noCategory }
    var body: Api.JSON = [
      "type": kind.apiType, "amount": paise, "categoryId": cat.id, "date": FT.today(),
    ]
    if let note, !note.isEmpty { body["note"] = note }
    _ = try await Api.addTransaction(body, category: cat)
    let what = kind == .expense ? "expense" : "income"
    return .result(dialog: "Added \(Money.format(paise)) \(what) in \(cat.name).")
  }
}

/**
 Shortcuts / share sheet: a photo of a bill in, a saved entry out. The server
 reads it (the same scanner as the app's Scan receipt: amount, date, shop,
 category, payment method), the entry is saved and the photo attached. What
 it got wrong can be fixed in the app afterwards.
 */
struct ScanReceiptIntent: AppIntent {
  static var title: LocalizedStringResource = "Scan Receipt"
  static var description = IntentDescription(
    "Reads a photo of a bill, saves the expense with its amount, date, shop and category, and attaches the photo.",
    categoryName: "Transactions")
  static var openAppWhenRun = false

  @Parameter(title: "Receipt photo", supportedContentTypes: [.image], inputConnectionBehavior: .connectToPreviousIntentResult)
  var photo: IntentFile

  @Parameter(title: "Category", description: "Leave empty to let SpentOwl pick")
  var category: CategoryEntity?

  @Parameter(title: "Amount", description: "In rupees; only used when the total can't be read", inclusiveRange: (0.01, 100_000_000))
  var amount: Double?

  @Parameter(title: "Note")
  var note: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Scan \(\.$photo) into SpentOwl") {
      \.$category
      \.$note
      \.$amount
    }
  }

  func perform() async throws -> some IntentResult & ProvidesDialog & ReturnsValue<String> {
    guard FT.token != nil else { throw IntentFailure.signedOut }
    guard let jpeg = receiptJPEG(photo.data) else { throw IntentFailure.notAnImage }

    let scan = try await Api.upload("/receipts/scan", file: jpeg, name: "receipt.jpg", type: "image/jpeg")
    func value<T>(_ key: String) -> T? { (scan[key] as? Api.JSON)?["value"] as? T }
    let type = scan["type"] as? String ?? "debit"
    let currency = scan["currency"] as? String ?? "INR"

    var paise: Int? = value("amount")
    if paise == nil || paise == 0 {
      let rupees: Double
      if let amount { rupees = amount } else {
        rupees = try await $amount.requestValue("I couldn't read the total. How much was it?")
      }
      paise = Int((rupees * 100).rounded())
    }
    guard let paise, paise > 0 else { throw IntentFailure.badAmount }

    let snapshot = Snapshot.load()
    let ofType = (snapshot?.categories ?? []).filter { $0.type == type }
    let guessed = (scan["category"] as? Api.JSON)?["id"] as? Int
    let fallback = ofType.first { ["other", "others", "other expense", "miscellaneous", "misc"].contains($0.name.lowercased()) } ?? ofType.first
    let categoryId = category?.id ?? guessed ?? fallback?.id
    guard let categoryId else { throw IntentFailure.noCategory }
    let cat = ofType.first { $0.id == categoryId }
      ?? SnapshotCategory(id: categoryId, name: category?.name ?? "Expense", type: type)

    let merchant: String? = value("merchant")
    let date: String = value("date") ?? FT.today()
    let text = [note, scan["note"] as? String, merchant].compactMap { $0 }.first { !$0.isEmpty }
    var body: Api.JSON = ["type": type, "amount": paise, "categoryId": cat.id, "date": date]
    if currency != "INR" { body["currency"] = currency }
    if let accountId = (scan["account"] as? Api.JSON)?["id"] as? Int { body["accountId"] = accountId }
    if let text { body["note"] = String(text.prefix(500)) }

    let id = try await Api.addTransaction(body, category: cat)
    var attached = true
    do {
      _ = try await Api.upload(
        "/attachments", fields: ["transactionId": String(id)], file: jpeg, name: "receipt.jpg",
        type: "image/jpeg")
    } catch { attached = false }

    let shown = currency == "INR" ? Money.format(paise) : String(format: "$%.2f", Double(paise) / 100)
    var line = "Added \(shown)"
    if let merchant, !merchant.isEmpty { line += " at \(merchant)" }
    line += " in \(cat.name)"
    if date != FT.today() { line += " on \(date)" }
    line += attached ? ", receipt attached." : ". The photo couldn't be attached."
    return .result(value: line, dialog: "\(line) Open SpentOwl to change anything.")
  }
}

/** "How much have I spent?" */
struct SpendingSummaryIntent: AppIntent {
  static var title: LocalizedStringResource = "Spending This Month"
  static var description = IntentDescription(
    "Tells you what you've spent this month and today.", categoryName: "Reports")

  func perform() async throws -> some IntentResult & ProvidesDialog & ReturnsValue<String> {
    guard FT.token != nil else { throw IntentFailure.signedOut }
    guard let s = Snapshot.load() else { throw IntentFailure.noCategory }
    var line = "You've spent \(Money.format(s.spent)) in \(s.month), \(Money.format(s.spentToday)) today."
    if let budget = s.budget, budget > 0 {
      let left = budget - s.spent
      line += left >= 0
        ? " \(Money.format(left)) left of your budget."
        : " That's \(Money.format(-left)) over budget."
    }
    return .result(value: line, dialog: "\(line)")
  }
}

/**
 Opens the add sheet; behind the Control Center buttons and Shortcuts.
 Control Center can't ask for typed input (a control's intent that asks for a
 value fails with LNActionExecutorErrorDomain 2010), so its buttons open the
 form; Siri / Shortcuts / the Action button use AddTransactionIntent, which
 asks there and saves without the app.
 */
struct OpenAddIntent: AppIntent {
  static var title: LocalizedStringResource = "New Transaction"
  static var description = IntentDescription(
    "Opens SpentOwl on a new expense or income.", categoryName: "Transactions")
  static var openAppWhenRun = true

  @Parameter(title: "Type", default: .expense)
  var kind: TxnKind

  init() {}

  init(kind: TxnKind) {
    self.kind = kind
  }

  /** Leaves the screen to open in the App Group; the app opens it as soon as
   * it's in front (`usePendingOpen`). Handing over a URL instead
   * (OpenURLIntent) is lost when the app is cold-started for it. */
  @MainActor
  func perform() async throws -> some IntentResult {
    FT.defaults?.set("/add?type=\(kind.apiType)", forKey: FT.pendingOpenKey)
    return .result()
  }
}

struct FinanceShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddTransactionIntent(),
      phrases: [
        "Log an expense in \(.applicationName)",
        "Add an expense in \(.applicationName)",
        "Log \(\.$kind) in \(.applicationName)",
        "Add a transaction in \(.applicationName)",
      ],
      shortTitle: "Log Transaction",
      systemImageName: "indianrupeesign.circle")
    AppShortcut(
      intent: ScanReceiptIntent(),
      phrases: [
        "Scan a receipt in \(.applicationName)",
        "Scan a bill in \(.applicationName)",
        "Add a receipt to \(.applicationName)",
      ],
      shortTitle: "Scan Receipt",
      systemImageName: "doc.text.viewfinder")
    AppShortcut(
      intent: SpendingSummaryIntent(),
      phrases: [
        "How much did I spend in \(.applicationName)",
        "My spending in \(.applicationName)",
        "\(.applicationName) spending",
      ],
      shortTitle: "Spending",
      systemImageName: "chart.bar.fill")
    AppShortcut(
      intent: OpenAddIntent(),
      phrases: [
        "New \(\.$kind) in \(.applicationName)",
        "Open new transaction in \(.applicationName)",
      ],
      shortTitle: "New Transaction",
      systemImageName: "plus.circle.fill")
  }

  static var shortcutTileColor: ShortcutTileColor = .teal
}
