import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { FloatingNav } from '../../src/design/components';
import type { NavTab } from '../../src/design/components';
import { useAlfred } from '../../src/data/store';
import { deriveTasks } from '../../src/data/tasks';

/**
 * Les 3 onglets historiques — Budget / Estimer / Prévisionnel — avec la
 * navigation basse en pilule et ses icônes SVG d'origine
 * (gas/shared/Nav.html). Le bouton menu ouvre le hub Menu pleine page
 * (gas/shared/Menu.html), badge = tâches en attente.
 */
const TABS: NavTab[] = [
  { key: 'index', label: 'Budget', icon: 'budget' },
  { key: 'estimer', label: 'Estimer', icon: 'estimer' },
  { key: 'previsionnel', label: 'Prévisionnel', icon: 'previsionnel' },
];

function TabBar({ state, navigation }: BottomTabBarProps) {
  const router = useRouter();
  const { data, payCandidates } = useAlfred();
  const activeKey = state.routes[state.index]?.name ?? 'index';
  const badge = deriveTasks(data, payCandidates).length;
  return (
    <FloatingNav
      tabs={TABS}
      activeKey={activeKey}
      badge={badge}
      onSelect={(key) => {
        if (key === 'menu') router.push('/menu');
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
