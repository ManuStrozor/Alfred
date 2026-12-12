import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ModalScreen } from '../../src/design/components';

/**
 * Sous-menu Comptes — gas/modals/Comptes.html, plus le transfert entre
 * comptes (fondamental nouveau : versements d'épargne typés) rangé ici
 * plutôt que dans un écran inventé.
 */
export default function ComptesScreen() {
  const router = useRouter();
  return (
    <ModalScreen title="Menu · Comptes" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🏦" label="Connecter vos comptes" desc="service Open Banking (PSD2)"
          onPress={() => router.push('/comptes/connecter')}
        />
        <ActionItem
          icon="💳" label="Connexions disponibles"
          desc="Choisir les comptes affichés sur Budget"
          onPress={() => router.push('/comptes/connexions')}
        />
        <ActionItem
          icon="🔀" label="Transfert entre comptes"
          desc="Versement d'épargne, retrait, virement interne"
          onPress={() => router.push('/comptes/transfert')}
        />
      </View>
    </ModalScreen>
  );
}
