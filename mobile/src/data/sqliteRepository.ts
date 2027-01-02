import {withoutRhythmSource} from './rhythmScopePreference.ts';

import type {
  Account, Pocket, PocketAllocation, RecurringForecast, SavingsRule,
  Transaction, Transfer,
} from '../domain/types.ts';
import {
  validateAccount, validatePocket, validatePocketAllocation,
  validateRecurringForecast, validateTransaction, validateTransfer,
} from '../domain/types.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';
import { validateAlfredData } from './repositories.ts';
import { planMonthly, type MonthlyRenewal } from './monthly.ts';
import { validateSalary, checkReceiver, checkRemoval, type Salary, type Removable } from './budgetTools.ts';
import { retimeAnnual,fundNewAnnual } from './provisions.ts';
import { dueOpenings, type CalendarOpening } from './calendarPeriods.ts';
import { MIGRATIONS } from './schema.ts';

/**
 * Adaptateur SQLite (expo-sqlite) sur le schéma v1 : la base sur
 * l'appareil est la source de vérité, tout fonctionne hors ligne.
 * L'interface SqliteDb ci-dessous est le sous-ensemble d'expo-sqlite
 * utilisé, ce qui rend l'adaptateur testable avec un faux en Node
 * (voir tests/repositories.test.ts pour la logique partagée via
 * l'adaptateur mémoire ; le SQL lui-même se vérifie sur appareil).
 */

