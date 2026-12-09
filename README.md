# FerOs abues — launcher accesible Android

Repositorio: https://github.com/stroks15/Viejitos

Launcher vertical (HOME) para adultos mayores: letra grande, alto contraste y botones amplios. React Native 0.81.5 + módulos nativos Android (Kotlin).

## Pantallas

1. **Inicio:** reloj y fecha, botón de WhatsApp, últimas notificaciones, accesos grandes a aplicaciones reales (con icono) y enlaces rápidos.
2. **Contactos:** selector **TODOS | EMERGENCIA**. En TODOS se muestra la agenda completa (buscador por nombre o número, foto o inicial, contador, ficha con LLAMAR / WHATSAPP / SMS / AGREGAR A EMERGENCIA / VER EN AGENDA DEL SISTEMA y botón ＋ AGREGAR CONTACTO NUEVO que abre el formulario del sistema). En EMERGENCIA quedan los 20 espacios persistentes, cuatro por página en cinco páginas verticales; selector nativo de Android, nombre/foto cuando está disponible y acción configurable para llamada telefónica, WhatsApp, SMS o mensaje WhatsApp. La agenda de respaldo permite elegir un contacto si el selector del fabricante no funciona. El botón SOS sigue llamando al primer contacto de emergencia.
   **Teléfono (botón LLAMAR en Inicio):** marcador interno a pantalla completa con pestañas TECLADO | RECIENTES | CONTACTOS. El teclado es de un toque por dígito, muestra el nombre del contacto que coincide con el número y el botón verde LLAMAR. Recientes muestra el historial completo (entrantes, salientes, perdidas y rechazadas) con fecha, hora y duración, filtros TODAS / PERDIDAS / ENTRANTES / SALIENTES, botón ACTUALIZAR, tocar para devolver la llamada y botón ⌨ AL TECLADO para llevar el número al marcador. Abajo está el escape ABRIR TELÉFONO DEL SISTEMA, que abre la app de teléfono del sistema y nunca la propia FerOs.

   Antes, LLAMAR no abría ningún teclado: el botón lanzaba `ACTION_DIAL` sin datos y, como FerOs es la app de teléfono predeterminada (`ROLE_DIALER`), Android resolvía ese intent a la propia FerOs y solo se reabría el launcher. Ahora el marcador vive dentro de FerOs y el nativo `openCategory("DIALER")` / `openSystemDialer()` excluye el propio paquete al resolver el intent; si no hay otra app de teléfono, devuelve `false` y se usa el marcador interno.

## Correcciones de la auditoría 2026-12-09

1. **Barra de estado real:** `LauncherModule.getDeviceStatus()` lee la batería con `BatteryManager` y la conexión (Wi-Fi / red móvil) con `ConnectivityManager`; si un dato no se puede leer, se devuelve el resto en vez de fallar.
2. **Llamadas sin permiso:** `callNumber()` ya no usa un `ACTION_DIAL` genérico (se resolvería a la propia FerOs). Sin `CALL_PHONE`, abre el marcador del sistema **con el número** (`openSystemDialerWithNumber()`); si no hay otro marcador, avisa en español y ofrece abrir los ajustes para conceder el permiso. Al intentar llamar, FerOs vuelve a pedir el permiso si se denegó antes. Además, `MainActivity` procesa un `ACTION_DIAL` entrante: abre el marcador interno con el número ya puesto (evento `LauncherDial` / `takePendingDialNumber()`).
3. **Ajuste LLAMAR:** se quitó LLAMAR de las aplicaciones asignables en Ajustes, porque el botón siempre abre el marcador interno y elegir otra app no tenía efecto.
4. **Contactos en el marcador:** al abrir LLAMAR se carga la agenda si está vacía, así la pestaña CONTACTOS ya no sale vacía.
5. **Volumen real:** `refreshNative()` consulta `getMusicVolume()` y actualiza el indicador de volumen multimedia en Ajustes.
6. **Marcar + y *#:** pulsación larga en la tecla 0 agrega `+`; al marcar ya no se eliminan `*` ni `#` (se permiten códigos USSD), solo se quitan espacios, guiones y paréntesis.
7. **Respaldo seguro:** importar un JSON valida cada clave con los mismos controles que la carga (tipos, entradas de texto, espacios de emergencia con contacto y acción válidos); las entradas malas se descartan y, si lo esencial está corrupto, se rechaza el archivo sin cambiar nada. Ajustes → **RESTABLECER AJUSTES** borra los ajustes guardados y restaura los valores de fábrica, con confirmación (la agenda de contactos no se borra).
3. **WhatsApp:** abrir WhatsApp y ver en vivo las notificaciones de `com.whatsapp` / `com.whatsapp.w4b` (requiere activar el acceso a notificaciones).
4. **Videos:** tres espacios **＋** para canales de YouTube (tres videos recientes por canal) mediante la función `youtube-feed` de Supabase.
5. **Configuración:** conexión de YouTube, enlaces rápidos, servicio de consulta, aplicaciones visibles, **aplicación asignada a cada botón**, tamaño de letra, voz y alto contraste.

