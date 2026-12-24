package lol.u4.ft.ftnative.sounds

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import lol.u4.ft.ftnative.R
import java.util.Collections

class Sounds(private val context: Context) {
  private val pool: SoundPool =
    SoundPool.Builder()
      .setMaxStreams(2)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      .build()
  private val ids = mutableMapOf<String, Int>()
  private val ready = Collections.synchronizedSet(mutableSetOf<Int>())
  private val waiting = Collections.synchronizedSet(mutableSetOf<Int>())

  init {
    pool.setOnLoadCompleteListener { p, id, status ->
      if (status != 0) return@setOnLoadCompleteListener
      ready.add(id)
      if (waiting.remove(id)) p.play(id, 1f, 1f, 1, 0, 1f)
    }
  }

  @Synchronized
  fun play(name: String) {
    val audio = context.getSystemService(AudioManager::class.java)
    if (audio?.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    val res = when (name) {
      "income" -> R.raw.saved_income
      "expense" -> R.raw.saved_expense
      else -> return
    }
    val id = ids.getOrPut(name) { pool.load(context, res, 1) }
    if (id in ready) pool.play(id, 1f, 1f, 1, 0, 1f) else waiting.add(id)
  }

  fun release() = pool.release()
}
