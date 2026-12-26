import React from 'react';
import {Text, View} from 'react-native';
import {colores, trazoIcono} from '../theme';

/**
 * Iconos que la gente ya conoce, dibujados con formas (sin dependencias
 * nuevas: React Native no trae SVG y no hace falta añadir una librería).
 * Cada icono es el símbolo de siempre —auricular, persona, burbuja de
 * WhatsApp, radio con antena, cámara, foto con montañas, sobre, pastilla,
 * carrito, calculadora, play, linterna, campana— y el color va solo en el
 * icono; la tarjeta que lo contiene es blanca (ver SoftAppCard).
 *
 * Contrato visual (ver src/theme.ts): todos comparten el mismo grosor de
 * trazo (`trazoIcono`), esquinas redondeadas y una silueta que se reconoce
 * igual a tamaño chico (42, selector de iconos) que a grande (82, Inicio).
 * Las curvas se dibujan con segmentos de arco, no con máscaras blancas, así
 * el icono se ve bien sobre tarjeta blanca, amarilla o en alto contraste.
 * Cada icono tiene su color reconocible dentro de la paleta de la casa;
 * si quien lo usa pasa `color`, el icono entero va en ese color.
 */
export type FerIconName =
  | 'phone' | 'whatsapp' | 'messages' | 'contacts' | 'flashlight' | 'gallery'
  | 'calculator' | 'medicine' | 'youtube' | 'radio' | 'settings' | 'shopping'
  | 'camera' | 'clock' | 'alarm' | 'bell' | 'help' | 'bank' | 'chrome'
  | 'wifi' | 'bluetooth' | 'airplane' | 'sun' | 'volume' | 'apps';

export const ICON_NAMES: FerIconName[] = [
  'phone', 'whatsapp', 'messages', 'contacts', 'flashlight', 'gallery',
  'calculator', 'medicine', 'youtube', 'radio', 'settings', 'shopping',
  'camera', 'clock', 'alarm', 'bell', 'help', 'bank', 'chrome',
  'wifi', 'bluetooth', 'airplane', 'sun', 'volume', 'apps',
];

export const ICON_LABELS: Record<FerIconName, string> = {
  phone: 'Teléfono', whatsapp: 'WhatsApp', messages: 'Mensajes', contacts: 'Contactos',
  flashlight: 'Linterna', gallery: 'Fotos', calculator: 'Calculadora', medicine: 'Medicinas',
  youtube: 'YouTube', radio: 'Radio', settings: 'Ajustes', shopping: 'Compras',
  camera: 'Cámara', clock: 'Reloj', alarm: 'Alarmas', bell: 'Notificaciones',
  help: 'Ayuda', bank: 'Banco', chrome: 'Internet', wifi: 'Wi-Fi',
  bluetooth: 'Bluetooth', airplane: 'Modo avión', sun: 'Brillo', volume: 'Volumen',
  apps: 'Aplicaciones',
};

/**
 * Color de cada icono (solo el icono lleva color; la tarjeta es blanca).
 * Son los colores que la persona ya asocia —verde llamar, rojo YouTube,
 * ámbar linterna— oscurecidos lo justo para leerse sobre blanco.
 */
export const ICON_COLORS: Record<FerIconName, string> = {
  phone: colores.verde, whatsapp: '#128C4A', messages: colores.azulIcono, contacts: '#D95D39',
  flashlight: '#B7791F', gallery: '#C77400', calculator: colores.pizarra, medicine: '#D64541',
  youtube: '#E62117', radio: '#8E5B1F', settings: '#546E7A', shopping: '#12836B',
  camera: colores.pizarra, clock: colores.azulIcono, alarm: '#6A4FB5', bell: '#B7791F',
  help: colores.azulIcono, bank: '#8E6B1F', chrome: colores.azulIcono, wifi: colores.azulIcono,
  bluetooth: '#1D5FD8', airplane: colores.pizarra, sun: '#C77400', volume: colores.pizarra,
  apps: '#546E7A',
};

type Shape = {
  /** Posición y tamaño en porcentaje del icono (0–100). */
  x: number; y: number; w: number; h: number;
  color?: string;
  /** Radio de esquina en porcentaje del lado menor (25 = extremo redondo). */
  radius?: number;
  /** Radios solo de arriba / solo de abajo (cúpulas, hombros, campana). */
  radiusArriba?: number;
  radiusAbajo?: number;
  border?: number; // grosor en porcentaje del icono
  borderColor?: string;
  rotate?: number; // grados
  opacity?: number;
  triangle?: 'up' | 'down' | 'left' | 'right';
};

