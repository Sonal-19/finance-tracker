package lol.u4.ft.ftnative.appupdate

import android.app.Activity
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google Play in-app updates, the forced "Update required" flow
 * (lib/app-update.ts). JS: `FtAppUpdate` (src/app-update.ts). Android only.
 */
class FtAppUpdateModule : Module() {
  private val ctx get() = requireNotNull(appContext.reactContext) { "No React context" }

  override fun definition() = ModuleDefinition {
    Name("FtAppUpdate")

    // null when Play can't answer: installed from somewhere else (debug,
    // sideloaded APK), offline, or no Play Store on the phone.
    AsyncFunction("appUpdateInfo") { promise: Promise ->
      AppUpdateManagerFactory.create(ctx).appUpdateInfo
        .addOnSuccessListener { info ->
          val availability = info.updateAvailability()
          promise.resolve(
            mapOf(
              "available" to (availability == UpdateAvailability.UPDATE_AVAILABLE ||
                // An immediate update that was started and interrupted.
                availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS),
              "immediateAllowed" to info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE),
              "versionCode" to info.availableVersionCode(),
            ))
        }
        .addOnFailureListener { promise.resolve(null) }
    }

    // Play's full-screen "Update" flow; on success Play restarts the app, so
    // "ok" may never arrive. "cancelled" = backed out, "unavailable" = Play
    // won't run it (then open the store page instead).
    AsyncFunction("startAppUpdate") { promise: Promise ->
      val activity = appContext.currentActivity
        ?: return@AsyncFunction promise.resolve("unavailable")
      val manager = AppUpdateManagerFactory.create(ctx)
      manager.appUpdateInfo
        .addOnSuccessListener { info ->
          if (!info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
            promise.resolve("unavailable")
            return@addOnSuccessListener
          }
          manager.startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE))
            .addOnSuccessListener { code ->
              promise.resolve(
                when (code) {
                  Activity.RESULT_OK -> "ok"
                  Activity.RESULT_CANCELED -> "cancelled"
                  else -> "failed"
                })
            }
            .addOnFailureListener { promise.resolve("failed") }
        }
        .addOnFailureListener { promise.resolve("unavailable") }
    }
  }
}
