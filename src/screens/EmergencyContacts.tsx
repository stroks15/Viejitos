import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import FerIcon, {type FerIconName} from '../components/FerIcon';
import PagedScreen from '../components/PagedScreen';
import type {PhoneContact} from './FullContacts';

export type EmergencyAction = 'call' | 'wa-call' | 'wa-message' | 'sms';
export type EmergencyShortcut = {contact: PhoneContact; action: EmergencyAction};

type Props = {
  slots: (EmergencyShortcut | null)[];
  contacts: PhoneContact[];
  contactsLoading: boolean;
  contactsError: string;
  fontSize: number;
  contrast: boolean;
  selectedItem?: string | null;
  onSelectTap?: (key: string, label: string, fn: () => void) => void;
  onSpeak?: (text: string) => void;
  /** Ejecuta la acción elegida para ese contacto (llamar, WhatsApp, mensaje). */
  onExecute: (slot: EmergencyShortcut) => void;
  /** Guarda o quita (null) el espacio indicado, mismo formato emergencySlots. */
  onSaveSlot: (index: number, slot: EmergencyShortcut | null) => void;
  /** Selector de contactos del sistema; null si la persona cancela. */
  onPickSystemContact: () => Promise<PhoneContact | null>;
  /** Asegura la agenda guardada sin recargar si la caché está vigente. */
  onEnsureContacts: () => void;
  onReloadContacts: () => void;
  onViewContact: (contact: PhoneContact) => void;
};

const MAX = 20;
const SLOT_INDEXES = Array.from({length: MAX}, (_, i) => i);

const ACTIONS: {
  id: EmergencyAction;
  badge: string;
  title: string;
  explain: string;
  voice: string;
  icon: FerIconName;
  color: string;
  soft: string;
}[] = [
  {
    id: 'call',
    badge: 'Llamar',
    title: 'Llamar directo por teléfono',
    explain: 'Al tocar su foto, FerOs marca su número como una llamada normal.',
    voice: 'llamada telefónica',
    icon: 'phone',
    color: '#22C55E',
    soft: '#E2F7E9',
  },
  {
    id: 'wa-call',
    badge: 'Llamada WhatsApp',
    title: 'Llamar por WhatsApp',
    explain: 'Abre su chat de WhatsApp para tocar el teléfono y llamarle por ahí.',
    voice: 'llamada por WhatsApp',
    icon: 'whatsapp',
    color: '#128C4A',
    soft: '#DFF5E3',
  },
  {
    id: 'wa-message',
    badge: 'Chat WhatsApp',
    title: 'Abrir chat de WhatsApp',
    explain: 'Abre su conversación de WhatsApp para enviarle un mensaje o un audio.',
    voice: 'chat de WhatsApp',
    icon: 'whatsapp',
    color: '#0D5C5C',
    soft: '#DDEEEA',
  },
  {
    id: 'sms',
    badge: 'Mensaje',
    title: 'Abrir en la app de mensajes',
    explain: 'Abre Mensajes con su número puesto, listo para escribirle un SMS.',
    voice: 'mensaje de texto',
    icon: 'messages',
    color: '#FF6B35',
    soft: '#FFE9DF',
  },
];

const actionInfo = (a: EmergencyAction) => ACTIONS.find(x => x.id === a) || ACTIONS[0];
const digitsOf = (phone: string) => phone.replace(/\D/g, '').replace(/^00/, '');
const samePerson = (a: PhoneContact, b: PhoneContact) =>
  (a.id && b.id && a.id === b.id) ||
  (!!digitsOf(a.phoneNumbers[0] || '') &&
    digitsOf(a.phoneNumbers[0] || '') === digitsOf(b.phoneNumbers[0] || ''));

/**
 * Contactos de emergencia: hasta 20 personas en cuadrícula paginada
 * (PagedScreen, 2 columnas, sin desplazar: una página completa cada vez).
 * En uso normal la tarjeta solo muestra la foto y el nombre EN GRANDE, sin
 * distintivo ni texto de acción; toda la tarjeta es botón y al tocarla dice
 * en voz «Nombre, acción» y la ejecuta (mecanismo onSelectTap, resaltado
 * ámbar). La acción y Cambiar/Quitar solo se ven en modo Editar, que es un
 * modo aparte (Editar/Listo) para que tocar una foto nunca edite por
 * accidente.
 */
