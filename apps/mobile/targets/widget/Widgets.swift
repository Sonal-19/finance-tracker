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

// MARK: - Colours

/**
 What the home screen widget draws with: the app's own theme (Settings →
 Appearance, sent in the snapshot) for the appearance iOS is in. In the
 tinted / clear Home Screen styles iOS repaints everything in its tint and
 drops the background, so there only the primary ink and its opacities are
 used: a colour there is just its alpha.
 */
struct Ink {
  let full: Bool
  let background: Color
  let card: Color
  let surface: Color
  let text: Color
  let muted: Color
  let accent: Color
  let onAccent: Color
  let income: Color
  let expense: Color
  let warning: Color

  init(theme: WidgetTheme?, dark: Bool, full: Bool) {
    self.full = full
    guard full else {
      background = .clear
      card = .primary.opacity(0.1)
      surface = .primary.opacity(0.14)
      text = .primary
      muted = .primary.opacity(0.7)
      accent = .primary.opacity(0.3)
      onAccent = .primary
      income = .primary
      expense = .primary
      warning = .primary
      return
    }
    let t = theme ?? .standard
    let c = dark ? t.dark : t.light
    let std = dark ? WidgetTheme.standard.dark : WidgetTheme.standard.light
    func hex(_ v: String, _ d: String) -> Color { Color(hex: v, fallback: Color(hex: d)) }
    background = hex(c.card, std.card)
    card = hex(c.background, std.background)
    text = hex(c.foreground, std.foreground)
    // A wash of the text colour, not the theme's own surface: on AMOLED's
    // near-black card that one is too close to see.
    surface = text.opacity(dark ? 0.12 : 0.07)
    muted = hex(c.muted, std.muted)
    accent = hex(c.primary, std.primary)
    onAccent = hex(c.onPrimary, std.onPrimary)
    income = hex(c.income, std.income)
    expense = hex(c.expense, std.expense)
    warning = hex(c.warning, std.warning)
  }
}

private struct InkKey: EnvironmentKey {
  static let defaultValue = Ink(theme: nil, dark: false, full: true)
}

extension EnvironmentValues {
  var ink: Ink {
    get { self[InkKey.self] }
    set { self[InkKey.self] = newValue }
  }
}

// MARK: - Pieces

struct SignedOutView: View {
  @Environment(\.ink) var ink
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Image(systemName: "indianrupeesign.circle.fill").font(.title2).foregroundStyle(ink.accent)
        .widgetAccentable()
      Text("SpentOwl").font(.headline).foregroundStyle(ink.text)
      Text("Open the app to start.").font(.caption).foregroundStyle(ink.muted)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct BudgetBar: View {
  @Environment(\.ink) var ink
  let progress: Double
  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(ink.surface)
        Capsule().fill(progress >= 1 ? ink.warning : ink.accent)
          .frame(width: max(6, geo.size.width * progress))
          .widgetAccentable()
      }
    }
    .frame(height: 5)
  }
}

/** Expense / Income / Scan; `filled` is the one we want tapped most
 (Scan), in the theme's accent. */
struct WidgetButton: View {
  @Environment(\.ink) var ink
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
      .foregroundStyle(filled ? ink.onAccent : ink.text)
      .background(filled ? ink.accent : ink.surface, in: Capsule())
      .widgetAccentable(filled)
    }
  }
}

struct FocusRow: View {
  @Environment(\.ink) var ink
  let focus: Focus
  var compact = false

  var body: some View {
    let alert = focus.tone == .alert
    return Link(destination: focus.url) {
      HStack(spacing: 8) {
        Image(systemName: focus.symbol)
          .font(.system(size: compact ? 12 : 14, weight: .semibold))
          .foregroundStyle(alert && ink.full ? ink.background : alert ? ink.warning : ink.accent)
          .frame(width: compact ? 22 : 26, height: compact ? 22 : 26)
          .background(alert && ink.full ? ink.warning : ink.surface, in: Circle())
          .widgetAccentable(alert)
        VStack(alignment: .leading, spacing: 0) {
          Text(focus.title).font(.caption.weight(.semibold)).foregroundStyle(ink.text).lineLimit(1)
          Text(focus.detail).font(.caption2).foregroundStyle(ink.muted).lineLimit(1)
        }
        Spacer(minLength: 0)
        if let amount = focus.amount, !compact {
          Text(amount).font(.caption.weight(.semibold)).monospacedDigit().foregroundStyle(ink.text)
            .lineLimit(1)
        }
      }
      .padding(.horizontal, compact ? 0 : 8)
      .padding(.vertical, compact ? 0 : 6)
      .background(compact ? .clear : ink.surface, in: RoundedRectangle(cornerRadius: 12))
    }
  }
}

/** One line per entry so the large widget fits: the category is the
 coloured letter. */
