import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { theme } from '../src/design/components';
import { AlfredProvider } from '../src/data/store';

/** Coquille racine : thème sombre par défaut, comme l'Apps Script. */
export default function RootLayout() {
  return (
    <AlfredProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </AlfredProvider>
  );
}
