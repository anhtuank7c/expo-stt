import Constants from 'expo-constants';
import { createContext, use, type ReactNode } from 'react';
import { Platform } from 'react-native';

/**
 * Android and web. iOS measures the real insets, see safeArea.ios.tsx: the library that does it
 * generates C++ files whose paths are too long to build this example for Android on Windows.
 */
const INSETS = {
  top: Platform.OS === 'web' ? 0 : Constants.statusBarHeight,
  bottom: Platform.OS === 'web' ? 0 : 48,
  left: 0,
  right: 0,
};

const InsetsContext = createContext(INSETS);

export function SafeArea({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export const useInsets = () => use(InsetsContext);