export interface SqliteDb {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params?: (string | number | null)[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

const now = () => new Date().toISOString();
const opt = (v: string | number | undefined | null) => v ?? null;

type Row = Record<string, string | number | null>;

export class SqliteAlfredRepository implements AlfredRepository {
  private db: SqliteDb;
  constructor(db: SqliteDb) { this.db = db; }

  async migrate(): Promise<void> {
    await this.db.execAsync('PRAGMA busy_timeout = 5000;');
    await this.db.execAsync('PRAGMA journal_mode = WAL;');
    await this.db.execAsync('PRAGMA foreign_keys = ON;');
    const rows = await this.db.getAllAsync<{ user_version: number }>('PRAGMA user_version;');
    let version = rows[0]?.user_version;
    if(typeof version!=='number'||!Number.isSafeInteger(version)||version<0||version>MIGRATIONS.at(-1)!.version)throw Error('Version de stockage local non prise en charge.');
    for (const migration of MIGRATIONS) {
      if (migration.version > version) {
        await this.db.withTransactionAsync(async () => {
          await this.db.execAsync(migration.sql);
          await this.db.execAsync(`PRAGMA user_version = ${migration.version};`);
        });
        version = migration.version;
      }
    }
  }

  async loadAll(): Promise<AlfredData> {
    // Expo Android statements share the JNI registry; overlap can release
    // a statement mid-call (#48995). Await finalization before the next read.
    const accounts=await this.db.getAllAsync<Row>('SELECT * FROM accounts ORDER BY name');
    const rules=await this.db.getAllAsync<Row>('SELECT * FROM savings_rules ORDER BY effective_from');
    const pockets=await this.db.getAllAsync<Row>('SELECT * FROM pockets ORDER BY name');
    const allocations=await this.db.getAllAsync<Row>('SELECT * FROM pocket_allocations ORDER BY date');
    const transactions=await this.db.getAllAsync<Row>('SELECT * FROM transactions ORDER BY date, id');
    const assignments=await this.db.getAllAsync<Row>('SELECT * FROM pocket_assignments');
    const transfers=await this.db.getAllAsync<Row>('SELECT * FROM transfers ORDER BY date, id');
    const recurring=await this.db.getAllAsync<Row>('SELECT * FROM recurring_forecasts ORDER BY label');
    const periods=await this.db.getAllAsync<Row>('SELECT snapshot FROM envelope_periods ORDER BY month');
    const salary=await this.db.getAllAsync<Row>('SELECT account_id,monthly_cents FROM salary_setup');
    const openings=await this.db.getAllAsync<Row>('SELECT * FROM calendar_openings ORDER BY day');

    const rulesByAccount = new Map<string, SavingsRule[]>();
    for (const r of rules) {
      const rule: SavingsRule = {
        id: String(r.id), accountId: String(r.account_id),
        rateBps: Number(r.rate_bps), effectiveFrom: String(r.effective_from),
        ceilingCents: r.ceiling_cents === null ? undefined : Number(r.ceiling_cents),
        interestMode: r.interest_mode as SavingsRule['interestMode'],
        capitalization: r.capitalization as SavingsRule['capitalization'],
        overflowAccountId: r.overflow_account_id === null ? undefined : String(r.overflow_account_id),
      };
      const list = rulesByAccount.get(rule.accountId) ?? [];
      list.push(rule);
      rulesByAccount.set(rule.accountId, list);
    }

    const assignmentsByTx = new Map<string, { pocketId: string; amountCents: number; goalTransfer?:boolean; retroactiveDue?:string }[]>();
    for (const a of assignments) {
      const list = assignmentsByTx.get(String(a.transaction_id)) ?? [];
      list.push({ pocketId: String(a.pocket_id), amountCents: Number(a.amount_cents), ...(Number(a.goal_transfer)===1?{goalTransfer:true}:{}), ...(typeof a.retroactive_due==='string'?{retroactiveDue:a.retroactive_due}:{}) });
      assignmentsByTx.set(String(a.transaction_id), list);
    }

    const data: AlfredData = {
      ...(salary[0]?{salary:{accountId:String(salary[0].account_id), monthlyCents:Number(salary[0].monthly_cents)}}:{}),
      calendarOpenings:openings.map(e=>({pocketId:String(e.pocket_id),day:String(e.day),target:Number(e.target),rawFunding:Number(e.raw_funding),...(e.annual_legacy_cents!=null?{annualRelease:true,legacyCents:Number(e.annual_legacy_cents)}:{})})),
      renewals: periods.map(p=>JSON.parse(String(p.snapshot)) as MonthlyRenewal),
      accounts: accounts.map((r): Account => ({
        id: String(r.id), name: String(r.name),
        type: r.type as Account['type'], currency: String(r.currency),
        institution: r.institution === null ? undefined : String(r.institution),
        ibanMasked: r.iban_masked === null ? undefined : String(r.iban_masked),
        openingBalanceCents: Number(r.opening_balance_cents),
        openingDate: String(r.opening_date),
        color: r.color === null ? undefined : String(r.color),
        icon: r.icon === null ? undefined : String(r.icon),
        pinned: Number(r.pinned) === 1,
        excludedFromBudget: Number(r.excluded_from_budget)===1,
        archivedAt: r.archived_at === null ? undefined : String(r.archived_at),
        savingsRules: rulesByAccount.get(String(r.id)) ?? [],
      })),
      pockets: pockets.map((r): Pocket => ({
        id: String(r.id), name: String(r.name), color: String(r.color),
        icon: r.icon === null ? undefined : String(r.icon),
        parentId: r.parent_id === null ? undefined : String(r.parent_id),
        targetCents: r.target_cents === null ? undefined : Number(r.target_cents),
        archivedAt: r.archived_at === null ? undefined : String(r.archived_at),
        accountId: r.account_id == null ? undefined : String(r.account_id),
        paydayFundingCents:
          r.payday_funding_cents == null ? undefined : Number(r.payday_funding_cents),
        schedule:r.calendar_rule==null?undefined:{rule:String(r.calendar_rule),since:String(r.calendar_since)},
        budgetCents: r.budget_cents==null?undefined:Number(r.budget_cents),
        budgetFrequency: (r.budget_frequency??undefined) as Pocket['budgetFrequency'],
        ...(r.commitment_json!=null?{commitment:JSON.parse(String(r.commitment_json)) as Pocket['commitment']}:{}),
        merchantPatterns:
          r.merchant_patterns == null ? undefined : JSON.parse(String(r.merchant_patterns)),
      })),
      allocations: allocations.map((r): PocketAllocation => ({
        id: String(r.id), pocketId: String(r.pocket_id), date: String(r.date),
        amountCents: Number(r.amount_cents),
        note: r.note === null ? undefined : String(r.note),
        source: (r.source == null ? 'manual' : String(r.source)) as PocketAllocation['source'],
        fundsMonth: r.funds_month == null ? undefined : String(r.funds_month),
      })),
      transactions: transactions.map((r): Transaction => ({
        id: String(r.id), accountId: String(r.account_id), date: String(r.date),
        valueDate: r.value_date === null ? undefined : String(r.value_date),
        amountCents: Number(r.amount_cents), label: String(r.label),
        rawLabel: r.raw_label === null ? undefined : String(r.raw_label),
        counterparty: r.counterparty === null ? undefined : String(r.counterparty),
        categoryId: r.category_id === null ? undefined : String(r.category_id),
        pocketAssignments: assignmentsByTx.get(String(r.id)) ?? [],
        note: r.note === null ? undefined : String(r.note),
        source: r.source as Transaction['source'],
        externalId: r.external_id === null ? undefined : String(r.external_id),
        status: r.status as Transaction['status'],
        forecastOccurrenceId:
          r.forecast_occurrence_id === null ? undefined : String(r.forecast_occurrence_id),
        payConfirmed: Number(r.pay_confirmed ?? 0) === 1,
      })),
      transfers: transfers.map((r): Transfer => ({
        id: String(r.id), fromAccountId: String(r.from_account_id),
        toAccountId: String(r.to_account_id), date: String(r.date),
        amountCents: Number(r.amount_cents), label: String(r.label),
        forecastOccurrenceId:
          r.forecast_occurrence_id === null ? undefined : String(r.forecast_occurrence_id),
      })),
      recurring: recurring.map((r): RecurringForecast => ({
        ...(r.budget_rule==null?{}:{budgetRule:r.budget_rule as RecurringForecast['budgetRule']}),
        id: String(r.id), label: String(r.label),
        kind: r.kind as RecurringForecast['kind'],
        amountCents: Number(r.amount_cents),
        accountId: r.account_id === null ? undefined : String(r.account_id),
        fromAccountId: r.from_account_id === null ? undefined : String(r.from_account_id),
        toAccountId: r.to_account_id === null ? undefined : String(r.to_account_id),
        categoryId: r.category_id === null ? undefined : String(r.category_id),
        pocketId: r.pocket_id === null ? undefined : String(r.pocket_id),
        intervalMonths: Number(r.interval_months),
        dayOfMonth: r.day_of_month === null ? undefined : Number(r.day_of_month),
        startDate: String(r.start_date),
        endDate: r.end_date === null ? undefined : String(r.end_date),
        activeMonths: r.active_months === null ? undefined : JSON.parse(String(r.active_months)),
        annualIndexationBps:
          r.annual_indexation_bps === null ? undefined : Number(r.annual_indexation_bps),
      })),
    };
    return validateAlfredData(data);
  }

  async seedIfEmpty(seed: AlfredData): Promise<boolean> {
    const rows = await this.db.getAllAsync<{ n: number }>('SELECT COUNT(*) AS n FROM accounts');
    if ((rows[0]?.n ?? 0) > 0) return false;
    validateAlfredData(seed);
    await this.db.withTransactionAsync(async () => {
      for (const a of seed.accounts) await this.insertAccount(a);
      for (const p of seed.pockets) await this.insertPocket(p);
      for (const al of seed.allocations) await this.insertAllocation(al);
      for (const tx of seed.transactions) await this.insertTransaction(tx);
      for (const tr of seed.transfers) await this.insertTransfer(tr);
      for (const f of seed.recurring) await this.insertRecurring(f);
      if(seed.salary)await this.writeSalary(seed.salary);
      for (const e of seed.calendarOpenings??[]) await this.insertOpening(e);
      for (const e of seed.renewals??[]) await this.insertPeriod(e);
    });
    return true;
  }

  protected async insertAccount(a: Account): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO accounts (id,name,type,currency,institution,iban_masked,
        opening_balance_cents,opening_date,color,icon,pinned,archived_at,
        created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [a.id, a.name, a.type, a.currency, opt(a.institution), opt(a.ibanMasked),
        a.openingBalanceCents, a.openingDate, opt(a.color), opt(a.icon),
        a.pinned ? 1 : 0, opt(a.archivedAt), t, t],
    );
    if(a.excludedFromBudget)await this.db.runAsync('UPDATE accounts SET excluded_from_budget=1 WHERE id=?',[a.id]);
    for (const rule of a.savingsRules) {
      await this.db.runAsync(
        `INSERT INTO savings_rules (id,account_id,rate_bps,effective_from,
          ceiling_cents,interest_mode,capitalization,overflow_account_id,
          created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [rule.id, rule.accountId, rule.rateBps, rule.effectiveFrom,
          opt(rule.ceilingCents), rule.interestMode, rule.capitalization,
          opt(rule.overflowAccountId), t, t],
      );
    }
  }

  protected async insertPocket(p: Pocket): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO pockets (id,name,color,icon,parent_id,target_cents,
        archived_at,account_id,payday_funding_cents,merchant_patterns,budget_frequency,budget_cents,calendar_rule,calendar_since${p.commitment?',commitment_json':''},
        created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?${p.commitment?',?':''})`,
      [p.id, p.name, p.color, opt(p.icon), opt(p.parentId), opt(p.targetCents),
        opt(p.archivedAt), opt(p.accountId), opt(p.paydayFundingCents),
        p.merchantPatterns ? JSON.stringify(p.merchantPatterns) : null, opt(p.budgetFrequency), opt(p.budgetCents), opt(p.schedule?.rule), opt(p.schedule?.since),...(p.commitment?[JSON.stringify(p.commitment)]:[]),t,t],
    );
  }

  protected async insertAllocation(al: PocketAllocation): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO pocket_allocations (id,pocket_id,date,amount_cents,note,
        source,funds_month,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [al.id, al.pocketId, al.date, al.amountCents, opt(al.note),
        al.source ?? 'manual', opt(al.fundsMonth), t, t],
    );
  }

  protected async insertTransaction(tx: Transaction): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO transactions (id,account_id,date,value_date,amount_cents,
        label,raw_label,counterparty,category_id,note,source,external_id,
        status,forecast_occurrence_id,pay_confirmed,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [tx.id, tx.accountId, tx.date, opt(tx.valueDate), tx.amountCents, tx.label,
        opt(tx.rawLabel), opt(tx.counterparty), opt(tx.categoryId), opt(tx.note),
        tx.source, opt(tx.externalId), tx.status, opt(tx.forecastOccurrenceId),
        tx.payConfirmed ? 1 : 0, t, t],
    );
    for (const a of tx.pocketAssignments) {
      await this.db.runAsync(
        'INSERT INTO pocket_assignments (transaction_id,pocket_id,amount_cents,goal_transfer,retroactive_due) VALUES (?,?,?,?,?)',
        [tx.id, a.pocketId, a.amountCents,a.goalTransfer?1:0,opt(a.retroactiveDue)],
      );
    }
  }

