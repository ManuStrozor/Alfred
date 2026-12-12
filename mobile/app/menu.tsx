import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';

import { ActionItem, ModalScreen, useTheme } from '../src/design/components';
import { useAlfred } from '../src/data/store';
import { deriveTasks } from '../src/data/tasks';

/**
 * Hub Menu — transposition de gas/shared/Menu.html : Tâches, Outils,
 * Comptes, Paramètres, badge tâches, version en pied. Remplace
 * l'écran « Gérer » inventé des jalons précédents.
 */
export default function MenuScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { data, payCandidates } = useAlfred();
  const taskCount = deriveTasks(data, payCandidates).length;
  const version = Constants.expoConfig?.version ?? '0.2.0';
  return (
    <ModalScreen
      title="Menu"
      onBack={() => router.back()}
      footer={(
        <Text style={[styles.version, { color: theme.muted }]}>v{version}</Text>
      )}
    >
      <View style={styles.list}>
        <ActionItem
          icon="✅" label="Tâches" desc="Pochettes à configurer"
          badge={taskCount}
          onPress={() => router.push('/taches')}
        />
        <ActionItem
          icon="🛠️" label="Outils" desc="Passer en paie"
          onPress={() => router.push('/outils')}
        />
        <ActionItem
          icon="🏦" label="Comptes" desc="Connexion · comptes affichés"
          onPress={() => router.push('/comptes')}
        />
        <ActionItem
          icon="⚙️" label="Paramètres" desc="Confidentialité · Apparence · Système"
          onPress={() => router.push('/parametres')}
        />
      </View>
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  version: { textAlign: 'center', fontSize: 11, marginTop: 22, opacity: 0.6 },
});
