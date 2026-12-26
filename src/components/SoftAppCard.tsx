import React, {useRef} from 'react';
import FerIcon, {ICON_COLORS, type FerIconName} from './FerIcon';
import {colores, radios, sombraSeleccionada, sombraTarjeta} from '../theme';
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
 * Botón de Inicio del rediseño: tarjeta blanca con el icono conocido sobre
 * un círculo suave de su mismo color y el nombre en mayúsculas debajo.
 * Ya no se distinguen las apps por bloques de color; el color va solo en
 * el icono y su círculo. El acento ámbar marca solo dos cosas: la tarjeta
 * seleccionada con el primer toque y la linterna encendida (ver theme.ts).
 */
export default function SoftAppCard({label, glyph, color, icon, iconName, onPress, selected = false, editing = false, removeSelected = false, onRemove, large = false, lit = false}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const down = () => {
    Vibration.vibrate(12);
    Animated.spring(scale, {toValue: 0.975, useNativeDriver: true, speed: 35, bounciness: 3}).start();
  };
  const up = () => Animated.spring(scale, {toValue: 1, useNativeDriver: true, speed: 30, bounciness: 5}).start();
  // El círculo suave toma el color del icono (o el de respaldo) muy diluido.
  const tinte = iconName ? ICON_COLORS[iconName] : color;
  return (
    <Animated.View style={[styles.outer, {transform: [{scale}]}]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={lit ? label + ', encendida' : label}
        accessibilityState={{selected}}
        onPressIn={down}
        onPressOut={up}
        onPress={onPress}
        style={({pressed}: {pressed: boolean}) => [
          styles.card,
          {
            backgroundColor: lit ? colores.encendidoFondo : selected ? colores.seleccionadoFondo : colores.tarjeta,
            minHeight: large ? 138 : 154,
          },
          lit && styles.lit,
          selected && styles.selected,
          pressed && !selected && !lit && styles.pressed,
        ]}>
        {lit ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>ENCENDIDA</Text>
          </View>
        ) : null}
        <View style={[styles.iconWell, large && styles.iconWellLarge]}>
          <View style={[styles.iconCircle, {backgroundColor: tinte}]} />
          {iconName ? (
            <FerIcon name={iconName} size={large ? 82 : 68} />
          ) : icon ? (
            <Image source={{uri: icon.startsWith('data:') ? icon : 'data:image/png;base64,' + icon}} style={styles.icon} />
          ) : (
            <Text style={[styles.glyph, {color}]}>{glyph}</Text>
          )}
        </View>
        <Text
          style={[styles.label, label.length > 10 && styles.labelLargo, label.length > 13 && styles.labelMuyLargo]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}>
          {label.toUpperCase()}
        </Text>
      </Pressable>
      {editing && onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Quitar ' + label + ' de Inicio'}
          accessibilityState={{selected: removeSelected}}
          onPress={onRemove}
          style={({pressed}: {pressed: boolean}) => [styles.remove, removeSelected && styles.removeSelected, pressed && styles.removePressed]}>
          <Text style={[styles.removeText, removeSelected && {color: '#FFFFFF'}]}>✕ QUITAR</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {width: '48%', marginBottom: 12},
  card: {
    borderRadius: radios.tarjeta, padding: 12, alignItems: 'center', justifyContent: 'center',
    ...sombraTarjeta, borderWidth: 1.5, borderColor: colores.borde,
  },
  // Seleccionado: borde ámbar grueso, fondo apenas cálido y sombra marcada.
  selected: {borderWidth: 5, borderColor: colores.acento, ...sombraSeleccionada},
  // Encendido: fondo amarillo cálido con su borde, sin confundirse con la selección.
  lit: {borderWidth: 3, borderColor: colores.encendidoBorde},
  pressed: {backgroundColor: '#EEF3F8'},
  badge: {
    position: 'absolute', top: 10, right: 10, borderRadius: radios.pastilla,
    backgroundColor: colores.encendidoBorde, paddingHorizontal: 8, paddingVertical: 3,
  },
  badgeText: {fontSize: 11, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.5},
  remove: {
    marginTop: 8, minHeight: 54, borderRadius: radios.boton, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colores.peligroFondo, borderWidth: 3, borderColor: colores.peligro, paddingHorizontal: 8,
    ...sombraTarjeta,
  },
  removeSelected: {backgroundColor: colores.peligro, borderColor: '#FFD600', borderWidth: 5},
  removePressed: {opacity: 0.85},
  removeText: {fontSize: 19, fontWeight: '900', color: colores.peligroTexto, letterSpacing: 0.5},
  iconWell: {width: 88, height: 88, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  iconWellLarge: {width: 96, height: 96},
  // Círculo suave detrás del icono: mismo color, muy diluido (opacidad baja).
  iconCircle: {position: 'absolute', width: '100%', height: '100%', borderRadius: radios.pastilla, opacity: 0.13},
  icon: {width: 68, height: 68, borderRadius: 17},
  glyph: {fontSize: 55, fontWeight: '900'},
  label: {fontSize: 21, lineHeight: 25, fontWeight: '900', color: colores.texto, textAlign: 'center', letterSpacing: 0.3},
  // Nombres largos (CALCULADORA) bajan un paso para caber en una línea
  // sin cambiar el tamaño general ni la cuadrícula.
  labelLargo: {fontSize: 17, lineHeight: 21, letterSpacing: 0.1},
  labelMuyLargo: {fontSize: 15, lineHeight: 19, letterSpacing: 0},
});
