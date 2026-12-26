import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PRODUCTOS_MEXICANOS} from '../data/productosMexicanos';
import PagedScreen from '../components/PagedScreen';

type Item = {id: string; name: string; qty: number; price: number; bought: boolean};
type Suggestion = {name: string; fromHistory: boolean};

const KEY = 'feros.shopping.v1';
const MAX_PESOS = 2000;
const MAX_SUGGESTIONS = 8;
const MAX_HISTORY = 200;

// Compara sin acentos ni mayúsculas: "jamon" encuentra "Jamón".
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function moneyText(pesos: number, centavos: number): string {
  return '$' + pesos + '.' + String(centavos).padStart(2, '0');
}

function speakAmount(
  onSpeak: ((s: string) => void) | undefined,
  prefix: string,
  pesos: number,
  centavos: number,
) {
  const pesosText = pesos + (pesos === 1 ? ' peso' : ' pesos');
  const centavosText =
    centavos === 0
      ? 'sin centavos'
      : 'con ' + centavos + (centavos === 1 ? ' centavo' : ' centavos');
  onSpeak?.(prefix + ': ' + pesosText + ' ' + centavosText);
}

function splitAmount(amount: number): {pesos: number; centavos: number} {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  let pesos = Math.floor(safe);
  let centavos = Math.round((safe - pesos) * 100);
  if (centavos >= 100) {
    pesos += 1;
    centavos -= 100;
  }
  return {pesos, centavos};
}

/**
 * Una barra deslizable grande (sin dependencias: PanResponder de React Native).
 * El valor sale de la posición del dedo en la pista, redondeado al entero,
 * así que avanza de uno en uno. La zona táctil mide 64 de alto.
 */
function SliderBar({
  label,
  value,
  max,
  valueText,
  minusLabel,
  plusLabel,
  canMinus,
  canPlus,
  onChange,
  onStep,
  onRelease,
  onSlideAnnounce,
  onDragState,
}: {
  label: string;
  value: number;
  max: number;
  valueText: string;
  minusLabel: string;
  plusLabel: string;
  canMinus: boolean;
  canPlus: boolean;
  onChange: (value: number) => void;
  onStep: (delta: number) => void;
  onRelease: () => void;
  onSlideAnnounce?: (value: number) => void;
  onDragState: (dragging: boolean) => void;
}) {
  const widthRef = useRef(0);
  const lastValueRef = useRef(value);
  const lastAnnounceRef = useRef(0);
  const propsRef = useRef({value, max, onChange, onRelease, onSlideAnnounce, onDragState});
  propsRef.current = {value, max, onChange, onRelease, onSlideAnnounce, onDragState};

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event: GestureResponderEvent) => {
        propsRef.current.onDragState(true);
        moveTo(event.nativeEvent.locationX);
      },
      onPanResponderMove: (event: GestureResponderEvent) => {
        moveTo(event.nativeEvent.locationX);
      },
      onPanResponderRelease: () => {
        propsRef.current.onDragState(false);
        propsRef.current.onRelease();
      },
      onPanResponderTerminate: () => {
        propsRef.current.onDragState(false);
        propsRef.current.onRelease();
      },
    }),
  ).current;

  // El dedo puede caer en cualquier punto de la pista: se convierte su
  // posición a un valor entero entre 0 y el máximo.
  function moveTo(locationX: number) {
    const width = widthRef.current;
    if (width <= 0) {
      return;
    }
    const pad = 22; // aire a los lados para que el círculo no se salga
    const ratio = Math.min(1, Math.max(0, (locationX - pad) / (width - pad * 2)));
    const next = Math.round(ratio * propsRef.current.max);
    if (next === lastValueRef.current) {
      return;
    }
    lastValueRef.current = next;
    propsRef.current.onChange(next);
    // Anuncia el peso entero al deslizar, pero sin saturar la voz:
    // como mucho una vez cada 800 ms; el monto final se dice al soltar.
    const now = Date.now();
    if (propsRef.current.onSlideAnnounce && now - lastAnnounceRef.current >= 800) {
      lastAnnounceRef.current = now;
      propsRef.current.onSlideAnnounce(next);
    }
  }

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  const ratio = Math.min(1, Math.max(0, value / max));

  return (
    <View style={s.sliderBlock}>
      <View style={s.sliderHeader}>
        <Text style={s.sliderLabel}>{label}</Text>
        <Text style={s.sliderValue}>{valueText}</Text>
      </View>
      <View style={s.sliderRow}>
        <TouchableOpacity
          style={[s.step, !canMinus && s.stepDisabled]}
          disabled={!canMinus}
          accessibilityLabel={minusLabel}
          onPress={() => onStep(-1)}>
          <Text style={s.stepText}>−</Text>
        </TouchableOpacity>
        <View
          style={s.trackTouch}
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{min: 0, max, now: Math.min(value, max)}}
          accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
          onAccessibilityAction={(event: AccessibilityActionEvent) => {
            onStep(event.nativeEvent.actionName === 'increment' ? 1 : -1);
          }}
          onLayout={(event: LayoutChangeEvent) => {
            widthRef.current = event.nativeEvent.layout.width;
          }}
          {...panResponder.panHandlers}>
          <View pointerEvents="none" style={s.trackInner}>
            <View style={s.trackBase}>
              <View style={[s.trackFill, {width: `${ratio * 100}%`}]} />
            </View>
            <View style={[s.thumb, {left: `${ratio * 100}%`}]} />
          </View>
        </View>
        <TouchableOpacity
          style={[s.step, !canPlus && s.stepDisabled]}
          disabled={!canPlus}
          accessibilityLabel={plusLabel}
          onPress={() => onStep(1)}>
          <Text style={s.stepText}>＋</Text>
        </TouchableOpacity>
      </View>
      <View style={s.sliderEnds}>
        <Text style={s.sliderEndText}>0</Text>
        <Text style={s.sliderEndText}>{max}</Text>
      </View>
    </View>
  );
}

