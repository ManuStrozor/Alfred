import { balanceAt } from '../domain/forecast.ts';
import { pocketReserveSummary } from '../domain/pockets.ts';
import { assertCents } from '../domain/money.ts';
import type { CivilDate } from '../domain/dates.ts';
import { newId, toForecastInput } from './repositories.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';

/** Les anciennes pochettes sans compte restent sur le principal, jamais sur deux comptes. */
export function reservationView(data: AlfredData, accountId: string, today: CivilDate) {
  const active = data.accounts.filter(a => !a.archivedAt);
  const primary = active.find(a => a.type === 'checking' && a.pinned)
    ?? active.find(a => a.type === 'checking') ?? active[0];
  const account = active.find(a => a.id === accountId);
  if (!account || account.currency !== 'EUR') throw new Error('Compte en euros indisponible.');
  const pockets = data.pockets.filter(p => !p.archivedAt && (p.accountId ?? primary?.id) === accountId);
  const real = balanceAt(toForecastInput(data), accountId, today);
  return { real, pockets, ...pocketReserveSummary({ accountId, accountBalanceCents: real, pockets,
    allocations: data.allocations.filter(a => a.date <= today),
    transactions: data.transactions.filter(t => t.accountId === accountId && t.date <= today) }) };
}

/** Montant final, non un ajout : ressaisir la même valeur ne crée pas de ligne. */
export async function setReservation(repo: AlfredRepository, accountId: string, pocketId: string,
  cents: number, today: CivilDate) {
  assertCents(cents);
  if (cents < 0) throw new Error('Le montant à réserver doit être positif ou nul.');
  const state = reservationView(await repo.loadAll(), accountId, today);
  const pocket = state.balances.find(p => p.pocketId === pocketId);
  if (!pocket) throw new Error('Pochette introuvable sur ce compte.');
  const delta = assertCents(cents - pocket.balanceCents);
  if (delta) await repo.addAllocation({ id: newId('alloc'), pocketId, amountCents: delta,
    date: today, source: 'manual', note: 'Ajustement de la réserve virtuelle' });
}

export function readCents(input: string, signed = false): number | null {
  const cleaned = input.trim().replace(/[\u0020\u00a0\u202f]/g, '').replace(',', '.');
  if (!(signed ? /^-?\d+(?:\.\d{1,2})?$/ : /^\d+(?:\.\d{1,2})?$/).test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.replace('-', '').split('.');
  const cents = Number(whole + fraction.padEnd(2, '0')) * (cleaned.startsWith('-') ? -1 : 1);
  return Number.isSafeInteger(cents) ? cents : null;
}

export async function createTestAccount(repo: AlfredRepository, name: string, cents: number, day: CivilDate) {
  if ((await repo.loadAll()).accounts.length) throw new Error('Un compte existe déjà.');
  if (!name.trim()) throw new Error('Nom du compte manquant.');
  await repo.addAccount({ id: 'j1-account', name: name.trim(), type: 'checking', currency: 'EUR',
    openingBalanceCents: assertCents(cents), openingDate: day, pinned: true, savingsRules: [] });
}
export async function createTestPocket(repo: AlfredRepository, accountId: string, name: string) {
  const data = await repo.loadAll();
  if (data.pockets.length || !data.accounts.some(a => a.id === accountId)) throw new Error('Compte ou pochette indisponible.');
  if (!name.trim()) throw new Error('Nom de pochette manquant.');
  await repo.addPocket({ id: 'j1-pocket', accountId, name: name.trim(), color: '#146047' });
}
