package lol.u4.ft.ftnative.kv

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.Executors

/**
 * The app's key-value store (outbox, drafts, local mode, query cache, …).
 * JS: `FtKv` (src/kv.ts), wrapped by `lib/kv.ts`.
 */
class FtKvModule : Module() {
  private val store by lazy { KvStore(appContext.reactContext!!.applicationContext) }

  override fun definition() = ModuleDefinition {
    Name("FtKv")

    Function("get") { key: String -> store.get(key) }
    AsyncFunction("getAsync") { key: String -> store.get(key) }
    Function("set") { key: String, value: String -> store.set(key, value) }
    Function("remove") { key: String -> store.remove(key) }
  }
}

/**
 * One file per key in filesDir/ft-kv. Writes run in call order on one thread
 * (so a large write never blocks JS); reads wait for the writes queued
 * before them.
 */
private class KvStore(context: Context) {
  private val queue = Executors.newSingleThreadExecutor()
  private val dir = File(context.filesDir, "ft-kv")

  init {
    queue.submit {
      dir.mkdirs()
      migrateFromExpoSQLite(File(context.filesDir, "SQLite/ExpoSQLiteStorage"))
    }
  }

  fun get(key: String): String? =
    queue.submit<String?> { file(key).takeIf { it.exists() }?.readText() }.get()

  fun set(key: String, value: String) {
    queue.execute { write(key, value) }
  }

  fun remove(key: String) {
    queue.execute { file(key).delete() }
  }

  private fun write(key: String, value: String) {
    val tmp = File(dir, file(key).name + ".tmp")
    tmp.writeText(value)
    if (!tmp.renameTo(file(key))) tmp.delete()
  }

  /** Hex of the key, so any key is a safe file name. */
  private fun file(key: String) =
    File(dir, key.toByteArray().joinToString("") { "%02x".format(it) })

  /**
   * Builds up to 1.1.1 kept these keys in expo-sqlite's kv-store
   * (filesDir/SQLite/ExpoSQLiteStorage, table `storage`). Copied once, then
   * the old database is deleted. Remove once no installed build predates FtKv.
   */
  private fun migrateFromExpoSQLite(old: File) {
    if (!old.exists()) return
    try {
      SQLiteDatabase.openDatabase(old.path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
        db.rawQuery("SELECT key, value FROM storage", null).use { c ->
          while (c.moveToNext()) {
            if (!c.isNull(0) && !c.isNull(1)) write(c.getString(0), c.getString(1))
          }
        }
      }
    } catch (_: Exception) {
      // Keep the old file if it couldn't be read: the next launch retries.
      return
    }
    for (suffix in listOf("", "-wal", "-shm", "-journal")) File(old.path + suffix).delete()
  }
}
