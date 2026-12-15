package com.viejitos

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale

/** Pantalla completa cuando suena una alarma de FerOs: botones grandes. */
class AlarmActivity : Activity() {
  private var ringtone: Ringtone? = null
  private var tts: TextToSpeech? = null
  private val id get() = intent.getStringExtra("alarm_id") ?: "alarm"
  private val alarmName get() = intent.getStringExtra("alarm_name") ?: "Alarma"
  private val hour get() = intent.getIntExtra("alarm_hour", 7)
  private val minute get() = intent.getIntExtra("alarm_minute", 0)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
      setPadding(28, 32, 28, 32); setBackgroundColor(Color.rgb(23, 20, 54))
    }
    root.addView(TextView(this).apply {
      text = "⏰  ALARMA"; textSize = 28f; setTextColor(Color.WHITE)
      typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER
    })
    root.addView(TextView(this).apply {
      text = formatTime(hour, minute); textSize = 64f; setTextColor(Color.WHITE)
      typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER; setPadding(0, 24, 0, 8)
    })
    root.addView(TextView(this).apply {
      text = alarmName; textSize = 36f; setTextColor(Color.rgb(216, 208, 255))
      typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER; setPadding(0, 0, 0, 36)
    })
    root.addView(button("POSPONER 10 MINUTOS", Color.rgb(49, 93, 134)) { snooze() })
    root.addView(button("✓  APAGAR", Color.rgb(27, 138, 75)) { dismiss() })
    setContentView(root)
    try {
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      ringtone = RingtoneManager.getRingtone(this, uri)
      ringtone?.audioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      if (Build.VERSION.SDK_INT >= 28) ringtone?.isLooping = true
      ringtone?.play()
    } catch (_: Exception) {}
    tts = TextToSpeech(this) { status ->
      if (status == TextToSpeech.SUCCESS) {
        tts?.language = Locale("es", "MX")
        tts?.speak("Alarma: $alarmName", TextToSpeech.QUEUE_FLUSH, null, "feros-alarm")
      }
    }
  }

  private fun formatTime(h: Int, m: Int): String {
    val h12 = if (h % 12 == 0) 12 else h % 12
    val suffix = if (h < 12) "a. m." else "p. m."
    return "$h12:${m.toString().padStart(2, '0')} $suffix"
  }

  private fun button(label: String, color: Int, action: () -> Unit) = Button(this).apply {
    text = label; textSize = 23f; setTextColor(Color.WHITE); isAllCaps = false
    typeface = Typeface.DEFAULT_BOLD
    background = GradientDrawable().apply { cornerRadius = 48f; setColor(color) }
    layoutParams = LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = 14; bottomMargin = 14 }
    setOnClickListener { action() }
  }

  private fun stopAlarm() { try { ringtone?.stop(); tts?.stop() } catch (_: Exception) {} }

  private fun snooze() {
    stopAlarm()
    val at = System.currentTimeMillis() + 10 * 60 * 1000L
    AlarmReceiver.scheduleSnooze(this, id, alarmName, at, hour, minute, intent.getStringExtra("days_json") ?: "[]")
    finish()
  }

  private fun dismiss() {
    stopAlarm()
    finish()
  }

  override fun onDestroy() {
    stopAlarm()
    try { tts?.shutdown() } catch (_: Exception) {}
    super.onDestroy()
  }
}
