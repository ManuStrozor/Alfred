import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  ActionItem, ActionToggle, AlfredInput, Chips, FormField, ModalScreen,
  PrimaryButton, useFmt, useTheme,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { useAlfred, toForecastInput } from '../../src/data/store';
import { ACCOUNT_TEMPLATES } from '../../src/domain/templates';
import { balanceAt } from '../../src/domain/forecast';
import { parseEuros, useRun } from '../../src/design/screenHelpers';

/**
 * Comptes · Connexions disponibles — gas/modals/Accounts.html :
 * choisir les comptes affichés sur Budget (⭐ = compte principal,
 * celui du budget et des pochettes), et ajouter un compte dynamique
 * depuis un modèle (LEP/Livret A/CSL ne sont plus codés en dur).
 */
export default function ConnexionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const run = useRun();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const [templateId, setTemplateId] = useState('livret-a');
  const [accountName, setAccountName] = useState('');
  const [opening, setOpening] = useState('');

  const accounts = store.data.accounts.filter((a) => !a.archivedAt);
  const input = toForecastInput(store.data);

  return (
    <ModalScreen
      title="Comptes · Connexions disponibles"
      onBack={() => router.back()}
    >
      <Text style={styles.intro}>
        Sélectionnez les comptes à afficher sur la page Budget. Le compte
        principal (⭐) est celui utilisé pour le budget et les pochettes.
      </Text>
      <View style={{ gap: 8 }}>
        {accounts.map((account) => {
          const isMain = account.id === store.mainAccount?.id;
          return (
            <ActionItem
              key={account.id}
              icon={isMain ? '⭐' : '🏦'}
              label={account.name}
              desc={`${fmt(balanceAt(input, account.id, store.today))} · ${account.currency}`}
              right={(
                <ActionToggle
                  value={Boolean(account.pinned)}
                  accessibilityLabel={`Afficher ${account.name} sur Budget`}
                  onChange={(pinned) => run(async () => {
                    await store.updateAccount({ ...account, pinned });
                    return pinned
                      ? `✅ ${account.name} affiché sur Budget.`
                      : `✅ ${account.name} masqué sur Budget.`;
                  })}
                />
              )}
            />
          );
        })}
      </View>

      <Text style={styles.sectionTitle}>Ajouter un compte</Text>
      <Chips
        options={ACCOUNT_TEMPLATES.map((t) => ({ id: t.id, label: t.label }))}
        value={templateId}
        onChange={setTemplateId}
      />
      <Text style={styles.muted}>
        {ACCOUNT_TEMPLATES.find((t) => t.id === templateId)?.description}
      </Text>
      <FormField label="Nom (optionnel)">
        <AlfredInput
          value={accountName} onChangeText={setAccountName}
          placeholder="Nom du compte" accessibilityLabel="Nom du compte"
        />
      </FormField>
      <FormField label="Solde d'ouverture (€, optionnel)">
        <AlfredInput
          value={opening} onChangeText={setOpening}
          placeholder="0,00" keyboardType="decimal-pad"
          accessibilityLabel="Solde d'ouverture en euros"
        />
      </FormField>
      <PrimaryButton
        label="Créer le compte"
        onPress={() => run(async () => {
          const openingEuros = opening.trim() ? parseEuros(opening) : undefined;
          if (openingEuros !== undefined && !Number.isFinite(openingEuros)) {
            throw new Error('Solde d’ouverture invalide.');
          }
          const account = await store.addAccountFromTemplate(
            templateId, accountName || undefined, openingEuros,
          );
          setAccountName(''); setOpening('');
          return `✅ Compte « ${account.name} » créé.`;
        })}
      />
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    intro: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    muted: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    sectionTitle: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 14,
    },
  });
}
