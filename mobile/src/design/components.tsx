import React, {
  createContext, useCallback, useContext, useMemo, useRef, useState,
} from 'react';
import {
  Animated, PanResponder, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { darkTheme, lightTheme, shape } from './tokens';
import type { Theme } from './tokens';
import { useAlfred } from '../data/store';
import { formatEUR } from '../domain/money';
import type { Cents } from '../domain/money';
import type { DonutSlice } from '../domain/pockets';
import type { WeatherLevel } from '../domain/budget';

/**
 * Composants signature transposés de l'Apps Script, structure comprise
 * (gas/pages, gas/shared, gas/modals, gas/styles/Styles.html) :
 * carte glass, héros, ligne météo, donut à légende sélectionnable,
 * nav basse en pilule à icônes SVG, hub Menu en action-list, modales
 * pleine page à en-tête sticky, lignes swipe ✏️/🗑️, splash, toast.
 * Thème sombre par défaut, clair et masquage des montants en réglages.
 */

export function useTheme(): Theme {
  const { preferences } = useAlfred();
  return preferences.lightTheme ? lightTheme : darkTheme;
}

/** fmt() de l'Apps Script : respecte le masquage des montants. */
export function useFmt(): (cents: Cents, opts?: { compact?: boolean }) => string {
  const { preferences } = useAlfred();
  return useCallback((cents: Cents, opts?: { compact?: boolean }) => {
    if (preferences.hideAmounts) return opts?.compact ? '•••' : '••••• €';
    return formatEUR(cents, { hideCents: opts?.compact });
  }, [preferences.hideAmounts]);
}

/* ── Toast (gas : #toast, file d'attente, pilule au-dessus de la nav) ── */

const ToastCtx = createContext<(message: string) => void>(() => {});

export function useToast(): (message: string) => void {
  return useContext(ToastCtx);
}

export function ToastProvider(props: { children: React.ReactNode }) {
  const theme = useTheme();
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string) => {
    setMessage(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {props.children}
      {message ? (
        <View pointerEvents="none" style={[toastStyles.wrap, {
          backgroundColor: theme.toast, borderColor: theme.border,
        }]}>
          <Text style={toastStyles.text}>{message}</Text>
        </View>
      ) : null}
    </ToastCtx.Provider>
  );
}

const toastStyles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: '5%', right: '5%', bottom: 96,
    borderWidth: 1, borderRadius: 26, paddingVertical: 10, paddingHorizontal: 22,
    zIndex: 10000, elevation: 12,
  },
  text: { color: '#fff', fontSize: 14, textAlign: 'center' },
});

/* ── Écran défilant avec pull-to-refresh (gas : initPullToRefresh) ── */

