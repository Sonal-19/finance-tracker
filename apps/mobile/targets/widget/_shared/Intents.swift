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
  case server(String)

  var localizedStringResource: LocalizedStringResource {
    switch self {
    case .signedOut: "Open SpentOwl and sign in first."
    case .noCategory: "Open SpentOwl once so I know your categories."
    case .badAmount: "The amount has to be more than zero."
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
    guard let token = FT.token else { throw IntentFailure.signedOut }
    let paise = Int((amount * 100).rounded())
    guard paise > 0 else { throw IntentFailure.badAmount }
    var snapshot = Snapshot.load()
    guard let cat = resolveCategory(snapshot) else { throw IntentFailure.noCategory }

    var req = URLRequest(url: URL(string: "\(FT.apiUrl)/api/transactions")!)
    req.httpMethod = "POST"
    req.timeoutInterval = 20
    req.setValue("application/json", forHTTPHeaderField: "content-type")
    req.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    let info = Bundle.main.infoDictionary
    req.setValue("ios", forHTTPHeaderField: "x-app-platform")
    req.setValue(info?["CFBundleShortVersionString"] as? String ?? "", forHTTPHeaderField: "x-app-version")
    req.setValue(info?["CFBundleVersion"] as? String ?? "", forHTTPHeaderField: "x-app-build")
    var body: [String: Any] = [
      "type": kind.apiType,
      "amount": paise,
      "categoryId": cat.id,
      "date": FT.today(),
      "clientId": UUID().uuidString.lowercased(),
    ]
    if let note, !note.isEmpty { body["note"] = note }
    req.httpBody = try JSONSerialization.data(withJSONObject: body)

    let (data, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 { throw IntentFailure.signedOut }
    guard (200..<300).contains(status) else {
      let message = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String
      throw IntentFailure.server(message ?? "Couldn't save it (\(status)). Try again in a moment.")
    }

    // Show it on the widgets at once; the app refreshes the real numbers next time.
    if var s = snapshot {
      let id = ((try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["data"] as? [String: Any])?["id"] as? Int ?? 0
      if kind == .expense {
        s.spent += paise
        s.today = s.spentToday + paise
        s.todayDate = FT.today()
      } else {
        s.income += paise
      }
      if let balance = s.balance { s.balance = balance + (kind == .expense ? -paise : paise) }
      s.count += 1
      let title = (note?.isEmpty == false ? note : nil) ?? cat.name
      s.recent.insert(
        SnapshotTxn(id: id, title: title, category: cat.name, amount: paise, type: kind.apiType, date: FT.today(), color: cat.color),
        at: 0)
      s.recent = Array(s.recent.prefix(8))
      s.save()
      snapshot = s
    }
    WidgetCenter.shared.reloadAllTimelines()

    let what = kind == .expense ? "expense" : "income"
    return .result(dialog: "Added \(Money.format(paise)) \(what) in \(cat.name).")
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

/** Opens the add sheet; behind the Control Center buttons and Shortcuts. */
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

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(FT.addURL(kind.apiType)))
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
