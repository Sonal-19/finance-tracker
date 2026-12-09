import AppIntents
import SwiftUI
import WidgetKit

@main
struct FinanceWidgetsBundle: WidgetBundle {
  var body: some Widget {
    SpendingWidget()
    SpendingLiveActivity()
    AddExpenseControl()
    AddIncomeControl()
    ScanReceiptControl()
  }
}

// MARK: - Timeline

struct SnapshotEntry: TimelineEntry {
  let date: Date
  let snapshot: Snapshot?
}

/**
 The app writes the snapshot and reloads the timelines whenever its numbers
 change, so this only re-reads it. Extra entries redraw the changing line
 when a reminder comes due and at midnight ("today" resets, "tomorrow"
 becomes "today").
 */
struct SnapshotProvider: TimelineProvider {
  func placeholder(in context: Context) -> SnapshotEntry {
    SnapshotEntry(date: Date(), snapshot: .preview)
  }

  func getSnapshot(in context: Context, completion: @escaping (SnapshotEntry) -> Void) {
    completion(SnapshotEntry(date: Date(), snapshot: context.isPreview ? (Snapshot.load() ?? .preview) : Snapshot.load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SnapshotEntry>) -> Void) {
    let now = Date()
    let cal = FT.calendar
    let midnight = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)) ?? now.addingTimeInterval(3600)
    let snapshot = Snapshot.load()
    let reminders = (snapshot?.upcoming ?? [])
      .compactMap { $0.at.flatMap(Focus.iso) }
      .filter { $0 > now && $0 < midnight }
    let dates = ([now] + reminders + [midnight]).sorted()
    completion(
      Timeline(
        entries: dates.map { SnapshotEntry(date: $0, snapshot: snapshot) },
        policy: .after(midnight)))
  }
}

// MARK: - The changing line

/**
 What matters most right now, worded for the moment the widget draws:
 a bill or reminder due within a day, then a budget that's over or nearly
 used, then the next thing coming up this week, then how the month is
 going. The same priorities as Home's "Coming up" card.
 */
struct Focus {
  enum Tone { case alert, normal }

  let symbol: String
  let title: String
  let detail: String
  let amount: String?
  let tone: Tone
  let url: URL

  static func iso(_ s: String) -> Date? {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.date(from: s) ?? ISO8601DateFormatter().date(from: s)
  }

  static func make(_ s: Snapshot, at now: Date) -> Focus {
    let cal = FT.calendar
    let today = cal.startOfDay(for: now)
    let items = (s.upcoming ?? []).compactMap { item -> (SnapshotUpcoming, Int, Date?)? in
      if let at = item.at.flatMap(iso) {
        // A reminder stays up to 15 minutes after its time.
        guard at.timeIntervalSince(now) > -15 * 60 else { return nil }
        let days = cal.dateComponents([.day], from: today, to: cal.startOfDay(for: at)).day ?? 0
        return (item, days, at)
      }
      guard let day = item.day.flatMap(FT.day) else { return nil }
      let days = cal.dateComponents([.day], from: today, to: day).day ?? 0
      return days >= 0 ? (item, days, nil) : nil
    }

    if let (item, days, at) = items.first(where: { $0.1 <= 1 }) {
      return upcoming(item, days: days, at: at, now: now)
    }

    let range = cal.range(of: .day, in: .month, for: now)?.count ?? 30
    let dayOfMonth = cal.component(.day, from: now)
    let daysLeft = max(1, range - dayOfMonth + 1)
    if let budget = s.budget, budget > 0 {
      let left = budget - s.spent
      if left < 0 {
        return Focus(
          symbol: "exclamationmark.triangle.fill", title: "Over budget",
          detail: "\(Money.short(-left)) over for \(s.month)", amount: nil, tone: .alert,
          url: FT.url("budgets"))
      }
      if Double(s.spent) >= Double(budget) * 0.8 {
        return Focus(
          symbol: "gauge.with.dots.needle.67percent", title: "\(Money.short(left)) left",
          detail: "About \(Money.short(left / daysLeft)) a day for \(daysLeft) days", amount: nil,
          tone: .alert, url: FT.url("budgets"))
      }
    }

    if let (item, days, at) = items.first {
      return upcoming(item, days: days, at: at, now: now)
    }

    if let budget = s.budget, budget > 0 {
      let left = budget - s.spent
      return Focus(
        symbol: "gauge.with.dots.needle.33percent", title: "\(Money.short(left)) left this month",
        detail: "About \(Money.short(left / daysLeft)) a day for \(daysLeft) days", amount: nil,
        tone: .normal, url: FT.url("budgets"))
    }
    if s.spentToday > 0, let last = s.recent.first(where: { $0.date == FT.ymd(now) && $0.type == "debit" }) {
      return Focus(
        symbol: "clock.fill", title: "\(Money.short(s.spentToday)) today",
        detail: "Last: \(last.title)", amount: nil, tone: .normal,
        url: FT.url("transaction/\(last.id)"))
    }
    return Focus(
      symbol: "sparkles", title: "Nothing logged today",
      detail: "Tap Expense or Scan a bill", amount: nil, tone: .normal,
      url: FT.addURL("debit"))
  }

