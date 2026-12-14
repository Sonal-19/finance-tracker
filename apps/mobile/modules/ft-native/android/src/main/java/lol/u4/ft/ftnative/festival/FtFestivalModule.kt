package lol.u4.ft.ftnative.festival

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The festival shows over the app (FestivalKit.kt). JS: `FtFestival`
 * (src/festival.ts). */
class FtFestivalModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtFestival")

    // theme: new_year | diwali | holi | eid; force = play under "Remove
    // animations" too.
    Function("play") { theme: String, year: Int, force: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread { FestivalKit.play(activity, theme, year, force) }
    }

    Function("stop") {
      appContext.currentActivity?.runOnUiThread { FestivalKit.stop() }
    }
  }
}
