import ActivityKit
import SwiftUI
import WidgetKit

/**
 Must match `SpendingActivityAttributes` in modules/ft-native field for
 field: the app starts and updates the activity, this draws it.
 */
struct SpendingActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var spentToday: Int
    var spentMonth: Int
    var budget: Int?
    var count: Int
    var lastTitle: String?
    var lastAmount: Int?
    var lastType: String?
  }

  var title: String
}

extension SpendingActivityAttributes.ContentState {
  var progress: Double? {
    guard let budget, budget > 0 else { return nil }
    return min(Double(spentMonth) / Double(budget), 1)
  }
}

struct SpendingLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: SpendingActivityAttributes.self) { context in
      LockScreenActivityView(title: context.attributes.title, state: context.state, stale: context.isStale)
        .activityBackgroundTint(Color("HeroEnd").opacity(0.92))
        .activitySystemActionForegroundColor(.white)
        .widgetURL(FT.url(""))
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 2) {
            Text("Today").font(.caption2).foregroundStyle(.secondary)
            Text(Money.short(state.spentToday)).font(.title3.weight(.bold)).monospacedDigit()
              .contentTransition(.numericText())
          }
          .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          VStack(alignment: .trailing, spacing: 2) {
            Text("This month").font(.caption2).foregroundStyle(.secondary)
            Text(Money.short(state.spentMonth)).font(.title3.weight(.semibold)).monospacedDigit()
              .contentTransition(.numericText())
          }
          .padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 8) {
            if let p = state.progress {
              ProgressView(value: p).tint(p >= 1 ? .orange : Color("Income"))
            }
            HStack {
              if let title = state.lastTitle, let amount = state.lastAmount {
                Text("Last: \(title)").font(.caption).lineLimit(1)
                Spacer()
                Text(Money.signed(amount, type: state.lastType ?? "debit")).font(.caption.weight(.semibold)).monospacedDigit()
              } else {
                Text("\(state.count) entries today").font(.caption)
                Spacer()
              }
            }
            .foregroundStyle(.secondary)
            HStack(spacing: 8) {
              Link(destination: FT.addURL("debit")) {
                Label("Expense", systemImage: "minus").font(.caption.weight(.semibold))
                  .frame(maxWidth: .infinity).padding(.vertical, 6)
                  .background(Color("Expense").opacity(0.25), in: Capsule())
              }
              Link(destination: FT.addURL("credit")) {
                Label("Income", systemImage: "plus").font(.caption.weight(.semibold))
                  .frame(maxWidth: .infinity).padding(.vertical, 6)
                  .background(Color("Income").opacity(0.25), in: Capsule())
              }
              // Signed in: the receipt scanner, straight on the camera.
              if FT.token != nil {
                Link(destination: FT.scanURL) {
                  Label("Scan", systemImage: "camera.viewfinder").font(.caption.weight(.semibold))
                    .frame(maxWidth: .infinity).padding(.vertical, 6)
                    .background(Color.white.opacity(0.18), in: Capsule())
                }
              }
            }
          }
        }
      } compactLeading: {
        OwlMark(height: 22)
      } compactTrailing: {
        Text(Money.short(state.spentToday)).font(.caption.weight(.semibold)).monospacedDigit()
          .contentTransition(.numericText())
      } minimal: {
        OwlMark(height: 22)
      }
      .widgetURL(FT.url(""))
      .keylineTint(Color("Income"))
    }
  }
}

/// The app's owl (`Owl.imageset`, made by `bun brand/build.ts`; the Midnight owl, drawn for
/// a black background) in place of a generic symbol.
struct OwlMark: View {
  let height: CGFloat

  var body: some View {
    Image("Owl")
      .resizable()
      .interpolation(.high)
      .scaledToFit()
      .frame(height: height)
      .accessibilityLabel("SpentOwl")
  }
}

struct LockScreenActivityView: View {
  let title: String
  let state: SpendingActivityAttributes.ContentState
  let stale: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        Label {
          Text(title)
        } icon: {
          OwlMark(height: 20)
        }
        .font(.subheadline.weight(.semibold)).foregroundStyle(.white.opacity(0.9))
        Spacer()
        Text("\(state.count) today").font(.caption).foregroundStyle(.white.opacity(0.75))
      }
      HStack(alignment: .lastTextBaseline) {
        VStack(alignment: .leading, spacing: 0) {
          Text("Spent today").font(.caption2).foregroundStyle(.white.opacity(0.75))
          Text(Money.short(state.spentToday))
            .font(.system(size: 34, weight: .bold, design: .rounded)).monospacedDigit()
            .foregroundStyle(.white).contentTransition(.numericText())
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text("This month").font(.caption2).foregroundStyle(.white.opacity(0.75))
          Text(Money.short(state.spentMonth)).font(.headline).monospacedDigit().foregroundStyle(.white)
        }
      }
      if let p = state.progress, let budget = state.budget {
        VStack(alignment: .leading, spacing: 4) {
          BudgetBar(progress: p)
          Text(state.spentMonth <= budget ? "\(Money.short(budget - state.spentMonth)) left of \(Money.short(budget))" : "\(Money.short(state.spentMonth - budget)) over budget")
            .font(.caption2).foregroundStyle(.white.opacity(0.8))
        }
      }
      HStack(spacing: 8) {
        if let lastTitle = state.lastTitle, let amount = state.lastAmount {
          Text("\(lastTitle) · \(Money.signed(amount, type: state.lastType ?? "debit"))")
            .font(.caption).lineLimit(1).foregroundStyle(.white.opacity(0.85))
        }
        Spacer()
        Link(destination: FT.addURL("debit")) {
          Image(systemName: "plus").font(.subheadline.weight(.bold)).foregroundStyle(.white)
            .frame(width: 30, height: 30).background(.white.opacity(0.2), in: Circle())
        }
      }
    }
    .padding(16)
    .opacity(stale ? 0.6 : 1)
  }
}
