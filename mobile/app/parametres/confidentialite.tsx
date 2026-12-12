import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ActionToggle, ModalScreen } from '../../src/design/components';
import { useAlfred } from '../../src/data/store';

/** Paramètres · Confidentialité — gas/modals/Confidentialite.html. */
export default function ConfidentialiteScreen() {
  const router = useRouter();
  const { preferences, setPreferences } = useAlfred();
  return (
    <ModalScreen title="Paramètres · Confidentialité" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🔐" label="Politique de confidentialité" desc="RGPD"
          right={<Text style={{ fontSize: 16 }}>🔗</Text>}
        />
        <ActionItem
          icon="🙈" label="Masquer les montants"
          desc={preferences.hideAmounts ? 'Masqués' : 'Affichés'}
          right={(
            <ActionToggle
              value={preferences.hideAmounts}
              accessibilityLabel="Basculer affichage montants"
              onChange={(v) => setPreferences({ hideAmounts: v })}
            />
          )}
        />
      </View>
    </ModalScreen>
  );
}