export function Screen(props: {
  children: React.ReactNode;
  /** Marge basse pour la nav flottante (pages à onglets). */
  withNav?: boolean;
}) {
  const theme = useTheme();
  const { refresh } = useAlfred();
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } catch (e) {
      toast(`❌ Rafraîchissement : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRefreshing(false);
    }
  }, [refresh, toast]);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{
        paddingTop: 20, paddingHorizontal: 16, gap: 16,
        paddingBottom: props.withNav ? 110 : 40,
      }}
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.primary}
          colors={[theme.primary]}
        />
      )}
      keyboardShouldPersistTaps="handled"
    >
      {props.children}
    </ScrollView>
  );
}

/* ── Carte glass (gas : .card / .card-title) ── */

export function GlassCard(props: {
  title?: React.ReactNode;
  titleRight?: React.ReactNode;
  children: React.ReactNode;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const content = (
    <>
      {props.title ? (
        <View style={styles.cardTitleRow}>
          {typeof props.title === 'string'
            ? <Text style={styles.cardTitle}>{props.title}</Text>
            : props.title}
          {props.titleRight ?? null}
        </View>
      ) : null}
      {props.children}
    </>
  );
  if (props.onPress) {
    return (
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      >
        {content}
      </Pressable>
    );
  }
  return <View style={styles.card}>{content}</View>;
}

export function CardTitle(props: { children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return <Text style={styles.cardTitle}>{props.children}</Text>;
}

export function HeroAmount(props: { cents: Cents; small?: boolean }) {
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Text style={[
      styles.hero,
      props.small && styles.heroSmall,
      props.cents < 0 && styles.heroNegative,
    ]}>
      {fmt(props.cents)}
    </Text>
  );
}

/* ── Ligne météo + objectif (gas : .meteo-line / .goal-line) ── */

export function WeatherLine(props: {
  weather: WeatherLevel;
  margeJournaliereCents: Cents;
  remainingDays: number;
  dailyGoalEuros?: number;
  resteAVivreCents?: Cents;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const s = props.remainingDays > 1 ? 's' : '';
  const goal = props.dailyGoalEuros ?? 0;
  const reste = props.resteAVivreCents ?? 0;
  let goalLine: { text: string; ok: boolean } | null = null;
  if (goal > 0 && reste > 0) {
    const runway = Math.floor(reste / (goal * 100));
    goalLine = runway >= props.remainingDays
      ? { text: `🎯 ${goal} €/j tenable jusqu'à la fin du mois`, ok: true }
      : {
          text: `🎯 ${goal} €/j : budget épuisé dans ${runway} jour${runway > 1 ? 's' : ''}`,
          ok: false,
        };
  }
  return (
    <View style={styles.meteoWrap}>
      <Pressable
        onPress={props.onPress}
        accessibilityRole={props.onPress ? 'button' : undefined}
        accessibilityLabel="Météo budgétaire"
        style={({ pressed }) => [styles.meteoMain, pressed && { opacity: 0.65 }]}
      >
        <Text style={styles.meteoIcon}>{props.weather.icon}</Text>
        <Text style={[styles.meteoLabel, { color: props.weather.color }]}>
          {props.weather.label}
        </Text>
        <Text style={[
          styles.meteoMarge,
          { color: props.margeJournaliereCents < 0 ? theme.danger : props.weather.color },
        ]}>
          {fmt(props.margeJournaliereCents)}/j
        </Text>
      </Pressable>
      <Text style={styles.meteoJours}>
        {props.remainingDays} jour{s} restant{s}
      </Text>
      {goalLine ? (
        <Text style={[styles.goalLine, { color: goalLine.ok ? theme.success : theme.warning }]}>
          {goalLine.text}
        </Text>
      ) : null}
    </View>
  );
}

/* ── Donut (gas : renderDonut — centre « Reste », légende 2 colonnes) ── */

