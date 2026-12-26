import React, {useEffect, useRef, useState} from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
} from 'react-native';

/** Alto fijo del indicador inferior (texto + botones grandes). */
const FOOTER_HEIGHT = 92;
/** Deslizamiento vertical mínimo, en píxeles, para cambiar de página. */
const SWIPE_THRESHOLD = 60;

/**
 * Pantalla paginada sin desplazamiento: muestra UNA página completa de
 * elementos, nunca la anterior/siguiente ni elementos a medias.
 *
 * El padre debe darle un alto acotado (por ejemplo `style={{flex: 1}}`
 * dentro de un contenedor con alto, o un `height` concreto): el componente
 * mide ese alto con onLayout y calcula cuántas filas enteras caben.
 *
 * perPage = max(columns, floor((altoDisponible - altoIndicador) /
 *           (itemHeight + gap)) * columns)
 *
 * Si todos los elementos caben en el alto disponible sin indicador, se
 * muestran todos en una sola página y no aparece el indicador.
 *
 * Cada elemento se dibuja dentro de una celda de `itemHeight` de alto y
 * ancho repartido entre columnas; `renderItem` debería llenar su celda
 * (por ejemplo con `flex: 1`).
 *
 * Deslizar hacia abajo avanza una página completa y hacia arriba regresa;
 * también hay botones grandes «Ver más ↓» y «Volver ↑». Al cambiar de
 * página por gesto o botón se anuncia «Página X de Y» con onSpeak.
 * Cambiar `resetKey` vuelve a la página 1 sin anunciar.
 */
