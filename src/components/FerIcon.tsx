import React from 'react';
import {Text, View} from 'react-native';

/**
 * Iconos que la gente ya conoce, dibujados con formas (sin dependencias
 * nuevas: React Native no trae SVG y no hace falta añadir una librería).
 * Cada icono es el símbolo de siempre —auricular, persona, burbuja de
 * WhatsApp, radio con antena, cámara, foto con montañas, sobre, pastilla,
 * carrito, calculadora, play, linterna, campana— y el color va solo en el
 * icono; la tarjeta que lo contiene es blanca (ver SoftAppCard).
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

/** Color de cada icono (solo el icono lleva color; la tarjeta es blanca). */
export const ICON_COLORS: Record<FerIconName, string> = {
  phone: '#1B8A4B', whatsapp: '#25A244', messages: '#1D7BD8', contacts: '#E0654A',
  flashlight: '#B88716', gallery: '#E08A00', calculator: '#37474F', medicine: '#D64541',
  youtube: '#E62117', radio: '#8E5B1F', settings: '#546E7A', shopping: '#1B8A6B',
  camera: '#37474F', clock: '#1D7BD8', alarm: '#6A4FB5', bell: '#B88716',
  help: '#1D7BD8', bank: '#8E6B1F', chrome: '#1D7BD8', wifi: '#1D7BD8',
  bluetooth: '#1D5FD8', airplane: '#37474F', sun: '#E08A00', volume: '#37474F',
  apps: '#546E7A',
};

type Shape = {
  /** Posición y tamaño en porcentaje del icono (0–100). */
  x: number; y: number; w: number; h: number;
  color?: string;
  radius?: number; // porcentaje del lado menor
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
  if (s.radius !== undefined) base.borderRadius = (s.radius / 100) * Math.min(w, h) * 2;
  if (s.border) {
    base.borderWidth = Math.max(1.5, (s.border / 100) * size);
    base.borderColor = s.borderColor || main;
    if (!s.color) base.backgroundColor = 'transparent';
  }
  return <View key={key} style={base} />;
}

/** Auricular clásico inclinado: arco con los dos extremos gruesos. */
function phoneShapes(c: string): Shape[] {
  return [
    {x: 14, y: 30, w: 72, h: 40, radius: 50, rotate: -38, color: 'transparent', border: 15, borderColor: c},
    {x: 8, y: 8, w: 30, h: 20, radius: 35, rotate: -38},
    {x: 62, y: 72, w: 30, h: 20, radius: 35, rotate: -38},
  ];
}

