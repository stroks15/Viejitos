/**
 * Pantalla «Hablar con FerOs»: escucha con el reconocimiento de voz de
 * Android (módulo nativo VoiceModule, es-MX), interpreta con el motor puro
 * de src/voice/ferosVoice y le pasa la intención a App.tsx por onCommand.
 *
 * Contrato con App.tsx:
 * - onCommand(intent, raw) puede devolver:
 *     {needsConfirm: 'Voy a llamar a Ana, ¿sí o no?'} → esta pantalla
 *        muestra SÍ/NO grandes (y también escucha la respuesta); si la
 *        persona confirma, reenvía la MISMA intención con `confirmed: true`
 *        y entonces App.tsx la ejecuta sin volver a preguntar.
 *     {reply: '...'} → se muestra en grande y se dice en voz.
 *     {helpFeature: 'compras'} → además muestra el botón «Ir ahora».
 *     void → App.tsx ya navegó/ejecutó; aquí solo se ofrece hablar otra vez.
 * - Las preguntas de ayuda (intent.type === 'help') las responde esta
 *   pantalla con HELP_ANSWERS; «Ir ahora» manda {type:'open', feature}.
 * - Nunca se queda trabada: sin micrófono, sin permiso o con error muestra
 *   botones grandes de respaldo y un campo para escribir el comando.
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Animated,
  BackHandler,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  HELP_ANSWERS,
  findHelp,
  parseCommand,
  type HelpAnswer,
  type VoiceIntent,
} from '../voice/ferosVoice';

export type TalkCommandResult =
  | {reply?: string; needsConfirm?: string; helpFeature?: string}
  | void;

export type TalkToFerOsProps = {
  onClose: () => void;
  onSpeak: (s: string) => void;
  onCommand: (intent: VoiceIntent, raw: string) => TalkCommandResult;
  fontSize: number;
  contrast?: boolean;
};

type VoiceNativeModule = {
  startListening: () => Promise<string>;
  isAvailable: () => Promise<boolean>;
  stopListening?: () => Promise<void> | void;
};

const VoiceModule: VoiceNativeModule | undefined =
  NativeModules.VoiceModule as VoiceNativeModule | undefined;

type Phase =
  | 'escuchando'
  | 'confirmar'
  | 'respuesta'
  | 'ayuda'
  | 'no-pude';

const FALLBACK: {label: string; intent: VoiceIntent}[] = [
  {label: 'Llamar', intent: {type: 'open', feature: 'telefono'}},
  {label: 'WhatsApp', intent: {type: 'open', feature: 'whatsapp'}},
  {label: 'Medicinas', intent: {type: 'open', feature: 'medicinas'}},
  {label: 'Linterna', intent: {type: 'torch', on: true}},
  {label: 'Ayuda', intent: {type: 'help', topic: 'general'}},
];

export default function TalkToFerOs({
  onClose,
  onSpeak,
  onCommand,
  fontSize,
  contrast,
}: TalkToFerOsProps) {
  const [phase, setPhase] = useState<Phase>('escuchando');
  const [heard, setHeard] = useState('');
  const [message, setMessage] = useState('Te escucho, ¿qué necesitas?');
  const [help, setHelp] = useState<HelpAnswer | null>(null);
  const [helpFeature, setHelpFeature] = useState<string | undefined>();
  const [typed, setTyped] = useState('');
  const [showTyped, setShowTyped] = useState(false);
  const pendingRef = useRef<{intent: VoiceIntent; raw: string} | null>(null);
  const failuresRef = useRef(0);
  const listenTokenRef = useRef(0);
  const closedRef = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  const colors = contrast
    ? {
        fondo: '#000000', tarjeta: '#1A1A1A', texto: '#FFFFFF',
        suave: '#E8E8E8', coral: '#FF6B35', teal: '#7FE3D0',
        borde: '#FFFFFF', si: '#22C55E', no: '#FF5252',
      }
    : {
        fondo: '#FFF7E8', tarjeta: '#FFFFFF', texto: '#17212B',
        suave: '#536170', coral: '#FF6B35', teal: '#0D5C5C',
        borde: '#EADFC8', si: '#22C55E', no: '#C0392B',
      };

  // Círculo coral pulsante solo mientras escucha.
  useEffect(() => {
    if (phase !== 'escuchando') {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {toValue: 1.18, duration: 650, useNativeDriver: true}),
        Animated.timing(pulse, {toValue: 1, duration: 650, useNativeDriver: true}),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, pulse]);

  const close = useCallback(() => {
    closedRef.current = true;
    listenTokenRef.current += 1;
    try {
      VoiceModule?.stopListening?.();
    } catch {
      // Sin módulo nativo no hay nada que detener.
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const showReply = useCallback(
    (reply: string, feature?: string) => {
      setHelp(null);
      setHelpFeature(feature);
      setMessage(reply);
      setPhase('respuesta');
      onSpeak(reply);
    },
    [onSpeak],
  );

  const showHelp = useCallback(
    (answer: HelpAnswer) => {
      setHelp(answer);
      setHelpFeature(answer.feature);
      setMessage(answer.answer);
      setPhase('ayuda');
      onSpeak(answer.answer);
    },
    [onSpeak],
  );

  const dispatch = useCallback(
    (intent: VoiceIntent, raw: string) => {
      if (intent.type === 'help') {
        const answer =
          HELP_ANSWERS.find(h => h.id === intent.topic) || findHelp(raw);
        if (answer) {
          showHelp(answer);
          return;
        }
      }
      let result: TalkCommandResult;
      try {
        result = onCommand(intent, raw);
      } catch {
        showReply('Algo no salió bien. Toca Inicio y empieza de nuevo.');
        return;
      }
      if (result?.needsConfirm && !intent.confirmed) {
        pendingRef.current = {intent, raw};
        setHelp(null);
        setHelpFeature(undefined);
        setMessage(result.needsConfirm);
        setPhase('confirmar');
        onSpeak(result.needsConfirm);
        // También escucha el «sí» o «no» hablado; los botones quedan.
        void listenRef.current(true);
        return;
      }
      pendingRef.current = null;
      if (result?.reply) {
        showReply(result.reply, result.helpFeature);
      } else if (result?.helpFeature) {
        showReply('Listo.', result.helpFeature);
      } else {
        // App.tsx ya navegó o ejecutó; si la pantalla sigue aquí, ofrece seguir.
        setHelp(null);
        setHelpFeature(undefined);
        setMessage('Listo. ¿Necesitas algo más?');
        setPhase('respuesta');
      }
    },
    [onCommand, onSpeak, showHelp, showReply],
  );

  const handleText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setHeard(clean);
      const intent = parseCommand(clean);

      // Respuesta hablada a una confirmación pendiente.
      if (pendingRef.current) {
        if (intent.type === 'confirmYes') {
          const pending = pendingRef.current;
          pendingRef.current = null;
          dispatch({...pending.intent, confirmed: true}, pending.raw);
          return;
        }
        if (intent.type === 'confirmNo') {
          pendingRef.current = null;
          showReply('Está bien, no hago nada. ¿Necesitas otra cosa?');
          return;
        }
        // Dijo otra cosa: se cancela lo pendiente y se atiende lo nuevo.
        pendingRef.current = null;
      }

      if (intent.type === 'unknown') {
        failuresRef.current += 1;
        if (failuresRef.current === 1) {
          const msg = 'No te entendí, ¿puedes repetirlo?';
          setMessage(msg);
          onSpeak(msg);
          setPhase('escuchando');
          void listenRef.current();
        } else {
          failuresRef.current = 0;
          const msg = 'No te entendí. Toca lo que necesitas:';
          setMessage(msg);
          onSpeak(msg);
          setPhase('no-pude');
        }
        return;
      }
      failuresRef.current = 0;
      dispatch(intent, clean);
    },
    [dispatch, onSpeak, showReply],
  );

  const listen = useCallback(async (keepConfirm = false) => {
    const token = ++listenTokenRef.current;
    const stillCurrent = () => !closedRef.current && listenTokenRef.current === token;

    if (!VoiceModule?.startListening) {
      if (stillCurrent()) {
        setMessage('No puedo escucharte ahora, toca lo que necesitas:');
        setPhase('no-pude');
        setShowTyped(true);
      }
      return;
    }
    try {
      const available = await VoiceModule.isAvailable();
      if (!available) throw new Error('sin-reconocimiento');
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Micrófono para escucharte',
            message:
              'FerOs necesita el micrófono para escucharte cuando le hablas. No guarda grabaciones.',
            buttonPositive: 'Permitir',
            buttonNegative: 'Ahora no',
          },
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          throw new Error('sin-permiso');
        }
      }
      if (!stillCurrent()) return;
      if (!keepConfirm) setPhase('escuchando');
      // Espera a que FerOs termine de hablar para no escucharse a sí mismo.
      await new Promise<void>(resolve => setTimeout(resolve, 1000));
      if (!stillCurrent()) return;
      // Red de seguridad: nunca quedarse «escuchando» para siempre.
      const text = await Promise.race([
        VoiceModule.startListening(),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error('tardo-mucho')), 20000),
        ),
      ]);
      if (!stillCurrent()) return;
      handleText(text);
    } catch (error) {
      if (!stillCurrent()) return;
      // Si solo falló la escucha del sí/no, los botones SÍ/NO siguen ahí.
      if (pendingRef.current) return;
      try {
        VoiceModule.stopListening?.();
      } catch {
        // Nada que detener.
      }
      const code = error instanceof Error ? error.message : '';
      const msg =
        code === 'sin-permiso'
          ? 'Sin el micrófono no puedo escucharte. Toca lo que necesitas o escribe tu pedido:'
          : 'No puedo escucharte ahora, toca lo que necesitas:';
      setMessage(msg);
      onSpeak('No puedo escucharte ahora, toca lo que necesitas.');
      setPhase('no-pude');
      setShowTyped(true);
    }
  }, [handleText, onSpeak]);

  const listenRef = useRef(listen);
  listenRef.current = listen;

  // Al abrir: saluda en voz y empieza a escuchar.
  useEffect(() => {
    onSpeak('Te escucho, ¿qué necesitas?');
    void listenRef.current();
    return () => {
      closedRef.current = true;
      listenTokenRef.current += 1;
      try {
        VoiceModule?.stopListening?.();
      } catch {
        // Nada que detener.
      }
    };
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = (yes: boolean) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    if (yes) {
      dispatch({...pending.intent, confirmed: true}, pending.raw);
    } else {
      showReply('Está bien, no hago nada. ¿Necesitas otra cosa?');
    }
  };

  const speakAgain = () => {
    setHeard('');
    setHelp(null);
    setHelpFeature(undefined);
    setMessage('Te escucho, ¿qué necesitas?');
    onSpeak('Te escucho, ¿qué necesitas?');
    void listen();
  };

  const big = Math.max(18, fontSize);
  const styles = makeStyles(colors, big);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Animated.View
          style={[
            styles.circle,
            phase === 'escuchando' && {transform: [{scale: pulse}]},
          ]}
          accessibilityLabel={
            phase === 'escuchando' ? 'FerOs te está escuchando' : 'Hablar con FerOs'
          }>
          <Text style={styles.circleText}>🎙</Text>
        </Animated.View>

        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>

        {!!heard && phase !== 'escuchando' && (
          <Text style={styles.heard}>Entendí: «{heard}»</Text>
        )}

        {phase === 'confirmar' && (
          <View style={styles.row}>
            <Pressable
              style={[styles.bigButton, {backgroundColor: colors.si}]}
              onPress={() => confirm(true)}
              accessibilityRole="button"
              accessibilityLabel="Sí, hazlo">
              <Text style={styles.bigButtonText}>SÍ</Text>
            </Pressable>
            <Pressable
              style={[styles.bigButton, {backgroundColor: colors.no}]}
              onPress={() => confirm(false)}
              accessibilityRole="button"
              accessibilityLabel="No, no lo hagas">
              <Text style={styles.bigButtonText}>NO</Text>
            </Pressable>
          </View>
        )}

        {phase === 'ayuda' && help && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{help.question}</Text>
            {help.steps.map((step, i) => (
              <Text key={i} style={styles.step}>
                {i + 1}. {step}
              </Text>
            ))}
          </View>
        )}

        {(phase === 'ayuda' || phase === 'respuesta') && helpFeature && (
          <Pressable
            style={[styles.wideButton, {backgroundColor: colors.teal}]}
            onPress={() =>
              dispatch({type: 'open', feature: helpFeature}, 'ir ahora')
            }
            accessibilityRole="button"
            accessibilityLabel="Ir ahora a esa función">
            <Text style={styles.wideButtonText}>Ir ahora</Text>
          </Pressable>
        )}

        {phase === 'no-pude' && (
          <View style={styles.fallback}>
            {FALLBACK.map(item => (
              <Pressable
                key={item.label}
                style={styles.fallbackButton}
                onPress={() => dispatch(item.intent, item.label)}
                accessibilityRole="button"
                accessibilityLabel={item.label}>
                <Text style={styles.fallbackText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {(phase === 'respuesta' || phase === 'ayuda' || phase === 'no-pude') && (
          <Pressable
            style={[styles.wideButton, {backgroundColor: colors.coral}]}
            onPress={speakAgain}
            accessibilityRole="button"
            accessibilityLabel="Hablar otra vez">
            <Text style={styles.wideButtonText}>Hablar otra vez</Text>
          </Pressable>
        )}

        {showTyped ? (
          <View style={styles.typedBox}>
            <TextInput
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              placeholder="Escribe tu pedido, por ejemplo: llama a Ana"
              placeholderTextColor={colors.suave}
              accessibilityLabel="Escribir tu pedido"
              returnKeyType="send"
              onSubmitEditing={() => {
                handleText(typed);
                setTyped('');
              }}
            />
            <Pressable
              style={[styles.wideButton, {backgroundColor: colors.teal}]}
              onPress={() => {
                handleText(typed);
                setTyped('');
              }}
              accessibilityRole="button"
              accessibilityLabel="Pedir lo escrito">
              <Text style={styles.wideButtonText}>Pedir</Text>
            </Pressable>
          </View>
        ) : (
          phase === 'escuchando' && (
            <Pressable
              style={styles.textLink}
              onPress={() => setShowTyped(true)}
              accessibilityRole="button"
              accessibilityLabel="Escribir en vez de hablar">
              <Text style={styles.textLinkText}>Escribir en vez de hablar</Text>
            </Pressable>
          )
        )}
      </ScrollView>

      <Pressable
        style={styles.cancel}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Cancelar y regresar">
        <Text style={styles.cancelText}>Cancelar</Text>
      </Pressable>
    </View>
  );
}

type Palette = {
  fondo: string; tarjeta: string; texto: string; suave: string;
  coral: string; teal: string; borde: string; si: string; no: string;
};

function makeStyles(c: Palette, big: number) {
  return StyleSheet.create({
    root: {flex: 1, backgroundColor: c.fondo},
    content: {
      padding: 20, paddingTop: 36, alignItems: 'center', gap: 18,
      paddingBottom: 28,
    },
    circle: {
      width: 150, height: 150, borderRadius: 75, backgroundColor: c.coral,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12,
      shadowOffset: {width: 0, height: 4}, elevation: 5,
    },
    circleText: {fontSize: 64, color: '#FFFFFF'},
    message: {
      fontSize: big + 8, lineHeight: (big + 8) * 1.3, fontWeight: '800',
      color: c.texto, textAlign: 'center',
    },
    heard: {
      fontSize: big, lineHeight: big * 1.35, color: c.suave,
      textAlign: 'center',
    },
    row: {flexDirection: 'row', gap: 16, alignSelf: 'stretch'},
    bigButton: {
      flex: 1, minHeight: 92, borderRadius: 24, alignItems: 'center',
      justifyContent: 'center',
    },
    bigButtonText: {fontSize: big + 16, fontWeight: '900', color: '#FFFFFF'},
    card: {
      alignSelf: 'stretch', backgroundColor: c.tarjeta, borderRadius: 24,
      borderWidth: 1, borderColor: c.borde, padding: 20, gap: 12,
    },
    cardTitle: {fontSize: big + 4, fontWeight: '800', color: c.texto},
    step: {fontSize: big, lineHeight: big * 1.4, color: c.texto},
    wideButton: {
      alignSelf: 'stretch', minHeight: 76, borderRadius: 24,
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    wideButtonText: {fontSize: big + 6, fontWeight: '900', color: '#FFFFFF'},
    fallback: {alignSelf: 'stretch', gap: 12},
    fallbackButton: {
      minHeight: 76, borderRadius: 24, backgroundColor: c.tarjeta,
      borderWidth: 2, borderColor: c.borde, alignItems: 'center',
      justifyContent: 'center',
    },
    fallbackText: {fontSize: big + 6, fontWeight: '800', color: c.texto},
    typedBox: {alignSelf: 'stretch', gap: 12},
    input: {
      minHeight: 76, borderRadius: 24, backgroundColor: c.tarjeta,
      borderWidth: 2, borderColor: c.borde, paddingHorizontal: 18,
      fontSize: big, color: c.texto,
    },
    textLink: {minHeight: 56, justifyContent: 'center', paddingHorizontal: 16},
    textLinkText: {
      fontSize: big, fontWeight: '700', color: c.teal,
      textDecorationLine: 'underline',
    },
    cancel: {
      margin: 20, marginTop: 0, minHeight: 76, borderRadius: 24,
      backgroundColor: c.tarjeta, borderWidth: 2, borderColor: c.no,
      alignItems: 'center', justifyContent: 'center',
    },
    cancelText: {fontSize: big + 6, fontWeight: '900', color: c.no},
  });
}
