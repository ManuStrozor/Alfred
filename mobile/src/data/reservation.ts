import { balanceAt } from '../domain/forecast.ts';
import {pendingCashProjection,budgetProjection,type BudgetProjection} from './bankPending.ts';
import {plannedExpenseReserves} from './plannedReservations.ts';
import type {PaydaySchedule} from './dailyBudget.ts';
import { protectedFuture } from './provisions.ts';
import { envelopeFigures } from './monthly.ts';
import { assertCents } from '../domain/money.ts';
import type { CivilDate } from '../domain/dates.ts';
import type {Account} from '../domain/types.ts';
import { newId, toForecastInput } from './repositories.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';

/** Les anciennes pochettes sans compte restent sur le principal, jamais sur deux comptes. */
export function reservationView(data: AlfredData, accountId: string, today: CivilDate,schedule?:PaydaySchedule,projection?:BudgetProjection) {
  const project=budgetProjection(data,today,projection,schedule);
  const active = data.accounts.filter(a => !a.archivedAt);
  const primary = active.find(a => a.type === 'checking' && a.pinned)
    ?? active.find(a => a.type === 'checking') ?? active[0];
  const account = active.find(a => a.id === accountId);
  if (!account || account.currency !== 'EUR') throw new Error('Compte en euros indisponible.');
  const pockets = data.pockets.filter(p => !p.archivedAt && (p.accountId ?? primary?.id) === accountId);
  // Available snapshot includes current bank holds; BOOK history must not debit it again.
  const bankReference=data.bankBalanceReferences?.[accountId];
  if(bankReference&&today<bankReference.asOf)throw Error('Le solde disponible bancaire n’est pas un solde historique.');
  const real = bankReference ? assertCents(bankReference.amountCents) : balanceAt(toForecastInput(data), accountId, today);
  const effectiveReal=assertCents(real+pendingCashProjection(data,accountId,today,project));
  const balances=pockets.map(p=>({pocketId:p.id,balanceCents:envelopeFigures(data,p,today,project).left}));
  const pocketReservedCents=balances.reduce((n,b,i)=>assertCents(n+Math.max(0,b.balanceCents)+protectedFuture(data,pockets[i]!,today,project)),0);
  const planned=plannedExpenseReserves(data,accountId,today,schedule,project),plannedReservedCents=planned.reduce((n,x)=>assertCents(n+x.amount),0);
  const totalReservedCents=assertCents(pocketReservedCents+plannedReservedCents);
  return {real,effectiveReal,pockets,balances,totalReservedCents,planned,plannedReservedCents,unallocatedCents:assertCents(effectiveReal-totalReservedCents)};
}

