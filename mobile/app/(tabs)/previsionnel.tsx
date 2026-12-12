import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CardTitle, EmptyState, GlassCard, Screen, useFmt, useTheme,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { monthKeyOf } from '../../src/domain/dates';
import { buildMonthlyForecast } from '../../src/domain/forecast';

const MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const MONTHS_SHOWN = 12;

/**
 * Écran Prévisionnel — transposition de gas/pages/Prevs.html :
 * titre + période, en-tête de colonnes, lignes mois, séparateur
 * d'année, mois courant surligné, mois futurs en couleur primaire.
 * Différence assumée (fondamentaux nouveaux) : les colonnes sont les
 * comptes dynamiques — « Budget » pour le compte principal, puis les
 * autres comptes — au lieu de LEP/LA/CSL codés en dur.
 */
export default function PrevisionnelScreen() {
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { loading, data, today, mainAccount } = useAlfred();
  const accounts = data.accounts.filter((a) => !a.archivedAt);
  const ordered = mainAccount
    ? [mainAccount, ...accounts.filter((a) => a.id !== mainAccount.id)]
    : accounts;

  if (loading || ordered.length === 0) {
    return (
      <Screen withNav>
        <GlassCard title="Prévisionnel">
          <EmptyState>
            {loading ? 'Ouverture de la base locale…' : 'Ajoute d’abord un compte.'}
          </EmptyState>
        </GlassCard>
      </Screen>
    );
  }

  const rows = buildMonthlyForecast(
    toForecastInput(data), monthKeyOf(today), MONTHS_SHOWN,
  );
  const shortName = (name: string, isMain: boolean): string => {
    if (isMain) return 'Budget';
    const clean = name.replace(' (démo)', '');
    if (clean === 'Livret A') return 'LA';
    if (clean === 'Compte sur livret') return 'CSL';
    return clean;
  };
  const colWidth = Math.max(76, Math.min(120, 300 / Math.max(1, ordered.length)));

  let prevYear: string | null = null;
  return (
    <Screen withNav>
      <GlassCard
        title={<CardTitle>Prévisionnel</CardTitle>}
        titleRight={<Text style={styles.periodLabel}>sur {MONTHS_SHOWN} mois</Text>}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={styles.header}>
              <Text style={[styles.headerCell, styles.monthCell]}>{''}</Text>
              {ordered.map((a, i) => (
                <Text
                  key={a.id}
                  numberOfLines={1}
                  style={[styles.headerCell, { width: colWidth }]}
                >
                  {shortName(a.name, i === 0)}
                </Text>
              ))}
            </View>
            {rows.map((row, index) => {
              const year = row.month.slice(0, 4);
              const separator = prevYear !== null && year !== prevYear;
              prevYear = year;
              const isCurrent = index === 0;
              const rowColor = isCurrent ? theme.text : theme.primary;
              return (
                <View key={row.month}>
                  {separator ? (
                    <Text style={styles.yearSep}>{year}</Text>
                  ) : null}
                  <View style={[styles.item, isCurrent && styles.itemCurrent]}>
                    <Text style={[styles.month, { color: rowColor }]}>
                      {MOIS[Number(row.month.slice(5, 7)) - 1]}
                    </Text>
                    {ordered.map((a) => (
                      <Text
                        key={a.id}
                        style={[styles.amount, { width: colWidth, color: rowColor },
                          isCurrent && { fontWeight: '700' }]}
                      >
                        {fmt(row.balancesCents[a.id] ?? 0, { compact: true })}
                      </Text>
                    ))}
                  </View>
                  {row.events.map((event, i) => (
                    <Text key={i} style={styles.event}>⚠ {event.message}</Text>
                  ))}
                </View>
              );
            })}
          </View>
        </ScrollView>
      </GlassCard>
    </Screen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    periodLabel: { color: theme.muted, fontSize: 13, fontWeight: '600' },
    header: {
      flexDirection: 'row', gap: 6, paddingVertical: 8, paddingHorizontal: 14,
      borderBottomColor: theme.surfaceSoft, borderBottomWidth: 1, marginBottom: 4,
      backgroundColor: theme.yearSeparator, borderRadius: 8,
    },
    headerCell: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 0.7, textTransform: 'uppercase', textAlign: 'right',
    },
    monthCell: { width: 56, textAlign: 'left' },
    item: {
      flexDirection: 'row', gap: 6, alignItems: 'center',
      paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10,
    },
    itemCurrent: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primaryEdge, borderWidth: 1,
    },
    month: { width: 56, fontWeight: '600', fontSize: 13 },
    amount: {
      textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'],
    },
    yearSep: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 0.9, textTransform: 'uppercase',
      paddingTop: 14, paddingBottom: 4, paddingHorizontal: 14,
      borderTopColor: theme.border, borderTopWidth: 1, marginTop: 6,
      backgroundColor: theme.yearSeparator,
    },
    event: { color: theme.warning, fontSize: 12, paddingVertical: 2, paddingHorizontal: 14 },
  });
}
