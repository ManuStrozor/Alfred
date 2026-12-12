import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { FloatingNav } from '../../src/design/components';

/**
 * Les 3 onglets historiques — Budget / Estimer / Prévisionnel —
 * avec la navigation basse flottante de l'Apps Script.
 * Le bouton menu (☰) ouvre l'écran Gérer (ajouts transaction/compte/pochette).
 */
const TABS = [
  { key: 'index', label: 'Budget', icon: '◐' },
  { key: 'estimer', label: 'Estimer', icon: '◎' },
  { key: 'previsionnel', label: 'Prévisionnel', icon: '↗' },
];

function TabBar({ state, navigation }: BottomTabBarProps) {
  const router = useRouter();
  const activeKey = state.routes[state.index]?.name ?? 'index';
  return (
    <FloatingNav
      tabs={TABS}
      activeKey={activeKey}
      onSelect={(key) => {
        if (key === 'menu') router.push('/gerer');
        else navigation.navigate(key);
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
