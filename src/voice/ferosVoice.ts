/**
 * Motor puro de «Hablar con FerOs»: entiende comandos hablados en español
 * de México y responde preguntas de ayuda paso a paso.
 *
 * Sin dependencias de React Native: se puede probar en Node tal cual.
 * La pantalla (TalkToFerOs) escucha, este módulo interpreta y App.tsx
 * ejecuta la intención ya confirmada.
 *
 * Intenciones (VoiceIntent.type):
 *  - call          {query}                 llamar a una persona o número
 *  - whatsappChat  {query}                 abrir el chat de WhatsApp
 *  - open          {feature}               abrir una función (ver FEATURES)
 *  - torch         {on}                    linterna
 *  - volume        {dir:'up'|'down'}       volumen
 *  - brightness    {dir:'up'|'down'}       brillo
 *  - createAlarm   {hour, minute, label?, ambiguous?}
 *  - createMedicine{hour, minute, name?, ambiguous?}
 *  - addShopping   {product, price?}       price en pesos (25.5 = $25.50)
 *  - info          {topic:'hora'|'fecha'|'bateria'|'avisos'|'hoy'}
 *  - help          {topic}                 id de HELP_ANSWERS o 'general'
 *  - confirmYes / confirmNo                respuesta a una confirmación
 *  - unknown       {text}                  no se entendió
 *
 * `ambiguous: true` en alarma/medicina significa que la persona no dijo
 * «de la mañana/tarde/noche»: quien integra debe preguntar antes de crear.
 * Al confirmar una acción, la pantalla reenvía la intención con
 * `confirmed: true` para que App.tsx la ejecute sin volver a preguntar.
 */

export type VoiceIntent = {type: string; [k: string]: any};

/** Funciones que se pueden abrir por voz (ids estables para App.tsx). */
export const FEATURES = [
  'inicio',
  'hoy',
  'telefono',
  'whatsapp',
  'mensajes',
  'contactos',
  'emergencia',
  'camara',
  'galeria',
  'radio',
  'youtube',
  'calculadora',
  'compras',
  'medicinas',
  'alarmas',
  'aplicaciones',
  'ajustes',
  'notificaciones',
  'ayuda',
  'controles',
] as const;

export type HelpAnswer = {
  id: string;
  question: string;
  keywords: string[];
  answer: string;
  steps: string[];
  feature?: string;
};

/** Quita acentos, signos y mayúsculas para comparar sin fallar. */
export function normalize(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:()"«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// Números en palabras (español de México, lo básico para horas y precios)
// ---------------------------------------------------------------------------

const UNITS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21,
  veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200,
  trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600,
  setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000,
};

function isNumberWord(w: string): boolean {
  return w in UNITS || /^\d+$/.test(w);
}

/**
 * Lee un número en palabras o dígitos desde tokens[i].
 * Devuelve {value, next} o null. Entiende «treinta y cinco», «ciento veinte».
 */
function readNumber(
  tokens: string[],
  i: number,
): {value: number; next: number} | null {
  if (i >= tokens.length) return null;
  if (/^\d+$/.test(tokens[i])) return {value: parseInt(tokens[i], 10), next: i + 1};
  if (!(tokens[i] in UNITS)) return null;
  let value = 0;
  let j = i;
  while (j < tokens.length) {
    const w = tokens[j];
    if (w === 'y' && j > i && tokens[j + 1] in UNITS && UNITS[tokens[j + 1]] < 10) {
      value += UNITS[tokens[j + 1]];
      j += 2;
      break;
    }
    if (w in UNITS) {
      const v = UNITS[w];
      if (v === 1000) value = (value || 1) * 1000;
      else value += v;
      j += 1;
      // «veinticinco» ya es completo; seguir solo si viene algo mayor
      // pegado tipo «ciento veinte» (ya sumado) — un número menor después
      // es otro número (pesos y centavos), no parte de este.
      if (v < 100 && !(tokens[j] === 'y')) break;
      continue;
    }
    break;
  }
  return {value, next: j};
}

// ---------------------------------------------------------------------------
// Horas: «a las seis y media», «8 de la mañana», «siete menos cuarto»
// ---------------------------------------------------------------------------

type ParsedTime = {hour: number; minute: number; ambiguous: boolean; start: number; end: number};

