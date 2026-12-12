import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Donut, GlassCard, HeroAmount, WeatherBadge, theme } from '../../src/design/components';
import { sampleInput, samplePockets } from '../../src/data/sampleData';
import { computeBudgetSnapshot } from '../../src/domain/budget';
import { donutByPocket } from '../../src/domain/pockets';
import { balanceAt } from '../../src/domain/forecast';
import { formatEUR } from '../../src/domain/money';

/**
 * Écran Budget — transposition de gas/pages/Budget.html.
 * Données fictives de démonstration tant que SQLite n'est pas branché.
 * Héros = reste à vivre du mois ; solde prévisionnel en sous-ligne
 * (hypothèse documentée, question ouverte n°1 pour Manu).
 */
export default function BudgetScreen() {
  const period = { start: '2027-01-01', end: '2027-01-31' };
  const asOf = '2027-01-10';
  const snapshot = computeBudgetSnapshot(sampleInput, 'cc', period, asOf);
  const donut = donutByPocket(samplePockets, sampleInput.transactions, period.start, period.end);
  const pinned = sampleInput.accounts.filter((a) => a.pinned);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title="Budget prévisionnel · Janvier (démo)">
        <HeroAmount cents={snapshot.resteAVivreCents} />
        <WeatherBadge
          weather={snapshot.weather}
          margeJournaliereCents={snapshot.margeJournaliereCents}
          remainingDays={snapshot.remainingDays}
        />
        <Text style={styles.muted}>
          Solde prévisionnel fin de mois : {formatEUR(snapshot.soldePrevisionnelCents)}
        </Text>
      </GlassCard>

      {pinned.map((account) => (
        <GlassCard key={account.id} title={account.name}>
          <Text style={styles.accountBalance}>
            {formatEUR(balanceAt(sampleInput, account.id, asOf))}
          </Text>
        </GlassCard>
      ))}

      <GlassCard title="Transactions récentes">
        {sampleInput.transactions.map((tx) => (
          <View key={tx.id} style={styles.row}>
            <Text style={styles.rowLabel}>{tx.label}</Text>
            <Text style={styles.rowAmount}>{formatEUR(tx.amountCents)}</Text>
          </View>
        ))}
      </GlassCard>

      <GlassCard title="Répartition du budget">
        <Donut slices={donut} />
        {donut.map((slice) => (
          <View key={slice.pocketId} style={styles.row}>
            <Text style={[styles.rowLabel, { color: slice.color }]}>● {slice.label}</Text>
            <Text style={styles.rowAmount}>
              {formatEUR(slice.amountCents)} · {Math.round(slice.share * 100)} %
            </Text>
          </View>
        ))}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingTop: 48, paddingBottom: 110 },
  muted: { color: theme.muted, fontSize: 13, marginTop: 6 },
  accountBalance: {
    color: theme.text, fontSize: 22, fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 6,
  },
  rowLabel: { color: theme.text, fontSize: 15 },
  rowAmount: { color: theme.text, fontSize: 15, fontVariant: ['tabular-nums'] },
});
