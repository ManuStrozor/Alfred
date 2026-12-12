import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  AlfredInput, EmptyState, FormField, GlassCard, Screen, useFmt, useTheme,
} from '../../src/design/components';
import type { Theme } from '../../src/design/tokens';
import { toForecastInput, useAlfred } from '../../src/data/store';
import { weatherForRatio } from '../../src/domain/budget';
import type { WeatherLabel } from '../../src/domain/budget';
import { computePayPeriodSnapshot } from '../../src/domain/period';
import { eurosToCents } from '../../src/domain/money';

/**
 * Écran Estimer — transposition de gas/pages/Evaluate.html et de
 * evaluateExpense() : « Montant envisagé », comparatif Auj. / Dem.
 * (météo + ratio), message badge ✅/⚠️/🛑/💀. Rien n'est enregistré.
 * Le « demain » décale d'un jour les jours restants, comme l'original.
 */
const WEATHER_ORDER: WeatherLabel[] = [
  'Tempête', 'Orage', 'Pluie', 'Éclaircie', 'Soleil', 'Grand soleil',
];

export default function EstimerScreen() {
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [text, setText] = useState('');
  const { loading, data, today, mainAccount } = useAlfred();

  if (loading || !mainAccount) {
    return (
      <Screen withNav>
        <GlassCard title="Estimer une dépense">
          <EmptyState>
            {loading ? 'Ouverture de la base locale…' : 'Ajoute d’abord un compte.'}
          </EmptyState>
        </GlassCard>
      </Screen>
    );
  }

  const snapshot = computePayPeriodSnapshot(
    toForecastInput(data), mainAccount.id, today,
  ).current;
  const parsed = Number(text.replace(/\s/g, '').replace(',', '.'));
  const amountCents = Number.isFinite(parsed) && parsed > 0
    ? eurosToCents(parsed) : 0;

  let result: React.ReactNode = null;
  if (amountCents > 0 && snapshot.initialDailyPaceCents !== 0) {
    const jrTomorrow = Math.max(1, snapshot.remainingDays - 1);
    const newBudget = snapshot.resteAVivreCents - amountCents;
    const newMarge = Math.floor(newBudget / jrTomorrow);
    const newRatio = snapshot.initialDailyPaceCents > 0
      ? newMarge / snapshot.initialDailyPaceCents : null;
    const newWeather = weatherForRatio(newRatio, newMarge);
    const curWeather = snapshot.weather;
    const delta = WEATHER_ORDER.indexOf(newWeather.label)
      - WEATHER_ORDER.indexOf(curWeather.label);
    let badge: string;
    let kind: 'ok' | 'warning' | 'danger';
    let message = (delta < 0 ? `Tu chuteras de ${Math.abs(delta)} paliers. ` : '')
      + `Il te restera ${fmt(newMarge)}/j.`;
    if (newBudget < 0) {
      badge = '💀'; kind = 'danger';
      message = `Dépense impossible. Il te manque ${fmt(Math.abs(newBudget))}.`;
    } else if (WEATHER_ORDER.indexOf(newWeather.label) <= 2) {
      badge = '🛑'; kind = 'danger';
    } else if (newWeather.label === 'Éclaircie'
      || (newRatio !== null && curWeather.ratio !== null && newRatio < curWeather.ratio)) {
      badge = '⚠️'; kind = 'warning';
    } else {
      badge = '✅'; kind = 'ok';
    }
    const kindStyle = kind === 'ok'
      ? { backgroundColor: theme.successSoft, borderColor: theme.successEdge, color: theme.success }
      : kind === 'warning'
        ? { backgroundColor: theme.warningSoft, borderColor: theme.warningEdge, color: theme.warning }
        : { backgroundColor: theme.dangerSoft, borderColor: theme.dangerEdge, color: theme.danger };
    const pct = (ratio: number | null) =>
      (ratio === null ? '—' : `${Math.round(ratio * 100)} %`);
    result = (
      <View style={styles.result}>
        <View style={styles.compare}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Auj.</Text>
            <Text style={styles.rowValue}>
              {curWeather.icon} {curWeather.label} · {pct(curWeather.ratio)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Dem.</Text>
            <Text style={styles.rowValue}>
              {newWeather.icon} {newWeather.label} · {pct(newRatio)}
            </Text>
          </View>
        </View>
        <View style={[styles.message, {
          backgroundColor: kindStyle.backgroundColor,
          borderColor: kindStyle.borderColor,
        }]}>
          <Text style={[styles.messageText, { color: kindStyle.color }]}>
            {badge} {message}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <Screen withNav>
      <GlassCard title="Estimer une dépense">
        <FormField label="Montant envisagé">
          <AlfredInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder="0,00"
            accessibilityLabel="Montant envisagé"
            autoComplete="off"
          />
        </FormField>
        {result}
      </GlassCard>
    </Screen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    result: { marginTop: 18, gap: 14 },
    compare: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowLabel: {
      color: theme.muted, fontSize: 12, fontWeight: '700',
      textTransform: 'uppercase', letterSpacing: 0.7, width: 44,
    },
    rowValue: { color: theme.text, fontWeight: '600', fontSize: 15 },
    message: {
      borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14,
    },
    messageText: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  });
}
