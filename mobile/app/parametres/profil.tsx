import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  ActionItem, ActionToggle, AlfredInput, FormField, ModalScreen, Stepper,
  useTheme,
} from '../../src/design/components';
import { useAlfred } from '../../src/data/store';

/**
 * Paramètres · Profil — gas/modals/Profil.html : objectif de dépense
 * par jour (stepper, 0 = désactivé) et Le Mammouth. Le Mammouth est
 * conservé comme réglage ; l'envoi d'email viendra avec le backend.
 */
export default function ProfilScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { preferences, setPreferences } = useAlfred();
  const goal = preferences.dailyGoalEuros;
  return (
    <ModalScreen title="Paramètres · Profil" onBack={() => router.back()}>
      <View style={{ gap: 8 }}>
        <ActionItem
          icon="🎯" label="Objectif de dépense / jour" desc="0 € = désactivé"
          right={(
            <Stepper
              value={`${goal} €`}
              minusDisabled={goal <= 0}
              onMinus={() => setPreferences({ dailyGoalEuros: Math.max(0, goal - 1) })}
              onPlus={() => setPreferences({ dailyGoalEuros: goal + 1 })}
            />
          )}
        />
        <ActionItem
          icon="🦣" label="Le Mammouth"
          desc={preferences.mammothEnabled ? 'Activé' : 'Désactivé'}
          right={(
            <ActionToggle
              value={preferences.mammothEnabled}
              accessibilityLabel="Activer Le Mammouth"
              onChange={(v) => setPreferences({ mammothEnabled: v })}
            />
          )}
        />
      </View>
      {preferences.mammothEnabled ? (
        <View style={{ gap: 14 }}>
          <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
            Un proche (parent, conjoint, ami) prévenu par email lorsque le
            mois devient difficile (météo Orage). Une seule alerte par
            épisode. L'envoi arrivera avec le mini-backend ; le réglage
            est conservé en local dès maintenant.
          </Text>
          <FormField label="Nom du Mammouth">
            <AlfredInput
              value={preferences.mammothName}
              onChangeText={(t) => setPreferences({ mammothName: t })}
              placeholder="Camille" accessibilityLabel="Nom du Mammouth"
            />
          </FormField>
          <FormField label="Email du Mammouth">
            <AlfredInput
              value={preferences.mammothEmail}
              onChangeText={(t) => setPreferences({ mammothEmail: t })}
              placeholder="camille@exemple.fr"
              keyboardType="email-address" autoCapitalize="none"
              accessibilityLabel="Email du Mammouth"
            />
          </FormField>
          <FormField label="Message (laisser vide pour le message par défaut)">
            <AlfredInput
              value={preferences.mammothMessage}
              onChangeText={(t) => setPreferences({ mammothMessage: t })}
              placeholder="Coucou, le mois est un peu serré…"
              multiline
              accessibilityLabel="Message du Mammouth"
            />
          </FormField>
        </View>
      ) : null}
    </ModalScreen>
  );
}