export function Donut(props: {
  slices: DonutSlice[];
  /** Centre par défaut : le « Reste » de l'original (= reste à vivre). */
  resteCents: Cents;
  size?: number;
}) {
  const theme = useTheme();
  const fmt = useFmt();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [selected, setSelected] = useState<string | null>(null);
  const size = props.size ?? 200;
  const stroke = 26;
  const radius = 70 * (size / 200);
  const circumference = 2 * Math.PI * radius;
  const spending = props.slices.filter((x) => x.amountCents > 0);
  const total = spending.reduce((sum, x) => sum + x.amountCents, 0)
    + Math.max(0, props.resteCents);
  const centerSlice = selected
    ? spending.find((x) => x.pocketId === selected)
    : undefined;
  const centerAmount = centerSlice ? centerSlice.amountCents : props.resteCents;
  const centerLabel = centerSlice ? centerSlice.label : 'Reste';
  const centerPct = total > 0
    ? Math.round((Math.abs(centerAmount) / total) * 100) : 0;
  let offset = 0;
  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2} cy={size / 2} r={radius}
            stroke={theme.surfaceSoft} strokeWidth={28 * (size / 200)} fill="none"
          />
          {total > 0 && spending.map((slice) => {
            const length = (slice.amountCents / total) * circumference;
            const dashOffset = -offset;
            offset += length;
            const dimmed = selected !== null && selected !== slice.pocketId;
            return (
              <Circle
                key={slice.pocketId}
                cx={size / 2} cy={size / 2} r={radius}
                stroke={slice.color} strokeWidth={stroke * (size / 200)} fill="none"
                strokeDasharray={`${length} ${circumference}`}
                strokeDashoffset={dashOffset}
                rotation={-90}
                origin={`${size / 2}, ${size / 2}`}
                opacity={dimmed ? 0.18 : 1}
              />
            );
          })}
        </Svg>
        <View style={styles.donutCenter} pointerEvents="none">
          <Text style={[
            styles.donutCenterVal,
            centerAmount < 0 && { color: theme.danger },
          ]}>
            {fmt(centerAmount)}
          </Text>
          <Text style={styles.donutCenterPct}>{centerPct} %</Text>
          <Text style={styles.donutCenterLbl}>{centerLabel}</Text>
        </View>
      </View>
      {props.slices.length === 0 ? (
        <Text style={styles.emptyState}>Données indisponibles</Text>
      ) : (
        <View style={styles.donutLegend}>
          {props.slices.map((slice) => {
            const active = selected === slice.pocketId;
            const dimmed = selected !== null && !active;
            return (
              <Pressable
                key={slice.pocketId}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${slice.label} ${fmt(slice.amountCents)}`}
                onPress={() => setSelected(active ? null : slice.pocketId)}
                style={[
                  styles.legendItem,
                  active && styles.legendItemActive,
                  dimmed && { opacity: 0.35 },
                ]}
              >
                <View style={[styles.legendDot, {
                  backgroundColor: slice.color,
                  shadowColor: slice.color,
                }]} />
                <Text style={styles.legendLabel} numberOfLines={1}>{slice.label}</Text>
                <Text style={[
                  styles.legendAmount,
                  slice.amountCents < 0 && { color: theme.danger },
                ]}>
                  {fmt(slice.amountCents)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function ShowAllButton(props: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.showAll, pressed && { opacity: 0.65 }]}
    >
      <Text style={styles.showAllText}>{props.label}</Text>
    </Pressable>
  );
}

export function EmptyState(props: { children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return <Text style={styles.emptyState}>{props.children}</Text>;
}

/* ── Ligne swipe ✏️ / 🗑️ (gas : makeSwipeable, 96 px) ── */

const SWIPE_PX = 96;

export function SwipeRow(props: {
  children: React.ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const translateX = useRef(new Animated.Value(0)).current;
  const revealed = useRef(false);
  const animateTo = useCallback((to: number) => {
    revealed.current = to !== 0;
    Animated.timing(translateX, {
      toValue: to, duration: 220, useNativeDriver: true,
    }).start();
  }, [translateX]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) =>
      Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderMove: (_e, g) => {
      const base = revealed.current ? -SWIPE_PX : 0;
      translateX.setValue(Math.max(-SWIPE_PX, Math.min(0, base + g.dx)));
    },
    onPanResponderRelease: (_e, g) => {
      const base = revealed.current ? -SWIPE_PX : 0;
      animateTo(base + g.dx < -SWIPE_PX / 2 ? -SWIPE_PX : 0);
    },
    onPanResponderTerminate: () => animateTo(revealed.current ? -SWIPE_PX : 0),
  }), [animateTo, translateX]);
  const hasActions = Boolean(props.onEdit || props.onDelete);
  return (
    <View style={styles.swipeOuter}>
      <Animated.View
        style={[styles.swipeSlider, { transform: [{ translateX }] }]}
        {...(hasActions ? pan.panHandlers : {})}
      >
        <Pressable
          style={styles.swipeMain}
          accessibilityLabel={props.accessibilityLabel}
          onPress={hasActions
            ? () => animateTo(revealed.current ? 0 : -SWIPE_PX)
            : undefined}
        >
          {props.children}
        </Pressable>
        {hasActions ? (
          <View style={styles.swipeActions}>
            {props.onEdit ? (
              <Pressable
                style={[styles.swipeBtn, { backgroundColor: theme.primarySoft }]}
                accessibilityRole="button" accessibilityLabel="Modifier"
                onPress={() => { animateTo(0); props.onEdit?.(); }}
              >
                <Text style={styles.swipeBtnText}>✏️</Text>
              </Pressable>
            ) : null}
            {props.onDelete ? (
              <Pressable
                style={[styles.swipeBtn, { backgroundColor: theme.dangerSoft }]}
                accessibilityRole="button" accessibilityLabel="Supprimer"
                onPress={() => { animateTo(0); props.onDelete?.(); }}
              >
                <Text style={styles.swipeBtnText}>🗑️</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Ligne transaction d'origine : date · libellé/sous-ligne · montant. */
export function TransactionRow(props: {
  date: string; // AAAA-MM-JJ
  label: string;
  sub: string;
  amountCents: Cents;
  onEdit?: () => void;
  onDelete?: () => void;
  last?: boolean;
}) {
  const theme = useTheme();
  const fmt = useFmt();
  const { preferences } = useAlfred();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const dateLabel = props.date.length >= 10
    ? `${props.date.slice(8, 10)}/${props.date.slice(5, 7)}` : props.date;
  const mask = (text: string) =>
    (preferences.hideAmounts ? '•'.repeat(Math.min(text.length, 18)) : text);
  return (
    <View style={[styles.transItem, props.last && { borderBottomWidth: 0 }]}>
      <SwipeRow
        onEdit={props.onEdit}
        onDelete={props.onDelete}
        accessibilityLabel={`${props.label} ${fmt(props.amountCents)}`}
      >
        <View style={styles.transMain}>
          <Text style={styles.transDate}>{dateLabel}</Text>
          <View style={styles.transBody}>
            <Text style={styles.transLabel} numberOfLines={1}>{mask(props.label)}</Text>
            <Text style={styles.transSub} numberOfLines={1}>{mask(props.sub || '—')}</Text>
          </View>
          <Text style={[
            styles.transAmount,
            props.amountCents >= 0 && { color: theme.success },
          ]}>
            {fmt(props.amountCents)}
          </Text>
        </View>
      </SwipeRow>
    </View>
  );
}

/* ── Nav basse en pilule, icônes SVG d'origine (gas/shared/Nav.html) ── */

function NavIcon(props: { name: 'budget' | 'estimer' | 'previsionnel' | 'menu'; color: string }) {
  const common = {
    stroke: props.color, strokeWidth: 2, fill: 'none' as const,
    strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  };
  if (props.name === 'budget') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path d="M20 12V8H6a2 2 0 0 1 0-4h12v4" {...common} />
        <Path d="M4 6v12a2 2 0 0 0 2 2h14v-4" {...common} />
        <Path d="M18 12a2 2 0 0 0 0 4h4v-4Z" {...common} />
      </Svg>
    );
  }
  if (props.name === 'estimer') {
    const dots = [6, 10, 17].flatMap((cx) => [10, 14, 18].map((cy) => ({ cx, cy })));
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Rect x={3} y={4} width={18} height={18} rx={2} ry={2} {...common} />
        <Line x1={4} y1={10} x2={20} y2={10} {...common} />
        <Line x1={4} y1={14} x2={20} y2={14} {...common} />
        <Line x1={4} y1={18} x2={20} y2={18} {...common} />
        {dots.map((d) => (
          <Circle key={`${d.cx}-${d.cy}`} cx={d.cx} cy={d.cy} r={1} {...common} />
        ))}
      </Svg>
    );
  }
  if (props.name === 'previsionnel') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Rect x={3} y={4} width={18} height={18} rx={2} ry={2} {...common} />
        <Line x1={16} y1={2} x2={16} y2={6} {...common} />
        <Line x1={8} y1={2} x2={8} y2={6} {...common} />
        <Line x1={4} y1={10} x2={20} y2={10} {...common} />
      </Svg>
    );
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Line x1={3} y1={6} x2={21} y2={6} {...common} />
      <Line x1={3} y1={12} x2={21} y2={12} {...common} />
      <Line x1={3} y1={18} x2={21} y2={18} {...common} />
    </Svg>
  );
}

export interface NavTab {
  key: string;
  label: string;
  icon: 'budget' | 'estimer' | 'previsionnel';
}

export function FloatingNav(props: {
  tabs: NavTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  badge?: number;
  menuActive?: boolean;
}) {
  const theme = useTheme();
  const { preferences } = useAlfred();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const inactive = theme.muted;
  return (
    <BlurView
      intensity={20}
      tint={preferences.lightTheme ? 'light' : 'dark'}
      style={styles.nav}
    >
      {props.tabs.map((tab) => {
        const active = tab.key === props.activeKey && !props.menuActive;
        const color = active ? theme.primary : inactive;
        return (
          <Pressable
            key={tab.key}
            onPress={() => props.onSelect(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={styles.navTab}
          >
            <View style={active ? styles.navIconActive : undefined}>
              <NavIcon name={tab.icon} color={color} />
            </View>
            {!preferences.hideNavLabels ? (
              <Text style={[styles.navLabel, { color }]}>{tab.label}</Text>
            ) : null}
          </Pressable>
        );
      })}
      <View style={styles.navSeparator} />
      <Pressable
        onPress={() => props.onSelect('menu')}
        accessibilityRole="button"
        accessibilityLabel="Menu"
        style={styles.navMenu}
      >
        <NavIcon name="menu" color={props.menuActive ? theme.primary : inactive} />
        {props.badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{props.badge}</Text>
          </View>
        ) : null}
      </Pressable>
    </BlurView>
  );
}

/* ── Modale pleine page (gas : .modal-overlay / .modal-sheet) ── */

export function ModalScreen(props: {
  title: string;
  onBack: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  /** Pied de page (ex. version dans le hub Menu). */
  footer?: React.ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { refresh } = useAlfred();
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refresh(); } catch (e) {
      toast(`❌ Rafraîchissement : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setRefreshing(false); }
  }, [refresh, toast]);
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.modalHeaderWrap}>
        <View style={styles.modalHeader}>
          <Pressable
            onPress={props.onBack}
            accessibilityRole="button"
            accessibilityLabel="Retour"
            style={styles.modalBack}
          >
            <Text style={styles.modalBackText}>‹</Text>
          </Pressable>
          <Text style={styles.modalTitle} numberOfLines={1}>{props.title}</Text>
          {props.headerRight ?? null}
        </View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.modalContent}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing} onRefresh={onRefresh}
            tintColor={theme.primary} colors={[theme.primary]}
          />
        )}
        keyboardShouldPersistTaps="handled"
      >
        {props.children}
        {props.footer ?? null}
      </ScrollView>
    </View>
  );
}