## Módulos nativos (`android/app/src/main/java/com/viejitos/`)

- `ContactsModule` / `ContactsPackage`: lectura de agenda y selector nativo Android (`ACTION_PICK`) con devolución asíncrona del contacto seleccionado; `addContact()` abre el formulario del sistema (`ACTION_INSERT`) y `openContact(id)` abre la ficha del contacto en la agenda del sistema.
- `LauncherModule` / `LauncherPackage`: apps instaladas (+ iconos Base64), abrir apps y categorías, llamada directa (`ACTION_CALL` con fallback `ACTION_DIAL`), linterna (`CameraManager.setTorchMode`), acceso a notificaciones, márgenes seguros. `getCallLog(limit)` lee el historial completo de `CallLog.Calls` (entrante/saliente/perdida/rechazada/bloqueada, fecha y duración); sin `READ_CALL_LOG` devuelve lista vacía. `openSystemDialer()` abre la app de teléfono del sistema excluyendo a FerOs.
- `WhatsAppNotificationService`: `NotificationListenerService` que guarda las últimas 30 notificaciones y las envía a JS (`WhatsAppNotification`).
- Ambos paquetes están registrados en `MainApplication.kt`.

## Permisos y primer uso en el teléfono

1. Aceptar que FerOs abues sea la app de inicio.
2. Contactos y llamadas: aceptar los permisos cuando Android los pida.
3. WhatsApp: pantalla WHATSAPP → *Activar acceso a notificaciones* → activar FerOs abues.
4. Si el interruptor está bloqueado ("Ajuste restringido", típico en APK instaladas a mano): *Información de la app* → ⋮ → *Permitir ajustes restringidos*, y repetir el paso 3.
5. Ajustes → *Aplicaciones de los botones* para elegir la app de RADIO u otras.

La linterna y la apertura de apps no piden permisos en tiempo de ejecución.

## YouTube y Supabase

- Edge Function `youtube-feed` (proyecto `yxjyqpnvgtkdaaukackt`); `YOUTUBE_API_KEY` vive solo en Supabase.
- La app usa la clave pública `anon`. No colocar `service_role` ni claves de YouTube en el cliente.

## Compilación automática (GitHub Actions)

`.github/workflows/build-apk.yml` genera una APK release independiente (bundle JS embebido) con Node 20.19.4, JDK 17, Gradle 8.14.3 y Android SDK 36, y la publica como artefacto `feros-abues-standalone-apk` (30 días).

### Firma estable (recomendado)

`android/app/build.gradle` firma con una clave propia si existen las variables de entorno `KEYSTORE_FILE`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` y `KEY_PASSWORD`; si no, usa la clave debug del runner. Con la clave debug, cada compilación queda firmada distinto y Android exige desinstalar la versión anterior (se pierden permisos y ajustes).

Para poder **actualizar encima**, genera una clave y guárdala como secretos de Actions (`ANDROID_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`), y añade al workflow un paso que decodifique el keystore a `$RUNNER_TEMP/release.keystore`, exporte `KEYSTORE_FILE` y pase las tres contraseñas/alias como `env` al paso `assembleRelease`:

```bash
keytool -genkeypair -v -keystore feros.keystore -alias feros -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 feros.keystore
```

No subas `feros.keystore` al repositorio. Esta clave no es de publicación para Play Store.

## Límites y pruebas en dispositivo

- La llamada de WhatsApp abre el chat; por restricciones de WhatsApp, el usuario debe tocar el botón de llamada dentro de la aplicación.
- Los accesos directos y las preferencias se guardan localmente con AsyncStorage; los contactos de emergencia no se envían a un servidor.
- El selector de contactos depende de una app de agenda compatible con `ACTION_PICK`; si no responde, puede usarse la lista de respaldo (requiere permiso de contactos).
- La lectura de notificaciones requiere activar manualmente el acceso especial de Android. Android puede ocultar contenido sensible según la configuración de cada app.
- La APK de CI usa firma debug si no se configuran los secretos de firma; para actualizar sobre una instalación previa se necesita conservar la misma clave privada.

Funciones aún no implementadas: radio FM propia y `ROLE_DIALER` como aplicación de teléfono predeterminada.

## Radio sin FM

Si el teléfono no tiene aplicación de radio FM, el botón RADIO no se queda en un aviso vacío: ofrece buscar radio en vivo en internet (se abre fuera de FerOs, en YouTube) o elegir una aplicación instalada en Ajustes → Aplicaciones de los botones.
