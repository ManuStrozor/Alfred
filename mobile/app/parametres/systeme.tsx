import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  ActionItem, ActionToggle, ModalScreen, WarningBox, useTheme,
} from '../../src/design/components';
import { useAlfred } from '../../src/data/store';

/**
 * Paramètres · Système — gas/modals/Systeme.html. L'auto-import et les
 * propriétés script sont des notions Apps Script : on conserve le
 * réglage auto-import (phase 2 bancaire) et on explique l'équivalent
 * local, sans exposer de secret.
 */
export default function SystemeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { preferences, setPreferences, persistent } = useAlfred();
  return (
    <ModalScreen title="Paramètres · Système" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🤖" label="Auto-import bancaire"
          desc={preferences.autoImport ? 'Activé' : 'Désactivé'}
          right={(
            <ActionToggle
              value={preferences.autoImport}
              accessibilityLabel="Basculer auto-import"
              onChange={(v) => setPreferences({ autoImport: v })}
            />
          )}
        />
        <ActionItem
          icon="🗄️" label="Données locales"
          desc={persistent
            ? 'Base SQLite sur l’appareil, hors ligne'
            : 'Base SQLite non active : données en mémoire seulement'}
        />
      </View>
      <WarningBox>
        Les « Propriétés Script &amp; User » de l'Apps Script n'existent pas
        ici : aucun secret n'est stocké dans l'appli. Les clés de connexion
        bancaire vivront côté mini-backend en phase 2.
      </WarningBox>
      <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
        L'auto-import s'appliquera aux transactions bancaires quand la
        connexion toute-banque sera branchée ; le réglage est conservé dès
        maintenant.
      </Text>
    </ModalScreen>
  );
}