  private async insertTransfer(tr: Transfer): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO transfers (id,from_account_id,to_account_id,date,
        amount_cents,label,forecast_occurrence_id,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?)`,
      [tr.id, tr.fromAccountId, tr.toAccountId, tr.date, tr.amountCents,
        tr.label, opt(tr.forecastOccurrenceId), t, t],
    );
  }

  private async insertRecurring(f: RecurringForecast): Promise<void> {
    const t = now();
    await this.db.runAsync(
      `INSERT INTO recurring_forecasts (id,label,kind,amount_cents,account_id,
        from_account_id,to_account_id,category_id,pocket_id,interval_months,
        day_of_month,start_date,end_date,active_months,annual_indexation_bps,
        budget_rule,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [f.id, f.label, f.kind, f.amountCents, opt(f.accountId), opt(f.fromAccountId),
        opt(f.toAccountId), opt(f.categoryId), opt(f.pocketId), f.intervalMonths,
        opt(f.dayOfMonth), f.startDate, opt(f.endDate),
        f.activeMonths ? JSON.stringify(f.activeMonths) : null,
        opt(f.annualIndexationBps), opt(f.budgetRule), t, t],
    );
  }

  async addAccount(account: Account): Promise<void> {
    validateAccount(account);
    await this.db.withTransactionAsync(() => this.insertAccount(account));
  }

  async addPocket(pocket: Pocket): Promise<void> {
    validatePocket(pocket);
    await this.insertPocket(pocket);
  }

  async addAllocation(allocation: PocketAllocation): Promise<void> {
    await this.insertAllocation(allocation);
  }

  async addTransaction(tx: Transaction): Promise<void> {
    validateTransaction(tx);
    await this.db.withTransactionAsync(() => this.insertTransaction(tx));
  }

  async addTransfer(transfer: Transfer): Promise<void> {
    validateTransfer(transfer);
    await this.insertTransfer(transfer);
  }

  async addRecurring(forecast: RecurringForecast): Promise<void> {
    validateRecurringForecast(forecast);
    await this.insertRecurring(forecast);
  }

  private async mustExist(table: string, id: string, what: string): Promise<void> {
    const rows = await this.db.getAllAsync<{ id: string }>(
      `SELECT id FROM ${table} WHERE id = ?`, [id],
    );
    if (rows.length === 0) throw new Error(`${what} introuvable : ${id}`);
  }

  async updateAccount(account: Account): Promise<void> {
    validateAccount(account);
    await this.mustExist('accounts', account.id, 'Compte');
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE accounts SET name=?,type=?,currency=?,institution=?,iban_masked=?,
          opening_balance_cents=?,opening_date=?,color=?,icon=?,pinned=?,excluded_from_budget=?,
          archived_at=?,updated_at=?,version=version+1 WHERE id=?`,
        [account.name, account.type, account.currency, opt(account.institution),
          opt(account.ibanMasked), account.openingBalanceCents, account.openingDate,
          opt(account.color), opt(account.icon), account.pinned ? 1 : 0, account.excludedFromBudget?1:0,
          opt(account.archivedAt), now(), account.id],
      );
      await this.db.runAsync('DELETE FROM savings_rules WHERE account_id=?', [account.id]);
      for (const rule of account.savingsRules) {
        await this.db.runAsync(
          `INSERT INTO savings_rules (id,account_id,rate_bps,effective_from,
            ceiling_cents,interest_mode,capitalization,overflow_account_id,
            created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
          [rule.id, rule.accountId, rule.rateBps, rule.effectiveFrom,
            opt(rule.ceilingCents), rule.interestMode, rule.capitalization,
            opt(rule.overflowAccountId), now(), now()],
        );
      }
    });
  }

  async getPreferencesJson(): Promise<string | null> {
    const rows = await this.db.getAllAsync<{ value: string }>(
      "SELECT value FROM app_preferences WHERE key = 'ui'",
    );
    return rows[0]?.value ?? null;
  }

  async setPreferencesJson(json: string): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO app_preferences (key,value,updated_at) VALUES ('ui',?,?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
      [json, now()],
    );
  }

  async updatePocket(pocket: Pocket): Promise<void> {
    validatePocket(pocket);
    await this.mustExist('pockets', pocket.id, 'Pochette');
    await this.db.runAsync(
      `UPDATE pockets SET name=?,color=?,icon=?,parent_id=?,target_cents=?,
        archived_at=?,account_id=?,payday_funding_cents=?,merchant_patterns=?,budget_frequency=?,budget_cents=?,calendar_rule=?,calendar_since=?,commitment_json=?,
        updated_at=?,version=version+1 WHERE id=?`,
      [pocket.name, pocket.color, opt(pocket.icon), opt(pocket.parentId),
        opt(pocket.targetCents), opt(pocket.archivedAt), opt(pocket.accountId),
        opt(pocket.paydayFundingCents),
        pocket.merchantPatterns ? JSON.stringify(pocket.merchantPatterns) : null, opt(pocket.budgetFrequency), opt(pocket.budgetCents), opt(pocket.schedule?.rule), opt(pocket.schedule?.since),pocket.commitment?JSON.stringify(pocket.commitment):null,
        now(), pocket.id],
    );
  }

  private async insertOpening(e:CalendarOpening) {
    await this.db.runAsync('INSERT INTO calendar_openings(pocket_id,day,target,raw_funding,annual_legacy_cents) VALUES(?,?,?,?,?) ON CONFLICT(pocket_id,day) DO NOTHING',[e.pocketId,e.day,e.target,e.rawFunding,e.annualRelease?e.legacyCents??0:null]);
  }
  async refreshCalendar(day:string) {
    await this.db.withTransactionAsync(async()=>{for(const e of dueOpenings(await this.loadAll(),day))await this.insertOpening(e);});
  }
  private async writeSalary(s:Salary) {
    await this.db.runAsync('INSERT INTO salary_setup(singleton,account_id,monthly_cents) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET account_id=excluded.account_id,monthly_cents=excluded.monthly_cents',[s.accountId,s.monthlyCents]);
  }
  async setSalary(s:Salary){
    await this.db.withTransactionAsync(async()=>{validateSalary(await this.loadAll(),s);await this.writeSalary(s)});
  }
  async saveSalaryConfiguration(s:Salary,json:string){
    await this.db.withTransactionAsync(async()=>{validateSalary(await this.loadAll(),s);await this.writeSalary(s);await this.setPreferencesJson(json);});
  }
  async confirmSalaryPeriod(account:string,day:string,month:string,until?:string){
    await this.db.withTransactionAsync(async()=>{const d=await this.loadAll();checkReceiver(d,account);
      const event=planMonthly(d,account,day,month,until);if(event)await this.insertPeriod(event);});
  }
  async saveSalaryAssociation(event:MonthlyRenewal|null,json:string){await this.db.withTransactionAsync(async()=>{if(event)await this.insertPeriod(event);await this.setPreferencesJson(json);});}
  async removeCreated(kind:Removable,account:string,id:string){
    await this.db.withTransactionAsync(async()=>{
      checkRemoval(await this.loadAll(),kind,account,id);
      const run=(s:string)=>this.db.runAsync(s,[id]);
      if(kind==='expense'){
        await run('DELETE FROM pocket_assignments WHERE transaction_id=?');await run('DELETE FROM transactions WHERE id=?');
      }else if(kind==='plan')await run('DELETE FROM recurring_forecasts WHERE id=?');
      else if(kind==='pocket'){
        await run('DELETE FROM pocket_assignments WHERE pocket_id=?');await run('DELETE FROM pocket_allocations WHERE pocket_id=?');
        await run('UPDATE recurring_forecasts SET pocket_id=NULL WHERE pocket_id=?');await run('DELETE FROM pockets WHERE id=?');
      }else{
        if((await this.db.getAllAsync('SELECT 1 FROM bank_account_links WHERE account_id=? LIMIT 1',[id])).length)throw Error('Un lien bancaire utilise ce compte.');
        await run('DELETE FROM envelope_periods WHERE account_id=?');await run('DELETE FROM salary_setup WHERE account_id=?');await run('DELETE FROM savings_rules WHERE account_id=?');await run('DELETE FROM accounts WHERE id=?');
      }
      if(kind==='pocket'||kind==='account'){const next=withoutRhythmSource(await this.getPreferencesJson(),kind,id);if(next!==undefined)await this.setPreferencesJson(next);}
    });
  }
  protected async insertPeriod(e:MonthlyRenewal) {
    await this.db.runAsync('INSERT INTO envelope_periods(account_id,month,day,snapshot) VALUES(?,?,?,?) ON CONFLICT(account_id,month) DO UPDATE SET day=excluded.day,snapshot=excluded.snapshot',
      [e.accountId,e.month,e.day,JSON.stringify(e)]);
  }
  async confirmMonthly(accountId:string,day:string,month:string) {
    await this.db.withTransactionAsync(async()=>{
      const snapshot=planMonthly(await this.loadAll(),accountId,day,month);
      if(snapshot) await this.insertPeriod(snapshot);
    });
  }
  async cancelMonthly(accountId:string,month:string) {
    await this.db.withTransactionAsync(async()=>{
      const newer=await this.db.getAllAsync<Row>('SELECT month FROM envelope_periods WHERE account_id=? AND month>? LIMIT 1',[accountId,month]);
      if(newer.length)throw Error('Seule la dernière paie peut être annulée.');
      await this.db.runAsync('DELETE FROM envelope_periods WHERE account_id=? AND month=?',[accountId,month]);
    });
  }
  async saveEnvelope(p:Pocket,isNew:boolean,adjustment?:PocketAllocation,editDay?:string,preferencesJson?:string) {
    validatePocket(p); if(adjustment) validatePocketAllocation(adjustment);
    await this.db.withTransactionAsync(async()=>{
      if(!isNew&&editDay){const d=await this.loadAll(),old=d.pockets.find(x=>x.id===p.id);if(old)for(const e of retimeAnnual(d,old,p,editDay))await this.insertPeriod(e);}
      if(isNew){await this.insertPocket(p);if(editDay){const e=fundNewAnnual(await this.loadAll(),p,editDay);if(e)await this.insertPeriod(e);}} else await this.updatePocket(p);
      if(adjustment) await this.insertAllocation(adjustment);
      if(preferencesJson!==undefined)await this.setPreferencesJson(preferencesJson);
    });
  }
  async updateAllocation(allocation: PocketAllocation): Promise<void> {
    validatePocketAllocation(allocation);
    await this.mustExist('pocket_allocations', allocation.id, 'Allocation');
    await this.db.runAsync(
      `UPDATE pocket_allocations SET pocket_id=?,date=?,amount_cents=?,note=?,
        source=?,funds_month=?,updated_at=?,version=version+1 WHERE id=?`,
      [allocation.pocketId, allocation.date, allocation.amountCents,
        opt(allocation.note), allocation.source ?? 'manual',
        opt(allocation.fundsMonth), now(), allocation.id],
    );
  }

  async deleteAllocation(id: string): Promise<void> {
    await this.mustExist('pocket_allocations', id, 'Allocation');
    await this.db.runAsync('DELETE FROM pocket_allocations WHERE id=?', [id]);
  }

  async setExpenseLink(id:string,expected:string|null,next:string|null) {
    // Une seule instruction conditionnelle : deux confirmations concurrentes
    // ne peuvent pas lier deux dépenses ou écraser un premier lien.
    const result=await this.db.runAsync(`UPDATE transactions SET forecast_occurrence_id=?,updated_at=?,version=version+1
      WHERE id=? AND forecast_occurrence_id IS ? AND
      (? IS NULL OR NOT EXISTS (SELECT 1 FROM transactions t WHERE t.id<>? AND t.forecast_occurrence_id=?))`,
      [next,now(),id,expected,next,id,next]) as {changes:number};
    if(result.changes!==1) throw Error('Ce rapprochement a changé. Recharge les échéances.');
  }
  async updateTransaction(tx: Transaction): Promise<void> {
    validateTransaction(tx);
    await this.mustExist('transactions', tx.id, 'Transaction');
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE transactions SET account_id=?,date=?,value_date=?,amount_cents=?,
          label=?,raw_label=?,counterparty=?,category_id=?,note=?,source=?,
          external_id=?,status=?,forecast_occurrence_id=?,pay_confirmed=?,
          updated_at=?,version=version+1 WHERE id=?`,
        [tx.accountId, tx.date, opt(tx.valueDate), tx.amountCents, tx.label,
          opt(tx.rawLabel), opt(tx.counterparty), opt(tx.categoryId), opt(tx.note),
          tx.source, opt(tx.externalId), tx.status, opt(tx.forecastOccurrenceId),
          tx.payConfirmed ? 1 : 0, now(), tx.id],
      );
      await this.db.runAsync(
        'DELETE FROM pocket_assignments WHERE transaction_id=?', [tx.id],
      );
      for (const a of tx.pocketAssignments) {
        await this.db.runAsync(
          'INSERT INTO pocket_assignments (transaction_id,pocket_id,amount_cents,goal_transfer,retroactive_due) VALUES (?,?,?,?,?)',
          [tx.id, a.pocketId, a.amountCents,a.goalTransfer?1:0,opt(a.retroactiveDue)],
        );
      }
    });
  }

  async deleteTransaction(id: string): Promise<void> {
    await this.mustExist('transactions', id, 'Transaction');
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'DELETE FROM pocket_assignments WHERE transaction_id=?', [id],
      );
      await this.db.runAsync('DELETE FROM transactions WHERE id=?', [id]);
    });
  }

  async updateTransfer(transfer: Transfer): Promise<void> {
    validateTransfer(transfer);
    await this.mustExist('transfers', transfer.id, 'Transfert');
    await this.db.runAsync(
      `UPDATE transfers SET from_account_id=?,to_account_id=?,date=?,
        amount_cents=?,label=?,forecast_occurrence_id=?,updated_at=?,
        version=version+1 WHERE id=?`,
      [transfer.fromAccountId, transfer.toAccountId, transfer.date,
        transfer.amountCents, transfer.label, opt(transfer.forecastOccurrenceId),
        now(), transfer.id],
    );
  }

  async deleteTransfer(id: string): Promise<void> {
    await this.mustExist('transfers', id, 'Transfert');
    await this.db.runAsync('DELETE FROM transfers WHERE id=?', [id]);
  }

  async updateRecurring(forecast: RecurringForecast): Promise<void> {
    validateRecurringForecast(forecast);
    await this.mustExist('recurring_forecasts', forecast.id, 'Prévision');
    await this.db.runAsync(
      `UPDATE recurring_forecasts SET label=?,kind=?,amount_cents=?,account_id=?,
        from_account_id=?,to_account_id=?,category_id=?,pocket_id=?,
        interval_months=?,day_of_month=?,start_date=?,end_date=?,active_months=?,
        annual_indexation_bps=?,budget_rule=?,updated_at=?,version=version+1 WHERE id=?`,
      [forecast.label, forecast.kind, forecast.amountCents, opt(forecast.accountId),
        opt(forecast.fromAccountId), opt(forecast.toAccountId),
        opt(forecast.categoryId), opt(forecast.pocketId), forecast.intervalMonths,
        opt(forecast.dayOfMonth), forecast.startDate, opt(forecast.endDate),
        forecast.activeMonths ? JSON.stringify(forecast.activeMonths) : null,
        opt(forecast.annualIndexationBps), opt(forecast.budgetRule), now(), forecast.id],
    );
  }

  async deleteRecurring(id: string): Promise<void> {
    await this.mustExist('recurring_forecasts', id, 'Prévision');
    await this.db.runAsync('DELETE FROM recurring_forecasts WHERE id=?', [id]);
  }
}