export default function PagedScreen<T>(props: {
  items: T[];
  itemHeight: number;
  columns?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  keyExtractor: (item: T, index: number) => string;
  onSpeak?: (s: string) => void;
  resetKey?: string | number;
  empty?: React.ReactNode;
  gap?: number;
  style?: any;
}) {
  const {
    items,
    itemHeight,
    columns = 1,
    renderItem,
    keyExtractor,
    onSpeak,
    resetKey,
    empty,
    gap = 12,
    style,
  } = props;

  const cols = Math.max(1, Math.floor(columns) || 1);
  const safeGap = Math.max(0, gap);
  const safeItemHeight = Math.max(1, itemHeight);

  const [height, setHeight] = useState(0);
  const [page, setPage] = useState(0);

  // Cambiar resetKey (por ejemplo, una búsqueda nueva) vuelve a la página 1.
  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  const rowsAll = Math.ceil(items.length / cols);
  const fitsAll =
    height > 0 &&
    rowsAll > 0 &&
    rowsAll * safeItemHeight + (rowsAll - 1) * safeGap <= height;
  const rowsPerPage =
    height > 0
      ? Math.max(1, Math.floor((height - FOOTER_HEIGHT) / (safeItemHeight + safeGap)))
      : 1;
  const perPage = fitsAll ? items.length : rowsPerPage * cols;
  const totalPages =
    items.length === 0 ? 1 : Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(page, totalPages - 1);
  const isLast = currentPage >= totalPages - 1;

  // Si los elementos se acortan (o crece el alto y caben más por página),
  // la página actual se ajusta a la última válida, sin anunciar.
  useEffect(() => {
    if (page > totalPages - 1) {
      setPage(totalPages - 1);
    }
  }, [page, totalPages]);

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(next, totalPages - 1));
    if (target === currentPage) {
      return;
    }
    setPage(target);
    onSpeak?.(`Página ${target + 1} de ${totalPages}`);
  };

  // El gesto se crea una sola vez y siempre llama a la navegación vigente.
  const navigateRef = useRef<(delta: number) => void>(() => {});
  navigateRef.current = (delta: number) => goTo(currentPage + delta);
  const canPageRef = useRef(false);
  canPageRef.current = totalPages > 1;

  const panResponder = useRef(
    PanResponder.create({
      // Nunca pelea con los toques: solo reclama el gesto cuando ya es un
      // deslizamiento vertical claro (más vertical que horizontal).
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt: GestureResponderEvent, gesture: PanResponderGestureState) =>
        canPageRef.current &&
        Math.abs(gesture.dy) > 18 &&
        Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.5,
      onMoveShouldSetPanResponderCapture: (_evt: GestureResponderEvent, gesture: PanResponderGestureState) =>
        canPageRef.current &&
        Math.abs(gesture.dy) > 18 &&
        Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_evt: GestureResponderEvent, gesture: PanResponderGestureState) => {
        if (gesture.dy >= SWIPE_THRESHOLD) {
          // Deslizar hacia abajo: página siguiente completa.
          navigateRef.current(1);
        } else if (gesture.dy <= -SWIPE_THRESHOLD) {
          // Deslizar hacia arriba: página anterior completa.
          navigateRef.current(-1);
        }
      },
    }),
  ).current;

  const onLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    if (Math.abs(nextHeight - height) > 0.5) {
      setHeight(nextHeight);
    }
  };

  const pageStart = currentPage * perPage;
  const pageItems = items.slice(pageStart, pageStart + perPage);
  const rows: {item: T; index: number}[][] = [];
  for (let i = 0; i < pageItems.length; i += cols) {
    rows.push(
      pageItems
        .slice(i, i + cols)
        .map((item, offset) => ({item, index: pageStart + i + offset})),
    );
  }

  return (
    <View
      style={[s.wrap, {minHeight: safeItemHeight}, style]}
      onLayout={onLayout}
      {...panResponder.panHandlers}>
      {items.length === 0 ? (
        (empty ?? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyText}>No hay nada aquí todavía.</Text>
          </View>
        ))
      ) : height === 0 ? (
        // Todavía sin medir: no se dibuja nada a medias.
        <View style={s.rows} />
      ) : (
        <View style={[s.rows, {gap: safeGap}]}>
          {rows.map((row, rowIndex) => (
            <View
              key={'row-' + rowIndex}
              style={[s.row, {height: safeItemHeight, gap: safeGap}]}>
              {row.map(({item, index}) => (
                <View key={keyExtractor(item, index)} style={s.cell}>
                  {renderItem(item, index)}
                </View>
              ))}
              {/* Huecos para que la última fila conserve el ancho de columna. */}
              {Array.from({length: cols - row.length}, (_, i) => (
                <View key={'hueco-' + i} style={s.cell} />
              ))}
            </View>
          ))}
        </View>
      )}

      {totalPages > 1 && height > 0 ? (
        <View style={s.footer}>
          <View style={s.footerTexts}>
            <Text style={s.hint} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {isLast
                ? 'Desliza hacia arriba para volver'
                : 'Desliza hacia abajo para ver más ↓'}
            </Text>
            <Text style={s.pageText} accessibilityLiveRegion="polite">
              Página {currentPage + 1} de {totalPages}
            </Text>
          </View>
          <View style={s.footerButtons}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                currentPage === 0
                  ? `Volver. Ya estás en la página 1 de ${totalPages}`
                  : `Volver a la página anterior. Estás en la página ${currentPage + 1} de ${totalPages}`
              }
              accessibilityState={{disabled: currentPage === 0}}
              disabled={currentPage === 0}
              style={[
                s.button,
                s.backButton,
                currentPage === 0 ? s.buttonDisabled : null,
              ]}
              onPress={() => goTo(currentPage - 1)}>
              <Text style={[s.buttonText, s.backButtonText]}>Volver ↑</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                isLast
                  ? `Ver más. Ya estás en la última página, la ${totalPages} de ${totalPages}`
                  : `Ver más. Ir a la página ${currentPage + 2} de ${totalPages}`
              }
              accessibilityState={{disabled: isLast}}
              disabled={isLast}
              style={[s.button, s.nextButton, isLast ? s.buttonDisabled : null]}
              onPress={() => goTo(currentPage + 1)}>
              <Text style={[s.buttonText, s.nextButtonText]}>Ver más ↓</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  // Sin flex propio: el alto lo manda el padre vía style (flex: 1 o height),
  // para que un height explícito no quede anulado por flexBasis.
  wrap: {},
  rows: {flex: 1},
  row: {flexDirection: 'row'},
  cell: {flex: 1},
  emptyWrap: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16},
  emptyText: {color: '#5A6B72', fontSize: 18, fontWeight: '700', textAlign: 'center'},
  footer: {height: FOOTER_HEIGHT, paddingTop: 8, gap: 8},
  footerTexts: {flexDirection: 'row', alignItems: 'center', gap: 10},
  hint: {flex: 1, color: '#5A6B72', fontSize: 15, fontWeight: '700'},
  pageText: {
    color: '#0D5C5C',
    backgroundColor: '#DDEEEA',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontSize: 15,
    fontWeight: '900',
  },
  footerButtons: {flexDirection: 'row', gap: 10},
  button: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  backButton: {backgroundColor: '#FFF7E8', borderColor: '#0D5C5C'},
  nextButton: {backgroundColor: '#FF6B35', borderColor: '#FF6B35'},
  buttonDisabled: {opacity: 0.4},
  buttonText: {fontSize: 19, fontWeight: '900'},
  backButtonText: {color: '#0D5C5C'},
  nextButtonText: {color: '#FFFFFF'},
});
