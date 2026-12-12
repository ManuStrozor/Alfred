import { useCallback } from 'react';

import { useToast } from './components';

/** Saisie euros fr : « 1 234,56 » → 1234.56 (NaN si illisible). */
export function parseEuros(text: string): number {
  return Number(text.replace(/[\s\u202f]/g, '').replace(',', '.'));
}

export function eurosText(cents: number): string {
  return String(Math.abs(cents) / 100).replace('.', ',');
}

/**
 * Exécute une action d'écriture : toast ✅ avec le message retourné,
 * toast ❌ avec l'erreur — comme runner() + showToast() de l'original.
 */
export function useRun(): (fn: () => Promise<string>) => Promise<boolean> {
  const toast = useToast();
  return useCallback(async (fn: () => Promise<string>) => {
    try {
      const message = await fn();
      if (message) toast(message);
      return true;
    } catch (e) {
      toast(`⚠️ ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }, [toast]);
}
