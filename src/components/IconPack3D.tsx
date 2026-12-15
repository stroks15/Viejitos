import React from 'react';
import FerIcon, {ICON_NAMES, type FerIconName} from './FerIcon';

/**
 * Compatibilidad: el paquete de iconos anterior (glifos sobre bloques de
 * color) quedó sustituido por FerIcon, iconos conocidos dibujados con
 * formas. Se conserva este módulo para no romper importaciones viejas.
 */
export {ICON_NAMES};
export type {FerIconName};

export default function IconPack3D({name, size = 64}: {name: FerIconName; size?: number}) {
  return <FerIcon name={name} size={size} />;
}
