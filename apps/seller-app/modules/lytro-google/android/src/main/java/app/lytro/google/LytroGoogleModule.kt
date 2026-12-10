package app.lytro.google

import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * SELLER-APP-DESIGN §3.6 (O-01d, O-03): "গুগল দিয়ে চালিয়ে যান" in the app. Google refuses its sign-in inside a web view,
 * so the app asks Android's Credential Manager for Google's own account sheet ("Sign in with Google", which also lets
 * the seller add an account), and hands the ID token it gives to the server, which checks it.
 *
 * `serverClientId` is the web OAuth client the server checks the token's audience against; Google matches the app to
 * the owner's Android OAuth client by its package and signing key. `nonce` is the server's one-time value, which Google
 * puts in the token. The answer is always resolved, never rejected: `token`, `cancelled`, or `failed` with Credential
 * Manager's own type (an Android client not registered yet fails here, and the app then hides the row).
 */
class LytroGoogleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LytroGoogle")

    AsyncFunction("signIn") { serverClientId: String, nonce: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(mapOf("outcome" to "failed", "reason" to "no-activity"))
        return@AsyncFunction
      }
      val option = GetSignInWithGoogleOption.Builder(serverClientId).setNonce(nonce).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      CredentialManager.create(activity).getCredentialAsync(
        activity,
        request,
        CancellationSignal(),
        ContextCompat.getMainExecutor(activity),
        object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
          override fun onResult(result: GetCredentialResponse) {
            val credential = result.credential
            if (credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
              promise.resolve(mapOf("outcome" to "failed", "reason" to credential.type))
              return
            }
            try {
              val google = GoogleIdTokenCredential.createFrom(credential.data)
              promise.resolve(mapOf("outcome" to "token", "idToken" to google.idToken))
            } catch (error: GoogleIdTokenParsingException) {
              promise.resolve(mapOf("outcome" to "failed", "reason" to "parse"))
            }
          }

          override fun onError(e: GetCredentialException) {
            if (e is GetCredentialCancellationException) {
              promise.resolve(mapOf("outcome" to "cancelled"))
            } else {
              promise.resolve(mapOf("outcome" to "failed", "reason" to e.type))
            }
          }
        },
      )
    }.runOnQueue(Queues.MAIN)
  }
}
