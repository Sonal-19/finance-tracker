import Foundation
import Security
import SwiftUI
import WidgetKit

/**
 What the app and the extension share through the App Group: the snapshot
 the app writes after every refresh (`src/lib/shared.ts`), the API address,
 and the session token in a Keychain item (written by modules/ft-native).
 Linked into the app as well as the widget extension.
 */
enum FT {
  static let appGroup = "group.lol.u4.ft"
  static let scheme = "financetracker"
  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }
  /** A screen an intent wants the app to open (read by `usePendingOpen`). */
  static let pendingOpenKey = "pendingOpen"

  static var apiUrl: String {
    defaults?.string(forKey: "apiUrl") ?? "https://spentowl.com"
  }

  static var token: String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "lol.u4.ft.session",
      kSecAttrAccount as String: "token",
      kSecAttrAccessGroup as String: appGroup,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    var out: AnyObject?
    guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess,
      let data = out as? Data
    else { return nil }
    return String(data: data, encoding: .utf8)
  }

  static func url(_ path: String) -> URL {
    URL(string: "\(scheme)://\(path)")!
  }

  static func addURL(_ type: String, categoryId: Int? = nil) -> URL {
    var path = "add?type=\(type)"
    if let categoryId { path += "&categoryId=\(categoryId)" }
    return url(path)
  }

  /** The scan screen, opening the camera at once. */
  static var scanURL: URL { url("scan?source=camera") }

  /** Today as yyyy-MM-dd in Asia/Kolkata, like the API's dates. */
  static func today() -> String { ymd(Date()) }

  /** The Asia/Kolkata calendar, which the API's dates are in. */
  static var calendar: Calendar {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Asia/Kolkata") ?? .current
    return cal
  }

  /** yyyy-MM-dd → that day's start, in Asia/Kolkata. */
  static func day(_ ymd: String) -> Date? {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "Asia/Kolkata")
    f.dateFormat = "yyyy-MM-dd"
    return f.date(from: ymd)
  }

  /** `date` as yyyy-MM-dd in Asia/Kolkata. */
  static func ymd(_ date: Date) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "Asia/Kolkata")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: date)
  }
}

struct SnapshotTxn: Codable, Hashable, Identifiable {
  var id: Int
  var title: String
  var category: String
  var amount: Int
  var type: String
  var date: String
  var color: String?
}

struct SnapshotCategory: Codable, Hashable {
  var id: Int
  var name: String
  var type: String
  var color: String?
}

/** Amounts are paise (integers), as everywhere else in the project. */
/** One of Home's "Coming up" items (bills, expected income, reminders). */
struct SnapshotUpcoming: Codable, Hashable {
  var title: String
  /** "bill", "income" or "reminder". */
  var kind: String
  /** yyyy-MM-dd a bill / income is due. */
  var day: String?
  /** ISO time of a reminder. */
  var at: String?
  var amount: Int?
  /** App path, e.g. /recurring/edit?id=3. */
  var href: String
}

struct SnapshotAccount: Codable, Hashable {
  var id: Int
  var name: String
}

struct Snapshot: Codable {
  var name: String?
  var month: String
  var spent: Int
  var income: Int
  var balance: Int?
  var budget: Int?
  var today: Int
  var todayDate: String
  var count: Int
  var recent: [SnapshotTxn]
  var categories: [SnapshotCategory]
  /** Active payment methods, the default first. Missing in snapshots
   saved by older builds. */
  var accounts: [SnapshotAccount]?
  /** Missing in snapshots saved by older builds. */
  var upcoming: [SnapshotUpcoming]?
  /** The app's theme for light and dark (Settings → Appearance). Missing
   in snapshots saved by older builds: then `WidgetTheme.standard`. */
  var theme: WidgetTheme?
  var updatedAt: String

  static func load() -> Snapshot? {
    guard let raw = FT.defaults?.string(forKey: "snapshot"), let data = raw.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(Snapshot.self, from: data)
  }

  func save() {
    guard let data = try? JSONEncoder().encode(self), let raw = String(data: data, encoding: .utf8)
    else { return }
    FT.defaults?.set(raw, forKey: "snapshot")
  }

  /** Spent today, or 0 when the snapshot is from an earlier day. */
  var spentToday: Int { todayDate == FT.today() ? today : 0 }

  var budgetProgress: Double? {
    guard let budget, budget > 0 else { return nil }
    return min(Double(spent) / Double(budget), 1)
  }