export default function EmergencyContacts({
  slots,
  contacts,
  contactsLoading,
  contactsError,
  fontSize,
  contrast,
  selectedItem,
  onSelectTap,
  onSpeak,
  onExecute,
  onSaveSlot,
  onPickSystemContact,
  onEnsureContacts,
  onReloadContacts,
  onViewContact,
}: Props) {
  const selectTap = onSelectTap || ((_k: string, _l: string, fn: () => void) => fn());
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState<null | 'source' | 'agenda' | 'action' | 'edit'>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [pending, setPending] = useState<PhoneContact | null>(null);
  const [search, setSearch] = useState('');

  const filled = slots.filter(Boolean).length;
  const full = filled >= MAX;
  // El nombre es el elemento principal de la tarjeta: notablemente grande.
  const nameSize = Math.max(32, Math.min(40, fontSize + 8));
  const nameLineHeight = Math.round(nameSize * 1.12);
  // Alto acotado para PagedScreen (la pantalla padre desplaza, así que aquí
  // se le da un alto concreto derivado de la ventana para que mida y pagine).
  const {height: windowHeight} = useWindowDimensions();
  const pagedHeight = Math.max(380, Math.min(620, windowHeight - 240));

  const c = contrast
    ? {bg: '#000000', card: '#171717', fg: '#FFFFFF', muted: '#EAEAEA', border: '#FFFFFF', head: '#000000'}
    : {bg: '#FFF7E8', card: '#FFFFFF', fg: '#17323B', muted: '#5A6B72', border: '#E7DCC8', head: '#0D5C5C'};

  const closeFlow = () => {
    setStep(null);
    setTargetIndex(null);
    setPending(null);
    setSearch('');
  };

  const startAdd = (index: number) => {
    setTargetIndex(index);
    setPending(null);
    onEnsureContacts();
    setStep('source');
  };

  const warnDuplicate = (contact: PhoneContact, index: number, next: () => void) => {
    const dupAt = slots.findIndex((s, i) => i !== index && s && samePerson(s.contact, contact));
    if (dupAt < 0) {
      next();
      return;
    }
    Alert.alert(
      'Ya está en emergencia',
      `${contact.name} ya está en el espacio ${dupAt + 1} de emergencia. ¿Quieres ponerlo también aquí?`,
      [
        {text: 'NO, CANCELAR', style: 'cancel'},
        {text: 'SÍ, TAMBIÉN AQUÍ', onPress: next},
      ],
    );
  };

  const choosePerson = (contact: PhoneContact) => {
    if (targetIndex === null) return;
    if (!contact.phoneNumbers?.length) {
      Alert.alert(contact.name, 'Este contacto no tiene un número telefónico. Elige a otra persona.');
      return;
    }
    warnDuplicate(contact, targetIndex, () => {
      setPending(contact);
      setStep('action');
    });
  };

  const pickFromSystem = async () => {
    setStep(null);
    try {
      const contact = await onPickSystemContact();
      if (!contact) return;
      choosePerson(contact);
    } catch {
      Alert.alert(
        'Agenda del teléfono',
        'No se pudo abrir el selector de Android. Puedes elegir a la persona desde tu agenda guardada en FerOs.',
        [
          {text: 'CANCELAR', style: 'cancel', onPress: closeFlow},
          {
            text: 'VER MI AGENDA',
            onPress: () => {
              onEnsureContacts();
              setStep('agenda');
            },
          },
        ],
      );
    }
  };

  const saveWithAction = (action: EmergencyAction) => {
    if (targetIndex === null || !pending) return;
    onSaveSlot(targetIndex, {contact: pending, action});
    onSpeak?.(`${pending.name} quedó en emergencia. Al tocar su foto: ${actionInfo(action).voice}.`);
    closeFlow();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es-MX');
    const sorted = [...contacts].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (!q) return sorted;
    return sorted.filter(
      x =>
        x.name.toLocaleLowerCase('es-MX').includes(q) ||
        x.phoneNumbers.some(p => p.toLowerCase().includes(q)),
    );
  }, [contacts, search]);

  const sel = (key: string) =>
    selectedItem === key ? {borderWidth: 5, borderColor: '#FFB72B'} : null;

  const avatar = (contact: PhoneContact, size: number) =>
    contact.photoUri ? (
      <Image
        source={{uri: contact.photoUri}}
        style={{width: size, height: size, borderRadius: size / 2}}
      />
    ) : (
      <View
        style={[
          s.avatar,
          {width: size, height: size, borderRadius: size / 2, backgroundColor: contrast ? '#333333' : '#0D5C5C'},
        ]}>
        <Text style={{color: '#FFFFFF', fontWeight: '900', fontSize: size * 0.42}}>
          {(contact.name.trim()[0] || '?').toUpperCase()}
        </Text>
      </View>
    );

  const editSlot = targetIndex !== null ? slots[targetIndex] : null;

  return (
    <View style={[s.wrap, {backgroundColor: c.bg}]}>
      <View style={[s.header, {backgroundColor: c.head, borderColor: contrast ? '#FFFFFF' : '#0D5C5C'}]}>
        <View style={{flex: 1}}>
          <Text style={[s.headerTitle, {color: '#FFFFFF'}]}>Contactos de emergencia</Text>
          <Text style={s.headerSub}>
            Toca una foto y FerOs hace lo que elegiste para esa persona.
          </Text>
        </View>
        <View style={s.counterPill}>
          <Text style={s.counterText}>
            {filled} de {MAX}
          </Text>
        </View>
      </View>

      <View style={s.toolbar}>
        <Text style={[s.toolbarText, {color: c.muted}]}>
          {editing
            ? 'Estás editando: toca una persona para cambiarla o quitarla.'
            : full
              ? 'Ya tienes tus 20 personas. Para agregar otra, toca Editar y quita una.'
              : 'Toca «+ Agregar» para poner a otra persona.'}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Listo, terminar de editar emergencia' : 'Editar contactos de emergencia'}
          style={[s.editBtn, {backgroundColor: editing ? '#22C55E' : '#FF6B35'}, sel('emergency-edit-mode')]}
          onPress={() =>
            selectTap('emergency-edit-mode', editing ? 'Listo' : 'Editar contactos de emergencia', () => {
              setEditing(v => !v);
              onSpeak?.(
                editing
                  ? 'Listo. Toca una foto y FerOs hace lo que elegiste.'
                  : 'Editar emergencia. Toca una persona para cambiar su acción, cambiarla o quitarla.',
              );
            })
          }>
          <Text style={s.editBtnText}>{editing ? '✓ Listo' : '✏️ Editar'}</Text>
        </TouchableOpacity>
      </View>

      <PagedScreen
        items={SLOT_INDEXES}
        columns={2}
        itemHeight={editing ? 256 : 204}
        gap={12}
        onSpeak={onSpeak}
        resetKey="emergencia"
        style={{height: pagedHeight}}
        keyExtractor={index => String(index)}
        renderItem={index => {
          const slot = slots[index] ?? null;
          const key = 'emergency:' + index;
          if (!slot) {
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Agregar contacto de emergencia, espacio ${index + 1}`}
                style={[s.card, s.emptyCard, {backgroundColor: c.card, borderColor: contrast ? '#FFFFFF' : '#C9BFA6'}, sel(key)]}
                onPress={() => selectTap(key, 'Agregar contacto de emergencia', () => startAdd(index))}>
                <View style={[s.plusCircle, {borderColor: contrast ? '#FFFFFF' : '#0D5C5C'}]}>
                  <Text style={[s.plus, {color: contrast ? '#FFFFFF' : '#0D5C5C'}]}>＋</Text>
                </View>
                <Text style={[s.emptyText, {color: c.fg}]}>+ Agregar</Text>
                <Text style={[s.emptySub, {color: c.muted}]}>Espacio {index + 1}</Text>
              </TouchableOpacity>
            );
          }
          const info = actionInfo(slot.action);
          const name = (
            <Text
              style={[s.name, {color: c.fg, fontSize: nameSize, lineHeight: nameLineHeight}]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.7}>
              {slot.contact.name}
            </Text>
          );
          if (editing) {
            // Solo en Editar se ve la acción, con Cambiar y Quitar en la tarjeta.
            return (
              <View
                style={[
                  s.card,
                  {backgroundColor: c.card, borderColor: contrast ? '#FFFFFF' : '#FFB72B'},
                  sel(key),
                ]}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Editar a ${slot.contact.name}. Al tocar su foto: ${info.voice}`}
                  style={s.cardMain}
                  onPress={() =>
                    selectTap(key, 'Editar a ' + slot.contact.name, () => {
                      setTargetIndex(index);
                      setStep('edit');
                    })
                  }>
                  {avatar(slot.contact, 60)}
                  {name}
                  <View
                    style={[
                      s.badge,
                      {backgroundColor: contrast ? '#000000' : info.soft, borderColor: info.color},
                    ]}>
                    <FerIcon name={info.icon} size={20} color={info.color} />
                    <Text style={[s.badgeText, {color: contrast ? '#FFFFFF' : '#17323B'}]}>
                      {info.badge}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={s.cardActions}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Cambiar a ${slot.contact.name} o qué hace al tocar su foto`}
                    style={[s.cardBtn, s.cardBtnChange, sel('emergency-change:' + index)]}
                    onPress={() =>
                      selectTap('emergency-change:' + index, 'Cambiar a ' + slot.contact.name, () => {
                        setTargetIndex(index);
                        setStep('edit');
                      })
                    }>
                    <Text style={[s.cardBtnText, {color: '#0D5C5C'}]}>Cambiar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar a ${slot.contact.name} de emergencia. No se borra de tu teléfono`}
                    style={[s.cardBtn, s.cardBtnRemove, sel('remove-emergency:' + index)]}
                    onPress={() =>
                      selectTap(
                        'remove-emergency:' + index,
                        `Quitar a ${slot.contact.name} de emergencia. No se borra de tu teléfono`,
                        () => {
                          onSaveSlot(index, null);
                          onSpeak?.(
                            `${slot.contact.name} se quitó de emergencia. Sigue en tu agenda.`,
                          );
                        },
                      )
                    }>
                    <Text style={[s.cardBtnText, {color: '#B23A12'}]}>Quitar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }
          // Uso normal: foto grande y nombre en grande, sin distintivo ni
          // texto de acción. Toda la tarjeta es el botón.
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${slot.contact.name}, ${info.voice}`}
              style={[s.card, {backgroundColor: c.card, borderColor: c.border}, sel(key)]}
              onPress={() =>
                selectTap(key, `${slot.contact.name}, ${info.voice}`, () => onExecute(slot))
              }>
              {avatar(slot.contact, 84)}
              {name}
            </TouchableOpacity>
          );
        }}
      />

      {full ? (
        <Text style={[s.fullNote, {color: c.muted}]}>
          Emergencia está completo con 20 personas. Si quieres agregar a alguien más, toca
          «Editar», quita a una persona y luego toca «+ Agregar». Quitar de emergencia no borra
          el contacto de tu teléfono.
        </Text>
      ) : null}

      {/* Paso 1: de dónde elegir a la persona */}
      <Modal visible={step === 'source'} transparent animationType="slide" onRequestClose={closeFlow}>
        <View style={s.backdrop}>
          <View style={[s.sheet, {backgroundColor: c.card}]}>
            <Text style={[s.sheetTitle, {color: c.fg}]}>¿A quién quieres agregar?</Text>
            <Text style={[s.sheetSub, {color: c.muted}]}>
              Elige a la persona y luego decides qué hará FerOs al tocar su foto.
            </Text>
            <TouchableOpacity
              style={[s.bigOption, {borderColor: c.border}, sel('emergency-src-agenda')]}
              onPress={() =>
                selectTap('emergency-src-agenda', 'Elegir de mi agenda', () => {
                  onEnsureContacts();
                  setStep('agenda');
                })
              }>
              <FerIcon name="contacts" size={38} color="#0D5C5C" />
              <View style={{flex: 1}}>
                <Text style={[s.bigOptionTitle, {color: c.fg}]}>Elegir de mi agenda</Text>
                <Text style={[s.bigOptionText, {color: c.muted}]}>
                  Tu agenda ya guardada en FerOs, abre de inmediato.
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.bigOption, {borderColor: c.border}, sel('emergency-src-system')]}
              onPress={() =>
                selectTap('emergency-src-system', 'Elegir con el selector del teléfono', () => {
                  void pickFromSystem();
                })
              }>
              <FerIcon name="phone" size={38} color="#FF6B35" />
              <View style={{flex: 1}}>
                <Text style={[s.bigOptionTitle, {color: c.fg}]}>Selector del teléfono</Text>
                <Text style={[s.bigOptionText, {color: c.muted}]}>
                  La lista de contactos de Android, con sus fotos.
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.cancelBtn}
              onPress={() => selectTap('emergency-cancel', 'Cancelar', closeFlow)}>
              <Text style={[s.cancelText, {color: c.muted}]}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Paso 1b: agenda guardada */}
      <Modal visible={step === 'agenda'} transparent animationType="slide" onRequestClose={closeFlow}>
        <View style={s.backdrop}>
          <View style={[s.sheet, s.sheetTall, {backgroundColor: c.card}]}>
            <Text style={[s.sheetTitle, {color: c.fg}]}>Elige de tu agenda</Text>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar por nombre o número"
              placeholderTextColor={c.muted}
              style={[s.input, {color: c.fg, borderColor: c.border, backgroundColor: contrast ? '#000000' : '#FFF7E8'}]}
            />
            {contactsLoading && contacts.length === 0 ? (
              <ActivityIndicator size="large" color="#0D5C5C" style={{marginVertical: 18}} />
            ) : null}
            {contactsError && contacts.length === 0 ? (
              <View>
                <Text style={[s.sheetSub, {color: c.fg}]}>{contactsError}</Text>
                <Text style={[s.sheetSub, {color: c.muted}]}>
                  FerOs necesita permiso de contactos solo para mostrar tu agenda y elegir a la
                  persona. Sin permiso puedes usar el selector del teléfono.
                </Text>
                <TouchableOpacity
                  style={[s.primaryBtn, sel('emergency-agenda-retry')]}
                  onPress={() =>
                    selectTap('emergency-agenda-retry', 'Dar permiso de contactos', onReloadContacts)
                  }>
                  <Text style={s.primaryBtnText}>Dar permiso / Reintentar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.bigOption, {borderColor: c.border}, sel('emergency-agenda-system')]}
                  onPress={() =>
                    selectTap('emergency-agenda-system', 'Usar el selector del teléfono', () => {
                      void pickFromSystem();
                    })
                  }>
                  <Text style={[s.bigOptionTitle, {color: c.fg}]}>Usar el selector del teléfono</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                data={filtered}
                keyExtractor={x => x.id}
                initialNumToRender={12}
                maxToRenderPerBatch={12}
                windowSize={7}
                ListEmptyComponent={
                  <Text style={[s.sheetSub, {color: c.muted}]}>
                    No se encontró a nadie con ese nombre.
                  </Text>
                }
                renderItem={({item}) => (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={'Elegir a ' + item.name}
                    style={[s.row, {borderColor: c.border}, sel('emergency-pick:' + item.id)]}
                    onPress={() =>
                      selectTap('emergency-pick:' + item.id, item.name, () => choosePerson(item))
                    }>
                    {avatar(item, 52)}
                    <View style={{flex: 1}}>
                      <Text style={[s.rowName, {color: c.fg}]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[s.rowSub, {color: c.muted}]}>
                        {item.phoneNumbers[0] || 'Sin número'}
                      </Text>
                    </View>
                    <Text style={[s.chevron, {color: c.muted}]}>›</Text>
                  </TouchableOpacity>
                )}
              />
            )}
            <TouchableOpacity
              style={s.cancelBtn}
              onPress={() => selectTap('emergency-cancel', 'Cancelar', closeFlow)}>
              <Text style={[s.cancelText, {color: c.muted}]}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Paso 2: qué hará al tocar su foto */}
      <Modal visible={step === 'action'} transparent animationType="slide" onRequestClose={closeFlow}>
        <View style={s.backdrop}>
          <View style={[s.sheet, {backgroundColor: c.card}]}>
            {pending ? (
              <View style={{alignItems: 'center', marginBottom: 6}}>{avatar(pending, 72)}</View>
            ) : null}
            <Text style={[s.sheetTitle, {color: c.fg, textAlign: 'center'}]}>
              ¿Qué hará FerOs al tocar la foto de {pending?.name || 'esta persona'}?
            </Text>
            <Text style={[s.sheetSub, {color: c.muted, textAlign: 'center'}]}>
              Elige una. Después la puedes cambiar en Editar.
            </Text>
            {ACTIONS.map(a => (
              <TouchableOpacity
                key={a.id}
                accessibilityRole="button"
                accessibilityLabel={a.title}
                style={[s.bigOption, {borderColor: a.color, backgroundColor: contrast ? '#000000' : a.soft}, sel('emergency-action:' + a.id)]}
                onPress={() => selectTap('emergency-action:' + a.id, a.title, () => saveWithAction(a.id))}>
                <View style={[s.actionIcon, {backgroundColor: a.color}]}>
                  <FerIcon name={a.icon} size={30} color="#FFFFFF" />
                </View>
                <View style={{flex: 1}}>
                  <Text style={[s.bigOptionTitle, {color: c.fg}]}>{a.title}</Text>
                  <Text style={[s.bigOptionText, {color: c.muted}]}>{a.explain}</Text>
                </View>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={s.cancelBtn}
              onPress={() => selectTap('emergency-cancel', 'Cancelar', closeFlow)}>
              <Text style={[s.cancelText, {color: c.muted}]}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Editar una persona */}
      <Modal visible={step === 'edit'} transparent animationType="slide" onRequestClose={closeFlow}>
        <View style={s.backdrop}>
          <View style={[s.sheet, {backgroundColor: c.card}]}>
            {editSlot ? (
              <>
                <View style={{alignItems: 'center', marginBottom: 6}}>
                  {avatar(editSlot.contact, 72)}
                </View>
                <Text style={[s.sheetTitle, {color: c.fg, textAlign: 'center'}]}>
                  {editSlot.contact.name}
                </Text>
                <Text style={[s.sheetSub, {color: c.muted, textAlign: 'center'}]}>
                  Al tocar su foto: {actionInfo(editSlot.action).title.toLowerCase()}.
                </Text>
                <TouchableOpacity
                  style={[s.bigOption, {borderColor: c.border}, sel('emergency-change-action')]}
                  onPress={() =>
                    selectTap('emergency-change-action', 'Cambiar qué hace al tocar su foto', () => {
                      setPending(editSlot.contact);
                      setStep('action');
                    })
                  }>
                  <FerIcon name="settings" size={34} color="#0D5C5C" />
                  <Text style={[s.bigOptionTitle, {color: c.fg, flex: 1}]}>
                    Cambiar qué hace al tocar su foto
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.bigOption, {borderColor: c.border}, sel('emergency-change-person')]}
                  onPress={() =>
                    selectTap('emergency-change-person', 'Cambiar a otra persona', () => {
                      onEnsureContacts();
                      setStep('source');
                    })
                  }>
                  <FerIcon name="contacts" size={34} color="#FF6B35" />
                  <Text style={[s.bigOptionTitle, {color: c.fg, flex: 1}]}>
                    Cambiar a otra persona
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.bigOption, {borderColor: c.border}, sel('emergency-view')]}
                  onPress={() =>
                    selectTap('emergency-view', 'Ver ficha de ' + editSlot.contact.name, () => {
                      const contact = editSlot.contact;
                      closeFlow();
                      onViewContact(contact);
                    })
                  }>
                  <FerIcon name="help" size={34} color="#0D5C5C" />
                  <Text style={[s.bigOptionTitle, {color: c.fg, flex: 1}]}>Ver su ficha</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.bigOption, {borderColor: '#C0392B'}, sel('remove-emergency:' + targetIndex)]}
                  onPress={() =>
                    selectTap(
                      'remove-emergency:' + targetIndex,
                      `Quitar a ${editSlot.contact.name} de emergencia. No se borra de tu teléfono`,
                      () => {
                        if (targetIndex !== null) onSaveSlot(targetIndex, null);
                        onSpeak?.(
                          `${editSlot.contact.name} se quitó de emergencia. Sigue en tu agenda.`,
                        );
                        closeFlow();
                      },
                    )
                  }>
                  <Text style={[s.bigOptionTitle, {color: '#C0392B', flex: 1}]}>
                    Quitar de emergencia
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
            <TouchableOpacity
              style={s.cancelBtn}
              onPress={() => selectTap('emergency-cancel', 'Cerrar', closeFlow)}>
              <Text style={[s.cancelText, {color: c.muted}]}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {borderRadius: 26, padding: 12},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 24,
    borderWidth: 2,
    padding: 16,
    marginBottom: 12,
  },
  headerTitle: {fontSize: 27, fontWeight: '900', lineHeight: 32},
  headerSub: {color: '#DDEEEA', fontSize: 16, fontWeight: '700', lineHeight: 22, marginTop: 4},
  counterPill: {
    backgroundColor: '#FF6B35',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  counterText: {color: '#FFFFFF', fontSize: 18, fontWeight: '900'},
  toolbar: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12},
  toolbarText: {flex: 1, fontSize: 16, fontWeight: '700', lineHeight: 22},
  editBtn: {borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, elevation: 3},
  editBtnText: {color: '#FFFFFF', fontSize: 19, fontWeight: '900'},
  card: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    elevation: 2,
  },
  cardMain: {flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center'},
  cardActions: {flexDirection: 'row', gap: 8, width: '100%', marginTop: 8},
  cardBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  cardBtnChange: {backgroundColor: '#DDEEEA', borderColor: '#0D5C5C'},
  cardBtnRemove: {backgroundColor: '#FFE9DF', borderColor: '#FF6B35'},
  cardBtnText: {fontSize: 17, fontWeight: '900'},
  emptyCard: {borderStyle: 'dashed', borderWidth: 3},
  avatar: {alignItems: 'center', justifyContent: 'center'},
  name: {fontWeight: '900', textAlign: 'center', marginTop: 6, width: '100%'},
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 7,
  },
  badgeText: {fontSize: 16, fontWeight: '900'},
  plusCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: {fontSize: 40, fontWeight: '900', lineHeight: 44},
  emptyText: {fontSize: 26, fontWeight: '900', marginTop: 8},
  emptySub: {fontSize: 15, fontWeight: '700', marginTop: 2},
  fullNote: {fontSize: 16, fontWeight: '700', lineHeight: 23, marginTop: 14},
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8,40,40,0.55)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {borderRadius: 26, padding: 18, maxHeight: '92%'},
  sheetTall: {height: '92%'},
  sheetTitle: {fontSize: 25, fontWeight: '900', lineHeight: 31},
  sheetSub: {fontSize: 17, fontWeight: '700', lineHeight: 24, marginTop: 6, marginBottom: 12},
  bigOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 2,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    minHeight: 76,
  },
  bigOptionTitle: {fontSize: 20, fontWeight: '900', lineHeight: 26},
  bigOptionText: {fontSize: 16, fontWeight: '700', lineHeight: 22, marginTop: 2},
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {alignItems: 'center', paddingVertical: 14},
  cancelText: {fontSize: 19, fontWeight: '900'},
  primaryBtn: {
    backgroundColor: '#0D5C5C',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryBtnText: {color: '#FFFFFF', fontSize: 19, fontWeight: '900'},
  input: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 2,
    borderRadius: 20,
    padding: 12,
    marginBottom: 10,
  },
  rowName: {fontSize: 20, fontWeight: '900'},
  rowSub: {fontSize: 16, fontWeight: '700', marginTop: 2},
  chevron: {fontSize: 30, fontWeight: '900'},
});
