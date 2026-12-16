import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';

import { PressableScale } from '@/shared/components/pressable-scale.component';
import { fadeIn } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { VoiceStatus } from './use-voice-capture.hook';
import { styles } from './voice-panel.styles';

// The ring round the mic, from silence to a loud voice.
const RING_QUIET_SCALE = 0.84;
const RING_LOUD_SCALE = 1.12;

interface VoicePanelProps {
  status: VoiceStatus;
  transcript: string;
  problem: string | null;
  hint: string | null;
  // How loud the voice is, 0 to 1.
  level: SharedValue<number>;
  onPause: () => void;
  onListen: () => void;
  onType: () => void;
  onScan: () => void;
}

function openSettings() {
  void Linking.openSettings();
}

export function VoicePanel({ status, transcript, problem, hint, level, onPause, onListen, onType, onScan }: VoicePanelProps) {
  const reduceMotion = useReducedMotion();
  const listening = status === VoiceStatus.Listening;

  // While listening, the ring grows and shrinks with the voice, so the user
  // sees that Kharcha hears them. With Reduce Motion on, it stays still.
  const ringStyle = useAnimatedStyle(() => {
    const loudness = reduceMotion ? 0 : level.get();
    return {
      opacity: listening ? 0.6 + loudness * 0.4 : 0,
      transform: [{ scale: RING_QUIET_SCALE + loudness * (RING_LOUD_SCALE - RING_QUIET_SCALE) }],
    };
  });

  const micLabel = listening ? 'Listening' : 'Tap to talk';

  return (
    <View style={styles.container}>
      <View style={styles.micArea}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <PressableScale
          accessibilityLabel={listening ? 'Listening. Say an expense.' : 'Start listening'}
          disabled={listening || status === VoiceStatus.Processing}
          onPress={onListen}
          style={[styles.mic, !listening && styles.micIdle]}>
          {status === VoiceStatus.Processing ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <SymbolView name={listening ? 'waveform' : 'mic.fill'} size={34} tintColor={listening ? colors.onAccent : colors.accent} />
          )}
        </PressableScale>
      </View>

      {status === VoiceStatus.Unavailable ? (
        <View style={styles.textBlock}>
          <Text style={styles.problem}>{problem}</Text>
          <Pressable accessibilityRole="button" onPress={openSettings} style={styles.linkButton}>
            <Text style={styles.linkText}>Open Settings</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.textBlock}>
          {status === VoiceStatus.Processing ? (
            <Animated.Text entering={fadeIn()} style={styles.statusPill}>
              Reading…
            </Animated.Text>
          ) : (
            <Animated.View key={status} entering={fadeIn()} style={styles.pill} accessibilityLiveRegion="polite">
              {listening ? <View style={styles.dot} /> : null}
              <Text style={styles.pillText}>{status === VoiceStatus.Paused ? 'Paused' : micLabel}</Text>
            </Animated.View>
          )}
          <Text style={[styles.transcript, !transcript && styles.placeholder]} numberOfLines={3}>
            {transcript || (listening ? 'Say it like “500 on Swiggy”' : 'Tap the mic and say an expense')}
          </Text>
          {hint && !transcript ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      )}

      <View style={styles.actions}>
        {listening ? (
          <Pressable accessibilityRole="button" onPress={onPause} style={styles.actionButton}>
            <SymbolView name="pause.fill" size={14} tintColor={colors.text} />
            <Text style={styles.actionText}>Pause</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onType} style={styles.actionButton}>
          <SymbolView name="keyboard" size={16} tintColor={colors.text} />
          <Text style={styles.actionText}>Type instead</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityHint="Reads the items of a bill from a photo" onPress={onScan} style={styles.actionButton}>
          <SymbolView name="doc.text.viewfinder" size={16} tintColor={colors.text} />
          <Text style={styles.actionText}>Scan bill</Text>
        </Pressable>
      </View>
    </View>
  );
}