  static let preview = Snapshot(
    name: "Asha", month: "December", spent: 2_345_000, income: 8_500_000, balance: 12_430_050,
    budget: 4_000_000, today: 45_000, todayDate: FT.today(), count: 3,
    recent: [
      .init(id: 1, title: "Groceries", category: "Food", amount: 124_000, type: "debit", date: FT.today(), color: "#f97316"),
      .init(id: 2, title: "Salary", category: "Salary", amount: 8_500_000, type: "credit", date: FT.today(), color: "#0f766e"),
      .init(id: 3, title: "Metro card", category: "Travel", amount: 50_000, type: "debit", date: FT.today(), color: "#6366f1"),
      .init(id: 4, title: "Coffee", category: "Food", amount: 18_000, type: "debit", date: FT.today(), color: "#f97316"),
    ],
    categories: [
      .init(id: 1, name: "Food", type: "debit", color: "#f97316"),
      .init(id: 2, name: "Travel", type: "debit", color: "#6366f1"),
      .init(id: 3, name: "Shopping", type: "debit", color: "#ec4899"),
      .init(id: 4, name: "Bills", type: "debit", color: "#0ea5e9"),
    ],
    upcoming: [
      .init(title: "Jio Postpaid Bill", kind: "bill", day: FT.today(), at: nil, amount: 106_500, href: "/recurring/edit?id=1")
    ],
    theme: nil,
    updatedAt: "")
}

/** One appearance of the app's theme, as hex (`widgetColors` in
 src/lib/shared.ts). */
struct WidgetColors: Codable, Hashable {
  var background: String
  var card: String
  var foreground: String
  var muted: String
  var primary: String
  var onPrimary: String
  var income: String
  var expense: String
  var warning: String
}

struct WidgetTheme: Codable, Hashable {
  var light: WidgetColors
  var dark: WidgetColors

  /** The app's default (teal) theme, for a widget with no snapshot yet:
   the same values as `BASE_PALETTES` in $/lib/utils/theme.ts. */
  static let standard = WidgetTheme(
    light: .init(
      background: "#f5f7f9", card: "#ffffff", foreground: "#0f172a",
      muted: "#5b6676", primary: "#0f766e", onPrimary: "#ffffff", income: "#0f766e",
      expense: "#c2410c", warning: "#b45309"),
    dark: .init(
      background: "#0b1015", card: "#121a21", foreground: "#e6edf3",
      muted: "#8b98a5", primary: "#2dd4bf", onPrimary: "#07201d", income: "#5eead4",
      expense: "#fb923c", warning: "#fbbf24"))
}

enum Money {
  /// The app's currency and locale: same as `$/lib/utils/currency.ts`.
  static let currencyCode = "INR"
  static let localeId = "en_IN"

  /// "₹" for INR: the symbol the formatter uses, never a literal.
  static let symbol: String = full.currencySymbol ?? currencyCode

  private static let full: NumberFormatter = {
    let f = NumberFormatter()
    f.numberStyle = .currency
    f.locale = Locale(identifier: localeId)
    f.currencyCode = currencyCode
    f.minimumFractionDigits = 2
    f.maximumFractionDigits = 2
    return f
  }()

  private static let whole: NumberFormatter = {
    let f = NumberFormatter()
    f.numberStyle = .currency
    f.locale = Locale(identifier: localeId)
    f.currencyCode = currencyCode
    f.maximumFractionDigits = 0
    return f
  }()

  /** Rupees as the add form takes them: "250", "99.5". */
  static func plain(_ paise: Int) -> String {
    paise % 100 == 0
      ? String(paise / 100)
      : String(format: "%.2f", Double(paise) / 100).replacingOccurrences(
        of: "0$", with: "", options: .regularExpression)
  }

  /** ₹1,23,456.00 */
  static func format(_ paise: Int) -> String {
    full.string(from: NSNumber(value: Double(paise) / 100)) ?? "\(symbol)0.00"
  }

  /** ₹12,340 · ₹1.2L · ₹3.4Cr, for tight spots. */
  static func short(_ paise: Int) -> String {
    let rupees = Double(paise) / 100
    let sign = rupees < 0 ? "−" : ""
    let r = abs(rupees)
    if r >= 1_00_00_000 { return "\(sign)\(symbol)\(trim(r / 1_00_00_000))Cr" }
    if r >= 1_00_000 { return "\(sign)\(symbol)\(trim(r / 1_00_000))L" }
    return sign + (whole.string(from: NSNumber(value: r)) ?? "\(symbol)0")
  }

  static func signed(_ paise: Int, type: String) -> String {
    (type == "credit" ? "+" : "−") + format(abs(paise))
  }

  private static func trim(_ v: Double) -> String {
    let s = String(format: v >= 10 ? "%.1f" : "%.2f", v)
    return s.replacingOccurrences(of: "\\.?0+$", with: "", options: .regularExpression)
  }
}

extension Color {
  init(hex: String?, fallback: Color = .gray) {
    guard var s = hex?.trimmingCharacters(in: .whitespaces), s.hasPrefix("#") else {
      self = fallback
      return
    }
    s.removeFirst()
    guard s.count == 6, let v = UInt32(s, radix: 16) else {
      self = fallback
      return
    }
    self.init(
      red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255,
      blue: Double(v & 0xFF) / 255)
  }
}
