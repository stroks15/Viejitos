/**
 * Pantalla «Asistente»: se abre con una sola presión, saluda de buen modo,
 * da sugerencias y, al terminar de hablar, escucha de manera automática
 * sin que la persona presione nada otra vez. Después de cada respuesta o
 * acción que no sale de la app vuelve a escuchar sola, hasta que la
 * persona dice «ya terminé» o toca Terminar.
 *
 * - Escucha con el reconocimiento de voz de Android (VoiceModule, es-MX,
 *   preferencia sin conexión) e interpreta con el motor puro de
 *   src/voice/ferosVoice. App.tsx ejecuta la intención por onCommand.
 * - Llamar NO pide confirmación. Crear alarma/medicina/compra sí pide
 *   SÍ/NO (botones y voz) y se reenvía con `confirmed: true`.
 * - Malestar: recomendación inmediata segura y oferta de 911 SOLO con
 *   botón mantenido 2 segundos con progreso visible. Un «sí» hablado
 *   nunca llama al 911.
 * - Nunca se queda trabada: sin micrófono, sin permiso o sin internet
 *   (si el motor lo exige) muestra botones grandes y campo de texto.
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
  /** Llamada directa sin confirmación (911 y familiar de emergencia). */
  onCallNumber: (phone: string) => void;
  /** Primera persona de emergencia, si hay, para «Llamar a un familiar». */
  emergencyContact?: {name: string; phone: string} | null;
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
  | 'hablando'
  | 'escuchando'
  | 'confirmar'
  | 'respuesta'
  | 'ayuda'
  | 'salud'
  | 'no-pude';

const GREETING =
  'Hola, soy tu Asistente. ¿Qué deseas? Puedes pedirme llamar a alguien, poner una alarma, abrir una app o preguntarme cómo hacer algo.';

const SUGGESTIONS: {label: string; text: string}[] = [
  {label: 'Llamar a alguien', text: 'quiero llamar'},
  {label: 'Poner una alarma', text: 'cómo pongo una alarma'},
  {label: 'Abrir una app', text: 'todas las aplicaciones'},
  {label: 'Me siento mareada', text: 'me siento mareada'},
  {label: '¿Qué tengo hoy?', text: 'qué tengo hoy'},
  {label: 'Ayuda', text: 'ayuda'},
];

const FALLBACK: {label: string; intent: VoiceIntent}[] = [
  {label: 'Llamar', intent: {type: 'open', feature: 'telefono'}},
  {label: 'WhatsApp', intent: {type: 'open', feature: 'whatsapp'}},
  {label: 'Medicinas', intent: {type: 'open', feature: 'medicinas'}},
  {label: 'Linterna', intent: {type: 'torch', on: true}},
  {label: 'Ayuda', intent: {type: 'help', topic: 'general'}},
];

/** Tiempo estimado de la voz para no escucharse a sí misma. */
function speechMs(text: string): number {
  return Math.min(14000, Math.max(1200, 500 + text.length * 78));
}