  private static func upcoming(_ item: SnapshotUpcoming, days: Int, at: Date?, now: Date) -> Focus {
    let path = item.href.hasPrefix("/") ? String(item.href.dropFirst()) : item.href
    let amount = item.amount.map { Money.signed($0, type: item.kind == "income" ? "credit" : "debit") }
    if let at {
      let time = at.formatted(date: .omitted, time: .shortened)
      let when = at <= now ? "Now" : days == 0 ? "Today at \(time)" : "Tomorrow at \(time)"
      return Focus(
        symbol: "bell.fill", title: item.title, detail: "Reminder · \(when)", amount: nil,
        tone: days == 0 ? .alert : .normal, url: FT.url(path))
    }
    let verb = item.kind == "income" ? "Expected" : "Due"
    let when = days == 0 ? "\(verb) today" : days == 1 ? "\(verb) tomorrow" : "\(verb) in \(days) days"
    return Focus(
      symbol: item.kind == "income" ? "arrow.down.left.circle.fill" : "calendar.badge.clock",
      title: item.title, detail: when, amount: amount,
      tone: days == 0 && item.kind != "income" ? .alert : .normal, url: FT.url(path))
  }
}

// MARK: - Pieces

struct SignedOutView: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Image(systemName: "indianrupeesign.circle.fill").font(.title2).foregroundStyle(.white)
      Text("SpentOwl").font(.headline).foregroundStyle(.white)
      Text("Open the app to start.").font(.caption).foregroundStyle(.white.opacity(0.8))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct BudgetBar: View {
  let progress: Double
  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(.white.opacity(0.25))
        Capsule().fill(progress >= 1 ? Color.orange : .white)
          .frame(width: max(6, geo.size.width * progress))
      }
    }
    .frame(height: 5)
  }
}

/** A button on the hero background; `filled` is the one we want tapped
 most (Scan). */
struct HeroButton: View {
  let title: String?
  let symbol: String
  let url: URL
  var filled = false

  var body: some View {
    Link(destination: url) {
      HStack(spacing: 4) {
        Image(systemName: symbol).font(.caption.weight(.bold))
        if let title { Text(title).font(.caption.weight(.semibold)).lineLimit(1) }
      }
      // Icon-only stays a small circle so the titled buttons get the width.
      .frame(maxWidth: title == nil ? 30 : .infinity)
      .padding(.vertical, 8)
      .foregroundStyle(filled ? Color("Hero") : .white)
      .background(filled ? AnyShapeStyle(.white) : AnyShapeStyle(.white.opacity(0.18)), in: Capsule())
    }
  }
}

struct FocusRow: View {
  let focus: Focus
  var compact = false

  var body: some View {
    Link(destination: focus.url) {
      HStack(spacing: 8) {
        Image(systemName: focus.symbol)
          .font(.system(size: compact ? 12 : 14, weight: .semibold))
          .foregroundStyle(focus.tone == .alert ? Color("Hero") : .white)
          .frame(width: compact ? 22 : 26, height: compact ? 22 : 26)
          .background(focus.tone == .alert ? AnyShapeStyle(Color.orange) : AnyShapeStyle(.white.opacity(0.22)), in: Circle())
        VStack(alignment: .leading, spacing: 0) {
          Text(focus.title).font(.caption.weight(.semibold)).lineLimit(1)
          Text(focus.detail).font(.caption2).opacity(0.8).lineLimit(1)
        }
        Spacer(minLength: 0)
        if let amount = focus.amount, !compact {
          Text(amount).font(.caption.weight(.semibold)).monospacedDigit().lineLimit(1)
        }
      }
      .foregroundStyle(.white)
      .padding(.horizontal, compact ? 0 : 8)
      .padding(.vertical, compact ? 0 : 6)
      .background(compact ? AnyShapeStyle(.clear) : AnyShapeStyle(.white.opacity(0.14)), in: RoundedRectangle(cornerRadius: 12))
    }
  }
}