/** Montant final, non un ajout : ressaisir la même valeur ne crée pas de ligne. */
export async function setReservation(repo: AlfredRepository, accountId: string, pocketId: string,
  cents: number, today: CivilDate) {
  assertCents(cents);
  if (cents < 0) throw new Error('Le montant à réserver doit être positif ou nul.');
  const data = await repo.loadAll();
  const state = reservationView(data, accountId, today);
  const pocket = state.balances.find(p => p.pocketId === pocketId);
  if (!pocket) throw new Error('Pochette introuvable sur ce compte.');
  const delta = assertCents(cents - pocket.balanceCents);
  const total = euroPortfolio(data, today);
  assertCents(total.reserved + delta); assertCents(total.available - delta);
  assertCents(state.totalReservedCents + delta); assertCents(state.unallocatedCents - delta);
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

/** Ce jalon est en EUR : pas de conversion ni cumul entre devises. */
export function euroPortfolio(data: AlfredData, day: CivilDate,schedule?:PaydaySchedule,projection?:BudgetProjection) {
  const project=budgetProjection(data,day,projection,schedule);
  const accounts = data.accounts.filter(a => !a.archivedAt && a.currency === 'EUR' && !(project.excludeUnavailable&&project.unavailableAccountIds.has(a.id)));
  const rows = accounts.map(account => ({ account, view: reservationView(data, account.id, day,schedule,project) }));
  const real = rows.reduce((sum, row) => assertCents(sum + row.view.real), 0);
  const reserved = rows.reduce((sum, row) => assertCents(sum + row.view.totalReservedCents), 0);
  const effectiveReal=rows.reduce((n,r)=>assertCents(n+r.view.effectiveReal),0);
  return { rows, real, effectiveReal, reserved, available: assertCents(effectiveReal - reserved) };
}

export async function createTestAccount(repo: AlfredRepository, name: string, cents: number, day: CivilDate) {
  const data = await repo.loadAll();
  if (!name.trim()) throw new Error('Nom du compte manquant.');
  const portfolio = euroPortfolio(data, day);
  assertCents(portfolio.real + assertCents(cents)); assertCents(portfolio.available + cents);
  const id = newId('acct');
  await repo.addAccount({ id, name: name.trim(), type: 'checking', currency: 'EUR',
    openingBalanceCents: cents, openingDate: day, pinned: portfolio.rows.length === 0, savingsRules: [] });
  return id;
}
export async function createTestPocket(repo: AlfredRepository, accountId: string, name: string) {
  const data = await repo.loadAll();
  if (!data.accounts.some(a => a.id === accountId && !a.archivedAt && a.currency === 'EUR')) throw new Error('Compte indisponible.');
  if (!name.trim()) throw new Error('Nom de pochette manquant.');
  await repo.addPocket({ id: newId('pocket'), accountId, name: name.trim(), color: '#146047' });
}

/** One booked debit, with an optional assignment in the same SQLite transaction. */
export async function recordExpense(repo: AlfredRepository, accountId: string, pocketId: string | null,
  amount: number, label: string, day: CivilDate, id: string, category?:string) {
  if (!id || !label.trim() || assertCents(amount) <= 0) throw new Error('Libellé et montant positif requis.');
  const data = await repo.loadAll(), view = reservationView(data, accountId, day);
  if(data.bankBalanceReferences?.[accountId])throw Error('Compte synchronisé : attends la confirmation bancaire pour enregistrer cette dépense.');
  if (pocketId !== null && !view.pockets.some(p => p.id === pocketId))
    throw new Error('Pochette indisponible sur ce compte.');
  // Only money actually saved is taken from a goal; any excess is a free expense.
  const existing = data.transactions.find(t => t.id === id);
  const chosen=view.pockets.find(p=>p.id===pocketId);
  const portion=chosen?.budgetFrequency==='goal'
    ? Math.min(amount,Math.max(0,envelopeFigures(data,chosen,day).left)+(existing?.pocketAssignments.find(a=>a.pocketId===pocketId)?.amountCents??0))
    : amount;
  const tx = { id, accountId, label: label.trim(), date: day, amountCents: -amount, source: 'manual' as const,
    status: 'booked' as const, categoryId:category?.trim()||undefined, pocketAssignments: pocketId === null || portion===0 ? [] : [{pocketId, amountCents: portion}] };
  if (existing) {
    if (existing.accountId === accountId && existing.date === day && existing.label === tx.label &&
      existing.amountCents === -amount && existing.source === 'manual' && existing.categoryId===tx.categoryId &&
      existing.pocketAssignments.length === tx.pocketAssignments.length &&
      (!pocketId || !portion || (existing.pocketAssignments[0]?.pocketId === pocketId))) return;
    throw new Error('Cette saisie a déjà été enregistrée. Rouvre le formulaire.');
  }
  const next = euroPortfolio({...data, transactions:[...data.transactions, tx]}, day);
  const projected = next.rows.find(r => r.account.id === accountId)!.view;
  [projected.real, projected.totalReservedCents, projected.unallocatedCents, ...projected.balances.map(b=>b.balanceCents)].forEach(n => assertCents(n));
  await repo.addTransaction(tx);
}

/** Épargne réelle ≠ pochettes virtuelles. Keep euroPortfolio for accounting
 * invariants; only these rows fund the monthly living budget. */
export function isSavingsAccount(a:Pick<Account,'type'>){return a.type==='regulated_savings'||a.type==='bank_savings';}
export function monthlyBudgetPortfolio(data:AlfredData,day:CivilDate,full=euroPortfolio(data,day)){
 const rows=full.rows.filter(r=>!isSavingsAccount(r.account)&&!r.account.excludedFromBudget),savingsRows=full.rows.filter(r=>isSavingsAccount(r.account));
 const real=rows.reduce((n,r)=>assertCents(n+r.view.real),0),reserved=rows.reduce((n,r)=>assertCents(n+r.view.totalReservedCents),0);
 const savings=savingsRows.filter(r=>data.bankBalanceReferences?.[r.account.id]?.balanceType!=='OTHR').reduce((n,r)=>assertCents(n+r.view.real),0);
 const effectiveReal=rows.reduce((n,r)=>assertCents(n+r.view.effectiveReal),0);
 return {rows,savingsRows,real,effectiveReal,reserved,available:assertCents(effectiveReal-reserved),savings};
}
