import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import FerIcon, {type FerIconName} from '../components/FerIcon';

type Props = {torchOn: boolean; onAction: (action: string, label: string) => void};

const ITEMS: {id: string; label: string; icon: FerIconName}[] = [
  {id: 'flash', label: 'Linterna', icon: 'flashlight'},
  {id: 'wifi', label: 'Wi-Fi', icon: 'wifi'},
  {id: 'bluetooth', label: 'Bluetooth', icon: 'bluetooth'},
  {id: 'airplane', label: 'Modo avión', icon: 'airplane'},
  {id: 'brightness', label: 'Brillo', icon: 'sun'},
  {id: 'volume', label: 'Volumen', icon: 'volume'},
];

/** Controles rápidos con el mismo estilo del rediseño: tarjeta blanca e icono conocido. */
export default function QuickControls({torchOn, onAction}: Props) {
  return (
    <View style={styles.grid}>
      {ITEMS.map(item => (
        <TouchableOpacity
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={item.id === 'flash' && torchOn ? 'Linterna encendida' : item.label}
          style={[styles.tile, {backgroundColor: item.id === 'flash' && torchOn ? '#FFF3C4' : '#FFFFFF'}]}
          onPress={() => onAction(item.id, item.id === 'flash' && torchOn ? 'Apagar linterna' : item.label)}>
          <FerIcon name={item.icon} size={44} />
          <Text style={styles.label}>{item.id === 'flash' && torchOn ? 'Linterna encendida' : item.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8},
  tile: {
    width: '31%', minHeight: 100, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    padding: 8, elevation: 3, borderWidth: 1, borderColor: '#DCE3EA',
  },
  label: {fontSize: 15, fontWeight: '900', color: '#17212B', textAlign: 'center', marginTop: 4},
});
