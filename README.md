# FerOs abues — launcher accesible Android

Repositorio: https://github.com/stroks15/Viejitos

Launcher vertical (HOME) para adultos mayores: letra grande, alto contraste y botones amplios. React Native 0.81.5 + módulos nativos Android (Kotlin).

## Pantallas

1. **Inicio:** hora completa en una sola línea con los accesos **ALARMAS** a la izquierda y **LINTERNA** a la derecha (enciende/apaga la linterna real, en amarillo cuando está encendida), fecha completa en una sola línea y, debajo, la **tira de Notificaciones** (larga y delgada, con campana y conteo): al tocarla se despliegan los avisos recientes reales —WhatsApp, SMS, llamadas perdidas, próxima medicina y próxima alarma— cada uno con su explicación en palabras claras de qué es y qué pasa si se toca o si se ignora. Los botones son **tarjetas blancas con los iconos que la gente ya conoce** (auricular, persona, burbuja de WhatsApp, radio con antena, cámara, foto con montañas, sobre, pastilla, carrito, calculadora, play, linterna, campana de alarmas), dibujados con formas en `src/components/FerIcon.tsx` sin dependencias nuevas; el color va solo en el icono y el nombre va en mayúsculas debajo. Ya no hay botón SOS: su lugar lo ocupan **CÁMARA** y **GALERÍA (Fotos)** como botones normales. Indicadores pequeños y sutiles de desplazamiento: «Desliza a la izquierda · Emergencia» con puntitos 1 de 2 (el paginado horizontal nativo lleva a Contactos y anuncia el menú en voz alta; ahí «Desliza a la derecha · Inicio», 2 de 2, regresa). Al tocar un elemento, FerOs lo resalta, dice su nombre en voz alta y lo abre tras una pausa breve para alcanzarlo a escuchar (sin voz abre de inmediato); solo lo destructivo (quitar, borrar, restablecer) pide un segundo toque de confirmación y «Más abajo ↓», que se atenúa al bajar dentro de Inicio, donde aparecen más aplicaciones (MENSAJES, MEDICINAS, ALARMAS, AYUDA…).
2. **Contactos:** selector **TODOS | EMERGENCIA**. En TODOS se muestra la agenda completa desde caché persistente sin fotos (buscador por nombre o número, inicial, contador, lista virtualizada; la lectura nativa corre en hilo de fondo y solo se repite si la caché venció a las 24 h, al tocar Actualizar o tras agregar un contacto, así abrir FerOs o prender el celular ya no recarga ni traba la agenda), ficha con LLAMAR / WHATSAPP / SMS / AGREGAR A EMERGENCIA / VER EN AGENDA DEL SISTEMA y botón ＋ AGREGAR CONTACTO NUEVO que abre el formulario del sistema). En EMERGENCIA quedan los 20 espacios persistentes, cuatro por página en cinco páginas verticales; selector nativo de Android, nombre/foto cuando está disponible y acción configurable para llamada telefónica, WhatsApp, SMS o mensaje WhatsApp. La agenda de respaldo permite elegir un contacto si el selector del fabricante no funciona. Ya no hay botón SOS; los contactos de emergencia siguen en esta pestaña y se llega a ellos deslizando a la izquierda desde Inicio o con CONTACTOS → EMERGENCIA.
   **Contactos de emergencia (pestaña EMERGENCIA, `src/screens/EmergencyContacts.tsx`):** pantalla dedicada en la identidad de la propuesta nueva (crema, verde azulado, coral, verde llamada, ámbar de selección) con contador «X de 20» y cuadrícula de hasta 20 personas con foto grande o inicial, nombre grande y distintivo de la acción elegida (**Llamar**, **Llamada WhatsApp**, **Chat WhatsApp** o **Mensaje**). Tocar la foto dice en voz «nombre, acción» y luego ejecuta: llamada directa con permiso `CALL_PHONE` o abriendo el teléfono del sistema con el número; chat y llamada de WhatsApp por enlace oficial con número internacional normalizado (WhatsApp no permite iniciar la llamada por enlace: se abre el chat y se avisa que toque el icono de teléfono; si WhatsApp no está instalado se dice claro y se ofrece llamar o mensaje); Mensajes abre la app de SMS con el número puesto. Agregar elige de la agenda guardada (sin recargar ni trabar) o del selector del sistema y enseguida qué hará la foto, con las 4 opciones explicadas y aviso si la persona ya está en emergencia. Modo **Editar/Listo** aparte para cambiar la acción, cambiar la persona, ver la ficha o quitar con confirmación de segundo toque sin borrar el contacto del teléfono; al completar 20 se avisa cómo quitar uno para agregar otro. Mismo formato guardado `emergencySlots`, respaldo intacto. Permisos: solo contactos para elegir de la agenda y teléfono para llamar directo, pedidos en lenguaje sencillo cuando se ocupan; WhatsApp y mensajes no piden permisos extra.

   **Teléfono (botón LLAMAR en Inicio):** teléfono puro a pantalla completa: número grande arriba, teclado numérico grande (cada dígito se dice en voz alta, 0 mantenido = +), botón verde grande LLAMAR, botón GUARDAR CONTACTO que abre el formulario del sistema con el número ya escrito, y BORRAR (mantener = borrar todo). Muestra el nombre del contacto que coincide con el número. Arriba, sin estorbar, pestañas RECIENTES y CONTACTOS. Recientes muestra el historial completo (entrantes, salientes, perdidas y rechazadas) con fecha, hora y duración, filtros TODAS / PERDIDAS / ENTRANTES / SALIENTES, botón ACTUALIZAR, tocar para devolver la llamada y botón ⌨ AL TECLADO para llevar el número al marcador. Abajo está el escape ABRIR TELÉFONO DEL SISTEMA, que abre la app de teléfono del sistema y nunca la propia FerOs.

   Antes, LLAMAR no abría ningún teclado: el botón lanzaba `ACTION_DIAL` sin datos y, como FerOs es la app de teléfono predeterminada (`ROLE_DIALER`), Android resolvía ese intent a la propia FerOs y solo se reabría el launcher. Ahora el marcador vive dentro de FerOs y el nativo `openCategory("DIALER")` / `openSystemDialer()` excluye el propio paquete al resolver el intent; si no hay otra app de teléfono, devuelve `false` y se usa el marcador interno.

