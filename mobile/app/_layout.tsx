import React, { useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AlfredProvider, useAlfred } from '../src/data/store';
import { Splash, ToastProvider, useTheme } from '../src/design/components';

/**
 * Coquille racine : thème sombre par défaut (clair en réglage),
 * splash A.L.F.R.E.D au lancement (désactivable), toasts.
 * Les écrans « modales » de l'Apps Script sont des routes pleine page
 * qui glissent par-dessus les onglets, comme .modal-overlay.
 */
function Shell() {
  const theme = useTheme();
  const { preferences, loading } = useAlfred();
  const [splashDismissed, setSplashDismissed] = useState(false);
  const showSplash = !preferences.hideSplash && !splashDismissed;
  return (
    <ToastProvider>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <StatusBar style={preferences.lightTheme ? 'dark' : 'light'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.background },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
        </Stack>
        {showSplash && !loading ? (
          <Splash onDismiss={() => setSplashDismissed(true)} />
        ) : null}
      </View>
    </ToastProvider>
  );
}

export default function RootLayout() {
  return (
    <AlfredProvider>
      <Shell />
    </AlfredProvider>
  );
}
