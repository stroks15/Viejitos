package com.viejitos

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Puente del «Asistente» de FerOs con el reconocimiento de voz de Android.
 *
 * - startListening(): Promise<string> con lo que la persona dijo (es-MX).
 *   Rechaza con código y mensaje en español si no se pudo escuchar;
 *   la pantalla muestra entonces los botones de respaldo, nunca se traba.
 * - isAvailable(): Promise<boolean>, si el teléfono tiene reconocimiento.
 * - stopListening(): cancela la escucha en curso (Cancelar / salir).
 *
 * SpeechRecognizer solo funciona en el hilo principal: todo se manda ahí.
 * No guarda grabaciones; solo devuelve el texto reconocido.
 */
class VoiceModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  private val mainHandler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var pendingPromise: Promise? = null
  private var triedOffline: Boolean = false

  override fun getName(): String = "VoiceModule"

  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      promise.resolve(SpeechRecognizer.isRecognitionAvailable(context))
    } catch (error: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun startListening(promise: Promise) {
    mainHandler.post {
      if (pendingPromise != null) {
        promise.reject("VOICE_BUSY", "Tu Asistente ya está escuchando.")
        return@post
      }
      pendingPromise = promise
      triedOffline = true
      beginListening(preferOffline = true)
    }
  }

  /**
   * Escucha pidiendo primero reconocimiento sin conexión
   * (EXTRA_PREFER_OFFLINE): llamar, alarmas y abrir apps funcionan sin
   * internet en los teléfonos que traen el paquete de voz en español.
   * Si ese motor exige internet y falla por red, se reintenta una vez
   * sin la preferencia; si tampoco se puede, el error se dice claro y
   * la pantalla ofrece botones y texto, sin prometer lo que el
   * teléfono no soporta.
   */
  private fun beginListening(preferOffline: Boolean) {
    mainHandler.post {
      if (!SpeechRecognizer.isRecognitionAvailable(context)) {
        finish {
          it.reject(
            "VOICE_UNAVAILABLE",
            "Este teléfono no tiene reconocimiento de voz."
          )
        }
        return@post
      }
      try {
        val speech = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = speech
        speech.setRecognitionListener(object : RecognitionListener {
          override fun onReadyForSpeech(params: Bundle?) {}
          override fun onBeginningOfSpeech() {}
          override fun onRmsChanged(rmsdB: Float) {}
          override fun onBufferReceived(buffer: ByteArray?) {}
          override fun onEndOfSpeech() {}
          override fun onPartialResults(partialResults: Bundle?) {}
          override fun onEvent(eventType: Int, params: Bundle?) {}

          override fun onResults(results: Bundle?) {
            val texts = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val best = texts?.firstOrNull { it.isNotBlank() }
            if (best != null) {
              finish { it.resolve(best) }
            } else {
              finish {
                it.reject("VOICE_NO_MATCH", "No se entendió lo que dijiste.")
              }
            }
          }

          override fun onError(error: Int) {
            if (
              preferOffline && triedOffline &&
              (error == SpeechRecognizer.ERROR_NETWORK ||
                error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ||
                error == SpeechRecognizer.ERROR_SERVER)
            ) {
              // El paquete sin conexión no está: un reintento normal.
              triedOffline = false
              cleanupRecognizer()
              beginListening(preferOffline = false)
              return
            }
            val (code, message) = when (error) {
              SpeechRecognizer.ERROR_NO_MATCH ->
                "VOICE_NO_MATCH" to "No se entendió lo que dijiste."
              SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                "VOICE_TIMEOUT" to "No se escuchó nada."
              SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                "VOICE_NO_PERMISSION" to "Falta el permiso del micrófono."
              SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                "VOICE_NETWORK" to "Sin internet no puedo escucharte ahora."
              SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
                "VOICE_BUSY" to "Tu Asistente ya está escuchando."
              SpeechRecognizer.ERROR_AUDIO ->
                "VOICE_AUDIO" to "Hubo un problema con el micrófono."
              SpeechRecognizer.ERROR_SERVER ->
                "VOICE_SERVER" to "El servicio de voz no respondió."
              else ->
                "VOICE_ERROR" to "No se pudo escuchar."
            }
            finish { it.reject(code, message) }
          }
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
          )
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX")
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "es-MX")
          putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false)
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
          // Pausas cortas: la persona mayor habla despacio, no cortarle.
          putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000)
          putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000)
          putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 1000)
          putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, preferOffline)
          putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
        }
        speech.startListening(intent)
      } catch (error: Exception) {
        finish {
          it.reject("VOICE_ERROR", "No se pudo escuchar.", error)
        }
      }
    }
  }

  @ReactMethod
  fun stopListening() {
    mainHandler.post {
      val promise = pendingPromise
      cleanupRecognizer()
      pendingPromise = null
      promise?.reject("VOICE_CANCELLED", "Se canceló la escucha.")
    }
  }

  /** Resuelve/rechaza una sola vez y libera el reconocedor. */
  private fun finish(block: (Promise) -> Unit) {
    val promise = pendingPromise ?: return
    pendingPromise = null
    cleanupRecognizer()
    block(promise)
  }

  private fun cleanupRecognizer() {
    try {
      recognizer?.cancel()
      recognizer?.destroy()
    } catch (error: Exception) {
      // Ya estaba liberado; no hay nada que limpiar.
    }
    recognizer = null
  }

  override fun invalidate() {
    mainHandler.post {
      val promise = pendingPromise
      pendingPromise = null
      cleanupRecognizer()
      promise?.reject("VOICE_CANCELLED", "Se canceló la escucha.")
    }
    super.invalidate()
  }
}
