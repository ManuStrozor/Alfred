import React, { useMemo } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  CardTitle, Donut, EmptyState, GlassCard, HeroAmount, Screen, ShowAllButton,
  TransactionRow, WeatherLine, useFmt, useTheme, useToast,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { computePayPeriodSnapshot } from '../../src/domain/period';
import { donutByPocket } from '../../src/domain/pockets';
import { balanceAt } from '../../src/domain/forecast';

/**
 * Écran Budget — transposition fidèle de gas/pages/Budget.html :
 * carte héros (libellé confirmé par Manu : « Budget prévisionnel »
 * = reste à vivre du mois, météo + objectif en dessous, rien d'autre),
 * cartes des comptes affichés, transactions récentes (date, sous-ligne,
 * swipe ✏️/🗑️, « Tout afficher »), donut « Répartition du budget »
 * (centre Reste, légende 2 colonnes sélectionnable, « Voir les charges »).
 * Les fondamentaux nouveaux (paie-à-paie discrète, pochettes) vivent
 * dans le moteur et les écrans du Menu, pas en lignes ajoutées ici.
 */
export default function BudgetScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const toast = useToast();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const {
    loading, error, persistent, data, today, period, payPeriod,
    payCandidates, mainAccount, preferences, deleteTransaction,
  } = useAlfred();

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
      <Screen withNav>
        <GlassCard title="Budget prévisionnel">
          <EmptyState>
            Aucun compte pour l'instant. Ajoute ton premier compte depuis
            Menu › Comptes.
          </EmptyState>
          <ShowAllButton
            label="Ajouter un compte"
            onPress={() => router.push('/comptes/connexions')}
          />
        </GlassCard>
      </Screen>
    );
  }

  const input = toForecastInput(data);
  const snapshot = computePayPeriodSnapshot(input, mainAccount.id, today).current;
  const donut = donutByPocket(
    data.pockets.filter((p) => !p.archivedAt),
    data.transactions, period.start, period.end,
  );
  // Comptes affichés sur Budget (Menu › Comptes), hors compte principal
  // déjà représenté par la carte héros — comme les cartes liées d'origine.
  const shownAccounts = data.accounts.filter(
    (a) => a.pinned && !a.archivedAt && a.id !== mainAccount.id,
  );
  const periodTransactions = [...data.transactions]
    .filter((tx) => tx.date >= period.start && tx.date <= period.end)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const recent = periodTransactions.slice(0, preferences.transLimit);
  const displayMonth = payPeriod.current.displayMonth;
  const monthLabel = `${displayMonth.slice(5, 7)}/${displayMonth.slice(0, 4)}`;
  const isForecastMonth = displayMonth > today.slice(0, 7);

  const subFor = (tx: (typeof recent)[number]): string => {
    const pocket = data.pockets.find(
      (p) => p.id === tx.pocketAssignments[0]?.pocketId,
    );
    const account = data.accounts.find((a) => a.id === tx.accountId);
    return [pocket?.name, tx.categoryId, account?.name]
      .filter(Boolean).join(' · ') || '—';
  };

  const confirmDelete = (tx: (typeof recent)[number]) => {
    Alert.alert('Supprimer ?', tx.label, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive',
        onPress: () => {
          deleteTransaction(tx.id)
            .then(() => toast('✅ Transaction supprimée'))
            .catch((e) => toast(`❌ Suppression : ${e instanceof Error ? e.message : String(e)}`));
        },
      },
    ]);
  };

  return (
    <Screen withNav>
      <GlassCard
        title={<CardTitle>Budget prévisionnel</CardTitle>}
        titleRight={(
          <Text style={[
            styles.monthLabel,
            isForecastMonth && { color: theme.primary },
          ]}>
            {monthLabel}
          </Text>
        )}
      >
        <HeroAmount cents={snapshot.resteAVivreCents} />
        <WeatherLine
          weather={snapshot.weather}
          margeJournaliereCents={snapshot.margeJournaliereCents}
          remainingDays={snapshot.remainingDays}
          dailyGoalEuros={preferences.dailyGoalEuros}
          resteAVivreCents={snapshot.resteAVivreCents}
          onPress={() => router.push('/meteo')}
        />
        {payCandidates.length > 0 ? (
          <ShowAllButton
            label={`💰 Paie détectée : ${fmt(payCandidates[0]?.amountCents ?? 0)} — confirmer`}
            onPress={() => router.push('/outils/payday')}
          />
        ) : payPeriod.current.status === 'pay_late' ? (
          <Text style={styles.payNote}>
            Paie pas encore reçue : la période se prolonge jusqu'à son arrivée.
          </Text>
        ) : null}
        {!persistent && error ? <Text style={styles.payNote}>{error}</Text> : null}
      </GlassCard>

      {shownAccounts.map((account) => (
        <GlassCard key={account.id} title={account.name}>
          <Text style={styles.accountCurrency}>{account.currency}</Text>
          <HeroAmount small cents={balanceAt(input, account.id, today)} />
        </GlassCard>
      ))}

      <GlassCard title="Transactions récentes">
        {recent.length === 0 ? (
          <EmptyState>Aucune transaction ce mois</EmptyState>
        ) : recent.map((tx, index) => (
          <TransactionRow
            key={tx.id}
            date={tx.date}
            label={tx.label}
            sub={subFor(tx)}
            amountCents={tx.amountCents}
            last={index === recent.length - 1}
            onEdit={() => router.push(`/transaction?id=${tx.id}`)}
            onDelete={() => confirmDelete(tx)}
          />
        ))}
        <ShowAllButton
          label="Tout afficher"
          onPress={() => router.push('/transactions')}
        />
      </GlassCard>

      <GlassCard title="Répartition du budget">
        <Donut slices={donut} resteCents={snapshot.resteAVivreCents} />
        <ShowAllButton
          label="Voir les charges →"
          onPress={() => router.push('/charges')}
        />
      </GlassCard>
    </Screen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    center: {
      flex: 1, backgroundColor: theme.background,
      alignItems: 'center', justifyContent: 'center', gap: 12,
    },
    muted: { color: theme.muted, fontSize: 13 },
    monthLabel: { color: theme.text, fontSize: 16, fontWeight: '700' },
    accountCurrency: { color: theme.muted, fontSize: 12, marginTop: -8, marginBottom: 6 },
    payNote: { color: theme.warning, fontSize: 12, marginTop: 10 },
  });
}