/**
 * Monto sin teclear: una barra para los pesos (0 a 2000, de uno en uno)
 * y otra para los centavos (0 a 99, de uno en uno), con botones −/+ de apoyo.
 */
function MoneyPicker({
  title,
  announcePrefix,
  pesos,
  centavos,
  showAmount = true,
  onChange,
  onSpeak,
  onDragState,
}: {
  title?: string;
  announcePrefix: string;
  pesos: number;
  centavos: number;
  showAmount?: boolean;
  onChange: (pesos: number, centavos: number) => void;
  onSpeak?: (s: string) => void;
  onDragState: (dragging: boolean) => void;
}) {
  // Último monto conocido, para anunciar el valor exacto al soltar la barra
  // aunque React todavía no haya repintado.
  const latestRef = useRef({pesos, centavos});
  latestRef.current = {pesos, centavos};

  const change = (nextPesos: number, nextCentavos: number) => {
    latestRef.current = {pesos: nextPesos, centavos: nextCentavos};
    onChange(nextPesos, nextCentavos);
  };

  const announce = () => {
    speakAmount(onSpeak, announcePrefix, latestRef.current.pesos, latestRef.current.centavos);
  };

  const stepPesos = (delta: number) => {
    const current = latestRef.current;
    const next =
      delta > 0
        ? Math.min(MAX_PESOS, current.pesos + 1)
        : Math.max(0, current.pesos - 1);
    if (next === current.pesos) {
      return;
    }
    change(next, current.centavos);
    speakAmount(onSpeak, announcePrefix, next, current.centavos);
  };

  const stepCentavos = (delta: number) => {
    const current = latestRef.current;
    const total = current.pesos * 100 + current.centavos + delta;
    const capped = Math.min(MAX_PESOS * 100 + 99, Math.max(0, total));
    if (capped === current.pesos * 100 + current.centavos) {
      return;
    }
    const nextPesos = Math.floor(capped / 100);
    const nextCentavos = capped % 100;
    change(nextPesos, nextCentavos);
    speakAmount(onSpeak, announcePrefix, nextPesos, nextCentavos);
  };

  return (
    <View>
      {title ? <Text style={s.label}>{title}</Text> : null}
      {showAmount ? <Text style={s.amount}>{moneyText(pesos, centavos)}</Text> : null}
      <SliderBar
        label="PESOS"
        value={pesos}
        max={MAX_PESOS}
        valueText={'$' + pesos}
        minusLabel="Quitar un peso"
        plusLabel="Agregar un peso"
        canMinus={pesos > 0}
        canPlus={pesos < MAX_PESOS}
        onChange={value => change(value, latestRef.current.centavos)}
        onStep={stepPesos}
        onRelease={announce}
        onSlideAnnounce={value =>
          onSpeak?.(value + (value === 1 ? ' peso' : ' pesos'))
        }
        onDragState={onDragState}
      />
      <SliderBar
        label="CENTAVOS"
        value={centavos}
        max={99}
        valueText={centavos + '¢'}
        minusLabel="Quitar un centavo"
        plusLabel="Agregar un centavo"
        canMinus={pesos > 0 || centavos > 0}
        canPlus={pesos < MAX_PESOS || centavos < 99}
        onChange={value => change(latestRef.current.pesos, value)}
        onStep={stepCentavos}
        onRelease={announce}
        onDragState={onDragState}
      />
      <Text style={s.hint}>Desliza las barras o toca − y ＋ para ajustar de uno en uno.</Text>
    </View>
  );
}