export function PillButton(props: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pillButton, pressed && { opacity: 0.8 }]}
    >
      <Text style={styles.pillButtonText}>{props.label}</Text>
    </Pressable>
  );
}

/* ── Action list du hub Menu (gas : .action-list / .action-item) ── */

export function ActionItem(props: {
  icon: string;
  label: string;
  desc?: string;
  badge?: number;
  onPress?: () => void;
  right?: React.ReactNode;
  /** Chevron › par défaut quand onPress, sauf si right est fourni. */
  chevron?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const inner = (
    <>
      <View style={styles.actionIcon}>
        <Text style={styles.actionIconText}>{props.icon}</Text>
      </View>
      <View style={styles.actionBody}>
        <Text style={styles.actionLabel}>{props.label}</Text>
        {props.desc ? <Text style={styles.actionDesc}>{props.desc}</Text> : null}
      </View>
      {props.badge ? (
        <View style={styles.taskBadge}>
          <Text style={styles.badgeText}>{props.badge}</Text>
        </View>
      ) : null}
      {props.right ?? (props.onPress && props.chevron !== false
        ? <Text style={styles.actionChevron}>›</Text> : null)}
    </>
  );
  if (!props.onPress) return <View style={styles.actionItem}>{inner}</View>;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.actionItem,
        pressed && { backgroundColor: theme.surfaceHover, transform: [{ scale: 0.99 }] },
      ]}
    >
      {inner}
    </Pressable>
  );
}

