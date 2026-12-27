import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AppGateOverlay } from '@/components/app-gate';
import { AppToast } from '@/components/app-toast';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { storeHydrated } from '@/stores/split-data-store';

SplashScreen.preventAutoHideAsync().catch(() => {});

function SplashGate() {
  const { initializing } = useAuth();

  useEffect(() => {
    if (!initializing) {
      // Wait for MMKV store rehydration before hiding splash
      storeHydrated.then(() => {
        SplashScreen.hideAsync().catch(() => {});
      });
    }
  }, [initializing]);

  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <SplashGate />
          <NavigationThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
            <Stack screenOptions={{ headerShown: false }} />
            <AppToast />
            <AppGateOverlay />
          </NavigationThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