/** Dibuja una forma dentro del cuadrado del icono. */
function piece(s: Shape, size: number, main: string, key: number) {
  const w = (s.w / 100) * size;
  const h = (s.h / 100) * size;
  const base: any = {
    position: 'absolute',
    left: (s.x / 100) * size,
    top: (s.y / 100) * size,
    width: w,
    height: h,
    opacity: s.opacity ?? 1,
  };
  if (s.rotate) base.transform = [{rotate: `${s.rotate}deg`}];
  if (s.triangle) {
    // Triángulo con bordes: el lado visible lleva el color.
    const t: any = {...base, width: 0, height: 0, backgroundColor: 'transparent'};
    const c = s.color || main;
    if (s.triangle === 'right') {
      t.borderTopWidth = h / 2; t.borderBottomWidth = h / 2; t.borderLeftWidth = w;
      t.borderTopColor = 'transparent'; t.borderBottomColor = 'transparent'; t.borderLeftColor = c;
    } else if (s.triangle === 'left') {
      t.borderTopWidth = h / 2; t.borderBottomWidth = h / 2; t.borderRightWidth = w;
      t.borderTopColor = 'transparent'; t.borderBottomColor = 'transparent'; t.borderRightColor = c;
    } else if (s.triangle === 'up') {
      t.borderLeftWidth = w / 2; t.borderRightWidth = w / 2; t.borderBottomWidth = h;
      t.borderLeftColor = 'transparent'; t.borderRightColor = 'transparent'; t.borderBottomColor = c;
    } else {
      t.borderLeftWidth = w / 2; t.borderRightWidth = w / 2; t.borderTopWidth = h;
      t.borderLeftColor = 'transparent'; t.borderRightColor = 'transparent'; t.borderTopColor = c;
    }
    return <View key={key} style={t} />;
  }
  base.backgroundColor = s.color || main;
  const radio = (r: number) => (r / 100) * Math.min(w, h) * 2;
  if (s.radius !== undefined) base.borderRadius = radio(s.radius);
  if (s.radiusArriba !== undefined) {
    base.borderTopLeftRadius = radio(s.radiusArriba);
    base.borderTopRightRadius = radio(s.radiusArriba);
  }
  if (s.radiusAbajo !== undefined) {
    base.borderBottomLeftRadius = radio(s.radiusAbajo);
    base.borderBottomRightRadius = radio(s.radiusAbajo);
  }
  if (s.border) {
    base.borderWidth = Math.max(1.5, (s.border / 100) * size);
    base.borderColor = s.borderColor || main;
    if (!s.color) base.backgroundColor = 'transparent';
  }
  return <View key={key} style={base} />;
}

/** Barra redondeada entre dos puntos: el trazo básico de todos los iconos. */
function barra(x1: number, y1: number, x2: number, y2: number, grosor: number, color?: string): Shape {
  const largo = Math.hypot(x2 - x1, y2 - y1);
  return {
    x: (x1 + x2) / 2 - largo / 2, y: (y1 + y2) / 2 - grosor / 2,
    w: largo, h: grosor, radius: 25, color,
    rotate: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI,
  };
}

/**
 * Cápsula entre dos puntos con extremos semicirculares centrados en los
 * puntos: para piezas cortas y anchas (los extremos del auricular),
 * donde `barra` quedaría como una mancha casi redonda.
 */
function capsula(x1: number, y1: number, x2: number, y2: number, grosor: number, color?: string): Shape {
  const largo = Math.hypot(x2 - x1, y2 - y1);
  return {
    x: (x1 + x2) / 2 - (largo + grosor) / 2, y: (y1 + y2) / 2 - grosor / 2,
    w: largo + grosor, h: grosor, radius: 25, color,
    rotate: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI,
  };
}

/** Círculo lleno centrado en (cx, cy). */
function circulo(cx: number, cy: number, d: number, color?: string): Shape {
  return {x: cx - d / 2, y: cy - d / 2, w: d, h: d, radius: 25, color};
}

/**
 * Arco de trazo grueso con extremos redondos, como silueta continua:
 * círculos muy solapados del mismo color (paso = un sexto del grosor),
 * así el borde queda liso a cualquier tamaño y no se ve segmentado
 * como una oruga. Ángulos en grados con la y hacia abajo: -90 es
 * arriba, 0 es a la derecha.
 */