function parseTime(tokens: string[]): ParsedTime | null {
  const joined = tokens.join(' ');
  // Formato con dígitos «8:30» (el normalizador quitó los dos puntos solo
  // si venían con espacios; aquí buscamos «8 30» tras «a las»).
  for (let i = 0; i < tokens.length; i++) {
    const isMarker =
      (tokens[i] === 'a' && (tokens[i + 1] === 'las' || tokens[i + 1] === 'la')) ||
      tokens[i] === 'las' ||
      tokens[i] === 'la';
    const start = isMarker ? (tokens[i] === 'a' ? i + 2 : i + 1) : i;
    const hourRead = readNumber(tokens, start);
    if (!hourRead || hourRead.value > 23) continue;
    let hour = hourRead.value;
    let minute = 0;
    let j = hourRead.next;
    let hasMinute = false;
    if (tokens[j] === 'y' && tokens[j + 1] === 'media') { minute = 30; j += 2; hasMinute = true; }
    else if (tokens[j] === 'y' && tokens[j + 1] === 'cuarto') { minute = 15; j += 2; hasMinute = true; }
    else if (tokens[j] === 'menos' && tokens[j + 1] === 'cuarto') {
      minute = 45; hour = hour === 0 ? 23 : hour - 1; j += 2; hasMinute = true;
    } else if (tokens[j] === 'y' || tokens[j] === 'con') {
      const m = readNumber(tokens, j + 1);
      if (m && m.value < 60) { minute = m.value; j = m.next; hasMinute = true; }
    } else if (/^\d{1,2}$/.test(tokens[j] || '') && hour <= 23) {
      // «a las 8 30» como lo deja el reconocimiento a veces
      const m = parseInt(tokens[j], 10);
      if (m < 60 && isMarker) { minute = m; j += 1; hasMinute = true; }
    }
    // «de la mañana / tarde / noche» o «del mediodía»
    let qualifier: string | null = null;
    const rest = tokens.slice(j, j + 4).join(' ');
    if (/^de la manana/.test(rest)) { qualifier = 'manana'; j += 3; }
    else if (/^de la tarde/.test(rest)) { qualifier = 'tarde'; j += 3; }
    else if (/^de la noche/.test(rest)) { qualifier = 'noche'; j += 3; }
    else if (/^del mediodia/.test(rest) || /^de mediodia/.test(rest)) { qualifier = 'mediodia'; j += 2; }
    else if (/^de la madrugada/.test(rest)) { qualifier = 'madrugada'; j += 3; }

    if (!isMarker && !qualifier && !hasMinute) continue;
    let ambiguous = false;
    if (qualifier === 'tarde' || qualifier === 'noche') {
      if (hour < 12) hour += 12;
      if (qualifier === 'noche' && hour === 12) hour = 0; // doce de la noche
    } else if (qualifier === 'manana' || qualifier === 'madrugada') {
      if (hour === 12) hour = 0;
    } else if (qualifier === 'mediodia') {
      hour = 12;
    } else if (hour >= 1 && hour <= 12) {
      ambiguous = true; // no dijo mañana o tarde: hay que preguntar
    }
    void joined;
    return {hour, minute, ambiguous, start: isMarker ? i : start, end: j};
  }
  return null;
}

/** «6:30 de la mañana» en palabras sencillas para repetir en voz. */
export function spokenTime(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const parte =
    hour === 0 || hour < 6 ? 'de la madrugada'
    : hour < 12 ? 'de la mañana'
    : hour === 12 ? 'del mediodía'
    : hour < 19 ? 'de la tarde'
    : 'de la noche';
  const min =
    minute === 0 ? ''
    : minute === 15 ? ' y cuarto'
    : minute === 30 ? ' y media'
    : ` con ${minute}`;
  return `a las ${h12}${min} ${parte}`;
}

// ---------------------------------------------------------------------------
// Ayuda paso a paso (sin tecnicismos)
// ---------------------------------------------------------------------------

