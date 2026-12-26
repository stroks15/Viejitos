/**
 * Paleta y medidas visuales de FerOs Abues (contrato visual).
 *
 * Reglas que sigue toda la aplicación:
 * - Dominante (60–70 % de la pantalla): fondo gris azulado muy claro y
 *   tarjetas blancas. La persona mayor distingue cada botón por su tarjeta,
 *   no por bloques de color.
 * - Secundarios: verde y azul de la casa; aparecen en iconos, bandas de
 *   menú y fondos suaves, nunca como texto pequeño sobre color.
 * - Acento (<10 %): ámbar. Solo marca lo importante en ese momento:
 *   la tarjeta seleccionada con el primer toque y la linterna encendida.
 * - Texto siempre oscuro sobre claro (contraste alto); el color va en el
 *   icono, el nombre va en tinta casi negra y en mayúsculas.
 * - Escala normal y compacta: botones grandes para el dedo, sin exagerar
 *   tamaños ni letras; nada de navegación repetida.
 *
 * Los valores coinciden con los que ya usa App.tsx en sus bandas de menú,
 * para que Inicio, los controles rápidos y cada menú se vean de la misma
 * familia. Si se cambia un color, se cambia aquí y en la banda de App.tsx.
 */
export const colores = {
  /** Fondo general de la aplicación (dominante). */
  fondo: '#F3F5F8',
  /** Tarjeta de cada botón (dominante). */
  tarjeta: '#FFFFFF',
  /** Borde suave que separa la tarjeta del fondo. */
  borde: '#DCE3EA',
  /** Texto principal: nombres de botones y títulos. */
  texto: '#17212B',
  /** Texto secundario: subtítulos y ayudas. */
  textoSuave: '#536170',

  /** Verde de la casa: llamar, confirmar, WhatsApp. */
  verde: '#16834A',
  /** Azul de la casa: Inicio, mensajes, internet. */
  azul: '#245C91',
  /** Azul vivo para iconos que deben leerse a tamaño chico. */
  azulIcono: '#1D6FB8',
  /** Gris azulado para iconos neutros (ajustes, cámara, calculadora). */
  pizarra: '#3D5468',

  /** Acento ámbar: selección con el primer toque. */
  acento: '#E8A400',
  /** Fondo cálido de la linterna encendida. */
  encendidoFondo: '#FFF3C4',
  /** Borde de la linterna encendida. */
  encendidoBorde: '#D99A06',
  /** Fondo apenas cálido de la tarjeta seleccionada. */
  seleccionadoFondo: '#FFFBEB',

  /** Peligro: quitar, borrar, emergencias. */
  peligro: '#C0392B',
  /** Fondo suave de peligro (botón QUITAR sin seleccionar). */
  peligroFondo: '#FDECEC',
  /** Texto de peligro sobre fondo suave. */
  peligroTexto: '#9B1C1C',
  /** Éxito / confirmación. */
  exito: '#16834A',

  /**
   * Secundarios por menú: banda y acento de cada pantalla, los mismos que
   * pinta App.tsx en el encabezado de cada menú.
   */
  menus: {
    inicio: {fondo: '#DCEEFF', banda: '#B9D9F7', acento: '#1D5FA8'},
    contactos: {fondo: '#DDF8E9', banda: '#B7EBCB', acento: '#147A45'},
    avisos: {fondo: '#FFF3D6', banda: '#FFE3A3', acento: '#9A6200'},
    videos: {fondo: '#FFE3E0', banda: '#FFC4BC', acento: '#B3261E'},
    configuracion: {fondo: '#E7E4F7', banda: '#CFC6F2', acento: '#4B3A9E'},
    whatsapp: {fondo: '#DFF5E3', banda: '#B9E7C3', acento: '#128C4A'},
  },
} as const;

/** Radios de esquina consistentes: tarjeta grande, control, pastilla. */
export const radios = {
  tarjeta: 26,
  control: 22,
  boton: 16,
  pastilla: 999,
} as const;

/**
 * Sombra suave y única para tarjetas y controles: se despegan del fondo sin
 * verse flotantes. En Android manda `elevation`; el resto es para iOS/web.
 */
export const sombraTarjeta = {
  elevation: 3,
  shadowColor: '#18354D',
  shadowOpacity: 0.12,
  shadowRadius: 10,
  shadowOffset: {width: 0, height: 4},
} as const;

/** Sombra de la tarjeta seleccionada: un poco más marcada, sin exagerar. */
export const sombraSeleccionada = {
  elevation: 6,
  shadowColor: '#8A5A00',
  shadowOpacity: 0.22,
  shadowRadius: 14,
  shadowOffset: {width: 0, height: 6},
} as const;

/**
 * Grosor de trazo de los iconos (en porcentaje del tamaño del icono).
 * Todos los iconos de FerIcon comparten este trazo para verse de la misma
 * familia y leerse igual de bien a 42 que a 82 puntos.
 */
export const trazoIcono = 10;
