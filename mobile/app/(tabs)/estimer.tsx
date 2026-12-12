import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { GlassCard, WeatherBadge, theme } from '../../src/design/components';
import { sampleInput } from '../../src/data/sampleData';
import { computeBudgetSnapshot, estimateExpense } from '../../src/domain/budget';
import { eurosToCents, formatEUR } from '../../src/domain/money';

/** Écran Estimer : « puis-je dépenser X ? », verdict immédiat, rien n'est enregistré. */
export default function EstimerScreen() {
  const [text, setText] = useState('');
  const snapshot = computeBudgetSnapshot(
    sampleInput, 'cc',
    { start: '2027-01-01', end: '2027-01-31' },
    '2027-01-10',
  );
  const parsed = Number(text.replace(',', '.'));
  const estimate = Number.isFinite(parsed) && parsed > 0
    ? estimateExpense(snapshot, eurosToCents(parsed))
    : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title="Estimer une dépense (démo)">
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
            Marge actuelle : {formatEUR(snapshot.margeJournaliereCents)} / jour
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
