import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { GlassCard, theme } from '../../src/design/components';
import { sampleInput } from '../../src/data/sampleData';
import { buildMonthlyForecast } from '../../src/domain/forecast';
import { formatEUR } from '../../src/domain/money';

/**
 * Écran Prévisionnel : soldes CUMULATIFS par compte, colonnes dynamiques
 * (les comptes sont des données, plus Budget/LEP/LA/CSL figés).
 * Données fictives de démonstration.
 */
export default function PrevisionnelScreen() {
  const rows = buildMonthlyForecast(sampleInput, '2027-01', 12);
  const accounts = sampleInput.accounts;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title="Prévisionnel (démo)">
        <View style={styles.row}>
          <Text style={[styles.header, styles.month]}>Mois</Text>
          {accounts.map((a) => (
            <Text key={a.id} style={[styles.header, styles.amount]}>{a.name.replace(' (démo)', '')}</Text>
          ))}
        </View>
        {rows.map((row, index) => (
          <View key={row.month}>
            <View style={styles.row}>
              <Text style={[styles.month, index === 0 && styles.current]}>{row.month}</Text>
              {accounts.map((a) => (
                <Text
                  key={a.id}
                  style={[
                    styles.amount,
                    row.balancesCents[a.id] < 0 && styles.negative,
                  ]}
                >
                  {formatEUR(row.balancesCents[a.id], { hideCents: true })}
                </Text>
              ))}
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
