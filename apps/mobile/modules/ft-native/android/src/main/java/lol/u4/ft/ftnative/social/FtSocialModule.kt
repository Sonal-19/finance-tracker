package lol.u4.ft.ftnative.social

import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FtSocialModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FtSocial")

    AsyncFunction("googleSignIn") Coroutine { clientId: String, nonce: String ->
      val activity = appContext.currentActivity ?: throw SocialException("Open SpentOwl and try again")
      val option = GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      try {
        val credential = CredentialManager.create(activity).getCredential(activity, request).credential
        if (credential !is CustomCredential ||
          credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) throw SocialException("Google sent no sign-in. Try again")
        mapOf("idToken" to GoogleIdTokenCredential.createFrom(credential.data).idToken)
      } catch (e: GetCredentialCancellationException) {
        Log.w("FtSocial", "Google sign-in closed: ${e.message}")
        null
      } catch (e: NoCredentialException) {
        Log.w("FtSocial", "Google sign-in: ${e.message}")
        throw SocialException("Add a Google account to this phone first, then try again")
      } catch (e: GetCredentialException) {
        Log.w("FtSocial", "Google sign-in failed: ${e.type} ${e.message}")
        throw SocialException("Google couldn't sign you in. Try again")
      }
    }
  }
}

private class SocialException(message: String) : CodedException("ERR_SOCIAL", message, null)
