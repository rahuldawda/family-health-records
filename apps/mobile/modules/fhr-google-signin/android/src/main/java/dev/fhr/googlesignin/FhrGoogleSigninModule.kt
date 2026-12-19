package dev.fhr.googlesignin

import android.os.CancellationSignal
import androidx.credentials.Credential
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

// Google account chooser through AndroidX Credential Manager with a caller-supplied nonce (STORY-085, THREAT_MODEL F6).
// The JS side passes sha256hex(raw nonce); Google puts it into the ID token's `nonce` claim; Supabase Auth compares it with sha256hex of the raw nonce.
// Nothing is logged: neither the nonce nor the token. Rejection codes: "cancelled", "no_account", "failed".
class FhrGoogleSigninModule : Module() {
  private val executor = Executors.newSingleThreadExecutor()

  override fun definition() = ModuleDefinition {
    Name("FhrGoogleSignin")

    AsyncFunction("requestIdToken") { hashedNonce: String, serverClientId: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("failed", "no activity", null)
        return@AsyncFunction
      }
      val option = GetGoogleIdOption.Builder()
        .setFilterByAuthorizedAccounts(false) // invite-only is enforced by the server, so any Google account may be offered
        .setServerClientId(serverClientId)
        .setAutoSelectEnabled(false)
        .setNonce(hashedNonce)
        .build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()

      CredentialManager.create(activity).getCredentialAsync(
        activity,
        request,
        CancellationSignal(),
        executor,
        object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
          override fun onResult(result: GetCredentialResponse) {
            val credential: Credential = result.credential
            if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
              try {
                promise.resolve(GoogleIdTokenCredential.createFrom(credential.data).idToken)
              } catch (e: Exception) {
                promise.reject("failed", "bad credential", null)
              }
            } else {
              promise.reject("failed", "unexpected credential type", null)
            }
          }

          override fun onError(e: GetCredentialException) {
            when (e) {
              is GetCredentialCancellationException -> promise.reject("cancelled", "cancelled", null)
              is NoCredentialException -> promise.reject("no_account", "no account", null)
              else -> promise.reject("failed", e.type, null) // the exception type only, never its message
            }
          }
        },
      )
    }
  }
}
