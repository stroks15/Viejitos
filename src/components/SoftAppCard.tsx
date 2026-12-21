import React, {useRef} from 'react';
import FerIcon, {type FerIconName} from './FerIcon';
import {Image, Pressable, StyleSheet, Text, Animated, Vibration, View} from 'react-native';

type Props = {
  label: string;
  glyph: string;
  /** Solo colorea el icono de respaldo; la tarjeta siempre es blanca. */
  color: string;
  icon?: string;
  iconName?: FerIconName;
  onPress: () => void;
  /** Seleccionado con el primer toque: borde grueso mientras se escucha su nombre. */
  selected?: boolean;
  /** Modo edición de Inicio: muestra el botón grande «✕ QUITAR». */
  editing?: boolean;
  removeSelected?: boolean;
  onRemove?: () => void;
  large?: boolean;
  /** Estado encendido (linterna): la tarjeta se tiñe de amarillo suave. */
  lit?: boolean;
};

/**
 * Botón de Inicio del rediseño: tarjeta blanca con el icono conocido y el
 * nombre en mayúsculas debajo. Ya no se distinguen las apps por bloques de
 * color; el color va solo en el icono.
 */
export default function SoftAppCard({label, glyph, color, icon, iconName, onPress, selected = false, editing = false, removeSelected = false, onRemove, large = false, lit = false}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const down = () => {
    Vibration.vibrate(12);
    Animated.spring(scale, {toValue: 0.975, useNativeDriver: true, speed: 35, bounciness: 3}).start();
  };
  const up = () => Animated.spring(scale, {toValue: 1, useNativeDriver: true, speed: 30, bounciness: 5}).start();
  return (
    <Animated.View style={[styles.outer, {transform: [{scale}]}]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{selected}}
        onPressIn={down}
        onPressOut={up}
        onPress={onPress}
        style={[styles.card, {backgroundColor: lit ? '#FFF3C4' : '#FFFFFF', minHeight: large ? 138 : 154}, selected && styles.selected]}>
        <View style={styles.iconWell}>
          {iconName ? (
            <FerIcon name={iconName} size={large ? 82 : 68} />
          ) : icon ? (
            <Image source={{uri: icon.startsWith('data:') ? icon : 'data:image/png;base64,' + icon}} style={styles.icon} />
          ) : (
            <Text style={[styles.glyph, {color}]}>{glyph}</Text>
          )}
        </View>
        <Text style={styles.label} numberOfLines={2}>{label.toUpperCase()}</Text>
      </Pressable>
      {editing && onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Quitar ' + label + ' de Inicio'}
          accessibilityState={{selected: removeSelected}}
          onPress={onRemove}
          style={[styles.remove, removeSelected && styles.removeSelected]}>
          <Text style={[styles.removeText, removeSelected && {color: '#FFFFFF'}]}>✕ QUITAR</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {width: '48%', marginBottom: 12},
  card: {
    borderRadius: 24, padding: 14, alignItems: 'center', justifyContent: 'center',
    elevation: 3, shadowColor: '#18354D', shadowOpacity: 0.12, shadowRadius: 10,
    shadowOffset: {width: 0, height: 4}, borderWidth: 1, borderColor: '#DCE3EA',
  },
  selected: {borderWidth: 5, borderColor: '#E8A400'},
  remove: {
    marginTop: 8, minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FDECEC', borderWidth: 3, borderColor: '#C0392B', paddingHorizontal: 8,
  },
  removeSelected: {backgroundColor: '#C0392B', borderColor: '#FFD600', borderWidth: 5},
  removeText: {fontSize: 19, fontWeight: '900', color: '#9B1C1C'},
  iconWell: {width: 84, height: 84, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  icon: {width: 68, height: 68, borderRadius: 17},
  glyph: {fontSize: 55, fontWeight: '900'},
  label: {fontSize: 21, fontWeight: '900', color: '#17212B', textAlign: 'center'},
});
