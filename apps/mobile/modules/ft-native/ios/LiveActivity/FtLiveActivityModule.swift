import ActivityKit
import ExpoModulesCore
import Foundation

/// Today's spending on the Lock Screen and Dynamic Island. JS: `FtLiveActivity`
/// (src/live-activity.ts). iPhone only.
public class FtLiveActivityModule: Module {
  /// Ends at the end of the day it was started (Asia/Kolkata).
  private func endOfToday() -> Date {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Asia/Kolkata") ?? .current
    let start = cal.startOfDay(for: Date())
    return cal.date(byAdding: .day, value: 1, to: start) ?? Date().addingTimeInterval(86_400)
  }

  private var current: Activity<SpendingActivityAttributes>? {
    Activity<SpendingActivityAttributes>.activities.first {
      $0.activityState == .active || $0.activityState == .stale
    }
  }

  public func definition() -> ModuleDefinition {
    Name("FtLiveActivity")

    Function("areActivitiesEnabled") { () -> Bool in
      ActivityAuthorizationInfo().areActivitiesEnabled
    }

    Function("activeActivityId") { () -> String? in
      self.current?.id
    }

    AsyncFunction("startActivity") { (title: String, state: ActivityStateRecord) -> String in
      // One at a time: a second start just updates the running one.
      if let running = self.current {
        await running.update(ActivityContent(state: state.state, staleDate: self.endOfToday()))
        return running.id
      }
      let activity = try Activity.request(
        attributes: SpendingActivityAttributes(title: title),
        content: ActivityContent(state: state.state, staleDate: self.endOfToday()),
        pushType: nil)
      return activity.id
    }

    AsyncFunction("updateActivity") { (state: ActivityStateRecord) -> Bool in
      guard let running = self.current else { return false }
      await running.update(ActivityContent(state: state.state, staleDate: self.endOfToday()))
      return true
    }

    AsyncFunction("endActivity") { () in
      for activity in Activity<SpendingActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
  }
}

/// Must match `SpendingActivityAttributes` in targets/widget/LiveActivity.swift
/// field for field: ActivityKit pairs the app's activity with the widget's UI
/// by the type's name and its Codable shape.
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

struct ActivityStateRecord: Record {
  @Field var spentToday: Int = 0
  @Field var spentMonth: Int = 0
  @Field var budget: Int? = nil
  @Field var count: Int = 0
  @Field var lastTitle: String? = nil
  @Field var lastAmount: Int? = nil
  @Field var lastType: String? = nil

  var state: SpendingActivityAttributes.ContentState {
    .init(
      spentToday: spentToday, spentMonth: spentMonth, budget: budget, count: count,
      lastTitle: lastTitle, lastAmount: lastAmount, lastType: lastType)
  }
}
