import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FerIcon from '../components/FerIcon';
import PagedScreen from '../components/PagedScreen';

export type AlarmItem = {
  id: string;
  name: string;
  hour: number;
  minute: number;
  /** Días de repetición 0=domingo … 6=sábado. Vacío = una sola vez. */
  days: number[];
  enabled: boolean;
  /** Fecha exacta (millis) de una alarma de una sola vez (days vacío). */
  at?: number;
};

const KEY = 'feros.alarms.v1';
const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY_SHORT = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const NAME_IDEAS = ['Medicina de la mañana', 'Despertar', 'Cita con el doctor', 'Regar las plantas', 'Llamar a la familia'];

/** Próxima vez que sonará esta alarma, o null si está apagada. */
export function nextAlarmTime(alarm: AlarmItem, from: Date = new Date()): Date | null {
  if (!alarm.enabled) return null;
  if (alarm.days.length === 0) {
    // Una sola vez: solo su fecha guardada. Sin fecha (alarmas viejas), hoy
    // si aún no pasa la hora; nunca "mañana" como si se repitiera a diario.
    if (typeof alarm.at === 'number') return alarm.at > from.getTime() ? new Date(alarm.at) : null;
    const today = new Date(from);
    today.setHours(alarm.hour, alarm.minute, 0, 0);
    return today.getTime() > from.getTime() ? today : null;
  }
  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(from);
    candidate.setDate(from.getDate() + offset);
    candidate.setHours(alarm.hour, alarm.minute, 0, 0);
    if (candidate.getTime() <= from.getTime()) continue;
    if (alarm.days.length === 0 || alarm.days.includes(candidate.getDay())) return candidate;
  }
  return null;
}