export const HELP_ANSWERS: HelpAnswer[] = [
  {
    id: 'llamar',
    question: '¿Cómo llamo a mi hija o a alguien?',
    keywords: ['como llamo', 'como le llamo', 'quiero llamar y no se', 'como marco', 'llamar a mi hija', 'llamar a alguien', 'hacer una llamada'],
    answer: 'Es muy fácil. Puedes decirme «llama a» y el nombre de la persona, o tocar el botón Llamar.',
    steps: [
      'Toca «Hablar con FerOs» y di: llama a, y el nombre de la persona.',
      'FerOs te pregunta si sí, y tocas el botón verde SÍ.',
      'Si prefieres tocar: abajo toca Llamar, marca el número y toca el botón verde LLAMAR.',
    ],
    feature: 'telefono',
  },
  {
    id: 'agregar-contacto',
    question: '¿Cómo agrego un contacto nuevo?',
    keywords: ['agrego un contacto', 'agregar contacto', 'guardar un numero', 'guardar un contacto', 'nuevo contacto', 'anotar un numero', 'como guardo'],
    answer: 'Los contactos se guardan en tu agenda, para llamar con un toque.',
    steps: [
      'Abajo toca Contactos.',
      'Toca el botón Agregar contacto nuevo.',
      'Escribe el nombre y el número, despacio.',
      'Toca Guardar. Ya quedó en tu agenda.',
    ],
    feature: 'contactos',
  },
  {
    id: 'contacto-emergencia',
    question: '¿Cómo agrego un contacto de emergencia?',
    keywords: ['contacto de emergencia', 'emergencia como agrego', 'persona de emergencia'],
    answer: 'Las personas de emergencia quedan con su foto grande, para pedir ayuda rápido.',
    steps: [
      'Abajo toca Contactos y luego Emergencia.',
      'Toca Agregar y elige a la persona de tu agenda.',
      'Elige qué hará FerOs al tocar su foto: llamar, WhatsApp o mensaje.',
      'Toca Guardar.',
    ],
    feature: 'emergencia',
  },
  {
    id: 'alarma',
    question: '¿Cómo pongo una alarma?',
    keywords: ['pongo una alarma', 'poner una alarma', 'como despierto', 'alarma para despertar', 'programar alarma'],
    answer: 'Puedes pedírmela hablando o ponerla tocando.',
    steps: [
      'Di: pon una alarma a las seis y media de la mañana.',
      'FerOs repite la hora y tocas SÍ.',
      'O toca Más, luego Alarmas, y el botón Nueva alarma.',
    ],
    feature: 'alarmas',
  },
  {
    id: 'medicina',
    question: '¿Cómo agrego una medicina?',
    keywords: ['agrego una medicina', 'agregar medicina', 'recordatorio de medicina', 'mi pastilla', 'horario de medicina', 'que me recuerde la medicina'],
    answer: 'FerOs te avisa a la hora de tu medicina, con voz y pantalla grande.',
    steps: [
      'Di: recuérdame la medicina a las ocho de la mañana.',
      'FerOs repite la hora y tocas SÍ.',
      'O toca Más, luego Medicinas, y el botón Nueva medicina.',
      'Cuando suene, toca «Ya la tomé» o Posponer.',
    ],
    feature: 'medicinas',
  },
  {
    id: 'compras',
    question: '¿Cómo hago mi lista de compras y pongo el precio?',
    keywords: ['lista de compras', 'hago mi lista', 'poner el precio', 'precio con las barras', 'las barras de pesos', 'como compro', 'apuntar lo que compro'],
    answer: 'Apuntas lo que vas a comprar y cuánto cuesta, moviendo unas barras grandes, sin teclear.',
    steps: [
      'Toca Más y luego Compras.',
      'Escribe el producto; FerOs te sugiere nombres y tocas el tuyo.',
      'Mueve la barra de pesos y la de centavos hasta el precio. FerOs lo dice en voz.',
      'Toca Agregar. Abajo ves el total de tu compra.',
      'También puedes decirme: agrega tortillas, veinticinco cincuenta.',
    ],
    feature: 'compras',
  },
  {
    id: 'linterna',
    question: '¿Cómo prendo la linterna?',
    keywords: ['prendo la linterna', 'prender la linterna', 'la luz del telefono', 'linterna como', 'apagar la linterna como'],
    answer: 'La linterna es la luz de atrás del teléfono, para ver en lo oscuro.',
    steps: [
      'Di: prende la linterna. Y para apagarla di: apaga la linterna.',
      'O toca Más, luego Controles, y toca Linterna.',
      'Cuando está prendida, el botón se pone amarillo.',
    ],
    feature: 'controles',
  },
  {
    id: 'fotos',
    question: '¿Cómo veo mis fotos y tomo una foto?',
    keywords: ['veo mis fotos', 'ver mis fotos', 'tomar una foto', 'tomo una foto', 'sacar una foto', 'la galeria como', 'mis fotografias'],
    answer: 'Tus fotos se ven grandes, una por una.',
    steps: [
      'Di: quiero ver mis fotos. O toca Más y luego Galería.',
      'Toca una foto para verla grande y desliza para ver la siguiente.',
      'Para tomar una foto nueva, di: abre la cámara, y toca el botón grande Tomar foto.',
    ],
    feature: 'galeria',
  },
  {
    id: 'radio',
    question: '¿Cómo escucho la radio?',
    keywords: ['escucho la radio', 'escuchar la radio', 'poner la radio como', 'la estacion'],
    answer: 'La radio se escucha con botones grandes.',
    steps: [
      'Di: pon la radio. O toca Más y luego Radio.',
      'Toca el botón grande para que suene o para pararla.',
      'Con las flechas cambias de estación.',
    ],
    feature: 'radio',
  },
  {
    id: 'whatsapp',
    question: '¿Cómo mando un WhatsApp?',
    keywords: ['mando un whatsapp', 'mandar whatsapp', 'enviar whatsapp', 'mensaje de whatsapp como', 'como uso whatsapp'],
    answer: 'FerOs te abre la conversación de la persona; ahí grabas tu audio o escribes.',
    steps: [
      'Di: manda WhatsApp a, y el nombre de la persona.',
      'Se abre su conversación.',
      'Mantén presionado el micrófono verde, habla y suelta para enviar tu audio.',
    ],
    feature: 'whatsapp',
  },
  {
    id: 'toque-mal',
    question: '¿Qué pasa si toco algo mal?',
    keywords: ['toco algo mal', 'toque algo mal', 'me equivoque', 'si me equivoco', 'hice algo mal', 'aprete mal', 'que pasa si toco'],
    answer: 'No te preocupes: no se borra nada por tocar. Todo tiene regreso.',
    steps: [
      'Si se abrió otra pantalla, toca Volver o el botón de atrás del teléfono.',
      'Si no sabes dónde estás, toca Inicio abajo y empieza de nuevo.',
      'Antes de llamar o borrar, FerOs siempre te pregunta primero.',
    ],
    feature: 'inicio',
  },
  {
    id: 'no-se-escucha',
    question: 'No se escucha, ¿qué hago?',
    keywords: ['no se escucha', 'no escucho', 'se oye bajito', 'no oigo', 'sin sonido', 'volumen bajo'],
    answer: 'Casi siempre es el volumen. Lo subimos juntos.',
    steps: [
      'Di: sube el volumen. Puedes repetirlo hasta que se oiga bien.',
      'O toca Más, luego Controles, y mueve la barra de Volumen a la derecha.',
      'Revisa que el teléfono no esté en silencio con el botón del lado.',
    ],
    feature: 'controles',
  },
  {
    id: 'letra-grande',
    question: 'Se ve muy chiquito, ¿cómo pongo la letra grande?',
    keywords: ['muy chiquito', 'letra grande', 'no veo bien', 'se ve pequeno', 'agrandar la letra', 'letra mas grande'],
    answer: 'La letra se puede hacer más grande y todo se acomoda solo.',
    steps: [
      'Toca Más y luego Ajustes.',
      'Busca «Letra grande» y toca SÍ.',
      'Si aún se ve poco, en Ajustes también está «Alto contraste».',
    ],
    feature: 'ajustes',
  },
  {
    id: 'regresar',
    question: '¿Cómo regreso a donde estaba?',
    keywords: ['como regreso', 'volver atras', 'quiero regresar', 'salir de aqui', 'como salgo'],
    answer: 'Siempre puedes regresar un paso, sin perder nada.',
    steps: [
      'Toca «Volver» arriba, o el botón de atrás del teléfono.',
      'Cada toque regresa un paso.',
      'Si te pierdes, toca Inicio abajo: es la pantalla principal.',
    ],
    feature: 'inicio',
  },
  {
    id: 'emergencia',
    question: '¿Cómo llamo en una emergencia?',
    keywords: ['llamo en una emergencia', 'una emergencia como llamo', 'pedir ayuda urgente', 'emergencia que hago'],
    answer: 'Tus personas de emergencia están con foto grande, a un toque.',
    steps: [
      'Abajo toca Contactos y luego Emergencia.',
      'Toca la foto de la persona: FerOs hace lo que elegiste, llamar o WhatsApp.',
      'También puedes decirme: abre emergencia.',
    ],
    feature: 'emergencia',
  },
  {
    id: 'avisos',
    question: '¿Cómo veo mis avisos?',
    keywords: ['veo mis avisos', 'ver mis avisos', 'las notificaciones como', 'que avisos tengo como'],
    answer: 'Los avisos son los mensajes y recordatorios que te llegaron.',
    steps: [
      'En Inicio, toca la tira de avisos bajo la fecha.',
      'Cada aviso te dice de quién es y qué pasa si lo tocas.',
      'También puedes preguntarme: ¿tengo avisos?',
    ],
    feature: 'notificaciones',
  },
  {
    id: 'editar-inicio',
    question: '¿Cómo cambio qué se ve en Inicio?',
    keywords: ['cambio que se ve en inicio', 'editar inicio', 'quitar de inicio', 'poner en inicio', 'que se ve en la pantalla principal'],
    answer: 'Tú eliges qué botones se ven en Inicio. Nada se borra, solo cambia esa pantalla.',
    steps: [
      'Toca Más y luego Ajustes, y busca «Editar Inicio».',
      'Con los interruptores SÍ y NO muestras o escondes cada botón.',
      'Con las flechas cambias el orden. Al final toca Listo.',
    ],
    feature: 'ajustes',
  },
  {
    id: 'hoy',
    question: '¿Qué tengo hoy?',
    keywords: ['que tengo hoy como', 'mi dia de hoy como', 'donde veo lo de hoy'],
    answer: 'En la tarjeta «Hoy» de Inicio ves tu próxima medicina y tu próxima alarma.',
    steps: [
      'Toca la tarjeta Hoy en Inicio para ver todo tu día en orden.',
      'También puedes preguntarme: ¿qué tengo hoy?',
    ],
    feature: 'hoy',
  },
  {
    id: 'general',
    question: 'Ayuda: ¿qué puedo pedirte?',
    keywords: ['ayuda', 'ayudame', 'no se que hacer', 'que puedes hacer', 'que te puedo pedir'],
    answer: 'Puedes pedirme cosas hablando, sin tocar menús.',
    steps: [
      'Di «llama a» y un nombre, para llamar.',
      'Di «pon la radio», «abre la cámara» o «quiero ver mis fotos».',
      'Di «prende la linterna» o «sube el volumen».',
      'Di «pon una alarma a las seis» o «recuérdame la medicina a las ocho».',
      'Pregúntame «¿qué hora es?» o «¿qué tengo hoy?».',
      'Si te trabas, toca Inicio y empieza de nuevo.',
    ],
    feature: 'ayuda',
  },
];

