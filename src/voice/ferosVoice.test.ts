/**
 * Pruebas del motor de voz, ejecutables sin framework:
 *   tsc src/voice/ferosVoice.ts src/voice/ferosVoice.test.ts \
 *     --module commonjs --target es2020 --outDir /tmp/feros-voice-test
 *   node /tmp/feros-voice-test/ferosVoice.test.js
 * Sale con código 1 si algo falla.
 */
import {findHelp, parseCommand} from './ferosVoice';

declare const process: {exitCode?: number};

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passed += 1;
  } else {
    failed += 1;
    console.log(`FALLA: ${name} -> ${JSON.stringify(detail)}`);
  }
}

function intent(text: string, expected: Record<string, unknown>) {
  const got = parseCommand(text) as Record<string, unknown>;
  const ok = Object.entries(expected).every(([k, v]) => got[k] === v);
  check(`«${text}»`, ok, got);
}

// Llamadas y WhatsApp
intent('Llama a Ana', {type: 'call', query: 'ana'});
intent('llama a mi hija', {type: 'call', query: 'mi hija'});
intent('Marca el 55 1234 5678', {type: 'call', query: '5512345678'});
intent('quiero llamar a Pedro', {type: 'call', query: 'pedro'});
intent('Manda WhatsApp a María', {type: 'whatsappChat', query: 'maria'});
intent('abre el whatsapp de Juan', {type: 'whatsappChat', query: 'juan'});
intent('abre whatsapp', {type: 'open', feature: 'whatsapp'});

// Abrir funciones
intent('Abre la cámara', {type: 'open', feature: 'camara'});
intent('quiero ver mis fotos', {type: 'open', feature: 'galeria'});
intent('Pon la radio', {type: 'open', feature: 'radio'});
intent('quiero ver videos', {type: 'open', feature: 'youtube'});
intent('abre la calculadora', {type: 'open', feature: 'calculadora'});
intent('abre compras', {type: 'open', feature: 'compras'});
intent('mis medicinas', {type: 'open', feature: 'medicinas'});
intent('mis alarmas', {type: 'open', feature: 'alarmas'});
intent('abre contactos', {type: 'open', feature: 'contactos'});
intent('abre emergencia', {type: 'open', feature: 'emergencia'});
intent('todas las aplicaciones', {type: 'open', feature: 'aplicaciones'});
intent('abre ajustes', {type: 'open', feature: 'ajustes'});
intent('quiero ver mis avisos', {type: 'open', feature: 'notificaciones'});
intent('abre mensajes', {type: 'open', feature: 'mensajes'});
intent('abre los controles', {type: 'open', feature: 'controles'});
intent('ve a inicio', {type: 'open', feature: 'inicio'});

// Linterna, volumen, brillo
intent('Prende la linterna', {type: 'torch', on: true});
intent('apaga la linterna', {type: 'torch', on: false});
intent('Sube el volumen', {type: 'volume', dir: 'up'});
intent('baja el volumen', {type: 'volume', dir: 'down'});
intent('sube el brillo', {type: 'brightness', dir: 'up'});
intent('baja el brillo', {type: 'brightness', dir: 'down'});

// Alarmas y medicinas con hora en palabras
intent('Pon una alarma a las seis y media de la mañana', {
  type: 'createAlarm', hour: 6, minute: 30,
});
intent('pon una alarma a las seis y media', {
  type: 'createAlarm', hour: 6, minute: 30, ambiguous: true,
});
intent('pon una alarma a las 8 de la noche', {
  type: 'createAlarm', hour: 20, minute: 0,
});
intent('pon una alarma a la una y cuarto de la tarde', {
  type: 'createAlarm', hour: 13, minute: 15,
});
intent('pon una alarma para ir al doctor a las siete de la mañana', {
  type: 'createAlarm', hour: 7, minute: 0, label: 'ir al doctor',
});
intent('Recuérdame la medicina a las ocho de la mañana', {
  type: 'createMedicine', hour: 8, minute: 0,
});
intent('recuérdame la medicina losartán a las ocho de la noche', {
  type: 'createMedicine', hour: 20, minute: 0, name: 'losartan',
});
intent('pon una alarma', {type: 'open', feature: 'alarmas'});

