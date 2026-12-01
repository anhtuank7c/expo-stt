import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SCENES } from './scenes';
import { SafeArea, useInsets } from './scenes/safeArea';
import { DemoContext, type Locale } from './scenes/ui';

/** On web, `?scene=notes&lang=vi` opens a demo directly. The documentation embeds them this way. */
function readUrl() {
  const params = new URLSearchParams(Platform.OS === 'web' ? window.location.search : '');
  return {
    scene: params.get('scene'),
    locale: toLocale(params.get('lang')),
  };
}

const toLocale = (lang: string | null): Locale => (lang === 'vi' ? 'vi-VN' : 'en-US');

const DARK = ['commands', 'playground'];

export default function App() {
  const [initial] = useState(readUrl);
  const [sceneId, setSceneId] = useState(initial.scene);
  const [locale, setLocale] = useState(initial.locale);
  const scene = SCENES.find(({ id }) => id === sceneId);
  const demo = useMemo(() => ({ locale, setLocale, close: () => setSceneId(null) }), [locale]);

  useEffect(() => {
    if (!sceneId || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSceneId(null);
      return true;
    });
    return () => subscription.remove();
  }, [sceneId]);

  return (
    <SafeArea>
      <StatusBar barStyle={sceneId && DARK.includes(sceneId) ? 'light-content' : 'dark-content'} />
      <DemoContext value={demo}>
        {scene ? <scene.Component key={`${scene.id} ${locale}`} /> : <Home onOpen={setSceneId} />}
      </DemoContext>
    </SafeArea>
  );
}

function Home({ onOpen }: { onOpen: (id: string) => void }) {
  const { top, bottom, left, right } = useInsets();
  return (
    // The padding is around the list, so that nothing scrolls under the status bar.
    <View style={[styles.screen, { paddingTop: top, paddingLeft: left, paddingRight: right }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}>
        <Text accessibilityRole="header" style={styles.title}>
          Say it.{'\n'}See it.
        </Text>
        <Text style={styles.intro}>Seven small apps built with expo-stt. Each one is a single file.</Text>
        <View style={styles.grid}>
          {SCENES.map(({ id, title, subtitle, icon, color, background }) => {
            const isDark = DARK.includes(id);
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => onOpen(id)}
                style={({ pressed }) => [
                  styles.card,
                  { backgroundColor: background, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Ionicons name={icon} size={30} color={color} />
                <View>
                  <Text style={[styles.name, isDark && styles.light]}>{title}</Text>
                  <Text style={[styles.subtitle, isDark && styles.light]}>{subtitle}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 16, paddingTop: 24 },
  title: { color: '#111', fontSize: 46, lineHeight: 50, fontWeight: '800', letterSpacing: -1 },
  intro: { color: '#555', fontSize: 16, lineHeight: 23, marginTop: 10, marginBottom: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 148,
    padding: 18,
    borderRadius: 26,
    justifyContent: 'space-between',
  },
  name: { color: '#111', fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#333', fontSize: 13, marginTop: 2 },
  light: { color: '#f4f7ec' },
});