/** Busca la respuesta de ayuda que mejor va con lo que dijo la persona. */
export function findHelp(text: string): HelpAnswer | null {
  const t = ' ' + normalize(text) + ' ';
  let best: HelpAnswer | null = null;
  let bestScore = 0;
  for (const h of HELP_ANSWERS) {
    let score = 0;
    for (const kw of h.keywords) {
      if (t.includes(' ' + kw) || t.includes(kw + ' ')) score += kw.length;
    }
    if (score > bestScore) { bestScore = score; best = h; }
  }
  // «ayuda» sola vale; coincidencias muy cortas no.
  return bestScore >= 5 ? best : null;
}

// ---------------------------------------------------------------------------
// Interpretación de comandos
// ---------------------------------------------------------------------------

const OPEN_SYNONYMS: {feature: string; words: string[]}[] = [
  {feature: 'camara', words: ['camara', 'tomar foto', 'tomar una foto', 'sacar foto']},
  {feature: 'galeria', words: ['galeria', 'mis fotos', 'las fotos', 'fotos', 'fotografias']},
  {feature: 'radio', words: ['radio', 'estacion']},
  {feature: 'youtube', words: ['youtube', 'videos', 'video']},
  {feature: 'calculadora', words: ['calculadora', 'cuentas']},
  {feature: 'compras', words: ['compras', 'lista de compras', 'mi lista']},
  {feature: 'medicinas', words: ['medicinas', 'medicina', 'pastillas', 'remedios']},
  {feature: 'alarmas', words: ['alarmas', 'alarma', 'despertador']},
  {feature: 'contactos', words: ['contactos', 'agenda', 'directorio']},
  {feature: 'emergencia', words: ['emergencia', 'emergencias']},
  {feature: 'aplicaciones', words: ['aplicaciones', 'todas las aplicaciones', 'apps', 'programas']},
  {feature: 'ajustes', words: ['ajustes', 'configuracion', 'opciones']},
  {feature: 'notificaciones', words: ['notificaciones', 'avisos']},
  {feature: 'ayuda', words: ['ayuda']},
  {feature: 'mensajes', words: ['mensajes', 'mensaje', 'sms']},
  {feature: 'controles', words: ['controles', 'controles rapidos', 'wifi', 'bluetooth', 'modo avion']},
  {feature: 'whatsapp', words: ['whatsapp', 'guasap', 'watsap']},
  {feature: 'telefono', words: ['telefono', 'teclado', 'marcar numero', 'llamar']},
  {feature: 'hoy', words: ['hoy', 'mi dia']},
  {feature: 'inicio', words: ['inicio', 'pantalla principal', 'principal']},
];