struct TxnLine: View {
  let txn: SnapshotTxn
  var body: some View {
    HStack(spacing: 8) {
      RoundedRectangle(cornerRadius: 6)
        .fill(Color(hex: txn.color, fallback: .gray))
        .frame(width: 22, height: 22)
        .overlay(Text(String(txn.category.prefix(1)).uppercased()).font(.caption2.bold()).foregroundStyle(.white))
      VStack(alignment: .leading, spacing: 0) {
        Text(txn.title).font(.caption.weight(.semibold)).lineLimit(1)
        Text(txn.category).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
      }
      Spacer(minLength: 4)
      Text(Money.signed(txn.amount, type: txn.type))
        .font(.caption.weight(.semibold)).monospacedDigit()
        .foregroundStyle(txn.type == "credit" ? Color("Income") : Color("Expense"))
        .lineLimit(1).minimumScaleFactor(0.7)
    }
  }
}

// MARK: - SpentOwl (home + lock screen)

/** The one widget: the month, what matters now, and Expense / Income /
 Scan. Kind stays "SpendingWidget" so widgets already placed keep working. */
struct SpendingWidget: Widget {
  let kind = "SpendingWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SnapshotProvider()) { entry in
      SpendingView(entry: entry)
    }
    .configurationDisplayName("SpentOwl")
    .description("This month's spending, what needs you next, and one tap to add or scan.")
    .supportedFamilies([
      .systemSmall, .systemMedium, .systemLarge,
      .accessoryCircular, .accessoryRectangular, .accessoryInline,
    ])
  }
}

struct SpendingView: View {
  @Environment(\.widgetFamily) var family
  let entry: SnapshotEntry

  var body: some View {
    Group {
      if let s = entry.snapshot {
        switch family {
        case .accessoryInline:
          Text("\(Image(systemName: "indianrupeesign")) \(Money.short(s.spent)) spent in \(s.month)")
        case .accessoryCircular:
          circular(s)
        case .accessoryRectangular:
          rectangular(s)
        case .systemMedium:
          medium(s)
        case .systemLarge:
          large(s)
        default:
          small(s)
        }
      } else {
        SignedOutView()
      }
    }
    .widgetURL(FT.url(""))
    .containerBackground(for: .widget) {
      if family == .systemSmall || family == .systemMedium || family == .systemLarge {
        LinearGradient(colors: [Color("Hero"), Color("HeroEnd")], startPoint: .topLeading, endPoint: .bottomTrailing)
      } else {
        AccessoryWidgetBackground()
      }
    }
  }

  // Lock screen

  @ViewBuilder func circular(_ s: Snapshot) -> some View {
    if let p = s.budgetProgress {
      Gauge(value: p) {
        Image(systemName: "indianrupeesign")
      } currentValueLabel: {
        Text("\(Int(p * 100))%").font(.system(size: 12, weight: .semibold))
      }
      .gaugeStyle(.accessoryCircular)
    } else {
      VStack(spacing: 0) {
        Image(systemName: "indianrupeesign").font(.caption2)
        Text(Money.short(s.spent)).font(.system(size: 11, weight: .bold)).minimumScaleFactor(0.6)
      }
    }
  }