function arco(cx: number, cy: number, r: number, desde: number, hasta: number, grosor: number, color?: string): Shape[] {
  const largo = Math.abs(hasta - desde) * (Math.PI / 180) * r;
  const pasos = Math.max(2, Math.ceil(largo / Math.max(1.2, grosor / 6)));
  const formas: Shape[] = [];
  for (let i = 0; i <= pasos; i++) {
    const deg = desde + ((hasta - desde) * i) / pasos;
    const rad = (deg * Math.PI) / 180;
    formas.push(circulo(cx + r * Math.cos(rad), cy + r * Math.sin(rad), grosor, color));
  }
  return formas;
}

/** Anillo (círculo hueco) centrado en (cx, cy), con el trazo de la casa. */
function anillo(cx: number, cy: number, d: number, grosor: number, color: string): Shape {
  return {x: cx - d / 2, y: cy - d / 2, w: d, h: d, radius: 25, color: 'transparent', border: grosor, borderColor: color};
}

const T = trazoIcono; // trazo común: 10 % del icono

/**
 * Auricular clásico: arco grueso con el auricular arriba a la izquierda y
 * el micrófono abajo a la derecha, como el teléfono de siempre.
 * Se dibuja en un cuadrado de 100 y se escala/traslada para reusarlo
 * dentro de la burbuja de WhatsApp.
 */
function auricular(cx: number, cy: number, escala: number, color: string): Shape[] {
  const p = (x: number, y: number): [number, number] => [cx + (x - 50) * escala, cy + (y - 50) * escala];
  const [ax, ay] = p(28, 72);
  // Cuerpo curvo continuo, grueso, del auricular (arriba a la izquierda)
  // al micrófono (abajo a la derecha).
  const formas = arco(ax, ay, 42 * escala, -100, 8, 22 * escala, color);
  // Extremos anchos y cortos, pegados al cuerpo sin sobresalir.
  const [e1x, e1y] = p(11, 35);
  const [e2x, e2y] = p(29, 18);
  const [m1x, m1y] = p(65, 63);
  const [m2x, m2y] = p(83, 84);
  formas.push(capsula(e1x, e1y, e2x, e2y, 26 * escala, color));
  formas.push(capsula(m1x, m1y, m2x, m2y, 26 * escala, color));
  return formas;
}

/** Manecillas de reloj: hora corta a las 3, minutero largo a las 12. */
function manecillas(cx: number, cy: number, largo: number, color: string): Shape[] {
  return [
    barra(cx, cy, cx, cy - largo, 9, color),
    barra(cx, cy, cx + largo * 0.72, cy, 9, color),
    circulo(cx, cy, 11, color),
  ];
}

type Dibujo = (c: string, mono: boolean) => Shape[];

