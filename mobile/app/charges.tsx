import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  Chips, EmptyState, ModalScreen, PillButton, SwipeRow, useFmt, useTheme,
  useToast,
} from '../src/design/components';
import type { Theme } from '../src/design/tokens';
import { useAlfred } from '../src/data/store';
import { generateOccurrences } from '../src/domain/forecast';
import { addDays, addMonths, monthEnd } from '../src/domain/dates';
import type { RecurringForecast } from '../src/domain/types';

const MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

/**
 * Charges — gas/modals/Charges.html : filtre (mois actif, règle),
 * résumé entrées/sorties/épargne, lignes avec accent règle, tags,
 * période, swipe ✏️/🗑️, « ＋ Ajouter ». Les lignes sont les
 * prévisions récurrentes dynamiques (compte + pochette), plus les
 * types LEP/LA/CSL figés de l'original.
 */
export default function ChargesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const toast = useToast();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const store = useAlfred();
  const [rule, setRule] = useState('');
  const [monthOffset, setMonthOffset] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);

  const pockets = store.data.pockets.filter((p) => !p.archivedAt);
  const baseMonth = store.payPeriod.current.displayMonth;
  const activeMonth = addMonths(baseMonth, monthOffset);
  const monthStart = `${activeMonth}-01`;
  const monthEndDate = monthEnd(activeMonth);

  const activeForMonth = (f: RecurringForecast): boolean =>
    generateOccurrences(f, monthStart, monthEndDate).length > 0;

  const lines = store.data.recurring
    .filter((f) => !rule || f.pocketId === rule)
    .sort((a, b) => {
      const aAct = activeForMonth(a); const bAct = activeForMonth(b);
      if (aAct !== bAct) return aAct ? -1 : 1;
      return a.amountCents - b.amountCents;
    });
  const active = lines.filter(activeForMonth);
  const occurrenceAmount = (f: RecurringForecast): number =>
    generateOccurrences(f, monthStart, monthEndDate)
      .reduce((s, o) => s + o.amountCents, 0);
  const isSavings = (f: RecurringForecast): boolean =>
    f.kind === 'transfer'
    || pockets.find((p) => p.id === f.pocketId)?.name === 'Épargne';
  const sumPos = active.filter((f) => occurrenceAmount(f) > 0 && !isSavings(f))
    .reduce((s, f) => s + occurrenceAmount(f), 0);
  const sumNeg = active.filter((f) => occurrenceAmount(f) < 0 && !isSavings(f))
    .reduce((s, f) => s + occurrenceAmount(f), 0);
  const sumSav = active.filter(isSavings)
    .reduce((s, f) => s + Math.abs(occurrenceAmount(f)), 0);
  const filterCount = (rule ? 1 : 0) + (monthOffset !== 0 ? 1 : 0);

  const periodLabel = (f: RecurringForecast): string => {
    const start = f.startDate.slice(0, 7);
    const end = f.endDate?.slice(0, 7);
    const fmtMonth = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
    if (start && end) return `${fmtMonth(start)} → ${fmtMonth(end)}`;
    if (start) return `dès ${fmtMonth(start)}`;
    if (end) return `jusqu'à ${fmtMonth(end)}`;
    return '';
  };

  return (
    <ModalScreen
      title="Charges"
      onBack={() => router.back()}
      headerRight={(
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Filtrer"
            onPress={() => setFilterOpen(!filterOpen)}
            style={[styles.filterBtn, filterCount ? styles.filterBtnActive : null]}
          >
            <Text style={styles.filterBtnText}>☰</Text>
            {filterCount ? (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{filterCount}</Text>
              </View>
            ) : null}
          </Pressable>
          <PillButton label="＋ Ajouter" onPress={() => router.push('/charge')} />
        </View>
      )}
    >
      {filterOpen ? (
        <View style={styles.filterPanel}>
          <Text style={styles.filterLabel}>Mois actif</Text>
          <Chips
            options={[0, 1, 2, 3].map((offset) => {
              const m = addMonths(baseMonth, offset);
              return {
                id: String(offset),
                label: `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`,
              };
            })}
            value={String(monthOffset)}
            onChange={(id) => setMonthOffset(Number(id))}
          />
          <Text style={styles.filterLabel}>Règle budgétaire</Text>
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
              onPress={() => { setRule(''); setMonthOffset(0); setFilterOpen(false); }}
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

      {active.length > 0 ? (
        <Text style={styles.summary}>
          <Text style={{ color: theme.success, fontWeight: '700' }}>
            {sumPos ? fmt(sumPos) : '—'}
          </Text>
          {' entrées · '}
          <Text style={{ color: theme.danger, fontWeight: '700' }}>
            {sumNeg ? fmt(sumNeg) : '—'}
          </Text>
          {' sorties · '}
          <Text style={{ color: theme.success, fontWeight: '700' }}>
            {sumSav ? fmt(sumSav) : '—'}
          </Text>
          {' épargne'}
        </Text>
      ) : null}

      {lines.length === 0 ? (
        <EmptyState>
          {filterCount ? 'Aucune charge pour ces filtres' : 'Aucune charge planifiée'}
        </EmptyState>
      ) : (
        <View style={styles.list}>
          {lines.map((f) => {
            const isActive = activeForMonth(f);
            const pocket = pockets.find((p) => p.id === f.pocketId);
            const color = pocket?.color ?? theme.muted;
            const account = store.data.accounts.find(
              (a) => a.id === (f.accountId ?? f.fromAccountId),
            );
            const next = generateOccurrences(f, store.today, addDays(store.today, 400))[0];
            const amountColor = f.amountCents >= 0 && f.kind !== 'transfer'
              ? theme.success
              : isSavings(f) ? theme.success : theme.danger;
            return (
              <View key={f.id} style={styles.item}>
                <SwipeRow
                  accessibilityLabel={`${f.label} ${fmt(f.amountCents)}`}
                  onEdit={() => router.push(`/charge?id=${f.id}`)}
                  onDelete={() => Alert.alert('Supprimer ?', f.label, [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Supprimer', style: 'destructive',
                      onPress: () => store.deleteRecurring(f.id)
                        .then(() => toast('✅ Charge supprimée'))
                        .catch((e) => toast(`❌ Suppression : ${e instanceof Error ? e.message : String(e)}`)),
                    },
                  ])}
                >
                  <View style={styles.itemMain}>
                    {isActive && pocket ? (
                      <View style={[styles.accent, { backgroundColor: color }]}>
                        <Text style={styles.accentText}>{pocket.name}</Text>
                      </View>
                    ) : null}
                    <View style={styles.itemBody}>
                      <View style={styles.itemTop}>
                        <Text style={styles.itemLabel} numberOfLines={1}>{f.label}</Text>
                        <Text style={[styles.itemAmount, { color: amountColor }]}>
                          {fmt(f.kind === 'transfer' ? -Math.abs(f.amountCents) : f.amountCents)}
                        </Text>
                      </View>
                      <View style={styles.meta}>
                        {!isActive && pocket ? (
                          <Text style={[styles.tag, { color, borderColor: color }]}>
                            {pocket.name}
                          </Text>
                        ) : null}
                        {account ? <Text style={styles.tagDim}>{account.name}</Text> : null}
                        {f.activeMonths?.length ? (
                          <Text style={styles.period}>
                            Mois {f.activeMonths.join(',')}
                          </Text>
                        ) : null}
                        {periodLabel(f) ? (
                          <Text style={styles.period}>{periodLabel(f)}</Text>
                        ) : null}
                        {next ? (
                          <Text style={styles.period}>Prochaine : {next.date}</Text>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </SwipeRow>
              </View>
            );
          })}
        </View>
      )}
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
    summary: { color: theme.muted, fontSize: 13, fontWeight: '600' },
    list: { gap: 10 },
    item: {
      borderRadius: 14, overflow: 'hidden',
      backgroundColor: theme.surfaceFaint,
      borderColor: theme.surfaceSoft, borderWidth: 1,
    },
    itemMain: { flexDirection: 'row', alignItems: 'stretch' },
    accent: {
      width: 34, alignItems: 'center', justifyContent: 'center', paddingVertical: 8,
    },
    accentText: {
      color: '#0d0d1a', fontSize: 10, fontWeight: '800',
      transform: [{ rotate: '-90deg' }], width: 90, textAlign: 'center',
    },
    itemBody: { flex: 1, paddingVertical: 12, paddingHorizontal: 10, minWidth: 0 },
    itemTop: {
      flexDirection: 'row', alignItems: 'center',
      justifyContent: 'space-between', gap: 10,
    },
    itemLabel: { color: theme.text, fontWeight: '600', fontSize: 15, flexShrink: 1 },
    itemAmount: {
      fontWeight: '700', fontSize: 14, fontVariant: ['tabular-nums'],
    },
    meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    tag: {
      fontSize: 11, fontWeight: '700', borderWidth: 1, borderRadius: 999,
      paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden',
    },
    tagDim: {
      color: theme.muted, fontSize: 11, borderWidth: 1,
      borderColor: theme.border, borderRadius: 999,
      paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden',
    },
    period: { color: theme.muted, fontSize: 11 },
  });
}