  @ViewBuilder func rectangular(_ s: Snapshot) -> some View {
    let focus = Focus.make(s, at: entry.date)
    VStack(alignment: .leading, spacing: 1) {
      Text("\(Money.short(s.spent)) in \(s.month)").font(.headline).monospacedDigit().widgetAccentable()
        .lineLimit(1).minimumScaleFactor(0.7)
      Text(focus.title).font(.caption2.weight(.semibold)).lineLimit(1)
      Text(focus.detail).font(.caption2).lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  // Home screen

  func header(_ s: Snapshot, size: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("Spent in \(s.month)").font(.caption2.weight(.medium)).foregroundStyle(.white.opacity(0.8))
      Text(Money.short(s.spent))
        .font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit()
        .foregroundStyle(.white).minimumScaleFactor(0.5).lineLimit(1)
        .contentTransition(.numericText())
    }
  }

  func buttons(compact: Bool) -> some View {
    HStack(spacing: 6) {
      HeroButton(title: compact ? nil : "Expense", symbol: "minus", url: FT.addURL("debit"))
      if !compact {
        HeroButton(title: "Income", symbol: "plus", url: FT.addURL("credit"))
      }
      HeroButton(title: "Scan", symbol: "doc.text.viewfinder", url: FT.scanURL, filled: true)
    }
  }

  func small(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      header(s, size: 24)
      if let p = s.budgetProgress { BudgetBar(progress: p) }
      FocusRow(focus: Focus.make(s, at: entry.date), compact: true)
      Spacer(minLength: 0)
      buttons(compact: true)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  func medium(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 7) {
      HStack(alignment: .bottom) {
        header(s, size: 26)
        Spacer(minLength: 8)
        VStack(alignment: .trailing, spacing: 0) {
          Text("Today").font(.caption2).foregroundStyle(.white.opacity(0.75))
          Text(Money.short(s.spentToday)).font(.subheadline.weight(.semibold)).monospacedDigit()
            .foregroundStyle(.white)
        }
      }
      FocusRow(focus: Focus.make(s, at: entry.date))
      Spacer(minLength: 0)
      buttons(compact: false)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  func large(_ s: Snapshot) -> some View {
    let focus = Focus.make(s, at: entry.date)
    let next = (s.upcoming ?? []).filter { $0.title != focus.title }.prefix(2)
    return VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .bottom) {
        header(s, size: 30)
        Spacer(minLength: 8)
        VStack(alignment: .trailing, spacing: 0) {
          Text("Today").font(.caption2).foregroundStyle(.white.opacity(0.75))
          Text(Money.short(s.spentToday)).font(.subheadline.weight(.semibold)).monospacedDigit()
            .foregroundStyle(.white)
        }
      }
      if let p = s.budgetProgress { BudgetBar(progress: p) }
      FocusRow(focus: focus)
      VStack(alignment: .leading, spacing: 8) {
        if !next.isEmpty {
          Text("Coming up").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
          ForEach(next, id: \.self) { item in
            Link(destination: FT.url(String(item.href.drop(while: { $0 == "/" })))) {
              HStack {
                Text(item.title).font(.caption.weight(.semibold)).lineLimit(1)
                Spacer()
                if let amount = item.amount {
                  Text(Money.signed(amount, type: item.kind == "income" ? "credit" : "debit"))
                    .font(.caption.weight(.semibold)).monospacedDigit()
                }
              }
            }
          }
        }
        Text("Recent").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
        if s.recent.isEmpty {
          Text("Nothing logged yet").font(.caption).foregroundStyle(.secondary)
        }
        ForEach(s.recent.prefix(next.isEmpty ? 4 : 3)) { txn in
          Link(destination: FT.url("transaction/\(txn.id)")) { TxnLine(txn: txn) }
        }
      }
      .padding(10)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(.background.opacity(0.94), in: RoundedRectangle(cornerRadius: 14))
      Spacer(minLength: 0)
      buttons(compact: false)
    }
  }
}

// MARK: - Control Center

struct AddExpenseControl: ControlWidget {
  static let kind = "lol.u4.ft.control.expense"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: OpenAddIntent(kind: .expense)) {
        Label("Add Expense", systemImage: "indianrupeesign.circle.fill")
      }
    }
    .displayName("Add Expense")
    .description("Opens SpentOwl straight on a new expense.")
  }
}

struct AddIncomeControl: ControlWidget {
  static let kind = "lol.u4.ft.control.income"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: OpenAddIntent(kind: .income)) {
        Label("Add Income", systemImage: "plus.circle.fill")
      }
    }
    .displayName("Add Income")
    .description("Opens SpentOwl straight on a new income.")
  }
}

struct ScanReceiptControl: ControlWidget {
  static let kind = "lol.u4.ft.control.scan"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: OpenScanIntent()) {
        Label("Scan Receipt", systemImage: "doc.text.viewfinder")
      }
    }
    .displayName("Scan Receipt")
    .description("Opens SpentOwl's camera on a bill.")
  }
}

// MARK: - Previews

#Preview(as: .systemMedium) {
  SpendingWidget()
} timeline: {
  SnapshotEntry(date: .now, snapshot: .preview)
}

#Preview(as: .systemSmall) {
  SpendingWidget()
} timeline: {
  SnapshotEntry(date: .now, snapshot: .preview)
}