## Correcciones de la auditoría 2026-12-09

1. **Barra de estado real:** `LauncherModule.getDeviceStatus()` lee la batería con `BatteryManager` y la conexión (Wi-Fi / red móvil) con `ConnectivityManager`; si un dato no se puede leer, se devuelve el resto en vez de fallar.
2. **Llamadas sin permiso:** `callNumber()` ya no usa un `ACTION_DIAL` genérico (se resolvería a la propia FerOs). Sin `CALL_PHONE`, abre el marcador del sistema **con el número** (`openSystemDialerWithNumber()`); si no hay otro marcador, avisa en español y ofrece abrir los ajustes para conceder el permiso. Al intentar llamar, FerOs vuelve a pedir el permiso si se denegó antes. Además, `MainActivity` procesa un `ACTION_DIAL` entrante: abre el marcador interno con el número ya puesto (evento `LauncherDial` / `takePendingDialNumber()`).
3. **Ajuste LLAMAR:** se quitó LLAMAR de las aplicaciones asignables en Ajustes, porque el botón siempre abre el marcador interno y elegir otra app no tenía efecto.
4. **Contactos en el marcador:** al abrir LLAMAR se carga la agenda si está vacía, así la pestaña CONTACTOS ya no sale vacía.
5. **Volumen real:** `refreshNative()` consulta `getMusicVolume()` y actualiza el indicador de volumen multimedia en Ajustes.
6. **Marcar + y *#:** pulsación larga en la tecla 0 agrega `+`; al marcar ya no se eliminan `*` ni `#` (se permiten códigos USSD), solo se quitan espacios, guiones y paréntesis.
7. **Respaldo seguro:** importar un JSON valida cada clave con los mismos controles que la carga (tipos, entradas de texto, espacios de emergencia con contacto y acción válidos); las entradas malas se descartan y, si lo esencial está corrupto, se rechaza el archivo sin cambiar nada. Ajustes → **RESTABLECER AJUSTES** borra los ajustes guardados y restaura los valores de fábrica, con confirmación (la agenda de contactos no se borra).
## Rediseño visual (propuesta aprobada)

