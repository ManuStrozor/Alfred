import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ActionToggle, ModalScreen, Stepper } from '../../src/design/components';
import { useAlfred } from '../../src/data/store';

/** Apparence · Interface — gas/modals/Interface.html. */
export default function InterfaceScreen() {
  const router = useRouter();
  const { preferences, setPreferences } = useAlfred();
  return (
    <ModalScreen title="Apparence · Interface" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🔢" label="Aperçu transactions"
          desc="Nombre affiché sur la page Budget"
          right={(
            <Stepper
              value={String(preferences.transLimit)}
              minusDisabled={preferences.transLimit <= 1}
              onMinus={() => setPreferences({
                transLimit: Math.max(1, preferences.transLimit - 1),
              })}
              onPlus={() => setPreferences({
                transLimit: Math.min(5, preferences.transLimit + 1),
              })}
            />
          )}
        />
        <ActionItem
          icon="🏷️" label="Masquer les libellés nav"
          desc={preferences.hideNavLabels ? 'Masqués' : 'Affichés'}
          right={(
            <ActionToggle
              value={preferences.hideNavLabels}
              accessibilityLabel="Basculer libellés nav bar"
              onChange={(v) => setPreferences({ hideNavLabels: v })}
            />
          )}
        />
        <ActionItem
          icon="🌅" label="Désactiver le Splash"
          desc={preferences.hideSplash ? 'Désactivé' : 'Activé'}
          right={(
            <ActionToggle
              value={preferences.hideSplash}
              accessibilityLabel="Basculer splash"
              onChange={(v) => setPreferences({ hideSplash: v })}
            />
          )}
        />
      </View>
    </ModalScreen>
  );
}