const SHAPES: Record<string, (c: string) => Shape[]> = {
  phone: phoneShapes,
  whatsapp: c => [
    // Burbuja redonda con colita abajo a la izquierda y auricular dentro.
    {x: 12, y: 8, w: 76, h: 76, radius: 50, color: 'transparent', border: 11, borderColor: c},
    {x: 10, y: 72, w: 26, h: 24, triangle: 'down', color: c, rotate: 18},
    {x: 30, y: 38, w: 40, h: 24, radius: 50, rotate: -38, color: 'transparent', border: 9, borderColor: c},
    {x: 26, y: 24, w: 17, h: 12, radius: 35, rotate: -38},
    {x: 57, y: 64, w: 17, h: 12, radius: 35, rotate: -38},
  ],
  messages: c => [
    // Sobre con la solapa en V.
    {x: 6, y: 22, w: 88, h: 56, radius: 14, color: 'transparent', border: 9, borderColor: c},
    {x: 10, y: 24, w: 44, h: 8, radius: 50, rotate: 32},
    {x: 46, y: 24, w: 44, h: 8, radius: 50, rotate: -32},
  ],
  contacts: c => [
    // Persona: cabeza redonda y hombros.
    {x: 33, y: 8, w: 34, h: 34, radius: 50},
    {x: 14, y: 50, w: 72, h: 44, radius: 50},
    {x: 14, y: 78, w: 72, h: 16, color: '#FFFFFF', opacity: 0},
  ],
  flashlight: c => [
    // Linterna reconstruida: cabezal ancho, lente clara y mango con botón.
    {x: 26, y: 4, w: 48, h: 26, radius: 18},
    {x: 30, y: 8, w: 40, h: 9, radius: 50, color: '#FFF3C4'},
    {x: 34, y: 30, w: 32, h: 10, radius: 20, color: '#8A6D1F'},
    {x: 37, y: 40, w: 26, h: 54, radius: 22},
    {x: 45, y: 52, w: 10, h: 24, radius: 50, color: '#FFF3C4'},
  ],
  gallery: c => [
    // Foto: marco, sol y montañas.
    {x: 8, y: 14, w: 84, h: 72, radius: 14, color: 'transparent', border: 9, borderColor: c},
    {x: 62, y: 24, w: 16, h: 16, radius: 50, color: '#F2B705'},
    {x: 14, y: 46, w: 42, h: 34, triangle: 'up', color: '#3E9B4F'},
    {x: 42, y: 38, w: 46, h: 42, triangle: 'up', color: '#1B8A4B'},
  ],
  calculator: c => [
    {x: 20, y: 6, w: 60, h: 88, radius: 14},
    {x: 30, y: 16, w: 40, h: 16, radius: 20, color: '#FFFFFF'},
    ...[0, 1, 2].flatMap(row =>
      [0, 1, 2].map(col => ({
        x: 30 + col * 16, y: 44 + row * 16, w: 9, h: 9, radius: 50, color: '#FFFFFF',
      } as Shape)),
    ),
  ],
  medicine: c => [
    // Pastilla cápsula en diagonal, mitad de color y mitad clara.
    {x: 10, y: 34, w: 80, h: 34, radius: 50, rotate: -38, color: '#F3C6C2'},
    {x: 10, y: 34, w: 40, h: 34, radius: 50, rotate: -38, color: c},
  ],
  youtube: c => [
    {x: 6, y: 18, w: 88, h: 64, radius: 24},
    {x: 40, y: 34, w: 28, h: 32, triangle: 'right', color: '#FFFFFF'},
  ],
  radio: c => [
    // Radio con antena inclinada, bocina y perillas.
    {x: 34, y: 2, w: 62, h: 7, radius: 50, rotate: -24},
    {x: 88, y: 0, w: 10, h: 10, radius: 50},
    {x: 8, y: 34, w: 84, h: 58, radius: 16, color: 'transparent', border: 9, borderColor: c},
    {x: 18, y: 46, w: 34, h: 34, radius: 50, color: 'transparent', border: 7, borderColor: c},
    {x: 29, y: 57, w: 12, h: 12, radius: 50},
    {x: 64, y: 48, w: 18, h: 8, radius: 50},
    {x: 64, y: 64, w: 18, h: 8, radius: 50},
  ],
  settings: c => [
    // Engranaje: círculo con dientes y centro hueco.
    ...[0, 45, 90, 135, 180, 225, 270, 315].map(deg => ({
      x: 43, y: 2, w: 14, h: 96, radius: 30, rotate: deg, color: c,
    } as Shape)),
    {x: 16, y: 16, w: 68, h: 68, radius: 50},
    {x: 38, y: 38, w: 24, h: 24, radius: 50, color: '#FFFFFF'},
  ],
  shopping: c => [
    // Carrito: canasta, mango y dos ruedas.
    {x: 2, y: 14, w: 20, h: 8, radius: 50, rotate: 24},
    {x: 22, y: 24, w: 66, h: 38, radius: 12, color: 'transparent', border: 9, borderColor: c},
    {x: 36, y: 26, w: 7, h: 34},
    {x: 56, y: 26, w: 7, h: 34},
    {x: 28, y: 78, w: 16, h: 16, radius: 50},
    {x: 66, y: 78, w: 16, h: 16, radius: 50},
  ],
  camera: c => [
    {x: 36, y: 16, w: 28, h: 14, radius: 24},
    {x: 6, y: 28, w: 88, h: 58, radius: 16},
    {x: 32, y: 38, w: 36, h: 36, radius: 50, color: '#FFFFFF'},
    {x: 40, y: 46, w: 20, h: 20, radius: 50, color: '#7FB3D5'},
    {x: 76, y: 36, w: 10, h: 10, radius: 50, color: '#F2B705'},
  ],
  clock: c => [
    {x: 10, y: 10, w: 80, h: 80, radius: 50, color: 'transparent', border: 10, borderColor: c},
    {x: 46, y: 24, w: 8, h: 28, radius: 50},
    {x: 46, y: 46, w: 26, h: 8, radius: 50},
  ],
  alarm: c => [
    // Reloj despertador: campanas arriba, patitas abajo y manecillas.
    {x: 4, y: 6, w: 30, h: 18, radius: 50, rotate: -32},
    {x: 66, y: 6, w: 30, h: 18, radius: 50, rotate: 32},
    {x: 18, y: 20, w: 64, h: 64, radius: 50, color: 'transparent', border: 10, borderColor: c},
    {x: 46, y: 34, w: 8, h: 20, radius: 50},
    {x: 46, y: 48, w: 20, h: 8, radius: 50},
    {x: 20, y: 84, w: 10, h: 14, radius: 50, rotate: 24},
    {x: 70, y: 84, w: 10, h: 14, radius: 50, rotate: -24},
  ],
  bell: c => [
    {x: 44, y: 4, w: 12, h: 12, radius: 50},
    {x: 24, y: 14, w: 52, h: 54, radius: 50},
    {x: 16, y: 62, w: 68, h: 12, radius: 50},
    {x: 40, y: 78, w: 20, h: 20, radius: 50},
  ],
  help: c => [
    {x: 10, y: 10, w: 80, h: 80, radius: 50, color: 'transparent', border: 10, borderColor: c},
  ],
  bank: c => [
    {x: 8, y: 12, w: 84, h: 16, triangle: 'up'},
    {x: 16, y: 36, w: 12, h: 40},
    {x: 44, y: 36, w: 12, h: 40},
    {x: 72, y: 36, w: 12, h: 40},
    {x: 8, y: 80, w: 84, h: 12, radius: 30},
  ],
  chrome: c => [
    {x: 10, y: 10, w: 80, h: 80, radius: 50, color: '#E62117'},
    {x: 34, y: 34, w: 32, h: 32, radius: 50, color: '#1D7BD8', border: 6, borderColor: '#FFFFFF'},
  ],
  wifi: c => [
    {x: 8, y: 22, w: 84, h: 56, radius: 50, color: 'transparent', border: 10, borderColor: c},
    {x: 24, y: 40, w: 52, h: 36, radius: 50, color: 'transparent', border: 10, borderColor: c},
    {x: 42, y: 72, w: 16, h: 16, radius: 50},
    {x: 0, y: 52, w: 100, h: 48, color: '#FFFFFF', opacity: 0},
  ],
  bluetooth: c => [
    {x: 42, y: 4, w: 9, h: 92, radius: 50},
    {x: 42, y: 4, w: 38, h: 9, radius: 50, rotate: 42},
    {x: 42, y: 50, w: 38, h: 9, radius: 50, rotate: -42},
    {x: 42, y: 87, w: 38, h: 9, radius: 50, rotate: -42},
    {x: 42, y: 41, w: 38, h: 9, radius: 50, rotate: 42},
  ],
  airplane: c => [
    {x: 42, y: 6, w: 16, h: 76, radius: 50},
    {x: 6, y: 40, w: 88, h: 16, radius: 50, rotate: 0},
    {x: 26, y: 78, w: 48, h: 12, radius: 50},
  ],
  sun: c => [
    ...[0, 45, 90, 135].map(deg => ({
      x: 45, y: 0, w: 10, h: 100, radius: 50, rotate: deg, color: c,
    } as Shape)),
    {x: 26, y: 26, w: 48, h: 48, radius: 50, color: '#F2B705', border: 5, borderColor: '#FFFFFF'},
  ],
  volume: c => [
    {x: 8, y: 38, w: 22, h: 24, radius: 16},
    {x: 28, y: 22, w: 30, h: 56, triangle: 'right'},
    {x: 58, y: 30, w: 36, h: 40, radius: 50, color: 'transparent', border: 9, borderColor: c},
  ],
  apps: c => [
    ...[0, 1].flatMap(row =>
      [0, 1].map(col => ({
        x: 12 + col * 42, y: 12 + row * 42, w: 34, h: 34, radius: 24, color: c,
      } as Shape)),
    ),
  ],
};

export default function FerIcon({name, size = 64, color}: {name: FerIconName | string; size?: number; color?: string}) {
  const known = (ICON_NAMES as string[]).includes(name) ? (name as FerIconName) : 'apps';
  const main = color || ICON_COLORS[known];
  const shapes = SHAPES[known](main);
  return (
    <View style={{width: size, height: size}} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shapes.map((s, i) => piece(s, size, main, i))}
      {known === 'help' ? (
        <Text style={{position: 'absolute', left: 0, right: 0, top: size * 0.14, textAlign: 'center', fontSize: size * 0.58, fontWeight: '900', color: main}}>?</Text>
      ) : null}
    </View>
  );
}