// Compras con precio dictado
intent('Agrega tortillas de maíz, veinticinco cincuenta', {
  type: 'addShopping', product: 'tortillas de maiz', price: 25.5,
});
intent('agrega leche a veinticinco pesos con cincuenta centavos', {
  type: 'addShopping', product: 'leche', price: 25.5,
});
intent('agrega huevos', {type: 'addShopping', product: 'huevos'});
intent('apunta pan dulce treinta', {
  type: 'addShopping', product: 'pan dulce', price: 30,
});

// Información
intent('¿Qué hora es?', {type: 'info', topic: 'hora'});
intent('¿qué día es hoy?', {type: 'info', topic: 'fecha'});
intent('¿cuánta batería tengo?', {type: 'info', topic: 'bateria'});
intent('¿tengo avisos?', {type: 'info', topic: 'avisos'});
intent('¿qué tengo hoy?', {type: 'info', topic: 'hoy'});

// Confirmaciones y desconocido
intent('sí', {type: 'confirmYes'});
intent('claro', {type: 'confirmYes'});
intent('no', {type: 'confirmNo'});
intent('mejor no', {type: 'confirmNo'});
intent('cuéntame un chiste', {type: 'unknown'});
intent('', {type: 'unknown'});

// Ayuda: preguntas típicas → tema correcto (no ejecutar la acción)
intent('¿Cómo llamo a mi hija?', {type: 'help', topic: 'llamar'});
intent('¿cómo agrego un contacto?', {type: 'help', topic: 'agregar-contacto'});
intent('¿cómo pongo una alarma?', {type: 'help', topic: 'alarma'});
intent('¿cómo agrego una medicina?', {type: 'help', topic: 'medicina'});
intent('¿cómo hago mi lista de compras?', {type: 'help', topic: 'compras'});
intent('¿cómo prendo la linterna?', {type: 'help', topic: 'linterna'});
intent('¿cómo veo mis fotos?', {type: 'help', topic: 'fotos'});
intent('¿cómo escucho la radio?', {type: 'help', topic: 'radio'});
intent('¿qué pasa si toco algo mal?', {type: 'help', topic: 'toque-mal'});
intent('no se escucha', {type: 'help', topic: 'no-se-escucha'});
intent('se ve muy chiquito', {type: 'help', topic: 'letra-grande'});
intent('¿cómo regreso?', {type: 'help', topic: 'regresar'});
intent('¿cómo llamo en una emergencia?', {type: 'help', topic: 'emergencia'});
intent('¿cómo mando un WhatsApp?', {type: 'help', topic: 'whatsapp'});
intent('¿cómo veo mis avisos?', {type: 'help', topic: 'avisos'});
intent('¿cómo cambio qué se ve en Inicio?', {type: 'help', topic: 'editar-inicio'});
intent('ayúdame', {type: 'help', topic: 'general'});
intent('no sé qué hacer', {type: 'help', topic: 'general'});

// findHelp directo: cada respuesta trae pasos y, si aplica, función destino
const helpCases: [string, string][] = [
  ['cómo pongo el precio con las barras', 'compras'],
  ['cómo agrego un contacto de emergencia', 'contacto-emergencia'],
  ['cómo tomo una foto', 'fotos'],
];
for (const [q, id] of helpCases) {
  const h = findHelp(q);
  check(`findHelp «${q}»`, !!h && h.id === id && h.steps.length >= 2, h?.id);
}
check('findHelp sin relación devuelve null', findHelp('el clima de mañana') === null);

console.log(`\n${passed} pruebas pasaron, ${failed} fallaron.`);
if (failed > 0) process.exitCode = 1;
