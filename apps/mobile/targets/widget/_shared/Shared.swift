import Foundation
import Security
import SwiftUI
import WidgetKit

enum FT {
  static let appGroup = "group.lol.u4.ft"
  static let scheme = "financetracker"
  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }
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

  static var scanURL: URL { url("scan?source=camera") }

  static func today() -> String { ymd(Date()) }

  static var calendar: Calendar {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Asia/Kolkata") ?? .current
    return cal
  }

  static func day(_ ymd: String) -> Date? {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "Asia/Kolkata")
    f.dateFormat = "yyyy-MM-dd"
    return f.date(from: ymd)
  }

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

struct SnapshotUpcoming: Codable, Hashable {
  var title: String
  var kind: String
  var day: String?
  var at: String?
  var amount: Int?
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
  var accounts: [SnapshotAccount]?
  var upcoming: [SnapshotUpcoming]?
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

  static let standard = WidgetTheme(
    light: .init(
      background: "#f4f5f7", card: "#ffffff", foreground: "#14171c",
      muted: "#5c6370", primary: "#0f766e", onPrimary: "#ffffff", income: "#15803d",
      expense: "#c2410c", warning: "#a16207"),
    dark: .init(
      background: "#000000", card: "#151518", foreground: "#f5f5f7",
      muted: "#a1a1aa", primary: "#2dd4bf", onPrimary: "#07201d", income: "#6ee7a0",
      expense: "#fb923c", warning: "#fbbf24"))
}

enum Money {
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

  static func plain(_ paise: Int) -> String {
    paise % 100 == 0
      ? String(paise / 100)
      : String(format: "%.2f", Double(paise) / 100).replacingOccurrences(
        of: "0$", with: "", options: .regularExpression)
  }

  static func format(_ paise: Int) -> String {
    full.string(from: NSNumber(value: Double(paise) / 100)) ?? "\(symbol)0.00"
  }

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