export default function TalkToFerOs({
  onClose,
  onSpeak,
  onCommand,
  onCallNumber,
  emergencyContact,
  fontSize,
  contrast,
}: TalkToFerOsProps) {
  const [phase, setPhase] = useState<Phase>('hablando');
  const [heard, setHeard] = useState('');
  const [message, setMessage] = useState(GREETING);
  const [help, setHelp] = useState<HelpAnswer | null>(null);
  const [helpFeature, setHelpFeature] = useState<string | undefined>();
  const [typed, setTyped] = useState('');
  const [showTyped, setShowTyped] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const pendingRef = useRef<{intent: VoiceIntent; raw: string} | null>(null);
  const failuresRef = useRef(0);
  const listenTokenRef = useRef(0);
  const closedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulse = useRef(new Animated.Value(1)).current;

  const colors = contrast
    ? {
        fondo: '#000000', tarjeta: '#1A1A1A', texto: '#FFFFFF',
        suave: '#E8E8E8', coral: '#FF6B35', teal: '#7FE3D0',
        borde: '#FFFFFF', si: '#22C55E', no: '#FF5252', peligro: '#D32F2F',
      }
    : {
        fondo: '#FFF7E8', tarjeta: '#FFFFFF', texto: '#17212B',
        suave: '#536170', coral: '#FF6B35', teal: '#0D5C5C',
        borde: '#EADFC8', si: '#22C55E', no: '#C0392B', peligro: '#C0392B',
      };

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

  const stopHold = useCallback(() => {
    if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    holdTimerRef.current = null;
    setHoldProgress(0);
  }, []);

  const close = useCallback(() => {
    closedRef.current = true;
    listenTokenRef.current += 1;
    stopHold();
    try {
      VoiceModule?.stopListening?.();
    } catch {
      // Sin módulo nativo no hay nada que detener.
    }
    onClose();
  }, [onClose, stopHold]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  /** Habla y, al terminar de hablar, escucha automáticamente. */
  const speakThenListen = useCallback(
    (text: string, nextPhase: Phase = 'respuesta') => {
      setMessage(text);
      setPhase(nextPhase);
      onSpeak(text);
      const token = ++listenTokenRef.current;
      setTimeout(() => {
        if (closedRef.current || listenTokenRef.current !== token) return;
        void listenRef.current();
      }, speechMs(text));
    },
    [onSpeak],
  );

  const showReply = useCallback(
    (reply: string, feature?: string) => {
      setHelp(null);
      setHelpFeature(feature);
      speakThenListen(reply, 'respuesta');
    },
    [speakThenListen],
  );

  const showHelp = useCallback(
    (answer: HelpAnswer) => {
      setHelp(answer);
      setHelpFeature(answer.feature);
      if (answer.health) {
        // Recomendación inmediata y oferta de 911 solo con botón mantenido.
        // Aquí NO se escucha un «sí»: el 911 nunca se confirma por voz.
        const spoken =
          answer.answer +
          ' ¿Quieres que llame al 911? Mantén presionado el botón rojo por 2 segundos.';
        setMessage(spoken);
        setPhase('salud');
        onSpeak(spoken);
        return;
      }
      speakThenListen(answer.answer, 'ayuda');
    },
    [onSpeak, speakThenListen],
  );

  const showEmergency911 = useCallback(() => {
    setHelp(null);
    setHelpFeature(undefined);
    const spoken =
      'Para llamar al 911, mantén presionado el botón rojo por 2 segundos. Si sueltas antes, se cancela.';
    setMessage(spoken);
    setPhase('salud');
    onSpeak(spoken);
  }, [onSpeak]);

  const dispatch = useCallback(
    (intent: VoiceIntent, raw: string) => {
      if (intent.type === 'finish') {
        onSpeak('Claro, aquí estoy cuando me necesites.');
        close();
        return;
      }
      if (intent.type === 'emergency911') {
        showEmergency911();
        return;
      }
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
        speakThenListen(result.needsConfirm, 'confirmar');
        return;
      }
      pendingRef.current = null;
      if (result?.reply) {
        showReply(result.reply, result.helpFeature);
      } else if (result?.helpFeature) {
        showReply('Listo.', result.helpFeature);
      } else {
        // App.tsx ya navegó o ejecutó (llamada, abrir app): si esta
        // pantalla sigue aquí, sigue escuchando sola.
        setHelp(null);
        setHelpFeature(undefined);
        speakThenListen('Listo. ¿Qué más deseas?', 'respuesta');
      }
    },
    [close, onCommand, onSpeak, showEmergency911, showHelp, showReply, speakThenListen],
  );

  const handleText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setHeard(clean);
      const intent = parseCommand(clean);

      if (pendingRef.current) {
        if (intent.type === 'confirmYes') {
          const pending = pendingRef.current;
          pendingRef.current = null;
          dispatch({...pending.intent, confirmed: true}, pending.raw);
          return;
        }
        if (intent.type === 'confirmNo') {
          pendingRef.current = null;
          showReply('Está bien, no hago nada. ¿Qué más deseas?');
          return;
        }
        pendingRef.current = null;
      }

      if (intent.type === 'unknown') {
        failuresRef.current += 1;
        if (failuresRef.current === 1) {
          speakThenListen(
            'No te entendí. Puedes decirme: llama a alguien, pon una alarma, abre una app, o pregúntame cómo hacer algo.',
            'escuchando',
          );
        } else {
          failuresRef.current = 0;
          const msg = 'No te entendí. Toca lo que necesitas o escribe tu pedido:';
          setMessage(msg);
          onSpeak(msg);
          setPhase('no-pude');
          setShowTyped(true);
        }
        return;
      }
      failuresRef.current = 0;
      dispatch(intent, clean);
    },
    [dispatch, onSpeak, showReply, speakThenListen],
  );

  const listen = useCallback(async () => {
    const token = ++listenTokenRef.current;
    const stillCurrent = () => !closedRef.current && listenTokenRef.current === token;

    if (!VoiceModule?.startListening) {
      if (stillCurrent()) {
        setMessage(
          'En este teléfono no puedo escuchar sin tocar. Toca lo que necesitas o escribe tu pedido:',
        );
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
              'Tu Asistente necesita el micrófono para escucharte cuando le hablas. No guarda grabaciones.',
            buttonPositive: 'Permitir',
            buttonNegative: 'Ahora no',
          },
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          throw new Error('sin-permiso');
        }
      }
      if (!stillCurrent()) return;
      setPhase(prev => (prev === 'confirmar' ? 'confirmar' : 'escuchando'));
      const text = await Promise.race([
        VoiceModule.startListening(),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error('tardo-mucho')), 25000),
        ),
      ]);
      if (!stillCurrent()) return;
      handleText(text);
    } catch (error) {
      if (!stillCurrent()) return;
      if (pendingRef.current) return; // botones SÍ/NO siguen ahí
      try {
        VoiceModule.stopListening?.();
      } catch {
        // Nada que detener.
      }
      const code = error instanceof Error ? error.message : '';
      const msg =
        code === 'sin-permiso'
          ? 'Sin el micrófono no puedo escucharte. Toca lo que necesitas o escribe tu pedido:'
          : 'Ahora no puedo escucharte. Si tu teléfono necesita internet para oírte y no hay, toca lo que necesitas o escribe tu pedido:';
      setMessage(msg);
      onSpeak('Ahora no puedo escucharte. Toca lo que necesitas.');
      setPhase('no-pude');
      setShowTyped(true);
    }
  }, [handleText, onSpeak]);

  const listenRef = useRef(listen);
  listenRef.current = listen;

  // Una sola presión para abrir: saluda con sugerencias y escucha sola.
  useEffect(() => {
    speakThenListen(GREETING, 'hablando');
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
      showReply('Está bien, no hago nada. ¿Qué más deseas?');
    }
  };

  // 911: solo manteniendo el botón 2 segundos, con progreso visible.
  const startHold911 = () => {
    stopHold();
    const started = Date.now();
    holdTimerRef.current = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / 2000) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        onSpeak('Llamando al 911. Quédate en la línea.');
        setMessage('Llamando al 911. Quédate en la línea.');
        onCallNumber('911');
      }
    }, 50);
  };

  const big = Math.max(18, fontSize);
  const styles = makeStyles(colors, big);
  const listening = phase === 'escuchando' || phase === 'confirmar';

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Animated.View
          style={[
            styles.circle,
            phase === 'escuchando' && {transform: [{scale: pulse}]},
          ]}
          accessibilityLabel={
            phase === 'escuchando'
              ? 'Tu Asistente te está escuchando'
              : 'Asistente'
          }>
          <Text style={styles.circleText}>🎙</Text>
        </Animated.View>

        <Text style={styles.title}>Asistente</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {phase === 'escuchando'
            ? 'Te escucho… habla con calma'
            : phase === 'hablando'
              ? 'Tu Asistente te está hablando…'
              : phase === 'confirmar'
                ? 'Te escucho… di sí o no, o toca un botón'
                : ''}
        </Text>

        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>

        {!!heard && phase !== 'escuchando' && (
          <Text style={styles.heard}>Entendí: «{heard}»</Text>
        )}

        {(phase === 'escuchando' || phase === 'hablando') && (
          <View style={styles.suggestions}>
            <Text style={styles.suggestionsTitle}>Puedes pedirme:</Text>
            {SUGGESTIONS.map(s => (
              <Pressable
                key={s.label}
                style={styles.chip}
                onPress={() => handleText(s.text)}
                accessibilityRole="button"
                accessibilityLabel={s.label}>
                <Text style={styles.chipText}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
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

        {(phase === 'ayuda' || phase === 'salud') && help && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{help.question}</Text>
            {help.steps.map((step, i) => (
              <Text key={i} style={styles.step}>
                {i + 1}. {step}
              </Text>
            ))}
          </View>
        )}

        {phase === 'salud' && (
          <View style={styles.healthBox}>
            <Pressable
              style={[styles.holdButton, {backgroundColor: colors.peligro}]}
              onPressIn={startHold911}
              onPressOut={stopHold}
              accessibilityRole="button"
              accessibilityLabel="Mantén presionado 2 segundos para llamar al 911">
              <Text style={styles.holdButtonText}>
                Mantén presionado 2 segundos{'\n'}para llamar al 911
              </Text>
              <View style={styles.holdTrack}>
                <View
                  style={[styles.holdFill, {width: `${holdProgress}%`}]}
                />
              </View>
            </Pressable>
            {!!emergencyContact?.phone && (
              <Pressable
                style={[styles.wideButton, {backgroundColor: colors.teal}]}
                onPress={() => {
                  onSpeak(`Llamando a ${emergencyContact.name}.`);
                  onCallNumber(emergencyContact.phone);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Llamar a un familiar: ${emergencyContact.name}`}>
                <Text style={styles.wideButtonText}>
                  Llamar a {emergencyContact.name}
                </Text>
              </Pressable>
            )}
            <Pressable
              style={styles.fallbackButton}
              onPress={() =>
                showReply('Qué bueno. Aquí estoy; dime qué deseas.')
              }
              accessibilityRole="button"
              accessibilityLabel="No, estoy bien">
              <Text style={styles.fallbackText}>No, estoy bien</Text>
            </Pressable>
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
          listening && (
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
        accessibilityLabel="Terminar y regresar">
        <Text style={styles.cancelText}>Terminar</Text>
      </Pressable>
    </View>
  );
}

type Palette = {
  fondo: string; tarjeta: string; texto: string; suave: string;
  coral: string; teal: string; borde: string; si: string; no: string;
  peligro: string;
};

function makeStyles(c: Palette, big: number) {
  return StyleSheet.create({
    root: {flex: 1, backgroundColor: c.fondo},
    content: {
      padding: 20, paddingTop: 28, alignItems: 'center', gap: 16,
      paddingBottom: 28,
    },
    circle: {
      width: 140, height: 140, borderRadius: 70, backgroundColor: c.coral,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12,
      shadowOffset: {width: 0, height: 4}, elevation: 5,
    },
    circleText: {fontSize: 60, color: '#FFFFFF'},
    title: {fontSize: big + 14, fontWeight: '900', color: c.teal},
    status: {
      fontSize: big, fontWeight: '800', color: c.teal, textAlign: 'center',
      minHeight: big * 1.3,
    },
    message: {
      fontSize: big + 6, lineHeight: (big + 6) * 1.3, fontWeight: '800',
      color: c.texto, textAlign: 'center',
    },
    heard: {
      fontSize: big, lineHeight: big * 1.35, color: c.suave,
      textAlign: 'center',
    },
    suggestions: {alignSelf: 'stretch', gap: 10},
    suggestionsTitle: {
      fontSize: big, fontWeight: '800', color: c.suave, textAlign: 'center',
    },
    chip: {
      minHeight: 64, borderRadius: 22, backgroundColor: c.tarjeta,
      borderWidth: 2, borderColor: c.borde, alignItems: 'center',
      justifyContent: 'center', paddingHorizontal: 16,
    },
    chipText: {fontSize: big + 2, fontWeight: '800', color: c.texto},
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
    healthBox: {alignSelf: 'stretch', gap: 14},
    holdButton: {
      minHeight: 118, borderRadius: 26, alignItems: 'center',
      justifyContent: 'center', padding: 16, gap: 12,
    },
    holdButtonText: {
      fontSize: big + 8, lineHeight: (big + 8) * 1.25, fontWeight: '900',
      color: '#FFFFFF', textAlign: 'center',
    },
    holdTrack: {
      alignSelf: 'stretch', height: 14, borderRadius: 7,
      backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden',
    },
    holdFill: {height: '100%', backgroundColor: '#FFFFFF', borderRadius: 7},
    wideButton: {
      alignSelf: 'stretch', minHeight: 76, borderRadius: 24,
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    wideButtonText: {fontSize: big + 6, fontWeight: '900', color: '#FFFFFF'},
    fallback: {alignSelf: 'stretch', gap: 12},
    fallbackButton: {
      minHeight: 76, borderRadius: 24, backgroundColor: c.tarjeta,
      borderWidth: 2, borderColor: c.borde, alignItems: 'center',
      justifyContent: 'center', paddingHorizontal: 16,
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
