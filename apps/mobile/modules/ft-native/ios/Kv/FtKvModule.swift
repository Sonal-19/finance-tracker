import ExpoModulesCore
import Foundation
import SQLite3

/// The app's key-value store (outbox, drafts, local mode, query cache, …).
/// JS: `FtKv` (src/kv.ts), wrapped by `lib/kv.ts`.
public class FtKvModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtKv")

    Function("get") { (key: String) -> String? in KvStore.shared.get(key) }
    AsyncFunction("getAsync") { (key: String) -> String? in KvStore.shared.get(key) }
    Function("set") { (key: String, value: String) in KvStore.shared.set(key, value) }
    Function("remove") { (key: String) in KvStore.shared.remove(key) }
  }
}

/// One file per key in Application Support/ft-kv. Writes run in call order on
/// a serial queue (so a large write never blocks JS); reads wait for the
/// writes queued before them.
final class KvStore {
  static let shared = KvStore()

  private let queue = DispatchQueue(label: "lol.u4.ft.kv")
  private let dir: URL

  private init() {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    dir = base.appendingPathComponent("ft-kv", isDirectory: true)
    queue.sync {
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      migrateFromExpoSQLite()
    }
  }

  func get(_ key: String) -> String? {
    queue.sync { try? String(contentsOf: file(key), encoding: .utf8) }
  }

  func set(_ key: String, _ value: String) {
    queue.async { self.write(key, value) }
  }

  func remove(_ key: String) {
    queue.async { try? FileManager.default.removeItem(at: self.file(key)) }
  }

  private func write(_ key: String, _ value: String) {
    try? Data(value.utf8).write(to: file(key), options: .atomic)
  }

  /// Hex of the key, so any key is a safe file name.
  private func file(_ key: String) -> URL {
    dir.appendingPathComponent(key.utf8.map { String(format: "%02x", $0) }.joined())
  }

  /// Builds up to 1.1.1 kept these keys in expo-sqlite's kv-store
  /// (Documents/SQLite/ExpoSQLiteStorage, table `storage`). Copied once, then
  /// the old database is deleted. Remove once no installed build predates FtKv.
  private func migrateFromExpoSQLite() {
    let fm = FileManager.default
    let old = fm.urls(for: .documentDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("SQLite/ExpoSQLiteStorage")
    guard fm.fileExists(atPath: old.path) else { return }

    var db: OpaquePointer?
    guard sqlite3_open_v2(old.path, &db, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK else {
      sqlite3_close(db)
      return
    }
    var stmt: OpaquePointer?
    var done = false
    if sqlite3_prepare_v2(db, "SELECT key, value FROM storage", -1, &stmt, nil) == SQLITE_OK {
      var step = sqlite3_step(stmt)
      while step == SQLITE_ROW {
        if let k = sqlite3_column_text(stmt, 0), let v = sqlite3_column_text(stmt, 1) {
          write(String(cString: k), String(cString: v))
        }
        step = sqlite3_step(stmt)
      }
      done = step == SQLITE_DONE
    }
    sqlite3_finalize(stmt)
    sqlite3_close(db)
    // Keep the old file if it couldn't be read to the end: the next launch retries.
    guard done else { return }
    for suffix in ["", "-wal", "-shm", "-journal"] {
      try? fm.removeItem(atPath: old.path + suffix)
    }
  }
}
