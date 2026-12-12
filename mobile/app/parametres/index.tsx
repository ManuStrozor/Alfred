import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ModalScreen } from '../../src/design/components';

/** Sous-menu Paramètres — gas/modals/Parametres.html. */
export default function ParametresScreen() {
  const router = useRouter();
  return (
    <ModalScreen title="Menu · Paramètres" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="👤" label="Profil"
          onPress={() => router.push('/parametres/profil')}
        />
        <ActionItem
          icon="🔒" label="Confidentialité" desc="Masquage des montants"
          onPress={() => router.push('/parametres/confidentialite')}
        />
        <ActionItem
          icon="🎨" label="Apparence" desc="Thème · Interface"
          onPress={() => router.push('/parametres/apparence')}
        />
        <ActionItem
          icon="⚙️" label="Système" desc="Auto-import · Propriétés"
          onPress={() => router.push('/parametres/systeme')}
        />
      </View>
    </ModalScreen>
  );
}