function stripFillers(s: string): string {
  return s
    .replace(/\b(por favor|porfavor|feros|oye|mira)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nombre tras un verbo: «llama a mi hija Ana» → «mi hija Ana». */
function extractQuery(t: string, verbs: string[]): string {
  for (const v of verbs) {
    const idx = t.indexOf(v);
    if (idx >= 0) {
      let rest = t.slice(idx + v.length).trim();
      rest = rest.replace(/^(a|al|con|de|para|el|la|los|las)\s+/, '');
      rest = stripFillers(rest);
      // Corta coletillas: «ana por whatsapp» ya lo maneja otro camino.
      rest = rest.replace(/\s+(por|en)\s+(whatsapp|telefono)$/, '');
      if (rest) return rest;
    }
  }
  return '';
}

function parseShopping(t: string): VoiceIntent | null {
  const m = t.match(
    /^(?:agrega|agregar|anade|anadir|apunta|apuntar|pon|poner|mete|incluye)\s+(?:en\s+)?(?:la\s+)?(?:lista(?:\s+de\s+compras)?\s+)?(.+)$/,
  );
  if (!m) return null;
  let rest = m[1].replace(/\s+a\s+la\s+lista(?:\s+de\s+compras)?$/, '').trim();
  if (!rest || /^(una\s+)?alarma\b/.test(rest) || /^(la\s+)?radio\b/.test(rest)) return null;
  let price: number | undefined;

  // «25 pesos con 50 centavos» / «veinticinco pesos»
  const pesos = rest.match(/^(.*?)(?:\s+a)?\s+(.+?)\s+pesos(?:\s+con\s+(.+?)\s+centavos)?$/);
  if (pesos) {
    const pTokens = pesos[2].split(' ');
    const p = readNumber(pTokens, 0);
    if (p && p.next === pTokens.length) {
      price = p.value;
      if (pesos[3]) {
        const cTokens = pesos[3].split(' ');
        const c = readNumber(cTokens, 0);
        if (c && c.next === cTokens.length && c.value < 100) price += c.value / 100;
      }
      rest = pesos[1].trim();
    }
  }
  if (price === undefined) {
    // «tortillas de maiz veinticinco cincuenta» → $25.50
    // «tortillas a 25» / «leche treinta» → precio al final
    const tokens = rest.split(' ');
    const tryTail = (from: number): {price: number; productTokens: number} | null => {
      const first = readNumber(tokens, from);
      if (!first || first.next > tokens.length) return null;
      if (first.next === tokens.length) {
        return {price: first.value, productTokens: from};
      }
      const second = readNumber(tokens, first.next);
      if (second && second.next === tokens.length && second.value < 100 && first.value < 1000) {
        return {price: first.value + second.value / 100, productTokens: from};
      }
      return null;
    };
    // Busca el precio más pegado al final dejando al menos 1 palabra de producto.
    for (let from = 1; from < tokens.length; from++) {
      const start = tokens[from - 1] === 'a' && isNumberWord(tokens[from]) ? from : from;
      if (!isNumberWord(tokens[start])) continue;
      const tail = tryTail(start);
      if (tail && tail.productTokens >= 1) {
        price = tail.price;
        const cut = tokens[start - 1] === 'a' ? start - 1 : start;
        rest = tokens.slice(0, cut).join(' ');
        break;
      }
    }
  }
  const product = stripFillers(rest.replace(/^(el|la|los|las|un|una|unos|unas)\s+/, ''));
  if (!product) return null;
  const intent: VoiceIntent = {type: 'addShopping', product};
  if (price !== undefined) intent.price = Math.round(price * 100) / 100;
  return intent;
}

/** Interpreta lo que dijo la persona. Nunca lanza: lo peor es `unknown`. */
export function parseCommand(text: string): VoiceIntent {
  const raw = (text || '').trim();
  const t = stripFillers(normalize(raw));
  if (!t) return {type: 'unknown', text: raw};
  const tokens = t.split(' ');

  // 1) Confirmaciones cortas
  if (/^(si|claro|orale|bueno|de acuerdo|hazlo|adelante|va|sale|correcto|eso|ok|esta bien)$/.test(t)) {
    return {type: 'confirmYes'};
  }
  if (/^(no|mejor no|no gracias|todavia no|espera|alto)$/.test(t)) {
    return {type: 'confirmNo'};
  }

  // 2) Preguntas de cómo hacer algo → ayuda (antes que ejecutar)
  const isHowQuestion =
    /^(como|que pasa si|que hago si|donde|para que)\b/.test(t) ||
    /\b(no se|no puedo|no me acuerdo)\b/.test(t) ||
    /^(ayuda|ayudame|no se que hacer)$/.test(t);
  if (isHowQuestion) {
    const help = findHelp(t);
    if (help) return {type: 'help', topic: help.id};
    if (/^(ayuda|ayudame|no se que hacer)$/.test(t)) return {type: 'help', topic: 'general'};
    // «¿cómo te llamas?» y demás caen a unknown, no a ejecutar nada.
    if (/^como\b/.test(t) && !findHelp(t)) return {type: 'unknown', text: raw};
  }
  // Frases de ayuda sin forma de pregunta: «no se escucha», «se ve chiquito»
  if (/^(no se escucha|no escucho|se ve (muy )?chiquito|se ve pequeno|no veo bien)/.test(t)) {
    const help = findHelp(t);
    if (help) return {type: 'help', topic: help.id};
  }

  // 3) Información del teléfono
  if (/\bque hora es\b|\bla hora\b/.test(t) && /hora/.test(t) && !/alarma|medicina/.test(t)) {
    if (/que hora|dime la hora|la hora por favor|^hora$/.test(t)) return {type: 'info', topic: 'hora'};
  }
  if (/que dia es|que fecha|a que estamos|dia de hoy es/.test(t)) return {type: 'info', topic: 'fecha'};
  if (/bateria|cuanta pila|cuanta carga/.test(t)) return {type: 'info', topic: 'bateria'};
  if (/(tengo|hay|algun|algunos)\s+(avisos|notificaciones|mensajes nuevos)/.test(t) || /^avisos$/.test(t)) {
    return {type: 'info', topic: 'avisos'};
  }
  if (/que tengo hoy|que hay hoy|mi dia de hoy|que sigue hoy|que me toca hoy/.test(t)) {
    return {type: 'info', topic: 'hoy'};
  }

  // 4) Linterna y controles directos
  if (/linterna|luz del telefono/.test(t)) {
    if (/\b(apaga|apagar|quita|quitar|cierra)\b/.test(t)) return {type: 'torch', on: false};
    return {type: 'torch', on: true};
  }
  if (/volumen|se oye|escucha mas|escucha menos/.test(t)) {
    if (/\b(baja|bajar|menos|quita|apaga)\b/.test(t)) return {type: 'volume', dir: 'down'};
    if (/\b(sube|subir|mas|alto|fuerte)\b/.test(t)) return {type: 'volume', dir: 'up'};
    return {type: 'open', feature: 'controles'};
  }
  if (/brillo|brillante|pantalla.*(clara|oscura)/.test(t)) {
    if (/\b(baja|bajar|menos|oscura|quita)\b/.test(t)) return {type: 'brightness', dir: 'down'};
    if (/\b(sube|subir|mas|clara|alto)\b/.test(t)) return {type: 'brightness', dir: 'up'};
    return {type: 'open', feature: 'controles'};
  }

  const time = parseTime(tokens);

  // 5) Alarmas y medicinas con hora
  const isAlarm = /\b(alarma|despertador|despiertame|despertar)\b/.test(t);
  const isMedicine = /\b(medicina|medicinas|pastilla|pastillas|remedio|remedios|medicamento)\b/.test(t);
  if (isMedicine && (time || /recuerdame|pon|agrega|nueva/.test(t))) {
    if (!time) return {type: 'open', feature: 'medicinas'};
    // Nombre: «la medicina losartan a las ocho» / «medicina para la presion»
    let name = '';
    const after = t.match(/(?:medicina|pastilla|remedio|medicamento)\s+(.+?)(?:\s+a\s+la|\s+a\s+las|\s+las\s|\s+la\s+una|$)/);
    if (after) {
      name = after[1].replace(/^(de|del|para)\s+/, '').trim();
      if (/^(a|de|para)$/.test(name)) name = '';
    }
    const intent: VoiceIntent = {
      type: 'createMedicine', hour: time.hour, minute: time.minute,
    };
    if (name && name.length <= 40) intent.name = name;
    if (time.ambiguous) intent.ambiguous = true;
    return intent;
  }
  if (isAlarm && (time || /pon|agrega|nueva|crea/.test(t))) {
    if (!time) return {type: 'open', feature: 'alarmas'};
    let label = '';
    const para = t.match(/\bpara\s+(.+?)(?:\s+a\s+la|\s+a\s+las|$)/);
    if (para && !/^(despertar|levantarme)$/.test(para[1].trim())) label = para[1].trim();
    const intent: VoiceIntent = {
      type: 'createAlarm', hour: time.hour, minute: time.minute,
    };
    if (label && label.length <= 40) intent.label = label;
    if (time.ambiguous) intent.ambiguous = true;
    return intent;
  }
  if (/^recuerdame\b/.test(t) && time) {
    // «recuérdame a las ocho» sin decir qué: alarma con nombre genérico
    const intent: VoiceIntent = {type: 'createAlarm', hour: time.hour, minute: time.minute, label: 'Recordatorio'};
    if (time.ambiguous) intent.ambiguous = true;
    return intent;
  }

  // 6) Compras: «agrega tortillas veinticinco cincuenta»
  if (/^(agrega|agregar|anade|anadir|apunta|apuntar|mete|incluye)\b/.test(t) ||
      /^pon\b.*\blista\b/.test(t)) {
    const shopping = parseShopping(t);
    if (shopping) return shopping;
  }

  // 7) WhatsApp a una persona
  if (/whatsapp|guasap|watsap/.test(t)) {
    const query = extractQuery(t, [
      'manda whatsapp a', 'mandale whatsapp a', 'envia whatsapp a',
      'whatsapp a', 'whatsapp con', 'whatsapp de', 'chat con', 'chat de',
      'habla con', 'escribele a',
    ]);
    if (query && !/^(el|la)?\s*(whatsapp|chat)$/.test(query)) {
      return {type: 'whatsappChat', query};
    }
    return {type: 'open', feature: 'whatsapp'};
  }

  // 8) Llamar a una persona o número
  if (/\b(llama|llamar|llamale|marca|marcar|telefonea|habla por telefono)\b/.test(t)) {
    const digits = t.replace(/\D/g, '');
    const query = extractQuery(t, [
      'llama a', 'llamale a', 'llamar a', 'quiero llamar a', 'marca a',
      'marca el', 'marca al', 'llama al', 'llama', 'marca',
    ]);
    if (digits.length >= 7 && /^[\d\s]+$/.test(query || '')) {
      return {type: 'call', query: digits};
    }
    if (query) return {type: 'call', query};
    return {type: 'open', feature: 'telefono'};
  }

  // 9) Abrir funciones: «abre la cámara», «pon la radio», «mis fotos»
  const openVerb = /\b(abre|abrir|pon|poner|quiero ver|muestra|mostrar|ve a|ir a|entra|entrar|quiero|ver|escuchar|jugar)\b/.test(t);
  for (const {feature, words} of OPEN_SYNONYMS) {
    for (const w of words) {
      const bare = t === w || t === 'mis ' + w || t === 'la ' + w || t === 'el ' + w;
      if (bare || (openVerb && new RegExp(`\\b${w}\\b`).test(t))) {
        return {type: 'open', feature};
      }
    }
  }
  // «quiero ver mis fotos» ya cayó arriba; «mis medicinas» pelón también.

  // 10) Ayuda suelta al final («ayúdame con la radio» sin forma clara)
  const help = findHelp(t);
  if (help && /\b(ayuda|ayudame|como)\b/.test(t)) return {type: 'help', topic: help.id};

  return {type: 'unknown', text: raw};
}