export function ActionToggle(props: {
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      onPress={() => props.onChange(!props.value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: props.value }}
      accessibilityLabel={props.accessibilityLabel}
      style={[
        styles.toggle,
        props.value && {
          backgroundColor: theme.successSoft, borderColor: theme.successEdge,
        },
      ]}
    >
      <View style={[
        styles.toggleCircle,
        props.value && {
          transform: [{ translateX: 20 }], backgroundColor: theme.success,
        },
      ]} />
    </Pressable>
  );
}

export function Stepper(props: {
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  minusDisabled?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={props.onMinus} disabled={props.minusDisabled}
        accessibilityRole="button" accessibilityLabel="−"
        style={[styles.stepperBtn, props.minusDisabled && { opacity: 0.35 }]}
      >
        <Text style={styles.stepperBtnText}>−</Text>
      </Pressable>
      <Text style={styles.stepperValue}>{props.value}</Text>
      <Pressable
        onPress={props.onPlus}
        accessibilityRole="button" accessibilityLabel="+"
        style={styles.stepperBtn}
      >
        <Text style={styles.stepperBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

/* ── Formulaires (gas : .form-group, inputs, .btn-primary) ── */

export function FormField(props: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.formGroup}>
      <Text style={styles.formLabel}>{props.label}</Text>
      {props.children}
    </View>
  );
}

export function AlfredInput(props: TextInputProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function PrimaryButton(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primaryButton,
        pressed && { transform: [{ scale: 0.97 }] },
        props.disabled && { opacity: 0.35 },
      ]}
    >
      <Text style={styles.primaryButtonText}>{props.label}</Text>
    </Pressable>
  );
}

