package com.viejitos

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar

/**
 * Alarmas propias de FerOs (pantalla ALARMAS). Mismo patrón que las
 * medicinas: AlarmManager exacto, notificación de pantalla completa y
 * reprogramación de la siguiente vez si la alarma se repite.
 * Las alarmas se guardan en SharedPreferences "feros_alarms" para poder
 * reprogramarlas al reiniciar el teléfono (AlarmBootReceiver).
 */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("alarm_id") ?: "alarm"
    val name = intent.getStringExtra("alarm_name") ?: "Alarma"
    val hour = intent.getIntExtra("alarm_hour", 7)
    val minute = intent.getIntExtra("alarm_minute", 0)
    val daysJson = intent.getStringExtra("days_json") ?: "[]"
    val snooze = intent.getBooleanExtra("alarm_snooze", false)
    val channelId = "feros_alarms"
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(channelId, "Alarmas de FerOs", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Alarmas creadas en FerOs"
        lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
      })
    }
    val open = Intent(context, AlarmActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra("alarm_id", id); putExtra("alarm_name", name)
      putExtra("alarm_hour", hour); putExtra("alarm_minute", minute)
      putExtra("days_json", daysJson)
    }
    val pi = PendingIntent.getActivity(context, requestCode(id), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Alarma: $name")
      .setContentText("Toca para abrir la alarma")
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setFullScreenIntent(pi, true)
      .setContentIntent(pi).setAutoCancel(true).build()
    try { NotificationManagerCompat.from(context).notify(requestCode(id), notification) } catch (_: SecurityException) {}
    if (!snooze) {
      val days = parseDays(daysJson)
      if (days.isEmpty()) {
        // Una sola vez: queda apagada para que no se reprograme al reiniciar.
        setEnabled(context, id, false)
      } else {
        val next = nextTrigger(hour, minute, days)
        if (next != null) schedule(context, id, name, next, hour, minute, daysJson)
      }
    }
    try { context.startActivity(open) } catch (_: Exception) {}
  }

  companion object {
    private fun requestCode(id: String, snooze: Boolean = false): Int =
      ((if (snooze) "feros-alarm-snooze-" else "feros-alarm-") + id).hashCode()

    fun parseDays(daysJson: String): List<Int> = try {
      val arr = org.json.JSONArray(daysJson)
      (0 until arr.length()).map { arr.optInt(it, -1) }.filter { it in 0..6 }
    } catch (_: Exception) { emptyList() }

    /** Próxima fecha (millis) para esa hora en los días indicados. */
    fun nextTrigger(hour: Int, minute: Int, days: List<Int>): Long? {
      val now = Calendar.getInstance()
      for (offset in 0..7) {
        val target = Calendar.getInstance()
        target.timeInMillis = now.timeInMillis
        target.add(Calendar.DAY_OF_YEAR, offset)
        target.set(Calendar.HOUR_OF_DAY, hour)
        target.set(Calendar.MINUTE, minute)
        target.set(Calendar.SECOND, 0)
        target.set(Calendar.MILLISECOND, 0)
        if (target.timeInMillis <= now.timeInMillis) continue
        val weekday = target.get(Calendar.DAY_OF_WEEK) - 1
        if (days.isEmpty() || days.contains(weekday)) return target.timeInMillis
      }
      return null
    }

    private fun alarmsJson(context: Context): org.json.JSONObject {
      val prefs = context.getSharedPreferences("feros_alarms", Context.MODE_PRIVATE)
      return try { org.json.JSONObject(prefs.getString("alarms", "{}") ?: "{}") } catch (_: Exception) { org.json.JSONObject() }
    }

    private fun saveAlarms(context: Context, alarms: org.json.JSONObject) {
      context.getSharedPreferences("feros_alarms", Context.MODE_PRIVATE)
        .edit().putString("alarms", alarms.toString()).apply()
    }

    fun setEnabled(context: Context, id: String, enabled: Boolean) {
      val alarms = alarmsJson(context)
      val item = alarms.optJSONObject(id) ?: return
      item.put("enabled", enabled)
      alarms.put(id, item)
      saveAlarms(context, alarms)
    }

    fun schedule(context: Context, id: String, name: String, at: Long, hour: Int, minute: Int, daysJson: String): Boolean {
      val alarm = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      if (Build.VERSION.SDK_INT >= 31 && !alarm.canScheduleExactAlarms()) return false
      val alarms = alarmsJson(context)
      alarms.put(id, org.json.JSONObject()
        .put("name", name).put("at", at).put("hour", hour).put("minute", minute)
        .put("days", daysJson).put("enabled", true))
      saveAlarms(context, alarms)
      val intent = Intent(context, AlarmReceiver::class.java).apply {
        putExtra("alarm_id", id); putExtra("alarm_name", name)
        putExtra("alarm_hour", hour); putExtra("alarm_minute", minute)
        putExtra("days_json", daysJson)
      }
      val pi = PendingIntent.getBroadcast(context, requestCode(id), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      return true
    }

    fun scheduleSnooze(context: Context, id: String, name: String, at: Long, hour: Int, minute: Int, daysJson: String) {
      val alarm = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      if (Build.VERSION.SDK_INT >= 31 && !alarm.canScheduleExactAlarms()) return
      val intent = Intent(context, AlarmReceiver::class.java).apply {
        putExtra("alarm_id", id); putExtra("alarm_name", name)
        putExtra("alarm_hour", hour); putExtra("alarm_minute", minute)
        putExtra("days_json", daysJson); putExtra("alarm_snooze", true)
      }
      val pi = PendingIntent.getBroadcast(context, requestCode(id, snooze = true), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    fun cancel(context: Context, id: String) {
      // Cancela la alarma y también un posible pospuesto en curso.
      for (snooze in listOf(false, true)) {
        val intent = Intent(context, AlarmReceiver::class.java)
        val pi = PendingIntent.getBroadcast(context, requestCode(id, snooze), intent, PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)
        if (pi != null) {
          (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pi)
          pi.cancel()
        }
      }
      // Se conserva el registro apagado: la lista en JS sigue mostrándola.
      setEnabled(context, id, false)
    }

    /** Reprograma las alarmas encendidas (al reiniciar el teléfono). */
    fun rescheduleAll(context: Context) {
      try {
        val alarms = alarmsJson(context)
        val iterator = alarms.keys()
        while (iterator.hasNext()) {
          val id = iterator.next()
          val item = alarms.optJSONObject(id) ?: continue
          if (!item.optBoolean("enabled", false)) continue
          val hour = item.optInt("hour", 7)
          val minute = item.optInt("minute", 0)
          val daysJson = item.optString("days", "[]")
          val days = parseDays(daysJson)
          val storedAt = item.optLong("at", 0L)
          val at = if (days.isEmpty()) {
            if (storedAt > System.currentTimeMillis()) storedAt else null
          } else {
            nextTrigger(hour, minute, days)
          }
          if (at != null) {
            schedule(context, id, item.optString("name", "Alarma"), at, hour, minute, daysJson)
          } else {
            setEnabled(context, id, false)
          }
        }
      } catch (_: Exception) {}
    }
  }
}
