package app.lytro.updates

import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * C-92 (the seller app's polish, the owner 2026-12-10): a newer Lytro on Google Play. Play's own flexible in-app update:
 * - `check` says whether one is ready (downloaded already), available (with its version code), or neither -- always
 *   neither for a copy not installed from Play (the download at download.lytro.app);
 * - `download` shows Play's own sheet for it, and downloads it while the seller keeps working; `onReady` fires once
 *   it is in, and the app shows "লিট্রোর নতুন আপডেট রেডি";
 * - `restart` installs it: Android reopens the app in a second (the forced update screen, SA-16, stays as it is).
 * Answers are resolved, never rejected: a phone without Play just never offers an update.
 */
class LytroUpdatesModule : Module() {
  private var manager: AppUpdateManager? = null
  private var watching: InstallStateUpdatedListener? = null

  private fun managerOrNull(): AppUpdateManager? {
    manager?.let { return it }
    val context = appContext.reactContext ?: return null
    return AppUpdateManagerFactory.create(context).also { manager = it }
  }

  override fun definition() = ModuleDefinition {
    Name("LytroUpdates")

    Events("onReady")

    AsyncFunction("check") { promise: Promise ->
      val updates = managerOrNull()
      if (updates == null) {
        promise.resolve(mapOf("state" to "none"))
        return@AsyncFunction
      }
      updates.appUpdateInfo
        .addOnSuccessListener { info ->
          when {
            info.installStatus() == InstallStatus.DOWNLOADED ->
              promise.resolve(mapOf("state" to "ready"))
            info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
              info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) ->
              promise.resolve(
                mapOf("state" to "available", "versionCode" to info.availableVersionCode()),
              )
            else -> promise.resolve(mapOf("state" to "none"))
          }
        }
        .addOnFailureListener { promise.resolve(mapOf("state" to "none")) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("download") { promise: Promise ->
      val updates = managerOrNull()
      val activity = appContext.currentActivity
      if (updates == null || activity == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      updates.appUpdateInfo
        .addOnSuccessListener { info ->
          if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE ||
            !info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
          ) {
            promise.resolve(false)
            return@addOnSuccessListener
          }
          if (watching == null) {
            val listener = InstallStateUpdatedListener { state ->
              if (state.installStatus() == InstallStatus.DOWNLOADED) sendEvent("onReady", mapOf())
            }
            updates.registerListener(listener)
            watching = listener
          }
          updates
            .startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE))
            .addOnSuccessListener { result -> promise.resolve(result == android.app.Activity.RESULT_OK) }
            .addOnFailureListener { promise.resolve(false) }
        }
        .addOnFailureListener { promise.resolve(false) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("restart") { promise: Promise ->
      val updates = managerOrNull()
      if (updates == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      updates.completeUpdate()
        .addOnSuccessListener { promise.resolve(true) }
        .addOnFailureListener { promise.resolve(false) }
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      watching?.let { listener -> manager?.unregisterListener(listener) }
      watching = null
    }
  }
}
