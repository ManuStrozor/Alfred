import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  Chips, EmptyState, ModalScreen, PillButton, ShowAllButton,
  TransactionRow, useFmt, useTheme, useToast,
} from '../src/design/components';
import type { Theme } from '../src/design/tokens';
import { useAlfred } from '../src/data/store';

/**
 * Transactions du mois — gas/modals/MonthTrans.html : titre avec le
 * mois, filtre par règle (pochettes), résumé entrées/sorties, liste
 * swipe, « ＋ Ajouter ». L'import Revolut de l'original devient la
 * connexion bancaire phase 2 (bouton honnête, pas de faux import).
 */
export default function TransactionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const toast = useToast();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const [rule, setRule] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  const displayMonth = store.payPeriod.current.displayMonth;
  const monthLabel = `${displayMonth.slice(5, 7)}/${displayMonth.slice(0, 4)}`;
  const pockets = store.data.pockets.filter((p) => !p.archivedAt);
  const all = [...store.data.transactions]
    .filter((tx) => tx.date >= store.period.start && tx.date <= store.period.end)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const items = rule
    ? all.filter((tx) => tx.pocketAssignments.some((a) => a.pocketId === rule))
    : all;
  const sumPos = items.filter((t) => t.amountCents > 0)
    .reduce((s, t) => s + t.amountCents, 0);
  const sumNeg = items.filter((t) => t.amountCents < 0)
    .reduce((s, t) => s + t.amountCents, 0);

  const subFor = (tx: (typeof items)[number]): string => {
    const pocket = pockets.find((p) => p.id === tx.pocketAssignments[0]?.pocketId);
    const account = store.data.accounts.find((a) => a.id === tx.accountId);
    return [pocket?.name, tx.categoryId, account?.name]
      .filter(Boolean).join(' · ') || '—';
  };

  return (
    <ModalScreen
      title={`Transactions · ${monthLabel}`}
      onBack={() => router.back()}
      headerRight={(
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Filtrer"
            onPress={() => setFilterOpen(!filterOpen)}
            style={[styles.filterBtn, rule ? styles.filterBtnActive : null]}
          >
            <Text style={styles.filterBtnText}>☰</Text>
            {rule ? (
              <View style={styles.filterBadge}><Text style={styles.filterBadgeText}>1</Text></View>
            ) : null}
          </Pressable>
          <PillButton
            label="＋ Ajouter"
            onPress={() => router.push('/transaction')}
          />
        </View>
      )}
    >
      {filterOpen ? (
        <View style={styles.filterPanel}>
          <Text style={styles.filterLabel}>Règle</Text>
          <Chips
            options={[
              { id: '', label: 'Tous' },
              ...pockets.map((p) => ({ id: p.id, label: p.name, color: p.color })),
            ]}
            value={rule}
            onChange={setRule}
          />
          <View style={styles.filterActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => { setRule(''); setFilterOpen(false); }}
              style={styles.resetBtn}
            >
              <Text style={styles.resetText}>Réinitialiser</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFilterOpen(false)}
              style={styles.applyBtn}
            >
              <Text style={styles.applyText}>Appliquer</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {rule ? (
        <View style={styles.chipsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRule('')}
            style={styles.activeChip}
          >
            <Text style={styles.activeChipText}>
              {pockets.find((p) => p.id === rule)?.name} ✕
            </Text>
          </Pressable>
        </View>
      ) : null}

      {items.length > 0 ? (
        <Text style={styles.summary}>
          <Text style={{ color: theme.success, fontWeight: '700' }}>
            {sumPos ? fmt(sumPos) : '—'}
          </Text>
          {' entrées · '}
          <Text style={{ color: theme.danger, fontWeight: '700' }}>
            {sumNeg ? fmt(sumNeg) : '—'}
          </Text>
          {' sorties'}
        </Text>
      ) : null}

      <View>
        {items.length === 0 ? (
          <EmptyState>Aucune transaction ce mois</EmptyState>
        ) : items.map((tx, index) => (
          <TransactionRow
            key={tx.id}
            date={tx.date}
            label={tx.label}
            sub={subFor(tx)}
            amountCents={tx.amountCents}
            last={index === items.length - 1}
            onEdit={() => router.push(`/transaction?id=${tx.id}`)}
            onDelete={() => Alert.alert('Supprimer ?', tx.label, [
              { text: 'Annuler', style: 'cancel' },
              {
                text: 'Supprimer', style: 'destructive',
                onPress: () => store.deleteTransaction(tx.id)
                  .then(() => toast('✅ Transaction supprimée'))
                  .catch((e) => toast(`❌ Suppression : ${e instanceof Error ? e.message : String(e)}`)),
              },
            ])}
          />
        ))}
      </View>

      <ShowAllButton
        label="Importer depuis ma banque (phase 2)"
        onPress={() => router.push('/comptes/connecter')}
      />
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    filterBtn: {
      width: 36, height: 36, borderRadius: 18, alignItems: 'center',
      justifyContent: 'center', borderWidth: 1, borderColor: theme.border,
      backgroundColor: theme.surfaceSoft,
    },
    filterBtnActive: { borderColor: theme.primary, backgroundColor: theme.primarySoft },
    filterBtnText: { color: theme.text, fontSize: 14 },
    filterBadge: {
      position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16,
      borderRadius: 8, backgroundColor: theme.primary,
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    },
    filterBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
    filterPanel: {
      gap: 10, padding: 14, borderRadius: 14,
      backgroundColor: theme.surfaceFaint,
      borderColor: theme.surfaceSoft, borderWidth: 1,
    },
    filterLabel: { color: theme.muted, fontSize: 12, fontWeight: '700' },
    filterActions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
    resetBtn: {
      paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10,
      borderWidth: 1, borderColor: theme.border,
    },
    resetText: { color: theme.text, fontWeight: '600', fontSize: 13 },
    applyBtn: {
      paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10,
      backgroundColor: theme.primary2,
    },
    applyText: { color: '#fff', fontWeight: '700', fontSize: 13 },
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    activeChip: {
      backgroundColor: theme.primarySoft, borderColor: theme.primaryEdge,
      borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
    },
    activeChipText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    summary: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  });
}