export default function ShoppingList({
  onSpeak,
  onDictate,
  onSelectTap,
  selectedItem,
}: {
  onSpeak?: (s: string) => void;
  onDictate?: () => Promise<string>;
  onSelectTap?: (key: string, label: string, fn: () => void) => void;
  selectedItem?: string | null;
}) {
  const selectTap = onSelectTap || ((_k: string, _l: string, fn: () => void) => fn());
  const [budget, setBudget] = useState('500');
  const [items, setItems] = useState<Item[]>([]);
  // Historial de nombres ya agregados: se guarda junto a la lista en la misma
  // clave y se conserva aunque el producto se quite o se empiece otra compra.
  const [history, setHistory] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [pricePesos, setPricePesos] = useState(0);
  const [priceCentavos, setPriceCentavos] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState(1);
  const [editPesos, setEditPesos] = useState(0);
  const [editCentavos, setEditCentavos] = useState(0);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const warned = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const v = JSON.parse(raw);
          let loadedItems: Item[] = [];
          if (v && Array.isArray(v.items)) {
            loadedItems = v.items.filter(
              (x: any) =>
                x &&
                typeof x.id === 'string' &&
                typeof x.name === 'string' &&
                typeof x.qty === 'number' &&
                Number.isFinite(x.qty) &&
                typeof x.price === 'number' &&
                Number.isFinite(x.price) &&
                typeof x.bought === 'boolean',
            );
            setItems(loadedItems);
          }
          if (v && typeof v.budget === 'string') {
            setBudget(v.budget);
          }
          const storedHistory: string[] =
            v && Array.isArray(v.history)
              ? v.history.filter((x: any) => typeof x === 'string' && x.trim())
              : [];
          // Las listas guardadas antes no traían historial: se siembra con
          // los nombres que ya están en la lista.
          const merged: string[] = [];
          const seen = new Set<string>();
          for (const entry of [...storedHistory, ...loadedItems.map(x => x.name)]) {
            const key = normalize(entry);
            if (key && !seen.has(key)) {
              seen.add(key);
              merged.push(entry.trim());
            }
          }
          setHistory(merged.slice(0, MAX_HISTORY));
        }
      } catch {
        setItems([]);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (loaded) {
      AsyncStorage.setItem(KEY, JSON.stringify({budget, items, history})).catch(() => {});
    }
  }, [loaded, budget, items, history]);

  const total = useMemo(
    () => items.filter(x => x.bought).reduce((sum, x) => sum + x.qty * x.price, 0),
    [items],
  );
  const limit = Math.max(0, Number(budget) || 0);
  const remaining = limit - total;
  const price = pricePesos + priceCentavos / 100;
  const subtotal = qty * price;
  const budgetParts = splitAmount(limit);

  useEffect(() => {
    if (remaining < 0 && !warned.current) {
      warned.current = true;
      onSpeak?.('Cuidado, ya pasaste tu presupuesto');
    }
    if (remaining >= 0) {
      warned.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  // Autopredicción: primero lo que la persona ya agregó antes, luego los
  // productos del catálogo que empiezan con lo escrito y al final las
  // coincidencias internas. Sin distinguir acentos ni mayúsculas.
  const suggestions = useMemo<Suggestion[]>(() => {
    const query = normalize(name);
    if (!showSuggestions || query.length === 0) {
      return [];
    }
    const seen = new Set<string>([query]); // no repetir lo ya escrito tal cual
    const result: Suggestion[] = [];
    const push = (candidate: string, fromHistory: boolean) => {
      const key = normalize(candidate);
      if (!seen.has(key) && result.length < MAX_SUGGESTIONS) {
        seen.add(key);
        result.push({name: candidate, fromHistory});
      }
    };
    const historyStart: string[] = [];
    const historyInside: string[] = [];
    for (const entry of history) {
      const key = normalize(entry);
      if (key.startsWith(query)) {
        historyStart.push(entry);
      } else if (key.includes(query)) {
        historyInside.push(entry);
      }
    }
    historyStart.forEach(entry => push(entry, true));
    historyInside.forEach(entry => push(entry, true));

    const catalogStart: string[] = [];
    const catalogWordStart: string[] = [];
    const catalogInside: string[] = [];
    for (const product of PRODUCTOS_MEXICANOS) {
      const key = normalize(product);
      if (key.startsWith(query)) {
        catalogStart.push(product);
      } else if (key.split(' ').some(word => word.startsWith(query))) {
        catalogWordStart.push(product);
      } else if (key.includes(query)) {
        catalogInside.push(product);
      }
    }
    // Dentro del catálogo, primero los nombres más cortos: son la
    // compleción más sencilla de lo que la persona va escribiendo.
    const byLength = (a: string, b: string) => a.length - b.length;
    catalogStart.sort(byLength).forEach(product => push(product, false));
    catalogWordStart.sort(byLength).forEach(product => push(product, false));
    catalogInside.sort(byLength).forEach(product => push(product, false));
    return result;
  }, [name, history, showSuggestions]);

  const rememberName = (productName: string) => {
    const key = normalize(productName);
    setHistory(prev =>
      [productName, ...prev.filter(entry => normalize(entry) !== key)].slice(0, MAX_HISTORY),
    );
  };

  const add = () => {
    const productName = name.trim();
    if (!productName) {
      Alert.alert('Producto', 'Escribe el nombre del producto.');
      return;
    }
    setItems(v => [
      {id: String(Date.now()), name: productName, qty, price, bought: true},
      ...v,
    ]);
    rememberName(productName);
    onSpeak?.(productName + ' agregado a la cuenta');
    setName('');
    setShowSuggestions(false);
    setQty(1);
    setPricePesos(0);
    setPriceCentavos(0);
  };

  const startEdit = (item: Item) => {
    const parts = splitAmount(item.price);
    setEditingId(item.id);
    setEditQty(Math.max(1, item.qty));
    setEditPesos(parts.pesos);
    setEditCentavos(parts.centavos);
  };

  const saveEdit = (item: Item) => {
    onSpeak?.(item.name + ' guardado');
    setItems(v =>
      v.map(x =>
        x.id === item.id
          ? {...x, qty: Math.max(1, editQty), price: editPesos + editCentavos / 100}
          : x,
      ),
    );
    setEditingId(null);
  };

  const onDragState = (dragging: boolean) => setScrollEnabled(!dragging);

  // Tarjeta de un producto de la lista. Se usa paginada (pantallas
  // completas) y, solo mientras se edita un producto, sin paginar: el
  // editor con las barras de pesos/centavos y GUARDAR mide más de 600 de
  // alto y no cabe en una página; al guardar o cancelar vuelve el paginado.
  const renderShoppingItem = (item: Item) => (
    <View style={[s.item, editingId ? null : {flex: 1, marginBottom: 0}]}>
              <View style={s.itemRow}>
                <TouchableOpacity
                  style={s.itemMain}
                  accessibilityLabel={
                    item.name + (item.bought ? ', comprado. Tocar para desmarcar' : ', sin comprar. Tocar para marcar comprado')
                  }
                  onPress={() => {
                    onSpeak?.(item.name + (item.bought ? ' sin comprar' : ' comprado'));
                    setItems(v =>
                      v.map(x => (x.id === item.id ? {...x, bought: !x.bought} : x)),
                    );
                  }}>
                  <Text style={[s.itemName, item.bought && s.strike]}>
                    {item.bought ? '✓ ' : ''}
                    {item.name}
                  </Text>
                  <Text style={s.meta}>
                    {item.qty} × $ {item.price.toFixed(2)} = $ {(item.qty * item.price).toFixed(2)}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    onSpeak?.('Editar ' + item.name);
                    startEdit(item);
                  }}
                  style={s.small}
                  accessibilityLabel={'Editar ' + item.name}>
                  <Text style={s.smallText}>EDITAR</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    selectTap('shop-delete:' + item.id, 'Quitar ' + item.name + ' de la lista', () =>
                      setItems(v => v.filter(x => x.id !== item.id)),
                    )
                  }
                  style={[
                    s.small,
                    s.deleteButton,
                    selectedItem === 'shop-delete:' + item.id
                      ? {borderWidth: 3, borderColor: '#E8A400'}
                      : null,
                  ]}
                  accessibilityLabel={'Quitar ' + item.name + ' de la lista'}>
                  <Text style={s.smallText}>✕</Text>
                </TouchableOpacity>
              </View>
              {editingId === item.id ? (
                <View style={s.editBox}>
                  <Text style={s.label}>PIEZAS</Text>
                  <View style={s.row}>
                    <TouchableOpacity
                      style={s.step}
                      accessibilityLabel="Quitar una pieza"
                      onPress={() => {
                        const q = Math.max(1, editQty - 1);
                        onSpeak?.(q + (q === 1 ? ' pieza' : ' piezas'));
                        setEditQty(q);
                      }}>
                      <Text style={s.stepText}>−</Text>
                    </TouchableOpacity>
                    <Text style={s.qty}>{editQty}</Text>
                    <TouchableOpacity
                      style={s.step}
                      accessibilityLabel="Agregar una pieza"
                      onPress={() => {
                        onSpeak?.(editQty + 1 + ' piezas');
                        setEditQty(v => v + 1);
                      }}>
                      <Text style={s.stepText}>＋</Text>
                    </TouchableOpacity>
                  </View>
                  <MoneyPicker
                    title="PRECIO POR PIEZA"
                    announcePrefix={'Precio de ' + item.name}
                    pesos={editPesos}
                    centavos={editCentavos}
                    onChange={(pesos, centavos) => {
                      setEditPesos(pesos);
                      setEditCentavos(centavos);
                    }}
                    onSpeak={onSpeak}
                    onDragState={onDragState}
                  />
                  <View style={s.editButtons}>
                    <TouchableOpacity
                      style={[s.add, s.editButton]}
                      accessibilityLabel={'Guardar cambios de ' + item.name}
                      onPress={() => saveEdit(item)}>
                      <Text style={s.addText}>GUARDAR</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.secondaryButton, s.editButton]}
                      accessibilityLabel="Cancelar edición"
                      onPress={() => {
                        onSpeak?.('Edición cancelada');
                        setEditingId(null);
                      }}>
                      <Text style={s.secondaryButtonText}>CANCELAR</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
  );

  return (
    <ScrollView
      scrollEnabled={scrollEnabled}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={s.container}>
      <View style={s.card}>
        <Text style={s.heading}>PRESUPUESTO MÁXIMO</Text>
        <Text style={s.amount}>{moneyText(budgetParts.pesos, budgetParts.centavos)}</Text>
        <Text style={s.label}>TOTAL GASTADO</Text>
        <Text style={s.total}>$ {total.toFixed(2)}</Text>
        <Text
          style={[
            s.remaining,
            {
              color:
                remaining < 0 ? '#C62828' : remaining < limit * 0.2 ? '#D97706' : '#16834A',
            },
          ]}>
          DISPONIBLE: $ {remaining.toFixed(2)}
        </Text>
        {remaining < 0 ? (
          <Text style={s.warning}>⚠ CUIDADO, YA PASASTE TU PRESUPUESTO</Text>
        ) : null}
        <TouchableOpacity
          style={s.secondaryButton}
          accessibilityLabel={
            budgetOpen ? 'Terminar de cambiar el presupuesto' : 'Cambiar el presupuesto máximo'
          }
          onPress={() => {
            onSpeak?.(
              budgetOpen
                ? 'Presupuesto guardado'
                : 'Cambiar presupuesto máximo. Desliza las barras de pesos y centavos.',
            );
            setBudgetOpen(v => !v);
          }}>
          <Text style={s.secondaryButtonText}>
            {budgetOpen ? '✓ LISTO' : 'CAMBIAR PRESUPUESTO'}
          </Text>
        </TouchableOpacity>
        {budgetOpen ? (
          <MoneyPicker
            announcePrefix="Presupuesto máximo"
            pesos={budgetParts.pesos}
            centavos={budgetParts.centavos}
            showAmount={false}
            onChange={(pesos, centavos) =>
              setBudget((pesos + centavos / 100).toFixed(2))
            }
            onSpeak={onSpeak}
            onDragState={onDragState}
          />
        ) : null}
      </View>

      <View style={s.card}>
        <Text style={s.heading}>AGREGAR PRODUCTO</Text>
        <View style={s.nameRow}>
          <TextInput
            value={name}
            onChangeText={(text: string) => {
              setName(text);
              setShowSuggestions(true);
            }}
            placeholder="Nombre (ej. Leche)"
            placeholderTextColor="#7A93A5"
            style={[s.input, s.nameInput]}
            accessibilityLabel="Nombre del producto"
          />
          <TouchableOpacity
            style={[s.step, s.micButton]}
            accessibilityLabel="Dictar producto por voz"
            onPress={async () => {
              onSpeak?.('Dictar producto');
              try {
                const value = await onDictate?.();
                if (value) {
                  setName(value);
                  setShowSuggestions(true);
                }
              } catch {
                Alert.alert('Dictado', 'No se pudo iniciar el dictado por voz.');
              }
            }}>
            <Text style={s.stepText}>🎙</Text>
          </TouchableOpacity>
        </View>
        {suggestions.length > 0 ? (
          <View>
            <Text style={s.label}>¿ES UNO DE ESTOS? TOCA PARA COMPLETAR</Text>
            <View style={{height: Math.min(360, suggestions.length * 82 - 10)}}>
              <PagedScreen style={{flex:1}}
                items={suggestions}
                itemHeight={72}
                columns={1}
                gap={10}
                resetKey={name}
                onSpeak={onSpeak}
                keyExtractor={suggestion => suggestion.name}
                empty={false}
                renderItem={suggestion => (
              <TouchableOpacity
                style={[s.suggestion, {flex: 1, marginTop: 0, minHeight: 72}]}
                accessibilityLabel={'Completar con ' + suggestion.name}
                onPress={() => {
                  setName(suggestion.name);
                  setShowSuggestions(false);
                  onSpeak?.(suggestion.name);
                }}>
                <Text style={s.suggestionText}>{suggestion.name}</Text>
                {suggestion.fromHistory ? (
                  <Text style={s.suggestionTag}>Ya lo agregaste</Text>
                ) : null}
              </TouchableOpacity>
                )}
              />
            </View>
          </View>
        ) : (
          <Text style={s.hint}>Empieza a escribir y te sugerimos productos para tocar.</Text>
        )}

        <Text style={s.label}>PIEZAS</Text>
        <View style={s.row}>
          <TouchableOpacity
            style={s.step}
            accessibilityLabel="Quitar una pieza"
            onPress={() => {
              const q = Math.max(1, qty - 1);
              onSpeak?.(q + (q === 1 ? ' pieza' : ' piezas'));
              setQty(q);
            }}>
            <Text style={s.stepText}>−</Text>
          </TouchableOpacity>
          <Text style={s.qty}>{qty}</Text>
          <TouchableOpacity
            style={s.step}
            accessibilityLabel="Agregar una pieza"
            onPress={() => {
              onSpeak?.(qty + 1 + ' piezas');
              setQty(v => v + 1);
            }}>
            <Text style={s.stepText}>＋</Text>
          </TouchableOpacity>
        </View>

        <MoneyPicker
          title="PRECIO POR PIEZA"
          announcePrefix="Precio"
          pesos={pricePesos}
          centavos={priceCentavos}
          onChange={(pesos, centavos) => {
            setPricePesos(pesos);
            setPriceCentavos(centavos);
          }}
          onSpeak={onSpeak}
          onDragState={onDragState}
        />
        <Text style={s.subtotal}>Subtotal: $ {subtotal.toFixed(2)}</Text>
        <TouchableOpacity
          style={[
            s.add,
            selectedItem === 'shop-add' ? {borderWidth: 4, borderColor: '#E8A400'} : null,
          ]}
          accessibilityLabel="Agregar producto a la cuenta"
          onPress={() =>
            selectTap('shop-add', 'Agregar ' + (name.trim() || 'producto') + ' a la cuenta', add)
          }>
          <Text style={s.addText}>＋ AGREGAR A LA CUENTA</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={s.reset}
        accessibilityLabel="Nueva compra"
        onPress={() => {
          onSpeak?.('Nueva compra');
          Alert.alert('Nueva compra', '¿Limpiar la lista y comenzar otra compra?', [
            {text: 'Cancelar', style: 'cancel'},
            {
              text: 'Nueva compra',
              style: 'destructive',
              onPress: () => {
                setItems([]);
                setEditingId(null);
              },
            },
          ]);
        }}>
        <Text style={s.resetText}>NUEVA COMPRA</Text>
      </TouchableOpacity>

      <Text style={s.heading}>MI LISTA</Text>
      {items.length === 0 ? (
        <Text style={s.empty}>Todavía no agregas productos a esta compra.</Text>
      ) : null}
      {items.length === 0 ? null : editingId ? (
        items.map(item => (
          <React.Fragment key={item.id}>{renderShoppingItem(item)}</React.Fragment>
        ))
      ) : (
        <View style={{height: Math.min(440, items.length * 98 - 10)}}>
          <PagedScreen style={{flex:1}}
            items={items}
            itemHeight={88}
            columns={1}
            gap={10}
            resetKey={items.length}
            onSpeak={onSpeak}
            keyExtractor={item => item.id}
            empty={false}
            renderItem={renderShoppingItem}
          />
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: {padding: 16, paddingBottom: 40},
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7E6EF',
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    elevation: 2,
  },
  heading: {fontSize: 22, fontWeight: '900', color: '#245C91', marginVertical: 8},
  label: {fontSize: 16, fontWeight: '900', color: '#38566B', marginTop: 14, marginBottom: 4},
  hint: {fontSize: 15, color: '#526B7A', marginTop: 8},
  amount: {fontSize: 40, fontWeight: '900', color: '#17354B', textAlign: 'center', marginVertical: 6},
  total: {fontSize: 34, fontWeight: '900', color: '#17354B'},
  remaining: {fontSize: 24, fontWeight: '900', marginTop: 5},
  warning: {color: '#C62828', fontSize: 18, fontWeight: '900', marginTop: 6},
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#A9C8D8',
    borderRadius: 15,
    padding: 15,
    fontSize: 23,
    color: '#17354B',
    marginVertical: 5,
  },
  nameRow: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  // minWidth 0: sin esto el campo no se encoge por debajo de su ancho
  // propio y empuja el botón de micrófono fuera de la pantalla.
  nameInput: {flex: 1, flexShrink: 1, minWidth: 0},
  suggestion: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#EFF6FB',
    borderWidth: 2,
    borderColor: '#B9D4E6',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 8,
  },
  suggestionText: {flex: 1, fontSize: 21, fontWeight: '800', color: '#17354B'},
  suggestionTag: {
    fontSize: 13,
    fontWeight: '900',
    color: '#7A5200',
    backgroundColor: '#FCE9B8',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    justifyContent: 'center',
    marginVertical: 8,
  },
  step: {
    backgroundColor: '#315D86',
    borderRadius: 16,
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButton: {flexShrink: 0},
  stepDisabled: {opacity: 0.35},
  stepText: {color: '#FFFFFF', fontSize: 34, fontWeight: '900'},
  qty: {fontSize: 32, fontWeight: '900', color: '#17354B', minWidth: 48, textAlign: 'center'},
  sliderBlock: {marginTop: 10},
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sliderLabel: {fontSize: 16, fontWeight: '900', color: '#38566B'},
  sliderValue: {fontSize: 24, fontWeight: '900', color: '#245C91'},
  sliderRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  trackTouch: {flex: 1, height: 64, justifyContent: 'center', paddingHorizontal: 22},
  trackInner: {position: 'relative', height: 64, justifyContent: 'center'},
  trackBase: {
    height: 14,
    borderRadius: 7,
    backgroundColor: '#D7E6EF',
    overflow: 'hidden',
  },
  trackFill: {height: 14, borderRadius: 7, backgroundColor: '#16834A'},
  thumb: {
    position: 'absolute',
    top: 12,
    width: 40,
    height: 40,
    marginLeft: -20,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 4,
    borderColor: '#245C91',
    elevation: 3,
  },
  sliderEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginLeft: 92,
    marginRight: 92,
    marginTop: -6,
  },
  sliderEndText: {fontSize: 14, fontWeight: '700', color: '#7A93A5'},
  subtotal: {fontSize: 24, fontWeight: '900', color: '#17354B', marginVertical: 12},
  add: {
    backgroundColor: '#16834A',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 60,
  },
  addText: {color: '#FFFFFF', fontWeight: '900', fontSize: 18},
  secondaryButton: {
    borderWidth: 2,
    borderColor: '#245C91',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 58,
    marginTop: 12,
  },
  secondaryButtonText: {color: '#245C91', fontWeight: '900', fontSize: 17},
  reset: {
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E3B7B3',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  resetText: {color: '#B33A35', fontWeight: '900', fontSize: 17},
  empty: {fontSize: 18, color: '#526B7A', marginVertical: 8},
  item: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7E6EF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
  },
  itemRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  itemMain: {flex: 1, minHeight: 56, justifyContent: 'center'},
  itemName: {fontSize: 20, fontWeight: '900', color: '#17354B'},
  strike: {textDecorationLine: 'line-through', color: '#77838B'},
  meta: {fontSize: 16, color: '#526B7A', marginTop: 2},
  small: {
    backgroundColor: '#315D86',
    paddingHorizontal: 12,
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButton: {backgroundColor: '#B33A35', minWidth: 52},
  smallText: {color: '#FFFFFF', fontWeight: '900', fontSize: 15},
  editBox: {marginTop: 10, borderTopWidth: 1, borderTopColor: '#D7E6EF', paddingTop: 6},
  editButtons: {flexDirection: 'row', gap: 10, marginTop: 12},
  editButton: {flex: 1, marginTop: 0},
});
