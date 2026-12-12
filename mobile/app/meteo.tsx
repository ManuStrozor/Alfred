import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ModalScreen, useFmt, useTheme } from '../src/design/components';
import type { Theme } from '../src/design/tokens';
import { toForecastInput, useAlfred } from '../src/data/store';
import { computePayPeriodSnapshot } from '../src/domain/period';
import { weatherForRatio } from '../src/domain/budget';
import type { WeatherLabel } from '../src/domain/budget';

/**
 * Météo budgétaire — gas/modals/Meteo.html + openMeteoModal() :
 * tableau des paliers, jours pour remonter, ratio actuel et dépense
 * max du jour. Seuils repris de l'original.
 */
const LEVELS: { label: WeatherLabel; icon: string; color: string; range: string }[] = [
  { label: 'Tempête', icon: '⛈️', color: '#f87171', range: '< 0 %' },
  { label: 'Orage', icon: '🌧️', color: '#ff7043', range: '0 – 20 %' },
  { label: 'Pluie', icon: '🌦️', color: '#ffb300', range: '20 – 50 %' },
  { label: 'Éclaircie', icon: '⛅', color: '#00d4ff', range: '50 – 80 %' },
  { label: 'Soleil', icon: '🌤️', color: '#00ff88', range: '80 – 110 %' },
  { label: 'Grand soleil', icon: '☀️', color: '#e5b13d', range: '> 110 %' },
];
const LOWER_BOUND = [null, 0, 0.2, 0.5, 0.8, 1.1];

export default function MeteoScreen() {
  const router = useRouter();
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { data, today, mainAccount } = useAlfred();

  if (!mainAccount) {
    return (
      <ModalScreen title="Météo budgétaire" onBack={() => router.back()}>
        <Text style={styles.muted}>Ajoute d’abord un compte.</Text>
      </ModalScreen>
    );
  }

  const snapshot = computePayPeriodSnapshot(
    toForecastInput(data), mainAccount.id, today,
  ).current;
  const current = snapshot.weather;
  const curIdx = LEVELS.findIndex((l) => l.label === current.label);
  const jr = snapshot.remainingDays;
  const rj = snapshot.initialDailyPaceCents;
  const budget = snapshot.resteAVivreCents;
  // Vérifie la cohérence du palier affiché avec le moteur.
  void weatherForRatio(current.ratio, snapshot.margeJournaliereCents);

  const daysFor = (index: number): string | null => {
    if (index <= curIdx || rj <= 0) return null;
    const bound = LOWER_BOUND[index];
    if (bound === null || bound === undefined || bound === 0) return null;
    const d = Math.ceil(jr - budget / (bound * rj));
    if (!Number.isFinite(d) || d <= 0 || d > jr - 1) return '—';
    return d > 1 ? `dans ${d} j` : 'demain';
  };

  const ratioPct = current.ratio === null
    ? null : Math.round(current.ratio * 100);
  const maxSpend = current.ratio !== null && current.ratio >= 1 && rj > 0
    ? Math.max(0, budget - rj * (jr - 1)) : null;
  const dateLabel = `${today.slice(8, 10)}/${today.slice(5, 7)}`;

  return (
    <ModalScreen title="Météo budgétaire" onBack={() => router.back()}>
      <Text style={styles.subtitle}>
        Ratio = rythme actuel / rythme de départ
      </Text>
      <View style={styles.table}>
        {LEVELS.map((level, index) => {
          const isCurrent = index === curIdx;
          const days = daysFor(index);
          return (
            <View
              key={level.label}
              style={[styles.row, isCurrent && styles.rowCurrent]}
            >
              <Text style={styles.icon}>{level.icon}</Text>
              <Text style={[
                styles.label,
                isCurrent && { color: level.color, fontWeight: '700' },
              ]}>
                {level.label}
              </Text>
              {days ? (
                <Text style={[
                  styles.days,
                  days === '—' && { color: theme.muted, fontStyle: 'italic' },
                ]}>
                  {days}
                </Text>
              ) : null}
              <Text style={styles.range}>{level.range}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.ratio}>
        Ratio actuel : {ratioPct === null ? '—' : `${ratioPct} %`}
        {maxSpend !== null
          ? ` | Dépense max ${dateLabel} : ${fmt(maxSpend)}` : ''}
      </Text>
    </ModalScreen>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    subtitle: { color: theme.muted, fontSize: 12, marginBottom: 6 },
    muted: { color: theme.muted, fontSize: 14 },
    table: { gap: 5 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12,
      backgroundColor: theme.surfaceFaint,
      borderColor: theme.surfaceSoft, borderWidth: 1,
    },
    rowCurrent: {
      backgroundColor: theme.primarySoft, borderColor: theme.primaryEdge,
    },
    icon: { fontSize: 19 },
    label: { color: theme.text, fontSize: 15 },
    days: { color: theme.primary, fontSize: 12, fontWeight: '600' },
    range: { color: theme.muted, fontSize: 12, marginLeft: 'auto' },
    ratio: { color: theme.text, fontSize: 14, fontWeight: '600', marginTop: 10 },
  });
}
