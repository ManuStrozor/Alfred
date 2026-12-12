import type { AlfredData } from './repositories.ts';
import type { PayCandidate } from '../domain/period.ts';

/**
 * Tâches (gas : modal Tâches, badge nav/menu) transposées aux nouveaux
 * fondamentaux : au lieu des tâches Google Tasks « pockets Revolut à
 * configurer », Alfred dérive les tâches de ses propres données —
 * paie détectée à confirmer, pochettes-sous-comptes pas encore
 * configurées (ni alimentation à la paie, ni organisme rattaché).
 * Rien n'est stocké : une tâche disparaît quand elle est faite.
 */
export interface AlfredTask {
  id: string;
  title: string;
  notes?: string;
  /** Route à ouvrir pour la traiter. */
  route: string;
}

export function deriveTasks(
  data: AlfredData,
  payCandidates: PayCandidate[],
): AlfredTask[] {
  const tasks: AlfredTask[] = [];
  for (const candidate of payCandidates) {
    tasks.push({
      id: `pay-${candidate.transactionId}`,
      title: 'Confirmer la paie détectée',
      notes: `${candidate.date} · ${candidate.reasons.join(', ')}`,
      route: '/outils/payday',
    });
  }
  for (const pocket of data.pockets) {
    if (pocket.archivedAt) continue;
    const configured = (pocket.paydayFundingCents ?? 0) > 0
      || (pocket.merchantPatterns?.length ?? 0) > 0;
    if (!configured) {
      tasks.push({
        id: `pocket-${pocket.id}`,
        title: `Configurer la pochette ${pocket.name}`,
        notes: 'Alimentation à la paie et organismes rattachés à définir',
        route: '/taches',
      });
    }
  }
  return tasks;
}