const SHAPES: Record<FerIconName, Dibujo> = {
  phone: c => auricular(50, 50, 1, c),
  whatsapp: c => [
    // Burbuja redonda con colita abajo a la izquierda y auricular dentro.
    anillo(52, 46, 78, 11, c),
    {x: 8, y: 68, w: 26, h: 26, triangle: 'down', color: c, rotate: 24},
    ...auricular(52, 47, 0.5, c),
  ],
  messages: c => [
    // Sobre con la solapa en V, sin salirse del marco.
    {x: 6, y: 20, w: 88, h: 60, radius: 12, color: 'transparent', border: T, borderColor: c},
    barra(13, 27, 50, 55, 9, c),
    barra(87, 27, 50, 55, 9, c),
  ],
  contacts: c => [
    // Persona: cabeza redonda y hombros en cúpula.
    circulo(50, 27, 36, c),
    {x: 13, y: 52, w: 74, h: 40, radiusArriba: 25, radiusAbajo: 8, color: c},
  ],
  flashlight: c => [
    // Linterna: rayitos, cabezal ancho con lente clara y mango con botón.
    barra(50, 0, 50, 9, 6, '#E8A400'),
    barra(25, 3, 32, 11, 6, '#E8A400'),
    barra(75, 3, 68, 11, 6, '#E8A400'),
    {x: 27, y: 14, w: 46, h: 24, radiusArriba: 14, radiusAbajo: 6, color: c},
    {x: 33, y: 19, w: 34, h: 9, radius: 25, color: '#FFF3C4'},
    {x: 35, y: 38, w: 30, h: 9, radius: 8, color: '#8A6D1F'},
    {x: 38, y: 47, w: 24, h: 47, radiusArriba: 6, radiusAbajo: 16, color: c},
    {x: 45.5, y: 58, w: 9, h: 20, radius: 25, color: '#FFF3C4'},
  ],
  gallery: (c, mono) => [
    // Foto: marco, sol y montañas que nacen del borde inferior.
    {x: 7, y: 13, w: 86, h: 74, radius: 12, color: 'transparent', border: T, borderColor: c},
    circulo(71, 32, 15, mono ? c : '#F2B705'),
    {x: 15, y: 48, w: 40, h: 29, triangle: 'up', color: mono ? c : '#3E9B4F'},
    {x: 40, y: 38, w: 45, h: 39, triangle: 'up', color: mono ? c : colores.verde},
  ],
  calculator: (c, mono) => [
    {x: 21, y: 5, w: 58, h: 90, radius: 12, color: c},
    {x: 30, y: 14, w: 40, h: 16, radius: 18, color: mono ? '#FFFFFF' : '#DDF3E4'},
    ...[0, 1, 2].flatMap(fila =>
      [0, 1, 2].map(col => circulo(35 + col * 15, 47 + fila * 16, 9.5, '#FFFFFF')),
    ),
    circulo(65, 79, 9.5, mono ? '#FFFFFF' : '#F2B705'),
  ],
  medicine: c => [
    // Cápsula en diagonal: mitad de color, mitad clara, corte recto.
    {...barra(50, 50, 73, 27, 34, '#F3C6C2'), radius: 0},
    circulo(73, 27, 34, '#F3C6C2'),
    {...barra(27, 73, 50, 50, 34, c), radius: 0},
    circulo(27, 73, 34, c),
  ],
  youtube: c => [
    {x: 5, y: 17, w: 90, h: 66, radius: 20, color: c},
    {x: 41, y: 33, w: 27, h: 34, triangle: 'right', color: '#FFFFFF'},
  ],
  radio: c => [
    // Radio con antena inclinada dentro del cuadro, bocina y perillas.
    barra(30, 32, 80, 8, 7, c),
    circulo(84, 7, 11, c),
    {x: 7, y: 32, w: 86, h: 60, radius: 14, color: 'transparent', border: T, borderColor: c},
    anillo(33, 62, 36, 8, c),
    circulo(33, 62, 12, c),
    barra(62, 50, 80, 50, 9, c),
    barra(62, 66, 80, 66, 9, c),
  ],
  settings: c => [
    // Engranaje: ocho dientes cortos y centro hueco.
    ...[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
      const rad = (deg * Math.PI) / 180;
      return barra(
        50 + 26 * Math.cos(rad), 50 + 26 * Math.sin(rad),
        50 + 41 * Math.cos(rad), 50 + 41 * Math.sin(rad), 14, c,
      );
    }),
    anillo(50, 50, 62, 17, c),
  ],
  shopping: c => [
    // Carrito: mango unido a la canasta, rejilla, pata y dos ruedas.
    barra(4, 16, 24, 28, 9, c),
    barra(22, 27, 90, 27, T, c),
    barra(26, 27, 34, 62, T, c),
    barra(88, 27, 80, 62, T, c),
    barra(34, 62, 80, 62, T, c),
    barra(46, 30, 48, 59, 7, c),
    barra(66, 30, 64, 59, 7, c),
    barra(36, 64, 34, 76, 8, c),
    barra(78, 64, 76, 76, 8, c),
    circulo(34, 85, 17, c),
    circulo(76, 85, 17, c),
    circulo(34, 85, 6, '#FFFFFF'),
    circulo(76, 85, 6, '#FFFFFF'),
  ],
  camera: (c, mono) => [
    {x: 37, y: 15, w: 26, h: 15, radiusArriba: 18, radiusAbajo: 0, color: c},
    {x: 5, y: 27, w: 90, h: 60, radius: 14, color: c},
    anillo(50, 57, 38, 8, '#FFFFFF'),
    circulo(50, 57, 21, mono ? '#FFFFFF' : '#7FB3D5'),
    circulo(45, 52, 6, '#FFFFFF'),
    circulo(80, 40, 9, mono ? '#FFFFFF' : '#F2B705'),
  ],
  clock: c => [
    anillo(50, 50, 84, T, c),
    ...manecillas(50, 50, 27, c),
  ],
  alarm: c => [
    // Despertador: campanas arriba, patitas abajo y manecillas.
    barra(17, 22, 32, 10, 15, c),
    barra(83, 22, 68, 10, 15, c),
    anillo(50, 54, 66, T, c),
    ...manecillas(50, 54, 20, c),
    barra(28, 84, 21, 95, 10, c),
    barra(72, 84, 79, 95, 10, c),
  ],
  bell: c => [
    // Campana: cúpula, falda y badajo.
    circulo(50, 10, 13, c),
    {x: 25, y: 14, w: 50, h: 52, radiusArriba: 25, radiusAbajo: 6, color: c},
    barra(18, 70, 82, 70, 12, c),
    circulo(50, 87, 17, c),
  ],
  help: c => [
    anillo(50, 50, 84, T, c),
  ],
  bank: c => [
    // Banco: techo, friso, tres columnas y base.
    {x: 7, y: 8, w: 86, h: 20, triangle: 'up', color: c},
    circulo(50, 21, 8, '#FFFFFF'),
    barra(12, 34, 88, 34, 9, c),
    {x: 16, y: 42, w: 11, h: 32, radius: 8, color: c},
    {x: 44.5, y: 42, w: 11, h: 32, radius: 8, color: c},
    {x: 73, y: 42, w: 11, h: 32, radius: 8, color: c},
    barra(11, 82, 89, 82, 10, c),
    barra(7, 93, 93, 93, 8, c),
  ],
  chrome: (c, mono) => [
    // Internet: anillo de tres colores y centro azul, como Chrome.
    ...arco(50, 50, 33, -158, -38, 19, mono ? c : '#E62117'),
    ...arco(50, 50, 33, -30, 82, 19, mono ? c : '#F2B705'),
    ...arco(50, 50, 33, 90, 202, 19, mono ? c : '#1B8A4B'),
    circulo(50, 50, 42, '#FFFFFF'),
    circulo(50, 50, 34, mono ? c : colores.azulIcono),
  ],
  wifi: c => [
    // Tres arcos que salen del punto, como el Wi-Fi de siempre.
    ...arco(50, 80, 42, -142, -38, T, c),
    ...arco(50, 80, 28, -142, -38, T, c),
    ...arco(50, 80, 14, -142, -38, T, c),
    circulo(50, 82, 13, c),
  ],
  bluetooth: c => [
    // La runa de Bluetooth: espina y dos triángulos a la derecha.
    barra(38, 7, 38, 93, T, c),
    barra(38, 7, 74, 29, T, c),
    barra(74, 29, 38, 50, T, c),
    barra(38, 50, 74, 71, T, c),
    barra(74, 71, 38, 93, T, c),
  ],
  airplane: c => [
    // Avión visto desde arriba: morro, alas barridas y cola.
    barra(47, 46, 9, 68, 16, c),
    barra(53, 46, 91, 68, 16, c),
    barra(47, 79, 27, 93, 12, c),
    barra(53, 79, 73, 93, 12, c),
    {x: 38, y: 4, w: 24, h: 32, triangle: 'up', color: c},
    {x: 40, y: 24, w: 20, h: 62, radiusArriba: 10, radiusAbajo: 25, color: c},
  ],
  sun: (c, mono) => [
    // Sol: disco y ocho rayos cortos que no lo cruzan.
    ...[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
      const rad = (deg * Math.PI) / 180;
      return barra(
        50 + 30 * Math.cos(rad), 50 + 30 * Math.sin(rad),
        50 + 46 * Math.cos(rad), 50 + 46 * Math.sin(rad), 8.5, c,
      );
    }),
    circulo(50, 50, 46, mono ? c : '#F2B705'),
  ],
  volume: c => [
    // Bocina: base a la izquierda y cono que se abre hacia la derecha,
    // con dos ondas que salen de la boca.
    {x: 6, y: 39, w: 17, h: 22, radius: 14, color: c},
    {x: 21, y: 27, w: 27, h: 46, triangle: 'left', color: c},
    ...arco(50, 50, 17, -50, 50, 9, c),
    ...arco(50, 50, 30, -50, 50, 9, c),
  ],
  apps: (c, mono) => [
    // Cuadrícula de aplicaciones: cuatro cuadros redondeados.
    ...([
      [12, 12, colores.verde], [54, 12, colores.azulIcono],
      [12, 54, '#E8A400'], [54, 54, '#D95D39'],
    ] as [number, number, string][]).map(([x, y, color]) => ({
      x, y, w: 34, h: 34, radius: 13, color: mono ? c : color,
    })),
  ],
};

export default function FerIcon({name, size = 64, color}: {name: FerIconName | string; size?: number; color?: string}) {
  const known = (ICON_NAMES as string[]).includes(name) ? (name as FerIconName) : 'apps';
  const main = color || ICON_COLORS[known];
  const shapes = SHAPES[known](main, color !== undefined);
  return (
    <View style={{width: size, height: size}} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shapes.map((s, i) => piece(s, size, main, i))}
      {known === 'help' ? (
        <Text style={{position: 'absolute', left: 0, right: 0, top: size * 0.13, textAlign: 'center', fontSize: size * 0.6, fontWeight: '900', color: main}}>?</Text>
      ) : null}
    </View>
  );
}
