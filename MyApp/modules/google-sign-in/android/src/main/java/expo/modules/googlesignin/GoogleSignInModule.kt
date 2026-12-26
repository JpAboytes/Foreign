package expo.modules.googlesignin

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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleSignIn")

    AsyncFunction("signInAsync") Coroutine { webClientId: String, hashedNonce: String ->
      signIn(webClientId, hashedNonce)
    }
  }

  private suspend fun signIn(webClientId: String, hashedNonce: String): String {
    val activity = appContext.throwingActivity
    val option = GetSignInWithGoogleOption.Builder(webClientId)
      .setNonce(hashedNonce)
      .build()
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(option)
      .build()

    val credential = try {
      withContext(Dispatchers.Main) {
        CredentialManager.create(activity).getCredential(activity, request).credential
      }
    } catch (e: GetCredentialException) {
      throw CodedException(codeFor(e), e.message ?: e.type, e)
    }

    if (credential !is CustomCredential ||
      credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
    ) {
      throw CodedException("ERR_GOOGLE_FAILED", "Unexpected credential type: ${credential.type}", null)
    }
    return GoogleIdTokenCredential.createFrom(credential.data).idToken
  }

  private fun codeFor(e: GetCredentialException): String {
    val message = e.message.orEmpty()
    return when {
      // Google reporta así, incluso como "cancelado", un paquete o SHA-1 que no está dado de alta.
      message.contains("[16]") || message.contains("[28444]") -> "ERR_GOOGLE_CONFIG"
      e is GetCredentialCancellationException -> "ERR_GOOGLE_CANCELED"
      e is NoCredentialException -> "ERR_GOOGLE_NO_ACCOUNT"
      else -> "ERR_GOOGLE_FAILED"
    }
  }
}
