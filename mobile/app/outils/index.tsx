import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ModalScreen } from '../../src/design/components';

/** Sous-menu Outils — gas/modals/Outils.html. */
export default function OutilsScreen() {
  const router = useRouter();
  return (
    <ModalScreen title="Menu · Outils" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="💰" label="Passer en paie" desc="Déclarer la paie reçue"
          onPress={() => router.push('/outils/payday')}
        />
      </View>
    </ModalScreen>
  );
}
