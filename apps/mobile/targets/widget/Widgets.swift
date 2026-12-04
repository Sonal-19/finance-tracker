import AppIntents
import SwiftUI
import WidgetKit

@main
struct FinanceWidgetsBundle: WidgetBundle {
  var body: some Widget {
    SpendingWidget()
    QuickAddWidget()
    RecentWidget()
    SpendingLiveActivity()
    AddExpenseControl()
    AddIncomeControl()
  }
}

// MARK: - Timeline

struct SnapshotEntry: TimelineEntry {
  let date: Date
  let snapshot: Snapshot?
}

/**
 The app writes the snapshot and reloads the timelines whenever its numbers
 change, so this only re-reads it; the midnight entry resets "today".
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
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Asia/Kolkata") ?? .current
    let midnight = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)) ?? now.addingTimeInterval(3600)
    let snapshot = Snapshot.load()
    completion(
      Timeline(
        entries: [SnapshotEntry(date: now, snapshot: snapshot), SnapshotEntry(date: midnight, snapshot: snapshot)],
        policy: .after(midnight)))
  }
}

// MARK: - Pieces

struct SignedOutView: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Image(systemName: "indianrupeesign.circle.fill").font(.title2).foregroundStyle(Color("$accent"))
      Text("SpentOwl").font(.headline)
      Text("Open the app to sign in.").font(.caption).foregroundStyle(.secondary)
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
    .frame(height: 6)
  }
}

struct AddButton: View {
  let title: String
  let symbol: String
  let url: URL
  var body: some View {
    Link(destination: url) {
      Label(title, systemImage: symbol)
        .font(.caption.weight(.semibold))
        .frame(maxWidth: .infinity)
        .padding(.vertical, 7)
        .background(.white.opacity(0.18), in: Capsule())
        .foregroundStyle(.white)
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

// MARK: - Spending (home + lock screen)

struct SpendingWidget: Widget {
  let kind = "SpendingWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SnapshotProvider()) { entry in
      SpendingView(entry: entry)
    }
    .configurationDisplayName("Spending")
    .description("This month's spending, budget and balance.")
    .supportedFamilies([
      .systemSmall, .systemMedium, .systemLarge,
      .accessoryCircular, .accessoryRectangular, .accessoryInline,
    ])
  }
}

struct SpendingView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var renderingMode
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
    VStack(alignment: .leading, spacing: 2) {
      Text("Spent in \(s.month)").font(.caption2).widgetAccentable()
      Text(Money.short(s.spent)).font(.headline).monospacedDigit()
      if let p = s.budgetProgress {
        Gauge(value: p) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity)
      } else {
        Text("Today \(Money.short(s.spentToday))").font(.caption2)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  func header(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("Spent in \(s.month)").font(.caption).foregroundStyle(.white.opacity(0.8))
      Text(Money.short(s.spent))
        .font(.system(size: 30, weight: .bold, design: .rounded)).monospacedDigit()
        .foregroundStyle(.white).minimumScaleFactor(0.5).lineLimit(1)
        .contentTransition(.numericText())
    }
  }

  @ViewBuilder func budgetLine(_ s: Snapshot) -> some View {
    if let p = s.budgetProgress, let budget = s.budget {
      VStack(alignment: .leading, spacing: 4) {
        BudgetBar(progress: p)
        Text(s.spent <= budget ? "\(Money.short(budget - s.spent)) left" : "\(Money.short(s.spent - budget)) over")
          .font(.caption2).foregroundStyle(.white.opacity(0.85))
      }
    } else {
      Text("Today \(Money.short(s.spentToday))").font(.caption).foregroundStyle(.white.opacity(0.85))
    }
  }

  func small(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      header(s)
      Spacer(minLength: 0)
      budgetLine(s)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  func stats(_ s: Snapshot) -> some View {
    VStack(alignment: .trailing, spacing: 8) {
      stat("Income", Money.short(s.income))
      stat("Today", Money.short(s.spentToday))
      if let balance = s.balance { stat("Balance", Money.short(balance)) }
    }
  }

  func stat(_ label: String, _ value: String) -> some View {
    VStack(alignment: .trailing, spacing: 0) {
      Text(label).font(.caption2).foregroundStyle(.white.opacity(0.75))
      Text(value).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(.white)
    }
  }

  func medium(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 8) {
          header(s)
          budgetLine(s)
        }
        Spacer()
        stats(s)
      }
      Spacer(minLength: 0)
      HStack(spacing: 8) {
        AddButton(title: "Expense", symbol: "minus", url: FT.addURL("debit"))
        AddButton(title: "Income", symbol: "plus", url: FT.addURL("credit"))
      }
    }
  }

  func large(_ s: Snapshot) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      medium(s).frame(height: 140)
      VStack(spacing: 8) {
        ForEach(s.recent.prefix(5)) { txn in
          Link(destination: FT.url("transaction/\(txn.id)")) {
            TxnLine(txn: txn)
          }
        }
      }
      .padding(10)
      .background(.background.opacity(0.92), in: RoundedRectangle(cornerRadius: 14))
      Spacer(minLength: 0)
    }
  }
}

// MARK: - Quick add (category buttons)

struct QuickAddWidget: Widget {
  let kind = "QuickAddWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SnapshotProvider()) { entry in
      QuickAddView(entry: entry)
    }
    .configurationDisplayName("Quick Add")
    .description("One tap to log an expense in your top categories.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

struct QuickAddView: View {
  @Environment(\.widgetFamily) var family
  let entry: SnapshotEntry

  var body: some View {
    Group {
      if let s = entry.snapshot {
        let cats = Array(s.categories.filter { $0.type == "debit" }.prefix(family == .systemSmall ? 4 : 6))
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Text("Quick add").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            Spacer()
            Link(destination: FT.addURL("credit")) {
              Image(systemName: "plus.circle.fill").foregroundStyle(Color("Income"))
            }
          }
          LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: family == .systemSmall ? 2 : 3), spacing: 6) {
            ForEach(cats, id: \.id) { c in
              Link(destination: FT.addURL("debit", categoryId: c.id)) {
                VStack(spacing: 2) {
                  Text(String(c.name.prefix(1)).uppercased()).font(.subheadline.bold()).foregroundStyle(.white)
                    .frame(width: 26, height: 26)
                    .background(Color(hex: c.color, fallback: .gray), in: RoundedRectangle(cornerRadius: 8))
                  Text(c.name).font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 5)
                .background(.quaternary.opacity(0.5), in: RoundedRectangle(cornerRadius: 10))
              }
            }
          }
          Spacer(minLength: 0)
        }
      } else {
        SignedOutView()
      }
    }
    .containerBackground(Color("$widgetBackground"), for: .widget)
  }
}

// MARK: - Recent

struct RecentWidget: Widget {
  let kind = "RecentWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SnapshotProvider()) { entry in
      RecentView(entry: entry)
    }
    .configurationDisplayName("Recent")
    .description("Your latest transactions.")
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

struct RecentView: View {
  @Environment(\.widgetFamily) var family
  let entry: SnapshotEntry

  var body: some View {
    Group {
      if let s = entry.snapshot {
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Text("Recent").font(.headline)
            Spacer()
            Link(destination: FT.addURL("debit")) {
              Image(systemName: "plus.circle.fill").font(.title3).foregroundStyle(Color("$accent"))
            }
          }
          if s.recent.isEmpty {
            Text("No transactions yet").font(.caption).foregroundStyle(.secondary)
          }
          ForEach(s.recent.prefix(family == .systemLarge ? 8 : 3)) { txn in
            Link(destination: FT.url("transaction/\(txn.id)")) { TxnLine(txn: txn) }
          }
          Spacer(minLength: 0)
        }
      } else {
        SignedOutView()
      }
    }
    .widgetURL(FT.url("transactions"))
    .containerBackground(Color("$widgetBackground"), for: .widget)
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

// MARK: - Previews

#Preview(as: .systemMedium) {
  SpendingWidget()
} timeline: {
  SnapshotEntry(date: .now, snapshot: .preview)
}
