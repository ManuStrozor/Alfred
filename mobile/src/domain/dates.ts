/**
 * Dates civiles explicites `YYYY-MM-DD`, sans heure ni fuseau.
 * « Aujourd'hui » est décidé par l'appelant (fuseau Europe/Paris côté app),
 * jamais par le moteur : les calculs sont donc déterministes et testables.
 */

export type CivilDate = string; // YYYY-MM-DD
/** Clé de mois `YYYY-MM`. */
export type MonthKey = string;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isCivilDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y = 0, m = 0, d = 0] = value.split('-').map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function assertCivilDate(value: string, label = 'date'): CivilDate {
  if (!isCivilDate(value)) throw new Error(`${label} invalide (YYYY-MM-DD attendu) : ${value}`);
  return value;
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

export function monthKeyOf(date: CivilDate): MonthKey {
  return date.slice(0, 7);
}

export function monthStart(month: MonthKey): CivilDate {
  return `${month}-01`;
}

export function monthEnd(month: MonthKey): CivilDate {
  const [y = 0, m = 0] = month.split('-').map(Number);
  return `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
}

/** Ajoute n mois à une clé de mois (n peut être négatif). */
export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y = 0, m = 0] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

/** Date dans un mois, jour borné au dernier jour du mois (31 → 28/29/30). */
export function dateInMonth(month: MonthKey, dayOfMonth: number): CivilDate {
  const [y = 0, m = 0] = month.split('-').map(Number);
  const d = Math.min(Math.max(1, dayOfMonth), daysInMonth(y, m));
  return `${month}-${String(d).padStart(2, '0')}`;
}

/** Nombre de jours de `from` inclus à `to` inclus ; 0 si to < from. */
export function inclusiveDays(from: CivilDate, to: CivilDate): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  const days = Math.round(ms / 86_400_000) + 1;
  return Math.max(0, days);
}

export function compareDates(a: CivilDate, b: CivilDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Ajoute n jours à une date civile (n peut être négatif). */
export function addDays(date: CivilDate, n: number): CivilDate {
  const t = Date.parse(`${date}T00:00:00Z`) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
