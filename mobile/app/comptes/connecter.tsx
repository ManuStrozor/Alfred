import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionItem, ModalScreen, WarningBox, useTheme } from '../../src/design/components';

/**
 * Comptes · Connecter vos comptes — gas/modals/Connect.html.
 * La connexion bancaire toute-banque arrive en phase 2 via un
 * mini-backend (aucun secret dans l'appli) : cet écran le dit
 * honnêtement au lieu de simuler un parcours PSD2.
 */
export default function ConnecterScreen() {
  const router = useRouter();
  const theme = useTheme();
  return (
    <ModalScreen title="Comptes · Connecter vos comptes" onBack={() => router.back()}>
      <WarningBox>
        La connexion bancaire (Open Banking PSD2, n'importe quelle banque)
        arrive en phase 2 : elle passera par un mini-backend qui détiendra
        les clés de l'agrégateur, jamais par l'appli. En attendant, tes
        comptes sont suivis en local et tes pochettes fonctionnent déjà
        comme des pockets, quelle que soit ta banque.
      </WarningBox>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="💳" label="Connexions disponibles"
          desc="Comptes locaux affichés sur Budget"
          onPress={() => router.push('/comptes/connexions')}
        />
        <ActionItem
          icon="✅" label="Pochettes" desc="Sous-comptes tenus par Alfred"
          onPress={() => router.push('/taches')}
        />
      </View>
      <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
        Quand la connexion sera là, la détection de paie et l'affectation
        des prélèvements aux pochettes se feront sur les transactions
        importées, avec confirmation — jamais de bascule silencieuse.
      </Text>
    </ModalScreen>
  );
}
