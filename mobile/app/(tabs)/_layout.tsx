import React from 'react';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { FloatingNav } from '../../src/design/components';

/**
 * Les 3 onglets historiques — Budget / Estimer / Prévisionnel —
 * avec la navigation basse flottante de l'Apps Script.
 * Le bouton menu (☰) ouvrira la feuille Menu (jalon suivant).
 */
const TABS = [
  { key: 'index', label: 'Budget', icon: '◐' },
  { key: 'estimer', label: 'Estimer', icon: '◎' },
  { key: 'previsionnel', label: 'Prévisionnel', icon: '↗' },
];

function TabBar({ state, navigation }: BottomTabBarProps) {
  const activeKey = state.routes[state.index]?.name ?? 'index';
  return (
    <FloatingNav
      tabs={TABS}
      activeKey={activeKey}
      onSelect={(key) => {
        if (key !== 'menu') navigation.navigate(key);
        // TODO jalon 2 : ouvrir la feuille Menu (Tâches, Outils, Comptes, Paramètres).
      }}
    />
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Budget' }} />
      <Tabs.Screen name="estimer" options={{ title: 'Estimer' }} />
      <Tabs.Screen name="previsionnel" options={{ title: 'Prévisionnel' }} />
    </Tabs>
  );
}