export function formatAlarmTime(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'a. m.' : 'p. m.';
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

function describeDays(days: number[]): string {
  if (days.length === 0) return 'Una sola vez';
  if (days.length === 7) return 'Todos los días';
  if (days.length === 5 && [1, 2, 3, 4, 5].every(d => days.includes(d))) return 'De lunes a viernes';
  return days.slice().sort().map(d => DAY_NAMES[d]).join(', ');
}

function validAlarm(x: any): x is AlarmItem {
  return !!x && typeof x.id === 'string' && typeof x.name === 'string'
    && Number.isInteger(x.hour) && x.hour >= 0 && x.hour <= 23
    && Number.isInteger(x.minute) && x.minute >= 0 && x.minute <= 59
    && Array.isArray(x.days) && x.days.every((d: any) => Number.isInteger(d) && d >= 0 && d <= 6)
    && typeof x.enabled === 'boolean'
    && (x.at === undefined || (typeof x.at === 'number' && Number.isFinite(x.at)));
}

type Props = {
  /** Programa la alarma en Android. Devuelve false si el permiso lo impide. */
  schedule: (alarm: AlarmItem, at: Date) => Promise<boolean>;
  cancel: (id: string) => Promise<void>;
  fontSize: number;
  onSpeak?: (text: string) => void;
  onSelectTap?: (key: string, label: string, fn: () => void) => void;
  selectedItem?: string | null;
};

/**
 * App propia de Alarmas de FerOs, pensada para adultos mayores: próxima
 * alarma en letras enormes, lista con nombres claros e interruptores
 * grandes, y crear una alarma en dos pasos (hora y para qué es).
 */
export default function Alarms({schedule, cancel, fontSize, onSpeak, onSelectTap, selectedItem}: Props) {
  const selectTap = onSelectTap || ((_k: string, _l: string, fn: () => void) => fn());
  const [items, setItems] = useState<AlarmItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [hour, setHour] = useState(7);
  const [minute, setMinute] = useState(0);
  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [saving, setSaving] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setItems(parsed.filter(validAlarm).map(a => (a.enabled && a.days.length === 0 && nextAlarmTime(a) === null ? {...a, enabled: false} : a)));
          else setLoadError('Las alarmas guardadas estaban dañadas y se descartaron. Puedes crearlas de nuevo.');
        }
      } catch {
        setLoadError('No se pudieron leer las alarmas guardadas. Puedes crearlas de nuevo.');
      } finally {
        setLoaded(true);
      }
    })();
    const t = setInterval(() => setTick(v => v + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});
  }, [loaded, items]);

  const upcoming = items
    .map(alarm => ({alarm, at: nextAlarmTime(alarm)}))
    .filter((x): x is {alarm: AlarmItem; at: Date} => x.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const next = upcoming[0] || null;

  const toggle = async (alarm: AlarmItem) => {
    if (alarm.enabled) {
      try { await cancel(alarm.id); } catch {}
      setItems(old => old.map(a => (a.id === alarm.id ? {...a, enabled: false} : a)));
      onSpeak?.(`Alarma ${alarm.name} apagada`);
      return;
    }
    let turnedOn = {...alarm, enabled: true};
    let at = nextAlarmTime(turnedOn);
    if (!at && alarm.days.length === 0) {
      const candidate = new Date();
      candidate.setHours(alarm.hour, alarm.minute, 0, 0);
      if (candidate.getTime() <= Date.now()) candidate.setDate(candidate.getDate() + 1);
      at = candidate;
      turnedOn = {...turnedOn, at: candidate.getTime()};
    }
    if (!at) {
      Alert.alert('Alarmas', 'No se pudo calcular cuándo sonaría esta alarma.');
      return;
    }
    try {
      const ok = await schedule(turnedOn, at);
      if (!ok) {
        Alert.alert('Alarmas', 'Android no permitió programar la alarma. Revisa el permiso de alarmas exactas e inténtalo de nuevo.');
        return;
      }
    } catch {
      Alert.alert('Alarmas', 'No se pudo programar la alarma.');
      return;
    }
    setItems(old => old.map(a => (a.id === alarm.id ? turnedOn : a)));
    onSpeak?.(`Alarma ${alarm.name} encendida para las ${formatAlarmTime(alarm.hour, alarm.minute)}`);
  };

  const remove = (alarm: AlarmItem) => {
    Alert.alert('Borrar alarma', `¿Quieres borrar la alarma «${alarm.name}» de las ${formatAlarmTime(alarm.hour, alarm.minute)}?`, [
      {text: 'CANCELAR', style: 'cancel'},
      {
        text: 'BORRAR', style: 'destructive',
        onPress: async () => {
          try { await cancel(alarm.id); } catch {}
          setItems(old => old.filter(a => a.id !== alarm.id));
        },
      },
    ]);
  };

  const save = async () => {
    const cleanName = name.trim() || 'Alarma';
    const alarm: AlarmItem = {
      id: String(Date.now()), name: cleanName, hour, minute,
      days: days.slice().sort(), enabled: true,
    };
    const at = nextAlarmTime({...alarm, at: undefined});
    if (!at) {
      Alert.alert('Alarmas', 'Esa hora ya pasó y no se repite. Elige otra hora o marca los días.');
      return;
    }
    if (alarm.days.length === 0) alarm.at = at.getTime();
    setSaving(true);
    try {
      const ok = await schedule(alarm, at);
      if (!ok) {
        Alert.alert('Alarmas', 'Android no permitió programar la alarma. Revisa el permiso de alarmas exactas e inténtalo de nuevo.');
        return;
      }
      setItems(old => [...old, alarm].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)));
      setCreating(false);
      setStep(1);
      setName('');
      onSpeak?.(`Alarma guardada: ${cleanName}, ${formatAlarmTime(hour, minute)}`);
      Alert.alert('Alarma guardada', `«${cleanName}» sonará el ${at.toLocaleDateString('es-MX', {weekday: 'long', day: 'numeric', month: 'long'})} a las ${formatAlarmTime(hour, minute)}.`);
    } catch {
      Alert.alert('Alarmas', 'No se pudo programar la alarma.');
    } finally {
      setSaving(false);
    }
  };

  // Tarjeta de alarma (~147 de alto real); crece un poco con la letra
  // elegida para mostrar menos por página y que se lea mejor.
  const itemHeight = Math.round(148 + Math.max(0, fontSize - 24) * 0.5);

  const bumpHour = (delta: number) => {const h = (hour + delta + 24) % 24; setHour(h); onSpeak?.(formatAlarmTime(h, minute));};
  const bumpMinute = (delta: number) => {const m = (minute + delta + 60) % 60; setMinute(m); onSpeak?.(formatAlarmTime(hour, m));};

  if (creating) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <Text style={s.heading}>{step === 1 ? 'Nueva alarma · Paso 1 de 2' : 'Nueva alarma · Paso 2 de 2'}</Text>
        {step === 1 ? (
          <>
            <Text style={s.bigLabel}>¿A qué hora debe sonar?</Text>
            <View style={s.timeRow}>
              <View style={s.timeCol}>
                <TouchableOpacity style={s.bump} accessibilityLabel="Una hora más" onPress={() => bumpHour(1)}><Text style={s.bumpText}>＋</Text></TouchableOpacity>
                <Text style={s.timeNumber}>{String(hour % 12 === 0 ? 12 : hour % 12)}</Text>
                <TouchableOpacity style={s.bump} accessibilityLabel="Una hora menos" onPress={() => bumpHour(-1)}><Text style={s.bumpText}>－</Text></TouchableOpacity>
              </View>
              <Text style={s.timeColon}>:</Text>
              <View style={s.timeCol}>
                <TouchableOpacity style={s.bump} accessibilityLabel="Cinco minutos más" onPress={() => bumpMinute(5)}><Text style={s.bumpText}>＋</Text></TouchableOpacity>
                <Text style={s.timeNumber}>{String(minute).padStart(2, '0')}</Text>
                <TouchableOpacity style={s.bump} accessibilityLabel="Cinco minutos menos" onPress={() => bumpMinute(-5)}><Text style={s.bumpText}>－</Text></TouchableOpacity>
              </View>
              <View style={s.timeCol}>
                <TouchableOpacity
                  style={[s.ampm, hour < 12 && s.selected]}
                  accessibilityLabel="En la mañana"
                  onPress={() => {const h = hour >= 12 ? hour - 12 : hour; setHour(h); onSpeak?.('En la mañana, ' + formatAlarmTime(h, minute));}}>
                  <Text style={s.ampmText}>MAÑANA</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.ampm, hour >= 12 && s.selected]}
                  accessibilityLabel="En la tarde o noche"
                  onPress={() => {const h = hour < 12 ? hour + 12 : hour; setHour(h); onSpeak?.('En la tarde, ' + formatAlarmTime(h, minute));}}>
                  <Text style={s.ampmText}>TARDE</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={s.chosen}>Sonará a las {formatAlarmTime(hour, minute)}</Text>
            <View style={s.row}>
              <TouchableOpacity style={[s.quick, {flex: 1}]} onPress={() => {setHour(7); setMinute(0); onSpeak?.('7:00 a. m.');}}><Text style={s.quickText}>7:00 a. m.</Text></TouchableOpacity>
              <TouchableOpacity style={[s.quick, {flex: 1}]} onPress={() => {setHour(8); setMinute(0); onSpeak?.('8:00 a. m.');}}><Text style={s.quickText}>8:00 a. m.</Text></TouchableOpacity>
              <TouchableOpacity style={[s.quick, {flex: 1}]} onPress={() => {setHour(20); setMinute(0); onSpeak?.('8:00 p. m.');}}><Text style={s.quickText}>8:00 p. m.</Text></TouchableOpacity>
            </View>
            <TouchableOpacity style={s.primary} onPress={() => {onSpeak?.('Sonará a las ' + formatAlarmTime(hour, minute) + '. ¿Para qué es esta alarma?'); setStep(2);}}>
              <Text style={s.primaryText}>SIGUIENTE →</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.secondary} onPress={() => {onSpeak?.('Cancelar'); setCreating(false); setStep(1);}}>
              <Text style={s.secondaryText}>CANCELAR</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={s.bigLabel}>¿Para qué es esta alarma?</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ej. Medicina de la mañana"
              placeholderTextColor="#7A8A99"
              style={s.input}
              maxLength={60}
            />
            <View style={s.chips}>
              {NAME_IDEAS.map(idea => (
                <TouchableOpacity key={idea} style={[s.chip, name === idea && s.selected]} onPress={() => {onSpeak?.(idea); setName(idea);}}>
                  <Text style={s.chipText}>{idea}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.bigLabel}>¿Qué días debe sonar?</Text>
            <View style={s.row}>
              {DAY_SHORT.map((d, i) => (
                <TouchableOpacity
                  key={i}
                  accessibilityLabel={DAY_NAMES[i]}
                  style={[s.day, days.includes(i) && s.selected]}
                  onPress={() => {onSpeak?.(DAY_NAMES[i] + (days.includes(i) ? ' no' : ' sí')); setDays(old => (old.includes(i) ? old.filter(x => x !== i) : [...old, i]));}}>
                  <Text style={s.dayText}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.chosen}>{describeDays(days)} · {formatAlarmTime(hour, minute)}</Text>
            <TouchableOpacity style={[s.primary, saving && {opacity: 0.5}]} disabled={saving} onPress={() => selectTap('alarm-save', 'Guardar alarma ' + (name.trim() || 'Alarma') + ' a las ' + formatAlarmTime(hour, minute), () => void save())}>
              <Text style={s.primaryText}>{saving ? 'GUARDANDO…' : '✓ GUARDAR ALARMA'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.secondary} onPress={() => {onSpeak?.('Volver a la hora'); setStep(1);}}>
              <Text style={s.secondaryText}>← VOLVER A LA HORA</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <View style={s.wrapPage}>
      <View style={s.nextCard}>
        <FerIcon name="alarm" size={56} />
        {next ? (
          <>
            <Text style={s.nextLabel}>PRÓXIMA ALARMA</Text>
            <Text style={[s.nextTime, {fontSize: Math.max(44, fontSize + 22)}]}>{formatAlarmTime(next.alarm.hour, next.alarm.minute)}</Text>
            <Text style={s.nextName}>{next.alarm.name}</Text>
            <Text style={s.nextWhen}>
              {next.at.toLocaleDateString('es-MX', {weekday: 'long', day: 'numeric', month: 'long'})}
            </Text>
          </>
        ) : (
          <>
            <Text style={s.nextLabel}>SIN ALARMAS ENCENDIDAS</Text>
            <Text style={s.nextWhen}>Crea una alarma con el botón de abajo o enciende una de la lista.</Text>
          </>
        )}
      </View>

      <TouchableOpacity
        style={s.primary}
        accessibilityLabel="Crear una alarma nueva"
        onPress={() => selectTap('new-alarm', 'Crear una alarma nueva', () => {setCreating(true); setStep(1);})}>
        <Text style={s.primaryText}>＋ Nueva alarma</Text>
      </TouchableOpacity>

      {loadError ? <Text style={s.error}>{loadError}</Text> : null}
      {!loaded ? <Text style={s.empty}>Cargando tus alarmas…</Text> : null}
      {loaded && items.length === 0 ? (
        <Text style={s.empty}>Todavía no tienes alarmas. Toca «＋ Nueva alarma» y elige la hora y para qué es.</Text>
      ) : null}

      <View style={{flex: 1}}>
        <PagedScreen style={{flex:1}}
          items={items}
          itemHeight={itemHeight}
          columns={1}
          gap={10}
          resetKey="alarmas"
          onSpeak={onSpeak}
          keyExtractor={alarm => alarm.id}
          empty={false}
          renderItem={alarm => (
        <View style={[s.card, {flex: 1, marginVertical: 0}, !alarm.enabled && {opacity: 0.55}]}>
          <View style={{flex: 1}}>
            <Text style={s.cardTime}>{formatAlarmTime(alarm.hour, alarm.minute)}</Text>
            <Text style={s.cardName}>{alarm.name}</Text>
            <Text style={s.cardDays}>{describeDays(alarm.days)}</Text>
            <TouchableOpacity onPress={() => {onSpeak?.('Borrar alarma ' + alarm.name); remove(alarm);}} accessibilityLabel={`Borrar alarma ${alarm.name}`}>
              <Text style={s.delete}>BORRAR</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            accessibilityRole="switch"
            accessibilityState={{checked: alarm.enabled}}
            accessibilityLabel={`${alarm.enabled ? 'Apagar' : 'Encender'} alarma ${alarm.name}`}
            style={[s.toggle, alarm.enabled && s.toggleOn]}
            onPress={() => selectTap('alarm-toggle:' + alarm.id, (alarm.enabled ? 'Apagar alarma ' : 'Encender alarma ') + alarm.name, () => void toggle(alarm))}>
            <View style={[s.toggleKnob, alarm.enabled && s.toggleKnobOn]} />
            <Text style={[s.toggleText, alarm.enabled && {color: '#FFFFFF'}]}>{alarm.enabled ? 'SÍ' : 'NO'}</Text>
          </TouchableOpacity>
        </View>
          )}
        />
      </View>
      <Text style={s.note}>
        Cuando suene una alarma verás la pantalla completa con botones grandes para posponerla 10 minutos o apagarla.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {padding: 16},
  wrapPage: {flex: 1, padding: 16, paddingBottom: 8},
  heading: {fontSize: 24, fontWeight: '900', color: '#17354B', marginBottom: 12},
  nextCard: {
    backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, alignItems: 'center',
    marginBottom: 16, elevation: 3, borderWidth: 1, borderColor: '#DCE3EA',
  },
  nextLabel: {fontSize: 16, fontWeight: '900', color: '#6A4FB5', marginTop: 8, letterSpacing: 1},
  nextTime: {fontWeight: '900', color: '#17212B', textAlign: 'center'},
  nextName: {fontSize: 26, fontWeight: '900', color: '#17354B', textAlign: 'center'},
  nextWhen: {fontSize: 18, fontWeight: '700', color: '#536170', textAlign: 'center', marginTop: 4},
  primary: {backgroundColor: '#1B8A4B', padding: 20, borderRadius: 18, alignItems: 'center', marginVertical: 8},
  primaryText: {color: '#FFFFFF', fontSize: 22, fontWeight: '900'},
  secondary: {backgroundColor: '#E4EBF1', padding: 16, borderRadius: 16, alignItems: 'center', marginVertical: 6},
  secondaryText: {color: '#315D86', fontSize: 18, fontWeight: '900'},
  error: {color: '#B33A35', fontSize: 17, fontWeight: '800', marginVertical: 8},
  empty: {color: '#536170', fontSize: 19, fontWeight: '700', textAlign: 'center', marginVertical: 16},
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, marginVertical: 7,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    elevation: 2, borderWidth: 1, borderColor: '#DCE3EA',
  },
  cardTime: {fontSize: 34, fontWeight: '900', color: '#17212B'},
  cardName: {fontSize: 22, fontWeight: '900', color: '#17354B'},
  cardDays: {fontSize: 16, fontWeight: '700', color: '#536170'},
  delete: {color: '#B33A35', fontWeight: '900', fontSize: 16, marginTop: 10},
  toggle: {
    width: 92, height: 54, borderRadius: 27, backgroundColor: '#C7D2DC',
    justifyContent: 'center', paddingHorizontal: 8,
  },
  toggleOn: {backgroundColor: '#1B8A4B'},
  toggleKnob: {
    position: 'absolute', left: 5, width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF',
    elevation: 3,
  },
  toggleKnobOn: {left: 43},
  toggleText: {fontSize: 16, fontWeight: '900', color: '#315D86', textAlign: 'center'},
  note: {color: '#536170', fontSize: 16, fontWeight: '700', textAlign: 'center', marginTop: 14},
  bigLabel: {fontSize: 24, fontWeight: '900', color: '#17354B', marginVertical: 12},
  timeRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginVertical: 8},
  timeCol: {alignItems: 'center', gap: 8},
  timeNumber: {fontSize: 64, fontWeight: '900', color: '#17212B', minWidth: 92, textAlign: 'center'},
  timeColon: {fontSize: 52, fontWeight: '900', color: '#17212B'},
  bump: {
    width: 84, height: 56, borderRadius: 16, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', elevation: 2,
    borderWidth: 1, borderColor: '#DCE3EA',
  },
  bumpText: {fontSize: 32, fontWeight: '900', color: '#1B8A4B'},
  ampm: {
    width: 104, height: 56, borderRadius: 16, backgroundColor: '#E4EBF1',
    alignItems: 'center', justifyContent: 'center',
  },
  ampmText: {fontSize: 18, fontWeight: '900', color: '#17354B'},
  selected: {backgroundColor: '#A8E7C2'},
  chosen: {fontSize: 22, fontWeight: '900', color: '#17354B', textAlign: 'center', marginVertical: 10},
  row: {flexDirection: 'row', gap: 8, alignItems: 'center', marginVertical: 8},
  quick: {
    padding: 16, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center',
    elevation: 2, borderWidth: 1, borderColor: '#DCE3EA',
  },
  quickText: {fontSize: 18, fontWeight: '900', color: '#315D86'},
  input: {
    backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: '#A9C8D8', borderRadius: 15,
    padding: 16, fontSize: 23, color: '#17354B', marginVertical: 6,
  },
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8},
  chip: {paddingHorizontal: 14, paddingVertical: 12, borderRadius: 22, backgroundColor: '#E4EBF1'},
  chipText: {fontSize: 17, fontWeight: '800', color: '#17354B'},
  day: {
    flex: 1, height: 56, borderRadius: 14, backgroundColor: '#E4EBF1',
    alignItems: 'center', justifyContent: 'center',
  },
  dayText: {fontSize: 20, fontWeight: '900', color: '#17354B'},
});
