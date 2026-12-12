import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { GlassCard, WeatherBadge, theme } from '../../src/design/components';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { computeBudgetSnapshot, estimateExpense } from '../../src/domain/budget';
import { eurosToCents, formatEUR } from '../../src/domain/money';

/** Écran Estimer : « puis-je dépenser X ? », verdict immédiat, rien n'est enregistré. */
export default function EstimerScreen() {
  const [text, setText] = useState('');
  const { loading, data, today, period, mainAccount } = useAlfred();

  if (loading || !mainAccount) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <GlassCard title="Estimer une dépense">
          <Text style={styles.muted}>
            {loading ? 'Ouverture de la base locale…' : 'Ajoute d’abord un compte.'}
          </Text>
        </GlassCard>
      </ScrollView>
    );
  }

  const snapshot = computeBudgetSnapshot(toForecastInput(data), mainAccount.id, period, today);
  const parsed = Number(text.replace(',', '.'));
  const estimate = Number.isFinite(parsed) && parsed > 0
    ? estimateExpense(snapshot, eurosToCents(parsed))
    : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title="Estimer une dépense">
        <TextInput
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          placeholder="Montant en €"
          placeholderTextColor={theme.muted}
          style={styles.input}
          accessibilityLabel="Montant à estimer en euros"
        />
        {estimate ? (
          <>
            <WeatherBadge
              weather={estimate.weather}
              margeJournaliereCents={estimate.newMargeJournaliereCents}
              remainingDays={snapshot.remainingDays}
            />
            <Text style={styles.muted}>
              Reste à vivre après : {formatEUR(estimate.newResteAVivreCents)}
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>
            Budget prévisionnel (reste à vivre) : {formatEUR(snapshot.resteAVivreCents)}
            {'\n'}Marge actuelle : {formatEUR(snapshot.margeJournaliereCents)} / jour
          </Text>
        )}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingTop: 48, paddingBottom: 110 },
  input: {
    backgroundColor: theme.input,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 14,
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontVariant: ['tabular-nums'],
  },
  muted: { color: theme.muted, fontSize: 13, marginTop: 10 },
});
