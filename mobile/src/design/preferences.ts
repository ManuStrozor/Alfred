/**
 * Préférences d'interface transposées de l'Apps Script
 * (Paramètres · Confidentialité / Apparence / Interface / Profil).
 * Persistées en local (table app_preferences, schéma v3), jamais
 * envoyées nulle part : ce sont des réglages d'affichage.
 */
export interface UiPreferences {
  /** Thème clair (gas : data-theme="light"). Sombre par défaut. */
  lightTheme: boolean;
  /** Masquage des montants (gas : STATE.hideAmounts). */
  hideAmounts: boolean;
  /** Masquer les libellés de la nav basse (gas : body.no-nav-labels). */
  hideNavLabels: boolean;
  /** Désactiver le splash A.L.F.R.E.D (gas : STATE.hideSplash). */
  hideSplash: boolean;
  /** Aperçu transactions sur Budget (gas : TRANS_LIMIT 1..5, défaut 5). */
  transLimit: number;
  /** Objectif de dépense / jour en euros, 0 = désactivé (gas : dailyGoal). */
  dailyGoalEuros: number;
  /** Le Mammouth : proche prévenu en cas de mois difficile (profil). */
  mammothEnabled: boolean;
  mammothName: string;
  mammothEmail: string;
  mammothMessage: string;
  /** Auto-import (système) : réglage conservé, connexion bancaire phase 2. */
  autoImport: boolean;
}

export const DEFAULT_PREFERENCES: UiPreferences = {
  lightTheme: false,
  hideAmounts: false,
  hideNavLabels: false,
  hideSplash: false,
  transLimit: 5,
  dailyGoalEuros: 0,
  mammothEnabled: false,
  mammothName: '',
  mammothEmail: '',
  mammothMessage: '',
  autoImport: false,
};

/** Fusionne des préférences stockées (JSON partiel) avec les défauts, en bornant. */
export function normalizePreferences(raw: unknown): UiPreferences {
  const base = { ...DEFAULT_PREFERENCES };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const bool = (key: keyof UiPreferences) => {
    if (typeof r[key] === 'boolean') (base[key] as boolean) = r[key] as boolean;
  };
  const str = (key: keyof UiPreferences) => {
    if (typeof r[key] === 'string') (base[key] as string) = r[key] as string;
  };
  bool('lightTheme'); bool('hideAmounts'); bool('hideNavLabels');
  bool('hideSplash'); bool('mammothEnabled'); bool('autoImport');
  str('mammothName'); str('mammothEmail'); str('mammothMessage');
  if (typeof r.transLimit === 'number' && Number.isFinite(r.transLimit)) {
    base.transLimit = Math.min(5, Math.max(1, Math.round(r.transLimit)));
  }
  if (typeof r.dailyGoalEuros === 'number' && Number.isFinite(r.dailyGoalEuros)) {
    base.dailyGoalEuros = Math.max(0, Math.round(r.dailyGoalEuros));
  }
  return base;
}
