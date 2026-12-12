import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { darkTheme, shape, typography } from './tokens';
import type { Theme } from './tokens';
import { formatEUR } from '../domain/money';
import type { Cents } from '../domain/money';
import type { DonutSlice } from '../domain/pockets';
import type { WeatherLevel } from '../domain/budget';

/**
 * Composants signature transposés de l'Apps Script (audit §2.3) :
 * carte glass, montant héros avec halo, météo, donut, nav flottante.
 * Thème sombre par défaut, comme l'actuel.
 */

export const theme: Theme = darkTheme;

export function GlassCard(props: {
  title?: string;
  children: React.ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      {props.title ? <Text style={styles.cardTitle}>{props.title}</Text> : null}
      {props.children}
    </>
  );
  if (props.onPress) {
    return (
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        {content}
      </Pressable>
    );
  }
  return <View style={styles.card}>{content}</View>;
}

export function HeroAmount(props: { cents: Cents; hidden?: boolean }) {
  const negative = props.cents < 0;
  return (
    <Text
      style={[styles.hero, negative && styles.heroNegative]}
      accessibilityLabel={props.hidden ? 'Montant masqué' : formatEUR(props.cents)}
    >
      {props.hidden ? '•••• €' : formatEUR(props.cents)}
    </Text>
  );
}

export function WeatherBadge(props: {
  weather: WeatherLevel;
  margeJournaliereCents: Cents;
  remainingDays: number;
}) {
  return (
    <View style={styles.weatherRow}>
      <Text style={styles.weatherIcon}>{props.weather.icon}</Text>
      <Text style={[styles.weatherLabel, { color: props.weather.color }]}>
        {props.weather.label}
      </Text>
      <Text style={styles.muted}>
        {formatEUR(props.margeJournaliereCents)} / jour · {props.remainingDays} j restants
      </Text>
    </View>
  );
}

/** Donut SVG 200×200, anneau épais, centre = total (comme l'Apps Script). */
export function Donut(props: { slices: DonutSlice[]; size?: number }) {
  const size = props.size ?? 200;
  const stroke = 28;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = props.slices.reduce((s, x) => s + x.amountCents, 0);
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} fill="none"
        />
        {props.slices.map((slice) => {
          const length = slice.share * circumference;
          const dashOffset = -offset;
          offset += length;
          return (
            <Circle
              key={slice.pocketId}
              cx={size / 2} cy={size / 2} r={radius}
              stroke={slice.color} strokeWidth={stroke} fill="none"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={dashOffset}
              rotation={-90}
              origin={`${size / 2}, ${size / 2}`}
            />
          );
        })}
      </Svg>
      <View style={styles.donutCenter}>
        <Text style={styles.donutTotal}>{formatEUR(total, { hideCents: true })}</Text>
        <Text style={styles.muted}>ce mois</Text>
      </View>
    </View>
  );
}

export interface NavTab {
  key: string;
  label: string;
  icon: string;
}

/** Navigation basse flottante 64 px, marge 4 % (gas/shared/Nav.html). */
export function FloatingNav(props: {
  tabs: NavTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  badge?: number;
}) {
  return (
    <View style={styles.nav} accessibilityRole="tablist">
      {props.tabs.map((tab) => {
        const active = tab.key === props.activeKey;
        return (
          <Pressable
            key={tab.key}
            onPress={() => props.onSelect(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={styles.navTab}
          >
            <Text style={[styles.navIcon, active && styles.navActive]}>{tab.icon}</Text>
            <Text style={[styles.navLabel, active && styles.navActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
      <View style={styles.navSeparator} />
      <Pressable
        onPress={() => props.onSelect('menu')}
        accessibilityRole="button"
        accessibilityLabel="Menu"
        style={styles.navTab}
      >
        <Text style={styles.navIcon}>☰</Text>
        {props.badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{props.badge}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: shape.radiusCard,
    padding: shape.cardPadding,
    marginHorizontal: 16,
    marginTop: 14,
    shadowColor: theme.shadowColor,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 32,
    elevation: 6,
  },
  cardPressed: { opacity: 0.85 },
  cardTitle: {
    color: theme.muted,
    fontSize: typography.cardTitle,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  hero: {
    color: theme.text,
    fontSize: typography.heroAmount,
    fontWeight: '800',
    textShadowColor: theme.primaryGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 28,
    fontVariant: ['tabular-nums'],
  },
  heroNegative: {
    color: theme.danger,
    textShadowColor: 'rgba(248,113,113,0.5)',
  },
  muted: { color: theme.muted, fontSize: typography.small },
  weatherRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  weatherIcon: { fontSize: 20 },
  weatherLabel: { fontSize: typography.body, fontWeight: '700' },
  donutCenter: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  donutTotal: {
    color: theme.text, fontSize: 24, fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  nav: {
    position: 'absolute',
    left: '4%', right: '4%', bottom: 16,
    height: shape.navHeight,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(20,20,38,0.85)',
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: shape.radiusCard,
    paddingHorizontal: 8,
    shadowColor: theme.shadowColor,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 10,
  },
  navTab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  navIcon: { color: theme.muted, fontSize: 20 },
  navLabel: { color: theme.muted, fontSize: 11, marginTop: 2 },
  navActive: { color: theme.primary },
  navSeparator: { width: 1, height: 32, backgroundColor: theme.border, marginHorizontal: 4 },
  badge: {
    position: 'absolute', top: 2, right: '28%',
    backgroundColor: theme.danger, borderRadius: 999,
    minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
