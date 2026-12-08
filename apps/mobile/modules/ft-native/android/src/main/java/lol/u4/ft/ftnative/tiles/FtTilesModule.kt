package lol.u4.ft.ftnative.tiles

import android.app.StatusBarManager
import android.content.ComponentName
import android.graphics.drawable.Icon
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import lol.u4.ft.ftnative.AddExpenseTile
import lol.u4.ft.ftnative.R
import lol.u4.ft.ftnative.ScanReceiptTile

/**
 * Quick Settings tiles. JS: `FtTiles` (src/tiles.ts). Android only. The tile
 * services stay in ../Tiles.kt under their old names: Android keeps a tile
 * the user added by its class name, so moving them would remove it.
 */
class FtTilesModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  override fun definition() = ModuleDefinition {
    Name("FtTiles")

    // Android 13+: the system asks "Add tile?" on the app's behalf.
    // Resolves "added" / "already" / "declined" / "unsupported".
    AsyncFunction("addQuickTile") { which: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) return@AsyncFunction promise.resolve("unsupported")
      val (cls, label, icon) = when (which) {
        "scan" -> Triple(ScanReceiptTile::class.java, R.string.ft_tile_scan, R.drawable.ft_tile_scan)
        else -> Triple(AddExpenseTile::class.java, R.string.ft_tile_add, R.drawable.ft_tile_add)
      }
      val sbm = ctx.getSystemService(StatusBarManager::class.java)
        ?: return@AsyncFunction promise.resolve("unsupported")
      sbm.requestAddTileService(
        ComponentName(ctx, cls),
        ctx.getString(label),
        Icon.createWithResource(ctx, icon),
        ctx.mainExecutor,
      ) { result ->
        promise.resolve(
          when (result) {
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED -> "added"
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED -> "already"
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_NOT_ADDED -> "declined"
            else -> "unsupported"
          })
      }
    }
  }
}