- **Iconos conocidos en tarjetas blancas** (`src/components/FerIcon.tsx`, formas en código, sin librerías nuevas): las apps ya no se distinguen por bloques de color; el color va solo en el icono y el nombre va en mayúsculas. El selector de icono en Ajustes usa los mismos iconos con nombre en español y ya no hay selector de color de tarjeta.
- **Sin SOS:** el botón SOS se eliminó de toda la interfaz; CÁMARA y GALERÍA ocupan su lugar como botones normales. Los contactos de emergencia y su pantalla siguen existiendo. En Ajustes, **Brillo alto** (`LauncherModule.setHighBrightness`) sube al máximo el brillo de la ventana de FerOs sin pedir permiso de ajustes del sistema.
- **Accesos junto a la hora:** ALARMAS a la izquierda y LINTERNA a la derecha de la hora (una sola línea; la fecha también va completa en una sola línea debajo). La linterna usa la función nativa existente y se ve amarilla cuando está encendida; su icono está reconstruido (cabezal ancho, lente clara, botón alargado en el mango).
- **App propia de Alarmas** (`src/screens/Alarms.tsx` + `AlarmReceiver`/`AlarmActivity`/`AlarmBootReceiver`): próxima alarma en letras enormes, lista con nombres claros e interruptores grandes, y «＋ Nueva alarma» en dos pasos (hora y para qué es, con días de repetición). Programa alarmas reales con `AlarmManager` exacto (mismos permisos que medicinas: notificaciones, pantalla completa y alarmas exactas, pedidos con explicación), pantalla completa al sonar con POSPONER 10 MINUTOS y APAGAR, sonido de alarma y voz. Se guardan en AsyncStorage (`feros.alarms.v1`) y en SharedPreferences nativo para reprogramarlas al reiniciar el teléfono.
- **Indicadores sutiles de desplazamiento:** líneas breves en gris claro con puntitos «1 de 2 / 2 de 2» para el desplazamiento horizontal Inicio ⇄ Contactos de emergencia (paginado horizontal nativo: deslizar a la izquierda avanza de menú y a la derecha regresa, anunciando el menú en voz alta) y «Más abajo ↓» que se atenúa al bajar en Inicio.
- **Un toque que dice y abre:** al tocar un elemento, FerOs lo resalta, dice su nombre en voz alta y lo abre tras una pausa breve; tocar otro cancela la apertura pendiente. Solo lo destructivo o irreversible (quitar de Inicio, borrar alarma/medicina/producto, restablecer ajustes, borrar historial) pide segundo toque de confirmación. La antigua opción «Activación con un toque» se retiró de Ajustes; los ajustes guardados viejos se siguen leyendo sin romperse.
- **Auditoría 2026-12-20:** el respaldo JSON ahora exporta e importa también nombres cotidianos, colores, parentescos, protector de timbre, altavoz automático e iconos; un ajuste guardado dañado ya no tumba la carga de los demás; la alarma de una sola vez guarda su fecha y no se muestra como diaria tras sonar; posponer una medicina usa un `PendingIntent` distinto para no sobrescribir la siguiente repetición, y un recordatorio de una sola vez futuro se reprograma tras reiniciar el teléfono.
- **Editar Inicio desde la pantalla principal:** botón «✏️ EDITAR INICIO» junto al botón destacado «APLICACIONES» (icono de cuadrícula, abre todas las aplicaciones y funciones con buscador). En modo edición cada elemento muestra «✕ QUITAR» grande y hay «＋ AGREGAR APLICACIÓN» con selector de funciones de FerOs ocultas y aplicaciones instaladas; «✓ LISTO» sale del modo. Quitar/agregar se anuncia en voz alta y persiste en `visibleApps`/`extraHomeApps` (ya guardados y respaldados); lo quitado ya no se fuerza de vuelta al cargar ni al importar.
- **Diseño por menú:** los 6 menús (Inicio, Contactos, Notificaciones, Videos, Configuración y WhatsApp) tienen encabezado propio con color suave, icono conocido grande en círculo blanco, título grande y una línea de para qué sirve, con fondo pastel a juego; en alto contraste se respeta fondo oscuro y texto claro.
- **Tira de Notificaciones:** debajo de la fecha, larga y delgada, con campana, nombre y conteo. Al tocarla se despliegan los avisos reales guardados por la app (WhatsApp/SMS, llamadas perdidas, próxima medicina y próxima alarma), cada uno con explicación de qué es y qué pasa si se toca o se ignora; tocar un aviso hace su acción y tocar la tira de nuevo cierra la lista.
- **AYUDA:** botón nuevo con explicaciones en palabras claras de cada función.
- **Compras con autopredicción y monto deslizable:** al escribir el producto, FerOs sugiere nombres de un catálogo amplio de productos mexicanos en términos generales, sin marcas (`src/data/productosMexicanos.ts`, 991 términos en 13 categorías), primero los que la persona ya agregó antes y sin distinguir acentos; tocar una sugerencia completa el nombre. El precio y el presupuesto se ponen sin teclear, con dos barras deslizables grandes hechas con gestos de React Native (pesos de 0 a 2000 y centavos de 0 a 99, de uno en uno, con botones −/+ de apoyo y anuncio en voz del monto).
- **Contrato visual e iconos:** paleta consistente documentada en `src/theme.ts` (dominante fondo claro y tarjetas blancas 60–70 %, secundarios verde/azul de la casa, acento ámbar <10 % solo para selección y linterna encendida, texto oscuro sobre claro) e iconos `FerIcon` redibujados con trazo y estilo consistentes y reconocibles para adultos mayores, aplicados a Inicio, controles rápidos y encabezados de cada menú sin exagerar tamaños.

