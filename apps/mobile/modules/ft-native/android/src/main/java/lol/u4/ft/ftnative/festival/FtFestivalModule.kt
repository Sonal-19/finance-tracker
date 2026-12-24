package lol.u4.ft.ftnative.festival

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FtFestivalModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtFestival")

    Function("play") { theme: String, year: Int, force: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread { FestivalKit.play(activity, theme, year, force) }
    }

    Function("stop") {
      appContext.currentActivity?.runOnUiThread { FestivalKit.stop() }
    }
  }
}