export function GhostButton(props: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.ghostButton, pressed && { opacity: 0.8 }]}
    >
      <Text style={styles.ghostButtonText}>{props.label}</Text>
    </Pressable>
  );
}

export function Chips(props: {
  options: { id: string; label: string; color?: string }[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.chips}>
      {props.options.map((o) => {
        const active = o.id === props.value;
        return (
          <Pressable
            key={o.id}
            onPress={() => props.onChange(o.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[
              styles.chipText,
              active && styles.chipTextActive,
              o.color ? { color: o.color } : null,
            ]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function WarningBox(props: { children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.warningBox}>
      <Text style={styles.warningBoxText}>{props.children}</Text>
    </View>
  );
}

/* ── Splash A.L.F.R.E.D (gas/shared/Splash.html) ── */

export function Splash(props: { onDismiss: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <Pressable
      style={[styles.splash, { backgroundColor: theme.background }]}
      onPress={props.onDismiss}
      accessibilityRole="button"
      accessibilityLabel="Touchez l'écran pour continuer"
    >
      <View style={styles.splashInner}>
        <View style={styles.splashLogo}>
          <Text style={styles.splashLogoIcon}>🦥</Text>
          <Text style={styles.splashLogoText}>A.L.F.R.E.D</Text>
        </View>
        <Text style={styles.splashTagline}>
          Automated Local Finance Radar &amp; Expense Dashboard
        </Text>
        <Text style={styles.splashHint}>Touchez l'écran pour continuer</Text>
      </View>
    </Pressable>
  );
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.card,
      borderColor: theme.border,
      borderWidth: 1,
      borderRadius: shape.radiusCard,
      padding: shape.cardPadding,
      shadowColor: theme.shadowColor,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.45,
      shadowRadius: 32,
      elevation: 6,
    },
    cardTitleRow: {
      flexDirection: 'row', alignItems: 'center',
      justifyContent: 'space-between', marginBottom: 14, gap: 8,
    },
    cardTitle: {
      color: theme.muted, fontSize: 11, fontWeight: '700',
      letterSpacing: 1.1, textTransform: 'uppercase', flexShrink: 1,
    },
    hero: {
      color: theme.text, fontSize: 42, fontWeight: '800', lineHeight: 46,
      textShadowColor: theme.primaryGlow,
      textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 28,
      fontVariant: ['tabular-nums'],
    },
    heroSmall: { fontSize: 32, lineHeight: 36 },
    heroNegative: {
      color: theme.danger, textShadowColor: 'rgba(248,113,113,0.5)',
    },
    meteoWrap: { marginTop: 14, gap: 3 },
    meteoMain: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    meteoIcon: { fontSize: 18 },
    meteoLabel: { fontSize: 14, fontWeight: '600' },
    meteoMarge: {
      marginLeft: 'auto', fontSize: 15, fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    meteoJours: { fontSize: 12, color: theme.muted, paddingLeft: 26 },
    goalLine: {
      marginTop: 12, paddingTop: 10,
      borderTopColor: theme.border, borderTopWidth: 1,
      fontSize: 13, fontWeight: '600',
    },
    donutWrap: { alignItems: 'center', gap: 18 },
    donutCenter: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      alignItems: 'center', justifyContent: 'center', gap: 1,
    },
    donutCenterVal: {
      color: theme.text, fontSize: 17, fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    donutCenterPct: { color: theme.muted, fontSize: 11, fontWeight: '700' },
    donutCenterLbl: { color: theme.muted, fontSize: 9 },
    donutLegend: {
      flexDirection: 'row', flexWrap: 'wrap', width: '100%',
      columnGap: 14, rowGap: 8,
    },
    legendItem: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      width: '47%', borderRadius: 8, paddingVertical: 3, paddingHorizontal: 6,
    },
    legendItemActive: { backgroundColor: theme.surfaceSoft },
    legendDot: {
      width: 9, height: 9, borderRadius: 5, flexShrink: 0,
      shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.9, shadowRadius: 5,
      elevation: 2,
    },
    legendLabel: { color: theme.muted, fontSize: 13, flex: 1 },
    legendAmount: {
      color: theme.text, fontSize: 13, fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    showAll: {
      width: '100%', paddingTop: 12, paddingBottom: 4, marginTop: 8,
      borderTopColor: theme.border, borderTopWidth: 1, alignItems: 'center',
    },
    showAllText: { color: theme.primary, fontSize: 13, fontWeight: '600' },
    emptyState: {
      textAlign: 'center', color: theme.muted, paddingVertical: 24, fontSize: 15,
    },
    swipeOuter: { overflow: 'hidden' },
    swipeSlider: { flexDirection: 'row', width: '100%' },
    swipeMain: { flex: 1, minWidth: 0 },
    swipeActions: { width: SWIPE_PX, flexDirection: 'row', marginRight: -SWIPE_PX },
    swipeBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    swipeBtnText: { fontSize: 18 },
    transItem: { borderBottomColor: theme.border, borderBottomWidth: 1 },
    transMain: {
      flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10,
      paddingHorizontal: 4,
    },
    transDate: { fontSize: 12, color: theme.muted, width: 36, flexShrink: 0 },
    transBody: { flex: 1, gap: 2, minWidth: 0 },
    transLabel: { color: theme.text, fontWeight: '600', fontSize: 14 },
    transSub: { color: theme.muted, fontSize: 11 },
    transAmount: {
      color: theme.text, fontWeight: '700', fontSize: 14,
      fontVariant: ['tabular-nums'], flexShrink: 0,
    },
    nav: {
      position: 'absolute', left: '4%', right: '4%', bottom: 16,
      height: shape.navHeight, flexDirection: 'row', alignItems: 'center',
      backgroundColor: theme.navBackground,
      borderTopColor: theme.surfaceSoft, borderTopWidth: 1,
      borderRadius: 50, overflow: 'hidden',
      shadowColor: theme.shadowColor,
      shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.45,
      shadowRadius: 24, elevation: 10,
    },
    navTab: {
      flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4,
      minHeight: 48,
    },
    navIconActive: { transform: [{ scale: 1.12 }, { translateY: -1 }] },
    navLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
    navSeparator: {
      width: 1, height: 38, backgroundColor: theme.border, alignSelf: 'center',
    },
    navMenu: {
      width: 68, alignItems: 'center', justifyContent: 'center',
      minHeight: 48, position: 'relative',
    },
    badge: {
      position: 'absolute', top: 6, right: 12,
      backgroundColor: theme.danger, borderRadius: 9,
      minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 5,
    },
    taskBadge: {
      backgroundColor: theme.danger, borderRadius: 9,
      minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 5, marginRight: 6,
    },
    badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
    modalHeaderWrap: {
      paddingTop: 14, paddingHorizontal: 20,
      backgroundColor: theme.background,
    },
    modalHeader: {
      flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20,
    },
    modalBack: {
      width: 36, height: 36, borderRadius: 18, flexShrink: 0,
      borderWidth: 1, borderColor: theme.border,
      backgroundColor: theme.surfaceSoft,
      alignItems: 'center', justifyContent: 'center',
    },
    modalBackText: { color: theme.text, fontSize: 24, lineHeight: 26 },
    modalTitle: { color: theme.text, fontSize: 17, fontWeight: '700', flex: 1 },
    modalContent: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
    pillButton: {
      backgroundColor: theme.primarySoft, borderColor: theme.primaryEdge,
      borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7,
    },
    pillButtonText: { color: theme.primary, fontSize: 13, fontWeight: '700' },
    actionItem: {
      flexDirection: 'row', alignItems: 'center', gap: 14,
      backgroundColor: theme.surfaceFaint,
      borderColor: theme.surfaceSoft, borderWidth: 1,
      borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16,
    },
    actionIcon: {
      width: 40, height: 40, borderRadius: 10, flexShrink: 0,
      backgroundColor: theme.primarySoft,
      alignItems: 'center', justifyContent: 'center',
    },
    actionIconText: { fontSize: 20 },
    actionBody: { flex: 1, minWidth: 0 },
    actionLabel: { color: theme.text, fontWeight: '700', fontSize: 15 },
    actionDesc: { color: theme.muted, fontSize: 13, marginTop: 2 },
    actionChevron: { color: theme.muted, fontSize: 20, flexShrink: 0 },
    toggle: {
      width: 48, height: 28, borderRadius: 14, flexShrink: 0,
      borderWidth: 1, borderColor: theme.border,
      backgroundColor: theme.surfaceSoft, justifyContent: 'center', padding: 2,
    },
    toggleCircle: {
      width: 22, height: 22, borderRadius: 11,
      backgroundColor: theme.card,
      shadowColor: theme.shadowColor, shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.2, shadowRadius: 2, elevation: 1,
    },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
    stepperBtn: {
      width: 28, height: 28, borderRadius: 14,
      borderWidth: 1, borderColor: theme.border,
      backgroundColor: theme.surfaceSoft,
      alignItems: 'center', justifyContent: 'center',
    },
    stepperBtnText: { color: theme.text, fontSize: 18, lineHeight: 20 },
    stepperValue: {
      minWidth: 36, textAlign: 'center', color: theme.text,
      fontWeight: '700', fontSize: 15, fontVariant: ['tabular-nums'],
    },
    formGroup: { gap: 6 },
    formLabel: { color: theme.muted, fontSize: 13, fontWeight: '600' },
    input: {
      borderWidth: 1, borderColor: theme.border, borderRadius: 10,
      paddingVertical: 12, paddingHorizontal: 14, fontSize: 16,
      color: theme.text, backgroundColor: theme.input, width: '100%',
    },
    primaryButton: {
      backgroundColor: theme.primary2, borderRadius: 12,
      paddingVertical: 14, alignItems: 'center', justifyContent: 'center',
      minHeight: 48, borderWidth: 1, borderColor: theme.primaryEdge,
      shadowColor: theme.primary2, shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35, shadowRadius: 16, elevation: 4,
    },
    primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    ghostButton: {
      backgroundColor: theme.surfaceHover, borderColor: theme.border,
      borderWidth: 1, borderRadius: 12, paddingVertical: 14,
      alignItems: 'center', justifyContent: 'center', minHeight: 48,
    },
    ghostButtonText: { color: theme.text, fontSize: 16, fontWeight: '600' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      borderColor: theme.border, borderWidth: 1, borderRadius: 999,
      paddingHorizontal: 12, paddingVertical: 8, minHeight: 36,
      justifyContent: 'center',
    },
    chipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    chipText: { color: theme.muted, fontSize: 14 },
    chipTextActive: { color: theme.text, fontWeight: '700' },
    warningBox: {
      backgroundColor: theme.warningSoft, borderColor: theme.warningEdge,
      borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14,
    },
    warningBoxText: { color: theme.text, fontSize: 13, lineHeight: 19 },
    splash: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 200,
      alignItems: 'center', justifyContent: 'center',
    },
    splashInner: { alignItems: 'center', gap: 14, paddingHorizontal: 32 },
    splashLogo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    splashLogoIcon: { fontSize: 44 },
    splashLogoText: {
      color: theme.text, fontSize: 34, fontWeight: '800', letterSpacing: 4,
    },
    splashTagline: { color: theme.muted, fontSize: 13, textAlign: 'center' },
    splashHint: { color: theme.muted, fontSize: 13, marginTop: 36 },
  });
}
