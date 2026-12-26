package com.viejitos

import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract
import android.net.Uri
import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap

class ContactsModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  private var pickerPromise: Promise? = null
  private val pickerRequestCode = 7412
  private val activityListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != pickerRequestCode) return
      val promise = pickerPromise ?: return
      pickerPromise = null
      if (resultCode != Activity.RESULT_OK || data?.data == null) {
        promise.resolve(null)
        return
      }
      try {
        val uri = data.data!!
        context.contentResolver.query(uri, arrayOf(Phone.CONTACT_ID, Phone.DISPLAY_NAME, Phone.PHOTO_THUMBNAIL_URI, Phone.NUMBER), null, null, null)?.use { cursor ->
          if (!cursor.moveToFirst()) {
            promise.resolve(null)
            return
          }
          val item = Arguments.createMap()
          item.putString("id", cursor.getString(cursor.getColumnIndexOrThrow(Phone.CONTACT_ID)))
          item.putString("name", cursor.getString(cursor.getColumnIndexOrThrow(Phone.DISPLAY_NAME)) ?: "Contacto")
          val photoIndex = cursor.getColumnIndex(Phone.PHOTO_THUMBNAIL_URI)
          if (photoIndex >= 0 && !cursor.isNull(photoIndex)) item.putString("photoUri", cursor.getString(photoIndex))
          val number = cursor.getString(cursor.getColumnIndexOrThrow(Phone.NUMBER))
          val numbers = Arguments.createArray()
          if (!number.isNullOrBlank()) numbers.pushString(number)
          item.putArray("phoneNumbers", numbers)
          promise.resolve(item)
        } ?: promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("CONTACT_PICK_FAILED", "No se pudo leer el contacto seleccionado.", error)
      }
    }
  }

  init { context.addActivityEventListener(activityListener) }

  override fun invalidate() {
    context.removeActivityEventListener(activityListener)
    pickerPromise?.let { pending ->
      pickerPromise = null
      pending.reject("CONTACT_PICK_CANCELLED", "El selector de contactos se cerró antes de terminar.")
    }
    super.invalidate()
  }

  override fun getName(): String = "ContactsModule"

  @ReactMethod
  fun pickContact(promise: Promise) {
    if (pickerPromise != null) {
      promise.reject("CONTACT_PICK_BUSY", "Ya hay un selector de contactos abierto.")
      return
    }
    val activity = getCurrentActivity()
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No hay una pantalla disponible para abrir la agenda.")
      return
    }
    try {
      pickerPromise = promise
      activity.startActivityForResult(Intent(Intent.ACTION_PICK, Phone.CONTENT_URI), pickerRequestCode)
    } catch (error: Exception) {
      pickerPromise = null
      promise.reject("CONTACT_PICK_FAILED", "No se pudo abrir la agenda del teléfono.", error)
    }
  }

  /** Abre el formulario del sistema para agregar un contacto nuevo.
   *  Resuelve false si no hay una app de agenda que lo atienda. */
  @ReactMethod
  fun addContact(promise: Promise) { openInsertContact(null, promise) }

  /** Igual que addContact, pero con el número ya escrito en el formulario. */
  @ReactMethod
  fun addContactWithNumber(number: String, promise: Promise) { openInsertContact(number, promise) }

  private fun openInsertContact(number: String?, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_INSERT, ContactsContract.Contacts.CONTENT_URI)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (!number.isNullOrBlank()) {
        intent.putExtra(ContactsContract.Intents.Insert.PHONE, number)
        intent.putExtra(
          ContactsContract.Intents.Insert.PHONE_TYPE,
          ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
        )
      }
      if (intent.resolveActivity(context.packageManager) == null) { promise.resolve(false); return }
      context.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) { promise.resolve(false) }
  }

  /** Abre la ficha de un contacto en la agenda del sistema. */
  @ReactMethod
  fun openContact(contactId: String, promise: Promise) {
    try {
      val uri = Uri.withAppendedPath(ContactsContract.Contacts.CONTENT_URI, contactId)
      val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (intent.resolveActivity(context.packageManager) == null) { promise.resolve(false); return }
      context.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) { promise.resolve(false) }
  }

  private class Entry(val id: String, val name: String) {
    val phones = ArrayList<String>()
  }

  /**
   * Agenda ligera: una sola consulta, SIN foto de cada contacto y en un hilo
   * de fondo. Antes la lectura corría en el hilo de módulos y la lista
   * completa (con foto por contacto) se dibujaba de golpe en JS, lo que
   * trababa la app hasta forzar cierre en agendas grandes.
   */
  @ReactMethod
  fun getContacts(promise: Promise) {
    Thread {
      try {
        val entries = LinkedHashMap<String, Entry>()
        context.contentResolver.query(
          Phone.CONTENT_URI,
          arrayOf(Phone.CONTACT_ID, Phone.DISPLAY_NAME, Phone.NUMBER, Phone.IS_PRIMARY),
          null,
          null,
          Phone.DISPLAY_NAME + " COLLATE LOCALIZED ASC"
        )?.use { cursor ->
          val idIndex = cursor.getColumnIndexOrThrow(Phone.CONTACT_ID)
          val nameIndex = cursor.getColumnIndexOrThrow(Phone.DISPLAY_NAME)
          val numberIndex = cursor.getColumnIndexOrThrow(Phone.NUMBER)
          val primaryIndex = cursor.getColumnIndexOrThrow(Phone.IS_PRIMARY)
          while (cursor.moveToNext()) {
            val id = cursor.getString(idIndex) ?: continue
            val entry = entries.getOrPut(id) {
              Entry(id, cursor.getString(nameIndex) ?: "Sin nombre")
            }
            val number = cursor.getString(numberIndex)?.trim()
            if (!number.isNullOrEmpty() && !entry.phones.contains(number)) {
              if (cursor.getInt(primaryIndex) != 0) entry.phones.add(0, number)
              else entry.phones.add(number)
            }
          }
        }
        val result: WritableArray = Arguments.createArray()
        for (entry in entries.values) {
          if (entry.phones.isEmpty()) continue
          val item: WritableMap = Arguments.createMap()
          item.putString("id", entry.id)
          item.putString("name", entry.name)
          val phones: WritableArray = Arguments.createArray()
          for (number in entry.phones) phones.pushString(number)
          item.putArray("phoneNumbers", phones)
          result.pushMap(item)
        }
        promise.resolve(result)
      } catch (error: Exception) {
        promise.reject("CONTACTS_READ_FAILED", "No se pudieron leer los contactos del teléfono.", error)
      }
    }.start()
  }
}
