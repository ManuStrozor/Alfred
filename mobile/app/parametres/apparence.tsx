import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ActionToggle, ModalScreen } from '../../src/design/components';
import { useAlfred } from '../../src/data/store';

/** Paramètres · Apparence — gas/modals/Appearance.html (thème + Interface). */
export default function ApparenceScreen() {
  const router = useRouter();
  const { preferences, setPreferences } = useAlfred();
  return (
    <ModalScreen title="Paramètres · Apparence" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🌓" label="Thème"
          desc={preferences.lightTheme ? 'Mode clair' : 'Mode sombre'}
          right={(
            <ActionToggle
              value={preferences.lightTheme}
              accessibilityLabel="Basculer le thème"
              onChange={(v) => setPreferences({ lightTheme: v })}
            />
          )}
        />
        <ActionItem
          icon="🧩" label="Interface"
          desc="Aperçu transactions · libellés nav · splash"
          onPress={() => router.push('/parametres/interface')}
        />
      </View>
    </ModalScreen>
  );
}
