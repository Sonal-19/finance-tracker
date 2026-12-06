package lol.u4.ft.ftnative

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Quick Settings tiles, Android's Control Center buttons: each opens the app
 * on a deep link the router already knows (`financetracker://add?…`,
 * `scan?source=camera`). On a locked phone the user unlocks first.
 */
abstract class OpenAppTile(private val link: String) : TileService() {
  override fun onStartListening() {
    qsTile?.let {
      it.state = Tile.STATE_INACTIVE
      it.updateTile()
    }
  }

  override fun onClick() {
    if (isLocked) unlockAndRun { open() } else open()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  private fun open() {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
      .setPackage(packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(
        PendingIntent.getActivity(
          this, link.hashCode(), intent,
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}

class AddExpenseTile : OpenAppTile("financetracker://add?type=debit")

class ScanReceiptTile : OpenAppTile("financetracker://scan?source=camera")
