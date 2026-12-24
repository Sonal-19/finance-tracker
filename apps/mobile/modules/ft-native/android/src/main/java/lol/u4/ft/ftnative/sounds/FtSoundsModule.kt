package lol.u4.ft.ftnative.sounds

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FtSoundsModule : Module() {
  private var sounds: Sounds? = null

  override fun definition() = ModuleDefinition {
    Name("FtSounds")

    Function("playSound") { name: String ->
      val ctx = appContext.reactContext?.applicationContext ?: return@Function
      val s = sounds ?: Sounds(ctx).also { sounds = it }
      s.play(name)
    }

    OnDestroy {
      sounds?.release()
      sounds = null
    }
  }
}
