package lol.u4.ft.ftnative.sounds

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import lol.u4.ft.ftnative.R

object SceneTune {
  private const val VOLUME = 1f
  private val main = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null

  fun play(ctx: Context, scene: String) {
    stop()
    val res = when (scene) {
      "christmas" -> R.raw.festive_christmas
      "new_year" -> R.raw.festive_new_year
      "diwali" -> R.raw.festive_diwali
      "holi" -> R.raw.festive_holi
      "eid" -> R.raw.festive_eid
      else -> return
    }
    val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    if (audio != null && audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    val app = ctx.applicationContext
    player = try {
      MediaPlayer().apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build(),
        )
        app.resources.openRawResourceFd(res).use { fd ->
          setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
        }
        setVolume(VOLUME, VOLUME)
        setOnPreparedListener { if (player === it) it.start() }
        setOnCompletionListener {
          it.release()
          if (player === it) player = null
        }
        prepareAsync()
      }
    } catch (_: Exception) {
      null
    }
  }

  fun stop() {
    val p = player ?: return
    player = null
    val steps = 8
    for (i in 1..steps) {
      main.postDelayed({
        val v = VOLUME * (1 - i / steps.toFloat())
        try {
          if (i < steps) p.setVolume(v, v) else p.release()
        } catch (_: Exception) {}
      }, i * 50L)
    }
  }
}
