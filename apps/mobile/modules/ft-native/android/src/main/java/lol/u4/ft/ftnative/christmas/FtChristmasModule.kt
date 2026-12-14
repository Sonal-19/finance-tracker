package lol.u4.ft.ftnative.christmas

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** 3D Christmas trees and gifts rising over the app (ChristmasSceneKit.kt).
 * JS: `FtChristmas` (src/christmas.ts). */
class FtChristmasModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtChristmas")

    // force = play under "Remove animations" too.
    Function("play") { force: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread { ChristmasSceneKit.play(activity, force) }
    }

    Function("stop") {
      appContext.currentActivity?.runOnUiThread { ChristmasSceneKit.stop() }
    }
  }
}
