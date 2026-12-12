import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { GlassCard, theme } from '../../src/design/components';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { monthKeyOf } from '../../src/domain/dates';
import { buildMonthlyForecast } from '../../src/domain/forecast';
import { formatEUR } from '../../src/domain/money';

/**
 * Écran Prévisionnel : soldes CUMULATIFS par compte, colonnes dynamiques
 * (les comptes sont des données, plus Budget/LEP/LA/CSL figés).
 * Données lues via la couche repository.
 */
export default function PrevisionnelScreen() {
  const { loading, data, today } = useAlfred();
  const accounts = data.accounts.filter((a) => !a.archivedAt);

  if (loading || accounts.length === 0) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <GlassCard title="Prévisionnel">
          <Text style={styles.muted}>
            {loading ? 'Ouverture de la base locale…' : 'Ajoute d’abord un compte.'}
          </Text>
        </GlassCard>
      </ScrollView>
    );
  }

  const rows = buildMonthlyForecast(toForecastInput(data), monthKeyOf(today), 12);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title="Prévisionnel">
        <View style={styles.row}>
          <Text style={[styles.header, styles.month]}>Mois</Text>
          {accounts.map((a) => (
            <Text key={a.id} style={[styles.header, styles.amount]}>
              {a.name.replace(' (démo)', '')}
            </Text>
          ))}
        </View>
        {rows.map((row, index) => (
          <View key={row.month}>
            <View style={styles.row}>
              <Text style={[styles.month, index === 0 && styles.current]}>{row.month}</Text>
              {accounts.map((a) => {
                const balance = row.balancesCents[a.id] ?? 0;
                return (
                  <Text
                    key={a.id}
                    style={[styles.amount, balance < 0 && styles.negative]}
                  >
                    {formatEUR(balance, { hideCents: true })}
                  </Text>
                );
              })}
            </View>
            {row.events.map((event, i) => (
              <Text key={i} style={styles.event}>⚠ {event.message}</Text>
            ))}
          </View>
        ))}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingTop: 48, paddingBottom: 110 },
  muted: { color: theme.muted, fontSize: 13 },
  row: { flexDirection: 'row', paddingVertical: 6 },
  header: {
    color: theme.muted, fontSize: 11, fontWeight: '700',
    letterSpacing: 1, textTransform: 'uppercase',
  },
  month: { flex: 1.1, color: theme.text, fontSize: 14, fontVariant: ['tabular-nums'] },
  current: { color: theme.primary, fontWeight: '700' },
  amount: {
    flex: 1, textAlign: 'right', color: theme.text, fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  negative: { color: theme.danger },
  event: { color: theme.warning, fontSize: 12, paddingVertical: 2 },
});
