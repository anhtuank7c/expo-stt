import type { ReactNode } from 'react';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

export function SafeArea({ children }: { children: ReactNode }) {
  // With the initial metrics, the first frame is already in place.
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>{children}</SafeAreaProvider>;
}

/** Notch, Dynamic Island, home indicator, and the sides in landscape. */
export const useInsets = () => useSafeAreaInsets();
