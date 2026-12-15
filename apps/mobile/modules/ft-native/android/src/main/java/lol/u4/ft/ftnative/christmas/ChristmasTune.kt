package lol.u4.ft.ftnative.christmas

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import lol.u4.ft.ftnative.R

/**
 * The Christmas scene's tune (`res/raw/festive_christmas.m4a`, the same
 * track as the iPhone's and the website's), timed to the scene (9 s): music
 * and effects only, no voice. Quiet when the phone is on silent or vibrate,
 * like the "saved" chimes. ChristmasSceneKit starts it only when the scene
 * really plays (not with Remove animations on) and stops it with the scene.
 * Main thread only. Twin of ChristmasTune.swift.
 */
internal object ChristmasTune {
  /** Full: the track is mastered with its own headroom (about −10 LUFS,
   * peaks under −1 dBTP), and the media volume does the rest. */
  private const val VOLUME = 1f
  private val main = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null

  fun play(ctx: Context) {
    stop()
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
        app.resources.openRawResourceFd(R.raw.festive_christmas).use { fd ->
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
