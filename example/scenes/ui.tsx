import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useSpeechVolume, type SpeechError, type SpeechErrorCode } from 'expo-stt';
import { createContext, use, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

/** Parts the demo apps share. Each app brings its own layout, colors and logic. */

export type Locale = 'en-US' | 'vi-VN';
export type IconName = ComponentProps<typeof Ionicons>['name'];

type Demo = { locale: Locale; setLocale: (locale: Locale) => void; close: () => void };

export const DemoContext = createContext<Demo>({ locale: 'en-US', setLocale() {}, close() {} });

// Good enough for a demo, and no native dependency: react-native-safe-area-context generates C++
// files whose paths are too long to build this example on Windows.
export const INSETS = {
  top: Platform.OS === 'web' ? 0 : Constants.statusBarHeight,
  bottom: Platform.select({ android: 48, ios: 34, default: 0 }),
};

export const useDemo = () => use(DemoContext);

/** Safe areas, a back button and the language switch. */
export function Screen(props: { title: string; color: string; background: string; children: ReactNode }) {
  const { title, color, background, children } = props;
  const { locale, setLocale, close } = useDemo();
  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: background, paddingTop: INSETS.top, paddingBottom: INSETS.bottom },
      ]}
    >
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="All demos" hitSlop={10} onPress={close}>
          <Ionicons name="chevron-back" size={24} color={color} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color }]}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Language: ${locale}`}
          hitSlop={10}
          onPress={() => setLocale(locale === 'en-US' ? 'vi-VN' : 'en-US')}
          style={[styles.locale, { borderColor: color }]}
        >
          <Text style={[styles.localeText, { color }]}>{locale.slice(0, 2).toUpperCase()}</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

export function IconButton(props: {
  icon: IconName;
  label: string;
  color: string;
  background: string;
  size?: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { icon, label, color, background, size = 52, disabled, onPress } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        {
          width: size,
          height: size,
          backgroundColor: background,
          opacity: disabled ? 0.35 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={size * 0.46} color={color} />
    </Pressable>
  );
}

/** A microphone button with a halo that follows the voice. */
export function MicButton(props: {
  isActive: boolean;
  color: string;
  background: string;
  size?: number;
  onPress: () => void;
}) {
  const { isActive, color, background, size = 72, onPress } = props;
  return (
    <View style={styles.center}>
      {isActive && <Halo color={background} size={size} />}
      <IconButton
        icon={isActive ? 'stop' : 'mic'}
        label={isActive ? 'Stop listening' : 'Start listening'}
        color={color}
        background={background}
        size={size}
        onPress={onPress}
      />
    </View>
  );
}

// On its own, because the volume renders about 15 times per second.
function Halo({ color, size }: { color: string; size: number }) {
  const scale = useSmoothVolume();
  return (
    <Animated.View
      style={[
        styles.halo,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          transform: [{ scale: scale.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1.8] }) }],
        },
      ]}
    />
  );
}

const BARS = [0.35, 0.6, 0.9, 0.5, 1, 0.7, 0.95, 0.45, 0.8, 0.55, 0.85, 0.4];

export function Waveform({ color, height = 36 }: { color: string; height?: number }) {
  const volume = useSmoothVolume();
  return (
    <View accessible={false} style={[styles.wave, { height }]}>
      {BARS.map((weight, index) => (
        <Animated.View
          key={index}
          style={{
            width: 4,
            height,
            borderRadius: 2,
            backgroundColor: color,
            transform: [{ scaleY: volume.interpolate({ inputRange: [0, 1], outputRange: [0.1, weight] }) }],
          }}
        />
      ))}
    </View>
  );
}

function useSmoothVolume() {
  const level = useSpeechVolume();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(value, {
      toValue: level,
      duration: 80,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [level, value]);
  return value;
}

/** What each error means to the user. `null` is not worth a message. */
const MESSAGES: Record<SpeechErrorCode, string | null> = {
  'not-allowed': 'The microphone is blocked. Allow it in the settings.',
  'language-not-supported': 'This language is not available on this device.',
  'no-speech': 'I did not hear anything. Try again.',
  network: 'Speech recognition needs a connection.',
  'audio-capture': 'The microphone is not available.',
  busy: 'The microphone is already in use.',
  interrupted: 'Listening was interrupted.',
  'service-unavailable':
    Platform.OS === 'web'
      ? 'This browser cannot recognize speech. Try Chrome, Edge or Firefox.'
      : 'This device cannot recognize speech.',
  aborted: null,
  unknown: 'Something went wrong. Try again.',
};

export function ErrorNote({ error }: { error: SpeechError | null }) {
  const message = error && MESSAGES[error.code];
  if (!message) return null;
  const canFix = error.code === 'not-allowed' && Platform.OS !== 'web';
  return (
    <View accessibilityLiveRegion="polite" style={styles.error}>
      <Ionicons name="alert-circle" size={18} color="#8a1c1c" />
      <Text style={styles.errorText}>{message}</Text>
      {canFix && (
        <Text accessibilityRole="link" style={styles.errorLink} onPress={() => void Linking.openSettings()}>
          Settings
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 56 },
  title: { flex: 1, fontSize: 17, fontWeight: '700' },
  locale: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  localeText: { fontSize: 12, fontWeight: '700' },
  center: { alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', opacity: 0.22 },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fde4e1',
  },
  errorText: { flex: 1, color: '#8a1c1c', fontSize: 14 },
  errorLink: { color: '#8a1c1c', fontWeight: '700' },
});