3. **WhatsApp:** abrir WhatsApp y ver en vivo las notificaciones de `com.whatsapp` / `com.whatsapp.w4b` (requiere activar el acceso a notificaciones).
4. **Videos:** tres espacios **＋** para canales de YouTube (tres videos recientes por canal) mediante la función `youtube-feed` de Supabase.
5. **Configuración:** conexión de YouTube, enlaces rápidos, servicio de consulta, aplicaciones visibles, **aplicación asignada a cada botón**, tamaño de letra, voz, **brillo alto** y alto contraste.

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

## Emergencia, páginas completas y Asistente

- Contactos de emergencia: hasta 20 personas con el nombre en grande; tocar cualquier parte de la tarjeta (foto o nombre) dice en voz «Nombre, acción» y ejecuta lo elegido (llamar directo, llamada por WhatsApp abriendo su chat, chat de WhatsApp o app de mensajes). La acción no se muestra en la tarjeta en uso normal; solo se ve al agregar o en Editar.
- Listas por pantallas completas: Inicio, contactos, emergencia, notificaciones, WhatsApp, recientes, alarmas, medicinas, compras, galería y mensajes muestran solo los elementos que caben legibles en pantalla, con indicador «Desliza hacia abajo para ver más», «Página X de Y» y botones Ver más/Volver. Deslizar hacia abajo muestra los siguientes sin repetir los anteriores.
- Asistente: botón en Inicio que se presiona una sola vez; saluda de buen modo con sugerencias («Hola, soy tu Asistente. ¿Qué deseas?») y al terminar de hablar escucha de manera automática, y vuelve a escuchar tras cada respuesta hasta que la persona dice «ya terminé» o toca Terminar. Escucha con el reconocimiento de voz de Android en español pidiendo primero reconocimiento sin conexión (permiso de micrófono explicado; llamar, alarmas y abrir apps funcionan sin internet en teléfonos con el paquete de voz en español; si el motor exige internet y no hay, lo dice claro y deja botones grandes y campo de texto). Entiende comandos para todas las funciones; llamar NO pide confirmación (dice «Llamando a…» y llama), crear alarma/medicina o comprar sí pide SÍ/NO. Responde paso a paso cómo usar la app y preguntas de vida diaria (cita ISSSTE, recarga, saldo, fraude por teléfono, ubicación) y de malestar (mareo, presión baja/alta, dolor, caída, fiebre) con recomendación inmediata segura, señales de alarma y oferta de 911 solo con botón mantenido 2 segundos con progreso visible: un «sí» hablado nunca llama al 911; también ofrece llamar a un familiar de emergencia o «No, estoy bien».
