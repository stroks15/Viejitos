import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import FerIcon, {ICON_COLORS, type FerIconName} from '../components/FerIcon';
import {colores, radios, sombraTarjeta} from '../theme';

type Props = {torchOn: boolean; onAction: (action: string, label: string) => void};

const ITEMS: {id: string; label: string; icon: FerIconName}[] = [
  {id: 'flash', label: 'Linterna', icon: 'flashlight'},
  {id: 'wifi', label: 'Wi-Fi', icon: 'wifi'},
  {id: 'bluetooth', label: 'Bluetooth', icon: 'bluetooth'},
  {id: 'airplane', label: 'Modo avión', icon: 'airplane'},
  {id: 'brightness', label: 'Brillo', icon: 'sun'},
  {id: 'volume', label: 'Volumen', icon: 'volume'},
];

/**
 * Controles rápidos con el mismo lenguaje visual de Inicio: tarjeta blanca,
 * icono conocido sobre un círculo suave de su color y nombre debajo.
 * La linterna encendida se tiñe de amarillo cálido, igual que en Inicio.
 */
export default function QuickControls({torchOn, onAction}: Props) {
  return (
    <View style={styles.grid}>
      {ITEMS.map(item => {
        const encendida = item.id === 'flash' && torchOn;
        return (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={encendida ? 'Linterna encendida' : item.label}
            accessibilityState={{selected: encendida}}
            activeOpacity={0.75}
            style={[styles.tile, encendida && styles.tileLit]}
            onPress={() => onAction(item.id, encendida ? 'Apagar linterna' : item.label)}>
            <View style={styles.iconWell}>
              <View style={[styles.iconCircle, {backgroundColor: ICON_COLORS[item.icon]}]} />
              <FerIcon name={item.icon} size={44} />
            </View>
            <Text style={styles.label} numberOfLines={2}>{encendida ? 'Linterna encendida' : item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10},
  tile: {
    width: '31%', minHeight: 106, borderRadius: radios.control, alignItems: 'center', justifyContent: 'center',
    padding: 8, backgroundColor: colores.tarjeta, borderWidth: 1.5, borderColor: colores.borde,
    ...sombraTarjeta,
  },
  tileLit: {backgroundColor: colores.encendidoFondo, borderWidth: 3, borderColor: colores.encendidoBorde},
  iconWell: {width: 60, height: 60, alignItems: 'center', justifyContent: 'center', marginBottom: 4},
  // Círculo suave detrás del icono: mismo color, muy diluido (opacidad baja).
  iconCircle: {position: 'absolute', width: '100%', height: '100%', borderRadius: radios.pastilla, opacity: 0.13},
  label: {fontSize: 16, lineHeight: 19, fontWeight: '900', color: colores.texto, textAlign: 'center'},
});