struct TxnLine: View {
  @Environment(\.ink) var ink
  let txn: SnapshotTxn
  var body: some View {
    HStack(spacing: 8) {
      RoundedRectangle(cornerRadius: 5)
        .fill(ink.full ? Color(hex: txn.color, fallback: .gray) : ink.surface)
        .frame(width: 18, height: 18)
        .overlay(
          Text(String(txn.category.prefix(1)).uppercased()).font(.system(size: 10, weight: .bold))
            .foregroundStyle(ink.full ? .white : ink.text))
      Text(txn.title).font(.caption.weight(.medium)).foregroundStyle(ink.text).lineLimit(1)
      Spacer(minLength: 4)
      Text(Money.signed(txn.amount, type: txn.type))
        .font(.caption.weight(.semibold)).monospacedDigit()
        .foregroundStyle(txn.type == "credit" ? ink.income : ink.expense)
        .lineLimit(1).fixedSize()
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
  @Environment(\.widgetRenderingMode) var mode
  @Environment(\.colorScheme) var scheme
  let entry: SnapshotEntry

  var ink: Ink {
    Ink(theme: entry.snapshot?.theme, dark: scheme == .dark, full: mode == .fullColor)
  }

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
    .environment(\.ink, ink)
    // Widgets don't scroll: past this size the layout runs off the edges.
    .dynamicTypeSize(...DynamicTypeSize.large)
    .widgetURL(FT.url(""))
    .containerBackground(for: .widget) {
      if family == .systemSmall || family == .systemMedium || family == .systemLarge {
        ink.background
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
      Text("Spent in \(s.month)").font(.caption2.weight(.medium)).foregroundStyle(ink.muted)
      Text(Money.short(s.spent))
        .font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit()
        .foregroundStyle(ink.text).minimumScaleFactor(0.5).lineLimit(1)
        .contentTransition(.numericText())
    }
  }

  func buttons(compact: Bool) -> some View {
    HStack(spacing: 6) {
      WidgetButton(title: compact ? nil : "Expense", symbol: "minus", url: FT.addURL("debit"))
      if !compact {
        WidgetButton(title: "Income", symbol: "plus", url: FT.addURL("credit"))
      }
      WidgetButton(title: "Scan", symbol: "doc.text.viewfinder", url: FT.scanURL, filled: true)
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
          Text("Today").font(.caption2).foregroundStyle(ink.muted)
          Text(Money.short(s.spentToday)).font(.subheadline.weight(.semibold)).monospacedDigit()
            .foregroundStyle(ink.text)
        }
      }
      FocusRow(focus: Focus.make(s, at: entry.date))
      Spacer(minLength: 0)
      buttons(compact: false)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  /** Header, the focus line and the buttons always show; the list takes
   what's left and is clipped, so a long list or bigger text never pushes
   the header or the buttons off the widget. At most four rows. */
  func large(_ s: Snapshot) -> some View {
    let focus = Focus.make(s, at: entry.date)
    let next = Array((s.upcoming ?? []).filter { $0.title != focus.title }.prefix(2))
    let recent = Array(s.recent.prefix(max(2, 4 - next.count)))
    return VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .bottom) {
        header(s, size: 30)
        Spacer(minLength: 8)
        VStack(alignment: .trailing, spacing: 0) {
          Text("Today").font(.caption2).foregroundStyle(ink.muted)
          Text(Money.short(s.spentToday)).font(.subheadline.weight(.semibold)).monospacedDigit()
            .foregroundStyle(ink.text)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      if let p = s.budgetProgress { BudgetBar(progress: p) }
      FocusRow(focus: focus).fixedSize(horizontal: false, vertical: true)
      VStack(alignment: .leading, spacing: 7) {
        if !next.isEmpty {
          Text("Coming up").font(.caption2.weight(.semibold)).foregroundStyle(ink.muted)
          ForEach(next, id: \.self) { item in
            Link(destination: FT.url(String(item.href.drop(while: { $0 == "/" })))) {
              HStack {
                Text(item.title).font(.caption.weight(.medium)).lineLimit(1)
                Spacer(minLength: 4)
                if let amount = item.amount {
                  Text(Money.signed(amount, type: item.kind == "income" ? "credit" : "debit"))
                    .font(.caption.weight(.semibold)).monospacedDigit().fixedSize()
                }
              }
              .foregroundStyle(ink.text)
            }
          }
        }
        Text("Recent").font(.caption2.weight(.semibold)).foregroundStyle(ink.muted)
        if recent.isEmpty {
          Text("Nothing logged yet").font(.caption).foregroundStyle(ink.muted)
        }
        ForEach(recent) { txn in
          Link(destination: FT.url("transaction/\(txn.id)")) { TxnLine(txn: txn) }
        }
      }
      .padding(10)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(ink.card, in: RoundedRectangle(cornerRadius: 14))
      .clipShape(RoundedRectangle(cornerRadius: 14))
      buttons(compact: false).fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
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
