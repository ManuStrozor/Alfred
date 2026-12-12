import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  ActionItem, AlfredInput, Chips, FormField, ModalScreen, PrimaryButton,
  useFmt, useTheme,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { useAlfred } from '../../src/data/store';
import { parseEuros, useRun } from '../../src/design/screenHelpers';

/**
 * Transfert entre comptes : montant toujours positif, source →
 * destination (correction du signe implicite d'épargne de l'original).
 * Rangé sous Comptes, là où vivent les comptes.
 */
export default function TransfertScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const run = useRun();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState<string | undefined>(undefined);
  const [to, setTo] = useState<string | undefined>(undefined);

  const accounts = store.data.accounts.filter((a) => !a.archivedAt);
  const options = accounts.map((a) => ({ id: a.id, label: a.name, color: a.color }));

  return (
    <ModalScreen title="Comptes · Transfert" onBack={() => router.back()}>
      <FormField label="Libellé">
        <AlfredInput
          value={label} onChangeText={setLabel}
          placeholder="Ex. Versement Livret A"
          accessibilityLabel="Libellé du transfert"
        />
      </FormField>
      <FormField label="Montant (€, toujours positif)">
        <AlfredInput
          value={amount} onChangeText={setAmount}
          placeholder="0,00" keyboardType="decimal-pad"
          accessibilityLabel="Montant du transfert en euros"
        />
      </FormField>
      <FormField label="Depuis">
        <Chips
          options={options}
          value={from ?? store.mainAccount?.id}
          onChange={setFrom}
        />
      </FormField>
      <FormField label="Vers">
        <Chips options={options} value={to} onChange={setTo} />
      </FormField>
      <PrimaryButton
        label="Enregistrer le transfert"
        onPress={() => run(async () => {
          const fromId = from ?? store.mainAccount?.id;
          if (!fromId || !to) throw new Error('Choisis source et destination.');
          if (fromId === to) throw new Error('Source et destination identiques.');
          const value = parseEuros(amount);
          if (!Number.isFinite(value) || value <= 0) throw new Error('Montant invalide.');
          await store.addTransfer({
            label, amountEuros: value, fromAccountId: fromId, toAccountId: to,
          });
          setLabel(''); setAmount('');
          return '✅ Transfert enregistré.';
        })}
      />

      <Text style={styles.sectionTitle}>Transferts récents</Text>
      <View style={{ gap: 8 }}>
        {[...store.data.transfers]
          .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10)
          .map((tr) => (
            <ActionItem
              key={tr.id}
              icon="🔀"
              label={`${tr.label} · ${fmt(tr.amountCents)}`}
              desc={`${tr.date} · ${accounts.find((a) => a.id === tr.fromAccountId)?.name ?? ''} → ${accounts.find((a) => a.id === tr.toAccountId)?.name ?? ''}`}
              right={(
                <Text
                  style={styles.delete}
                  onPress={() => Alert.alert('Supprimer ?', tr.label, [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Supprimer', style: 'destructive',
                      onPress: () => run(async () => {
                        await store.deleteTransfer(tr.id);
                        return '✅ Transfert supprimé.';
                      }),
                    },
                  ])}
                >
                  Suppr.
                </Text>
              )}
            />
          ))}
      </View>
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    sectionTitle: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 14,
    },
    delete: { color: theme.danger, fontSize: 13, fontWeight: '700', padding: 6 },
  });
}
