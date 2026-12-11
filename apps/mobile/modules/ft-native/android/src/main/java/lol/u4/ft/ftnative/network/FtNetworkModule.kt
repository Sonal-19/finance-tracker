package lol.u4.ft.ftnative.network

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Whether the phone has a usable connection, and a "change" event when that flips. JS: `FtNetwork` (src/network.ts). */
class FtNetworkModule : Module() {
  private var callback: ConnectivityManager.NetworkCallback? = null

  private val connectivity: ConnectivityManager?
    get() = appContext.reactContext?.getSystemService(ConnectivityManager::class.java)

  private fun NetworkCapabilities.usable() =
    hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
      hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

  private fun isOnline(): Boolean {
    val cm = connectivity ?: return true
    return cm.getNetworkCapabilities(cm.activeNetwork)?.usable() ?: false
  }

  private fun emit(online: Boolean) = sendEvent("change", mapOf("online" to online))

  override fun definition() = ModuleDefinition {
    Name("FtNetwork")
    Events("change")

    Function("isOnline") { isOnline() }

    OnStartObserving {
      val cm = connectivity ?: return@OnStartObserving
      val cb = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) = emit(caps.usable())
        override fun onLost(network: Network) = emit(false)
      }
      cm.registerDefaultNetworkCallback(cb)
      callback = cb
    }

    OnStopObserving {
      callback?.let { connectivity?.unregisterNetworkCallback(it) }
      callback = null
    }
  }
}
