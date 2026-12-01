import * as ExpoStt from 'expo-stt';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

function Button(props: { title: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.button, props.disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{props.title}</Text>
    </Pressable>
  );
}

export default function App() {
  const [locale, setLocale] = useState('vi-VN');
  const [onDevice, setOnDevice] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [permission, requestPermission] = ExpoStt.usePermissions();
  const speech = ExpoStt.useSpeechRecognition({ locale, requiresOnDeviceRecognition: onDevice });

  // Raw events, to check their order on a device.
  useEffect(() => {
    const append = (line: string) => {
      console.log('[stt]', line);
      setLog((lines) => [line, ...lines].slice(0, 30));
    };
    const subscriptions = [
      ExpoStt.addListener('start', () => append('start')),
      ExpoStt.addListener('result', (event) => append(`result ${JSON.stringify(event)}`)),
      ExpoStt.addListener('error', (event) => append(`error ${JSON.stringify(event)}`)),
      ExpoStt.addListener('end', (event) => append(`end ${event.reason}`)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  const start = async () => {
    const { granted } = permission?.granted ? permission : await requestPermission();
    if (granted) await speech.start();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>expo-stt</Text>
      <Text>
        available: {String(ExpoStt.isAvailable())} · permission: {permission?.status ?? '…'}
      </Text>
      <TextInput
        accessibilityLabel="Locale"
        autoCapitalize="none"
        onChangeText={setLocale}
        style={styles.input}
        value={locale}
      />
      <Button
        title={onDevice ? 'On-device only' : 'Any recognizer'}
        onPress={() => setOnDevice(!onDevice)}
      />
      <View style={styles.result}>
        <Text>status: {speech.status}</Text>
        <Text style={speech.isFinal ? styles.final : styles.interim}>{speech.transcript}</Text>
        {speech.error && (
          <Text style={styles.error}>
            {speech.error.code}: {speech.error.message}
          </Text>
        )}
      </View>
      <Button title="Start" disabled={speech.status !== 'idle'} onPress={start} />
      <Button title="Stop" disabled={speech.status !== 'listening'} onPress={speech.stop} />
      <Button title="Abort" disabled={speech.status === 'idle'} onPress={speech.abort} />
      <Button
        title="Start, abort, start"
        disabled={speech.status !== 'idle'}
        onPress={async () => {
          const first = ExpoStt.start({ locale }).catch((e) => console.log('[stt] first', e.code));
          await ExpoStt.abort();
          await first;
          await speech.start();
        }}
      />
      <Button
        title="List locales"
        onPress={async () => {
          const locales = await ExpoStt.getSupportedLocalesAsync();
          setLog((lines) => [`locales ${locales.join(', ') || 'unknown'}`, ...lines]);
        }}
      />
      {log.map((line, index) => (
        <Text key={log.length - index} style={styles.log}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20, paddingTop: 60, gap: 10 },
  title: { fontSize: 24, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#999', borderRadius: 6, padding: 10, color: '#000' },
  result: { borderWidth: 1, borderColor: '#999', borderRadius: 6, padding: 14, minHeight: 110 },
  final: { fontSize: 18, fontWeight: '600' },
  interim: { fontSize: 18, color: '#666' },
  error: { color: '#b00020' },
  button: { backgroundColor: '#1a5fb4', borderRadius: 6, padding: 12, alignItems: 'center' },
  disabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontWeight: '600' },
  log: { fontFamily: 'monospace', fontSize: 11 },
});
