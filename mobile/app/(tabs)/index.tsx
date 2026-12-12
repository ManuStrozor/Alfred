import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Donut, GlassCard, HeroAmount, WeatherBadge, theme } from '../../src/design/components';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { computeBudgetSnapshot } from '../../src/domain/budget';
import { donutByPocket } from '../../src/domain/pockets';
import { balanceAt } from '../../src/domain/forecast';
import { formatEUR } from '../../src/domain/money';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
  'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * Écran Budget — transposition de gas/pages/Budget.html.
 * Données lues via la couche repository (SQLite, seed démo au 1er lancement).
 * Héros = « Budget prévisionnel » = reste à vivre (confirmé par Manu),
 * solde prévisionnel en sous-ligne.
 */
export default function BudgetScreen() {
  const router = useRouter();
  const { loading, error, persistent, data, today, period, mainAccount } = useAlfred();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} />
        <Text style={styles.muted}>Ouverture de la base locale…</Text>
      </View>
    );
  }
  if (!mainAccount) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <GlassCard title="Budget prévisionnel">
          <Text style={styles.muted}>
            Aucun compte pour l'instant. Ajoute ton premier compte depuis un modèle.
          </Text>
        </GlassCard>
        <GlassCard title="Ajouter" onPress={() => router.push('/gerer')}>
          <Text style={styles.action}>＋ Compte, transaction, pochette</Text>
        </GlassCard>
      </ScrollView>
    );
  }

  const input = toForecastInput(data);
  const snapshot = computeBudgetSnapshot(input, mainAccount.id, period, today);
  const donut = donutByPocket(data.pockets, data.transactions, period.start, period.end);
  const pinned = data.accounts.filter((a) => a.pinned && !a.archivedAt);
  const recent = [...data.transactions]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 5);
  const monthLabel = MONTHS[Number(period.start.slice(5, 7)) - 1] ?? '';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <GlassCard title={`Budget prévisionnel · ${monthLabel}`}>
        <HeroAmount cents={snapshot.resteAVivreCents} />
        <WeatherBadge
          weather={snapshot.weather}
          margeJournaliereCents={snapshot.margeJournaliereCents}
          remainingDays={snapshot.remainingDays}
        />
        <Text style={styles.muted}>
          Solde prévisionnel fin de mois : {formatEUR(snapshot.soldePrevisionnelCents)}
        </Text>
        {!persistent && error ? <Text style={styles.warning}>{error}</Text> : null}
      </GlassCard>

      {pinned.map((account) => (
        <GlassCard key={account.id} title={account.name}>
          <Text style={styles.accountBalance}>
            {formatEUR(balanceAt(input, account.id, today))}
          </Text>
        </GlassCard>
      ))}

      <GlassCard title="Transactions récentes">
        {recent.length === 0 ? (
          <Text style={styles.muted}>Aucune transaction.</Text>
        ) : recent.map((tx) => (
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

      <GlassCard title="Ajouter" onPress={() => router.push('/gerer')}>
        <Text style={styles.action}>＋ Transaction, compte, pochette</Text>
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  center: {
    flex: 1, backgroundColor: theme.background,
    alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  content: { paddingTop: 48, paddingBottom: 110 },
  muted: { color: theme.muted, fontSize: 13, marginTop: 6 },
  warning: { color: theme.warning, fontSize: 12, marginTop: 8 },
  action: { color: theme.primary, fontSize: 16, fontWeight: '700' },
  accountBalance: {
    color: theme.text, fontSize: 22, fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 6,
  },
  rowLabel: { color: theme.text, fontSize: 15, flexShrink: 1 },
  rowAmount: { color: theme.text, fontSize: 15, fontVariant: ['tabular-nums'] },
});
