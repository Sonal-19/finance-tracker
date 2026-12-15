package lol.u4.ft.ftnative.sounds

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import lol.u4.ft.ftnative.R

/**
 * A festival scene's tune (`res/raw/festive_<scene>.m4a`, the same tracks as
 * the iPhone's and the website's, made by `scripts/festive-sounds.ts`),
 * timed to its scene: music and effects only, no voice. Quiet when the phone
 * is on silent or vibrate, like the "saved" chimes. ChristmasSceneKit and
 * FestivalKit start it only when a scene really plays (not with Remove
 * animations on) and stop it with the scene. Main thread only. Twin of
 * SceneTune.swift.
 */
object SceneTune {
  /** Full: the track is mastered with its own headroom (about −10 LUFS,
   * peaks under −1 dBTP), and the media volume does the rest. */
  private const val VOLUME = 1f
  private val main = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null

  /** `scene`: christmas, new_year, diwali, holi or eid. */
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

  /** Fades the tune out. */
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
