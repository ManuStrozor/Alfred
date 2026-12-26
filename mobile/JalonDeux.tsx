import {refreshLocalBudget} from './src/data/localRefresh';
import {budgetDistribution,type BudgetSliceLabel} from './src/data/budgetDistribution';
import {PullLoader} from './src/design/PullLoader';
import {extras,saveCashflow,eraseCashflow,stopCashflow,linkedFlow,matchingCashflowCredits,linkCashflow,recordManualCredit,eraseManualCredit,editManualOperation,portfolioOutlook,monthlyAnalysis,localTasks} from './src/data/parity';
import {generateOccurrences} from './src/domain/forecast';
import * as NavigationBar from 'expo-navigation-bar';
import {dailyBudget,budgetRules,budgetPrefs,saveBudgetPrefs,associateSalaryCredit,eligibleSalaryCredit,suggestedSalaryCredit,type BudgetPrefs,type PaydaySchedule} from './src/data/dailyBudget';
import {weatherForRatio} from './src/domain/budget';
import {estimatePurchase} from './src/data/expenseEstimate';
import {sections,operationList,historyStart, type Section,type OperationMode} from './src/design/operationList';
import {movementFields,validCustomRule,customCandidates,isBankMovementCandidate,type CustomMovementRule} from './src/data/customMovementRules';
import {LiveBankPanel} from './LiveBankPanel';
import {LiveRepository,openLiveRepository} from './src/data/liveBank';
import {testCopyScenario,testCopyAmbiguous,type TestCopy} from './src/data/testCopies';
import {canClassifyPocketMovement,specificMovementLabel,bankMovementDirection} from './src/data/bankMovements';
import { bookOutlook, createBook, saveBookRate } from './src/data/savingsBook';
import { isCivilDate } from './src/domain/dates';
import { quinzaineStart } from './src/domain/interest';
import { bookTransfer, eraseTransfer, previewTransfer } from './src/data/bookedTransfers';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Keyboard, Platform, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg,{Path,Rect,Line,Circle} from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { planMonthly, legacyAvailable } from './src/data/monthly';
import { protectedFuture, weeklyDates, annualOutlook,nextPay } from './src/data/provisions';
import { euroPortfolio, reservationView, createTestAccount, readCents } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, matchCharge } from './src/data/reconciliation';
import type { BudgetFrequency, Pocket, Transaction, RecurringForecast, ForecastOccurrence } from './src/domain/types';
import { rhythm, suggestions, envelopeFigures, saveEnvelope, resolveEnvelope, recordMatched, reassign } from './src/data/envelopes';
import type { Choice } from './src/data/envelopes';
import { goalProgress,saveGoal } from './src/data/goals';
import { inferFundsMonth } from './src/domain/period';
import { monthKeyOf, addMonths, monthEnd,addDays } from './src/domain/dates';
import { annualRule, nextBoundary, frenchDate, ruleLabel, weekNames, validRule } from './src/domain/calendar';
import { formatEUR } from './src/domain/money';

import {Text,TextInput,View,Pressable,ThemeProvider} from './src/design/nativeTheme';
type NavSection=Section|'estimate'|'menu'|'plans'|'analysis'|'tasks'|'settings';
const tabs=[{id:'home',label:'Budget'},{id:'estimate',label:'Estimer'},{id:'forecast',label:'Prévisionnel'},{id:'menu',label:'Menu'}] as const;
function NavIcon({id,color}:{id:string;color:string}){
 const props={stroke:color,strokeWidth:2,fill:'none',strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
 return <Svg width={23} height={23} viewBox="0 0 24 24">{id==='home'?<><Path {...props} d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><Path {...props} d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><Path {...props} d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></>:id==='estimate'?<><Rect {...props} x={3} y={4} width={18} height={18} rx={2}/>{[10,14,18].map(y=><Line key={y} {...props} x1={4} x2={20} y1={y} y2={y}/>)}</>:id==='forecast'?<><Rect {...props} x={3} y={4} width={18} height={18} rx={2}/><Path {...props} d="M16 2v4 M8 2v4 M4 10h16"/></>:<Path {...props} d="M3 6h18 M3 12h18 M3 18h18"/>}</Svg>;
}
function today() {
  const d = new Date();
  return [String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function Field({ label, value, set, numeric }: { label: string; value: string; set: (s: string) => void; numeric?: boolean }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput style={s.input} accessibilityLabel={label}
    keyboardType={numeric ? 'decimal-pad' : 'default'} value={value} onChangeText={set} /></View>;
}
function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, disabled && { opacity: 0.45 }]}>
    <Text style={{ color: 'white', fontWeight: '700' }}>{label}</Text></Pressable>;
}
type Row = ReturnType<typeof euroPortfolio>['rows'][number];
type Save = (fn: (r: LiveRepository) => Promise<void>, message: string) => Promise<boolean>;
function Figures({ real, reserved, available, bankAvailable=false }: { real: number; reserved: number; available: number; bankAvailable?:boolean }) {
  return <>{([[bankAvailable?'Solde disponible bancaire':'Sur le compte', real], ['Dont argent en pochettes', reserved], ['Disponible hors pochettes', available]] as const).map(([label, amount]) =>
    <View key={label} style={s.row}><Text>{label}</Text><Text style={s.amount}>{formatEUR(amount)}</Text></View>)}</>;
}
const euroInput=(n:number)=>(n/100).toFixed(2).replace('.',',');
type Shared={row:Row;data:AlfredData;day:string;save:Save;saving:boolean};
function Link({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{paddingVertical:8,minHeight:44,justifyContent:'center',opacity:disabled?.5:1}}><Text style={s.link}>{label}</Text></Pressable>;
}
function Radio({label,selected,disabled,run}:{label:string;selected:boolean;disabled:boolean;run:()=>void}){
  return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected}} disabled={disabled} onPress={run} style={[s.choice,selected&&s.active]}>
    <Text>{label}{selected?' ✓':''}</Text></Pressable>;
}
function Remove({label,detail,disabled,remove}:{label:string;detail:string;disabled:boolean;remove:()=>Promise<boolean>}){
  const [confirm,setConfirm]=useState(false);
  return confirm?<View style={s.entry}><Text>{detail}</Text>
    <Button label={'Confirmer : '+label} disabled={disabled} onPress={async()=>{if(await remove())setConfirm(false)}}/>
    <Link label="Ne pas supprimer" disabled={disabled} run={()=>setConfirm(false)}/></View>:
    <Link label={label} disabled={disabled} run={()=>setConfirm(true)}/>;
}
function PocketSelect({row,choice,set,saving,includeAuto=false}:{row:Row;choice:Choice;set:(v:Choice)=>void;saving:boolean;includeAuto?:boolean}){
  return <View style={s.field}>
    {includeAuto&&<Radio label="Choix automatique" selected={choice==='auto'} disabled={saving} run={()=>set('auto')}/>}
    {row.view.pockets.map(p=><Radio key={p.id} label={p.name} selected={choice===p.id} disabled={saving} run={()=>set(p.id)}/>)}
    <Radio label="Sans pochette" selected={choice===null} disabled={saving} run={()=>set(null)}/></View>;
}
function PocketForm({row,data,day,save,saving,pocket,close}:{pocket?:Pocket;close:()=>void}&Shared){
  const key=useRef(pocket?.id??newId('pocket'));
  const previous=pocket?envelopeFigures(data,pocket,day):{funded:0,spent:0,left:0};
  const [name,setName]=useState(pocket?.name??''),[budget,setBudget]=useState(pocket?euroInput(previous.funded):'');
  const [frequency,setFrequency]=useState<BudgetFrequency>(pocket?.budgetFrequency??(pocket?'once':'monthly'));
  const [weekly,setWeekly]=useState(pocket?.schedule?.rule.startsWith('W')?pocket.schedule.rule:'');
  const annual=pocket?.schedule?.rule.startsWith('A')?pocket.schedule.rule:'';
  const [annDay,setAnnDay]=useState(annual.slice(4,6)),[annMonth,setAnnMonth]=useState(annual.slice(1,3));
  const dated=frequency==='weekly'||frequency==='yearly';
  const rule=frequency==='weekly'?weekly:annualRule(annDay,annMonth);
  const ready=!dated||validRule(rule,frequency);
  const [words,setWords]=useState<string|null>(pocket?(pocket.merchantPatterns??[]).join(', '):null);
  const rules=words??suggestions(name).join(', '), amount=readCents(budget);
  const proposed:Pocket={id:key.current,name,color:'#4338ca',accountId:row.account.id,budgetFrequency:frequency,budgetCents:amount??0,schedule:dated&&ready?{rule,since:pocket?.schedule?.rule===rule?pocket.schedule.since:day}:undefined};
  const proposedFuture=protectedFuture(data,proposed,day),oldFuture=pocket?protectedFuture(data,pocket,day):0;
  const free=amount===null?null:row.view.unallocatedCents+Math.max(0,previous.left)+oldFuture-Math.max(0,frequency==='yearly'?previous.left:amount-previous.spent)-proposedFuture;
  return <View style={s.card}><Text style={s.heading}>{pocket?'Modifier la pochette':'Nouvelle pochette'}</Text>
    <Field label="Nom de la pochette" value={name} set={setName}/>
    <Field label="Budget de la pochette (€)" numeric value={budget} set={setBudget}/>
    <Text style={s.label}>Fréquence du budget</Text><View style={s.chips}>{(Object.keys(rhythm) as BudgetFrequency[]).filter(k=>k!=='goal').map(k=>
      <Radio key={k} label={rhythm[k]} selected={frequency===k} disabled={saving} run={()=>setFrequency(k)}/>)}</View>
    {frequency==='monthly'&&<Text style={s.note}>Renouvellement à la paie confirmée sur le compte de paie.</Text>}
    {frequency==='weekly'&&<><Text style={s.label}>Quel jour renouveler cette pochette ?</Text><View style={s.chips}>{[1,2,3,4,5,6,0].map(n=><Radio key={n} label={weekNames[n]!} selected={weekly==='W'+n} disabled={saving} run={()=>setWeekly('W'+n)}/>)}</View></>}
    {frequency==='yearly'&&<><Text style={s.label}>Date anniversaire annuelle</Text>
      <Field label="Jour (1 à 31)" numeric value={annDay} set={setAnnDay}/><Field label="Mois (1 à 12)" numeric value={annMonth} set={setAnnMonth}/>
      {annDay&&annMonth&&!ready?<Text style={s.warn}>Cette date n’existe pas.</Text>:null}
      {rule==='A02-29'&&<Text>Le 29 février devient le 28 février les années non bissextiles.</Text>}</>}
    {dated&&<Text style={s.note}>{ready?'Prochain renouvellement : '+frenchDate(nextBoundary({rule,since:day},day))+'. Le reste ne change pas aujourd’hui si le budget est inchangé.':'Choisis la date pour activer le renouvellement.'}</Text>}
    {frequency==='yearly'&&<Text style={s.note}>Objectif annuel, pas une réserve immédiate : une part sur douze à chaque paie, utilisable à l’échéance.</Text>}
    <Field label="Mots à reconnaître (séparés par des virgules)" value={rules} set={setWords}/>
    <Text style={s.note}>Ex. Free, Freebox.</Text>
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Disponible après : {formatEUR(free)}. </Text>}
    <Button label="Enregistrer la pochette" disabled={saving||amount===null||!name.trim()||!ready} onPress={async()=>{
      if(amount!==null&&await save(r=>saveEnvelope(r,row.account.id,{id:key.current,name,budget:amount,frequency,calendarRule:dated?rule:undefined,words:rules.split(',')},day,!pocket),'Pochette enregistrée. Aucun débit.'))close();
    }}/><Link label="Annuler" disabled={saving} run={close}/></View>;
}
function GoalForm({row,data,day,save,saving,pocket,close}:{pocket?:Pocket;close:()=>void}&Shared){
  const key=useRef(pocket?.id??newId('goal')),prev=pocket?goalProgress(data,pocket,day).saved:0;
  const auto=row.account.id===data.salary?.accountId;
  const [name,setName]=useState(pocket?.name??''),[target,setTarget]=useState(pocket?euroInput(pocket.targetCents!):'');
  const [saved,setSaved]=useState(euroInput(prev)),[step,setStep]=useState(euroInput(auto?pocket?.paydayFundingCents??0:0));
  const [words,setWords]=useState((pocket?.merchantPatterns??[]).join(', '));
  const t=readCents(target),v=readCents(saved),m=auto?readCents(step):0;
  const free=v===null?null:row.view.unallocatedCents+prev-v;
  return <View style={s.card}><Text style={s.heading}>{pocket?'Ajuster l’objectif':'Nouvel objectif d’épargne'}</Text>
    <Field label="Nom de l’objectif" value={name} set={setName}/>
    <Field label="Somme à atteindre (€)" numeric value={target} set={setTarget}/>
    <Field label="Total à garder de côté aujourd’hui (€)" numeric value={saved} set={setSaved}/>
    <Text style={s.note}>Indique le total, pas le montant à ajouter. Le diminuer libère la différence, sans virement.</Text>
    {auto?<><Field label="À ajouter par paie confirmée (€)" numeric value={step} set={setStep}/>
      <Text style={s.note}>0 pour alimenter à la main. Les réservations s’accumulent jusqu’à la cible.</Text></>:<Text style={s.note}>Alimentation manuelle : ce compte ne reçoit pas la paie configurée.</Text>}
    <Field label="Mots à reconnaître (facultatif)" value={words} set={setWords}/>
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Disponible après : {formatEUR(free)}. Tu peux enregistrer quand même.</Text>}
    {t!==null&&v!==null&&v>t&&v!==prev&&<Text style={s.warn}>Le total réservé dépasse la cible.</Text>}
    <Button label="Enregistrer l’objectif" disabled={saving||!name.trim()||!t||v===null||m===null||(v>t&&v!==prev)} onPress={async()=>{
      if(t&&v!==null&&m!==null&&await save(r=>saveGoal(r,row.account.id,{id:key.current,name,target:t,saved:v,step:m,words:words.split(',')},day,!pocket),'Objectif enregistré. Aucun mouvement bancaire.'))close();
    }}/><Link label="Annuler" disabled={saving} run={close}/></View>;
}
function PocketRule({id,prefs,save,saving}:{id:string;prefs:BudgetPrefs;save:Save;saving:boolean}){
 const value=prefs.pocketRules?.[id];
 return <><Text style={s.muted}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(rule=><Radio key={rule??'none'} label={rule??'Aucune'} selected={rule===value} disabled={saving} run={()=>{const pocketRules={...prefs.pocketRules};if(rule)pocketRules[id]=rule;else delete pocketRules[id];void save(r=>saveBudgetPrefs(r,{pocketRules}),'Règle enregistrée.')}}/>)}</View></>;
}
function PocketList(props:Shared&{prefs:BudgetPrefs}){
  const [detail,setDetail]=useState<string|null>(null);
  const {row,data,day,saving}=props, [editor,setEditor]=useState<string|null>(null),[preview,setPreview]=useState<string|null>(null);
  return <View style={s.card}><Text style={s.heading}>Mes pochettes</Text>
    <Text style={s.note}>Solde utilisable par pochette.</Text>
    {!row.view.pockets.length&&!editor&&<Text>Exemples : Courses pour l’alimentation, Internet pour la box.</Text>}
    {row.view.pockets.map(p=>{const f=envelopeFigures(data,p,day),future=protectedFuture(data,p,day),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,legacyAvailable(data,p,day)):null;
      if(p.budgetFrequency==='goal'){
        if(editor===p.id)return <GoalForm key={p.id} pocket={p} {...props} close={()=>setEditor(null)}/>;
        const g=goalProgress(data,p,day);
        return <View key={p.id} style={s.entry}><Pressable accessibilityRole="button" accessibilityState={{expanded:detail===p.id}} onPress={()=>setDetail(x=>x===p.id?null:p.id)} style={s.txLine}><Text style={[s.heading,{flex:1}]}>{p.name}</Text><Text style={s.amount}>{formatEUR(g.saved)} / {formatEUR(g.target)}</Text><Text>›</Text></Pressable>{detail===p.id&&<><Text>Objectif d’épargne · {formatEUR(g.target)}</Text>
          <Text style={s.label}>Déjà de côté : {formatEUR(g.saved)} · Reste à constituer : {formatEUR(g.remaining)}</Text>
          <Text>{g.step?formatEUR(g.step)+' par paie confirmée.':'Alimentation manuelle.'} {g.periods===0?'Objectif atteint.':g.periods!==null?g.periods+' paie(s) restante(s).':'Pas de date estimée.'}</Text>
          {g.estimate&&<Text style={s.note}>Atteinte estimée le {frenchDate(g.estimate)}, si les prochaines paies suivent le calendrier prévu.</Text>}
          <PocketRule id={p.id} prefs={props.prefs} save={props.save} saving={saving}/><Link label={'Ajuster '+p.name} disabled={saving} run={()=>setEditor(p.id)}/>
          <Remove label={'Supprimer la pochette '+p.name} detail="Le montant réservé sera libéré. Les paiements resteront sur le compte." disabled={saving} remove={()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Objectif supprimé, paiements conservés.')}/></>}</View>;
      }
      return editor===p.id?<PocketForm key={p.id} pocket={p} {...props} close={()=>setEditor(null)}/>:
        <View key={p.id} style={s.entry}><Pressable accessibilityRole="button" accessibilityState={{expanded:detail===p.id}} onPress={()=>setDetail(x=>x===p.id?null:p.id)} style={s.txLine}><View style={{flex:1}}><Text style={s.heading}>{p.name}</Text><Text style={s.muted}>{p.budgetFrequency?rhythm[p.budgetFrequency]:''} · {formatEUR(f.funded)}</Text></View><Text style={[s.amount,f.left<0&&{color:'#f87171'}]}>{formatEUR(f.left)}</Text><Text>›</Text></Pressable>{detail===p.id&&<>
          <Text>{p.budgetFrequency?rhythm[p.budgetFrequency]+' · ':''}Budget : {formatEUR(f.funded)}</Text>
          <Text>Dépensé sur la période : {formatEUR(f.spent)}</Text><Text style={s.label}>{f.left<0?'Budget dépassé de '+formatEUR(-f.left):'Reste dans la pochette : '+formatEUR(f.left)}</Text>
          {p.budgetFrequency==='weekly'&&<><Text>Utilisable cette semaine : {formatEUR(Math.max(0,f.left))}</Text><Text>Semaines à venir : {formatEUR(future)} ({weeklyDates(data,p,day).length} échéances)</Text><Text>Total mis de côté : {formatEUR(Math.max(0,f.left)+future)}</Text></>}
          {annual&&<><Text>Mis de côté pour le {frenchDate(annual.due)} : {formatEUR(annual.saved)} · objectif {formatEUR(f.funded)}.</Text>{annual.shortfall>0&&<Text style={s.warn}>À ce rythme, il manquera {formatEUR(annual.shortfall)} à l’échéance.</Text>}</>}
          {(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly')&&(p.schedule?<>
            <Text>{ruleLabel(p.schedule.rule)} · prochain : {frenchDate(nextBoundary(p.schedule,day))}</Text>
            <Link label={preview===p.id?'Fermer l’aperçu':'Aperçu du renouvellement de '+p.name} run={()=>setPreview(preview===p.id?null:p.id)}/>
            {preview===p.id&&<Text style={s.note}>Simulation sans écriture : à la prochaine échéance, {formatEUR(f.left)} aujourd’hui → budget de {formatEUR(annual?annual.saved+legacyAvailable(data,p,day):f.funded)} {annual?'avec les sommes déjà mises de côté, hors prochaines paies.':'avant les dépenses du nouveau jour.'} Pas de cumul ni de mouvement bancaire.</Text>}
          </>:<Text style={s.warn}>Date à configurer : pas de renouvellement automatique.</Text>)}
          <PocketRule id={p.id} prefs={props.prefs} save={props.save} saving={saving}/><Link label={'Modifier '+p.name} disabled={saving} run={()=>setEditor(p.id)}/>
          <Remove label={'Supprimer la pochette '+p.name} detail="Libérer le budget ? Les dépenses restent." disabled={saving}
            remove={()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Pochette supprimée, dépenses conservées.')}/></>}</View>})}
    {editor==='goal'?<GoalForm {...props} close={()=>setEditor(null)}/>:null}
    {!editor&&<Button label="Ajouter un objectif d’épargne" disabled={saving} onPress={()=>setEditor('goal')}/>}
    {editor==='new'?<PocketForm {...props} close={()=>setEditor(null)}/>:!editor&&<Button label="Ajouter une pochette" disabled={saving} onPress={()=>setEditor('new')}/>}
  </View>;
}
function Expense(props:Shared){
  const {row,day,save,saving}=props;
  const [open,setOpen]=useState(false),[label,setLabel]=useState(''),[value,setValue]=useState(''),[category,setCategory]=useState('');
  const [choice,setChoice]=useState<Choice>('auto'),[adjust,setAdjust]=useState(false);
  const id=useRef(''),amount=readCents(value), result=resolveEnvelope(row.view.pockets,row.account.id,label,category,choice);
  const picked=row.view.pockets.find(p=>p.id===result.id);
  if(!open)return <Button label="Noter une dépense" disabled={saving} onPress={()=>{id.current=newId('expense');setLabel('');setValue('');setCategory('');setChoice('auto');setAdjust(false);setOpen(true)}}/>;
  return <View style={s.card}><Text style={s.heading}>Dépense sur {row.account.name}</Text>
    <Field label="Libellé ou commerçant" value={label} set={setLabel}/><Field label="Montant payé (€)" numeric value={value} set={setValue}/>
    <Field label="Catégorie (facultatif)" value={category} set={setCategory}/>
    {choice==='auto'&&result.matches.length===1?<Text style={s.label}>Pochette : {picked?.name} · mot reconnu : « {result.matches[0]?.term} »</Text>:
      result.ambiguous?<Text style={s.warn}>Plusieurs pochettes correspondent. Laquelle utiliser ?</Text>:
      <Text style={s.label}>{picked?'Pochette : '+picked.name:choice===null?'Sans pochette':'Aucune correspondance : dépense sans pochette.'}</Text>}
    {(adjust||result.ambiguous)?<PocketSelect row={row} choice={choice} set={setChoice} saving={saving} includeAuto/>:
      !!row.view.pockets.length&&<Link label="Changer de pochette" disabled={saving} run={()=>setAdjust(true)}/>}
    {picked&&amount!==null&&amount>Math.max(0,envelopeFigures(props.data,picked,day).left)&&<Text style={s.warn}>Cette dépense dépasse le montant utilisable. Tu peux la noter : le surplus réduit le disponible hors pochettes, pas les provisions à venir.</Text>}
    <Button label="Enregistrer la dépense" disabled={saving||!amount||!label.trim()||result.ambiguous} onPress={async()=>{
      if(amount&&await save(r=>recordMatched(r,row.account.id,label,category,amount,day,id.current,choice),'Dépense enregistrée.'))setOpen(false)
    }}/><Link label="Annuler" disabled={saving} run={()=>setOpen(false)}/></View>;
}
function ConfirmMovementAction({label,detail,saving,act}:{label:string;detail:string;saving:boolean;act:()=>Promise<boolean>}){
  const [confirm,setConfirm]=useState(false);
  return confirm?<View style={s.entry}><Text>{detail}</Text>
    <Button label="Confirmer" disabled={saving} onPress={async()=>{if(await act())setConfirm(false)}}/>
    <Link label="Annuler" disabled={saving} run={()=>setConfirm(false)}/></View>:
    <Link label={label} disabled={saving} run={()=>setConfirm(true)}/>;
}
function MetadataFilter({tx,data,save,saving}: {tx:Transaction}&Shared){
  const [open,setOpen]=useState(false),[field,setField]=useState('libelle'),[value,setValue]=useState(tx.label),[operator,setOperator]=useState<CustomMovementRule['operator']>('exact'),[direction,setDirection]=useState<CustomMovementRule['direction']>(tx.amountCents<0?'out':'in'),[preview,setPreview]=useState(false),[showFields,setShowFields]=useState(false),[fieldQuery,setFieldQuery]=useState(''),[previewLimit,setPreviewLimit]=useState(25);
  const fields=movementFields(data,tx);
  const rule:CustomMovementRule={id:'preview',accountId:tx.accountId,field,value,operator,direction};
  const candidates=customCandidates(data,rule);
  if(!isBankMovementCandidate(data,tx))return null;
  if(!open)return <Link label="Métadonnées et filtre personnalisé" disabled={saving} run={()=>setOpen(true)}/>;
  return <View style={s.entry}><Text style={s.label}>Métadonnées bancaires (locales)</Text>
    {!data.bankMetadata?.[tx.id]&&<Text style={s.note}>Ancien import ou service non mis à jour. Relis le compte avec métadonnées pour enrichir cette opération.</Text>}
    <Text style={s.note}>Secrets et identifiants exclus.</Text>
    <Text style={s.label}>Champ : {field} · {String(fields[field]??'')}</Text>
    <Link label={showFields?'Masquer les métadonnées':'Afficher et choisir les métadonnées ('+Object.keys(fields).length+')'} disabled={saving} run={()=>setShowFields(!showFields)}/>
    {showFields&&<><TextInput accessibilityLabel="Rechercher un champ de métadonnée" placeholder="Rechercher un champ ou une valeur" style={s.input} value={fieldQuery} onChangeText={setFieldQuery}/>
      {Object.entries(fields).filter(([k,v])=>(k+' '+String(v)).toLowerCase().includes(fieldQuery.toLowerCase())).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=><Radio key={k} label={k+' : '+String(v)} selected={field===k} disabled={saving} run={()=>{setField(k);setValue(String(v));setOperator('exact');setPreview(false);setShowFields(false)}}/>)}</>}

    <Text style={s.label}>Opérateur</Text>
    {(['exact','prefix','contains'] as const).map(x=><Radio key={x} label={x==='exact'?'Égal à':x==='prefix'?'Commence par (mot complet)':'Contient'} selected={operator===x} disabled={saving||typeof fields[field]!=='string'&&x!=='exact'} run={()=>{setOperator(x);setPreview(false)}}/>)}
    <Field label="Valeur du filtre" value={value} set={v=>{setValue(v);setPreview(false)}}/>
    {(['in','out','both'] as const).map(x=><Radio key={x} label={x==='in'?'Crédits':x==='out'?'Débits':'Débits et crédits'} selected={direction===x} disabled={saving} run={()=>{setDirection(x);setPreview(false)}}/>)}
    <Button label="Voir les correspondances" disabled={saving||!validCustomRule(rule)} onPress={()=>{setPreviewLimit(25);setPreview(true)}}/>
    {preview&&<><Text style={s.warn}>Ce filtre s’appliquera à ce compte uniquement. Vérifie que toutes les opérations de l’aperçu sont réellement internes. Une règle de type générique peut masquer un vrai paiement. La règle est réversible ; le solde de référence est inchangé.</Text>
     <Text style={s.label}>{candidates.length} correspondance(s)</Text>
     {candidates.slice(0,previewLimit).map(t=><Text key={t.id}>{frenchDate(t.date)} · {t.label} · {formatEUR(t.amountCents)}</Text>)}
     {candidates.length>previewLimit&&<Link label={'Voir '+Math.min(25,candidates.length-previewLimit)+' autres correspondances'} run={()=>setPreviewLimit(previewLimit+25)}/>}
     <Button label="Confirmer et ignorer ces correspondances" disabled={saving||!validCustomRule(rule)||candidates.length>previewLimit} onPress={async()=>{if(await save(r=>r.addCustomMovementRule({...rule,id:newId('custom-filter')},candidates.map(t=>t.id)),'Filtre enregistré. Solde bancaire inchangé.')){setOpen(false);setPreview(false)}}}/></>}
    <Link label="Fermer les métadonnées" disabled={saving} run={()=>{setOpen(false);setPreview(false)}}/>
  </View>;
}
function MarkMovementButton(props:{tx:Transaction}&Shared){
  const {tx,data,save,saving}=props;
  if(!isBankMovementCandidate(data,tx))return null;
  return <><ConfirmMovementAction label="Ignorer : déplacement interne" saving={saving}
    detail="Confirme que c’est seulement un mouvement entre tes propres comptes ou pochettes, pas une dépense, un prélèvement ou un virement externe. L’opération sera retirée du budget, pas du solde bancaire."
    act={()=>save(r=>r.markCustomMovement(tx.id,true),'Déplacement ignoré. Solde bancaire inchangé.')}/>
    <MetadataFilter {...props}/></>;
}
function IgnoredMovements({row,data,save,saving,forcedOpen=false,query=''}:Shared&{forcedOpen?:boolean;query?:string}){
  const [open,setOpen]=useState(false),[limit,setLimit]=useState(25);
  const items=operationList(data.bankInternalMovements??[],row.account.id,'ignored',query);
  const rules=(data.bankMovementRules??[]).filter(r=>r.accountId===row.account.id);
  const custom=(data.customMovementRules??[]).filter(r=>r.accountId===row.account.id);
  if(!items.length&&!rules.length&&!custom.length)return forcedOpen?<Text>Aucun déplacement ignoré ne correspond.</Text>:null;
  return <View style={s.entry}>
    {!forcedOpen&&<Link label={(open?'Masquer':'Voir')+' les déplacements ignorés ('+items.length+')'} disabled={saving} run={()=>setOpen(!open)}/>}
    {(open||forcedOpen)&&<><Text style={s.note}>Ces mouvements ne comptent ni comme dépense ni comme revenu et ne sont pas affectés aux pochettes d’Alfred. Les références sont conservées uniquement pour le contrôle du relevé et du solde.</Text>
      {!!rules.length&&<Text style={s.label}>Règles actives</Text>}
      {rules.map(r=><View key={r.id} style={s.entry}><Text>{r.kind==='to-eur-prefix'?(r.label==='To EUR'?'To EUR… (ancien filtre)':r.label+' (préfixe)'):r.label} · {r.direction==='out'?'Débits':'Crédits'}</Text>
        <ConfirmMovementAction label="Désactiver cette règle" detail="Les futurs mouvements seront de nouveau visibles ; les exclusions automatiques dues à cette règle seront restaurées. Les choix manuels resteront conservés." saving={saving}
          act={()=>save(x=>x.removePocketMovementRule(r.id),'Règle désactivée. Les choix manuels sont conservés.')}/></View>)}
      {custom.map(r=><View key={r.id} style={s.entry}><Text>{r.field} · {r.operator} · {r.value} · {r.direction==='both'?'Débits et crédits':r.direction==='in'?'Crédits':'Débits'}</Text>
       <ConfirmMovementAction label="Désactiver ce filtre personnalisé" detail="Les exclusions automatiques dues à ce filtre seront restaurées. Les choix manuels resteront conservés." saving={saving}
        act={()=>save(x=>x.removeCustomMovementRule(r.id),'Filtre désactivé.')}/></View>)}
      {items.slice(0,limit).map(t=><View key={t.id} style={s.entry}><Text style={s.label}>{t.label} · {formatEUR(t.amountCents)}</Text><Text>{frenchDate(t.date)} · déplacement ignoré</Text>
        <ConfirmMovementAction label="Restaurer cette opération" detail="Elle redeviendra une opération visible et pourra être classée dans le budget. Le solde bancaire ne changera pas." saving={saving}
          act={()=>save(r=>r.markCustomMovement(t.id,false),'Opération restaurée. Solde bancaire inchangé.')}/>
        <MetadataFilter tx={t} row={row} data={data} save={save} saving={saving} day={t.date}/>
        {canClassifyPocketMovement(data,t)&&specificMovementLabel(t.label)&&!rules.some(r=>r.kind==='exact'&&r.label===t.label&&r.direction===bankMovementDirection(t.amountCents))&&
          <ConfirmMovementAction label="Ignorer les futurs mouvements de ce libellé exact" detail="Règle réservée à ce compte Revolut, au même libellé exact et au même sens. Ne la crée que si ce texte désigne exclusivement des mouvements de pochette, jamais un vrai paiement. Tu pourras restaurer une exception ou désactiver la règle." saving={saving}
            act={()=>save(r=>r.addPocketMovementRule(t.id),'Règle enregistrée pour les futurs imports.')}/>}
      </View>)}{items.length>limit&&<Button label={'Afficher '+Math.min(25,items.length-limit)+' autres déplacements'} disabled={saving} onPress={()=>setLimit(limit+25)}/>}</>}
  </View>;
}
function CopyButton({tx,row,day,save,saving}:{tx:Transaction}&Shared){
  const [open,setOpen]=useState(false),[date,setDate]=useState(day);
  return open?<View style={s.entry}><Text style={s.note}>Même libellé et montant, uniquement une simulation locale. Aucun mouvement bancaire.</Text>
    <Field label="Date de la copie (AAAA-MM-JJ)" value={date} set={setDate}/>
    <Button label="Créer la copie fictive" disabled={saving||!isCivilDate(date)||date<row.account.openingDate||date>day} onPress={async()=>{
      if(await save(r=>r.addTestCopy(tx.id,date,day),'Copie de test créée. Le budget réel est inchangé.'))setOpen(false);
    }}/><Link label="Annuler" disabled={saving} run={()=>setOpen(false)}/></View>:
    <Link label="Copie de test" disabled={saving} run={()=>{setDate(day);setOpen(true)}}/>;
}
function TestCopyRow({copy,row,data,day,save,saving}:{copy:TestCopy}&Shared){
  const [edit,setEdit]=useState(false),[choice,setChoice]=useState<Choice>('auto');
  const match=row.view.pockets.find(p=>p.id===copy.pocketId);
  return <View style={s.entry}>
    <Text style={s.label}>FICTIVE · {copy.label||'Sans libellé'} · {formatEUR(copy.amountCents)}</Text>
    <Text>{frenchDate(copy.date)} · {match?(copy.automatic?'Automatique : ':'Pochette : ')+match.name:
      testCopyAmbiguous(data,copy)?'Plusieurs pochettes possibles : à choisir':copy.amountCents>=0?'Pas de débit de pochette':'Sans pochette'}</Text>
    {copy.amountCents<0&&(edit?<><PocketSelect row={row} saving={saving} choice={choice} set={setChoice} includeAuto/>
      <Button label="Appliquer au test" disabled={saving} onPress={async()=>{
        if(await save(r=>r.reassignTestCopy(copy.id,choice,day),'Copie reclassée. Le budget réel est inchangé.'))setEdit(false);
      }}/><Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      <Link label="Corriger la pochette du test" disabled={saving} run={()=>{setChoice(copy.automatic?'auto':copy.pocketId);setEdit(true)}}/>)}
    <Remove label="Supprimer la copie de test" detail="Seule cette copie fictive sera supprimée." disabled={saving}
      remove={()=>save(r=>r.removeTestCopy(copy.id),'Copie de test supprimée. Le budget réel est inchangé.')}/>
  </View>;
}
function TestCopies({copies,...props}:{copies:TestCopy[]}&Shared){
  const {row,data,day}=props;
  const list=copies.filter(c=>c.accountId===row.account.id).slice().reverse();
  if(!list.length)return null;
  let v:ReturnType<typeof testCopyScenario>|null=null;
  try{v=testCopyScenario(data,copies,row.account.id,day)}catch{}
  return <View style={[s.card,{backgroundColor:'#403222'}]}><Text style={s.heading}>Simulation · copies de test ({list.length})</Text>
    <Text style={s.note}>Montants fictifs. L’historique bancaire, les paies et le budget réels ne changent pas.</Text>
    {v?<><Text>Variation fictive : {formatEUR(v.movement)}</Text>
      <Text style={s.amount}>Solde simulé : {formatEUR(v.simulated)}</Text>
      <Text>Réservé simulé : {formatEUR(v.reserved)}</Text>
      <Text>Disponible hors pochettes simulé : {formatEUR(v.available)}</Text>
      {v.pockets.filter(p=>p.real!==p.simulated).map(p=><Text key={p.id}>{p.name} : {formatEUR(p.real)} → {formatEUR(p.simulated)} (simulé)</Text>)}
      {v.pockets.every(p=>p.real===p.simulated)&&<Text>Aucune pochette réelle n’est modifiée dans cette simulation.</Text>}</>:
      <Text style={s.warn}>Simulation indisponible. Tu peux toujours retirer les copies.</Text>}
    {list.map(copy=><TestCopyRow key={copy.id} copy={copy} {...props}/>)}
  </View>;
}
function HistoryRow({tx,row,day,save,saving,...rest}:{tx:Transaction}&Shared){
  const [edit,setEdit]=useState(false),[which,setWhich]=useState<Choice>(null);
  const assignment=tx.pocketAssignments[0];
  return <View style={s.entry}>{(tx.date<row.account.openingDate||rest.data.bankHistoryOnlyIds?.includes(tx.id))&&<Text style={s.note}>Historique non rapproché du solde courant : aucun débit de la pochette actuelle.</Text>}<Text>{assignment?(row.view.pockets.find(p=>p.id===assignment.pocketId)?.name??'Pochette archivée'):'Sans pochette'}</Text>
    {edit?<><PocketSelect row={row} saving={saving} choice={which} set={setWhich}/>
      <Button label="Appliquer le classement" disabled={saving} onPress={async()=>{
        if(which!=='auto'&&await save(r=>reassign(r,row.account.id,tx.id,which,day),'Classement corrigé, aucun nouveau débit.'))setEdit(false)
      }}/><Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      !rest.data.bankHistoryOnlyIds?.includes(tx.id)&&tx.date>=row.account.openingDate&&tx.pocketAssignments.length<=1&&<Link label="Corriger la pochette" disabled={saving} run={()=>{setWhich(assignment?.pocketId??null);setEdit(true)}}/>}
    <ManualEdit tx={tx} row={row} data={rest.data} day={day} save={save} saving={saving}/>
    {tx.source==='manual'&&<Remove label={'Supprimer la dépense '+tx.label} detail="Son débit sera retiré du solde Alfred. Si elle appartient à la période en cours, son montant sera rendu à la pochette. Aucun remboursement bancaire."
      disabled={saving} remove={()=>save(r=>r.removeCreated('expense',row.account.id,tx.id),'Dépense supprimée.')}/>}
    {tx.status==='booked'&&<CopyButton tx={tx} row={row} day={day} save={save} saving={saving} {...rest}/>}
    <MarkMovementButton tx={tx} row={row} day={day} save={save} saving={saving} {...rest}/>
    </View>;
}
function SalaryCredit({tx,data,day,save,saving,prefs}:{tx:Transaction;prefs:BudgetPrefs}&Shared){
 const [open,setOpen]=useState(false),[anchor,setAnchor]=useState('');
 if(!eligibleSalaryCredit(data,tx.accountId,tx.id,day))return null;
 const linked=prefs.paydaySchedule?.accountId===tx.accountId&&prefs.paydaySchedule.linkedCreditId===tx.id;
 const v=Number(anchor),valid=/^\d{1,2}$/.test(anchor)&&v>=1&&v<=31;
 return <View style={s.entry}>{linked&&<Text style={s.label}>✓ Paie associée à cette opération</Text>}
 {open?<><Text>Confirme que ce crédit correspond bien à ton salaire. L’argent est déjà compté, aucune nouvelle entrée ni répartition de pochettes.</Text>
 <Field label="Jour habituel de paie (1–31)" numeric value={anchor} set={setAnchor}/>
 <Button label="Confirmer l’association à ma paie" disabled={saving||!valid} onPress={async()=>{if(await save(r=>associateSalaryCredit(r,tx.id,tx.accountId,day,v),'Paie associée ; solde et pochettes inchangés.'))setOpen(false)}}/>
 <Link label="Annuler" run={()=>setOpen(false)}/></>:<Link label={linked?'Modifier le jour habituel':'Associer à ma paie'} run={()=>{setAnchor(String(prefs.paydaySchedule?.accountId===tx.accountId?prefs.paydaySchedule.dayOfMonth:Number(tx.date.slice(8))));setOpen(true)}}/>}
 </View>;
}
function History(props:Shared&{copies:TestCopy[];rows:Row[];prefs:BudgetPrefs;initialTx:string|null}){
  const {row,data,save,saving,copies,rows}=props;
  const [mode,setMode]=useState<OperationMode>('all'),[query,setQuery]=useState(()=>props.initialTx?data.transactions.find(t=>t.id===props.initialTx)?.label??'':''),[expanded,setExpanded]=useState<string|null>(props.initialTx),[limit,setLimit]=useState(()=>props.initialTx?Math.max(25,operationList(data.transactions,null,'all','').findIndex(t=>t.id===props.initialTx)+1):25);
  const [scope,setScope]=useState<string|null>(null),[period,setPeriod]=useState<'all'|30|60|90|'month'>('all'),[scopesOpen,setScopesOpen]=useState(false),[month,setMonth]=useState(monthKeyOf(props.day)),[group,setGroup]=useState(''),[filters,setFilters]=useState(false);
  const included=rows.filter(x=>!scope||x.account.id===scope);
  const allowed=new Set(included.map(x=>x.account.id));
  const owned=data.transactions.filter(t=>allowed.has(t.accountId));
  const old=included.flatMap(x=>charges(data,x.account.id));
  const names=Object.fromEntries(included.flatMap(x=>x.view.pockets.map(p=>[p.id,p.name])));
  const txs=operationList(owned,scope,mode,query,names,typeof period==='number'?historyStart(props.day,period):undefined).filter(t=>(period!=='month'||t.date.startsWith(month+'-'))&&(!group||(group.startsWith('p:')?t.pocketAssignments.some(x=>x.pocketId===group.slice(2)):t.categoryId===group.slice(2))));
  const total=owned.filter(t=>t.amountCents<0||t.status==='booked').length;
  const ignored=(data.bankInternalMovements??[]).filter(t=>allowed.has(t.accountId)).length;
  const copyCount=copies.filter(c=>allowed.has(c.accountId)).length;
  const choose=(x:OperationMode)=>{setMode(x);setExpanded(null);setLimit(25);setQuery('')};
  const modes:[OperationMode,string][]=[['all','Tout'],['debits','Débits'],['credits','Crédits'],['ignored','Ignorés ('+ignored+')'],['copies','Tests ('+copyCount+')'],... (old.length?[['legacy','Anciennes prévisions'] as [OperationMode,string]]:[])];
  return <View style={s.card}><Text style={s.heading}>Historique · {total} opérations</Text>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:scopesOpen}} onPress={()=>setScopesOpen(!scopesOpen)} style={s.accountPicker}><Text style={{flex:1,fontWeight:'600'}}>{scope?rows.find(x=>x.account.id===scope)?.account.name:'Tous les comptes'}</Text><Text>{scopesOpen?'▴':'▾'}</Text></Pressable>
    {scopesOpen&&<View style={s.chips}>{[null,...rows.map(x=>x.account.id)].map(id=><Radio key={id??'all'} label={id?rows.find(x=>x.account.id===id)!.account.name:'Tous les comptes'} selected={scope===id} disabled={saving} run={()=>{setScope(id);setGroup('');setScopesOpen(false);setExpanded(null);setLimit(25)}}/>)}</View>}
    <View style={s.chips}>{modes.map(([id,label])=><Radio key={id} label={label} selected={mode===id} disabled={saving} run={()=>choose(id)}/>)}</View>
    {mode!=='copies'&&mode!=='legacy'&&mode!=='ignored'&&<><Link label={filters?'Masquer les filtres':'Filtres'+(period!=='all'||group?' · actifs':'')} run={()=>setFilters(!filters)}/>{filters&&<><View style={s.chips}>{(['all',30,60,90,'month'] as const).map(p=><Radio key={p} label={p==='all'?'Tout':p==='month'?'Mois':p+' j'} selected={period===p} disabled={saving} run={()=>{setPeriod(p);setLimit(25);setExpanded(null)}}/>)}</View>{period==='month'&&<View style={s.row}><Link label="‹" run={()=>setMonth(m=>addMonths(m,-1))}/><Text>{month}</Text><Link label="›" disabled={month>=monthKeyOf(props.day)} run={()=>setMonth(m=>addMonths(m,1))}/></View>}<View style={s.chips}><Radio label="Tout" selected={!group} disabled={saving} run={()=>setGroup('')}/>{Object.entries(names).map(([id,name])=><Radio key={id} label={name} selected={group==='p:'+id} disabled={saving} run={()=>{setGroup('p:'+id);setLimit(25)}}/>)}{[...new Set(owned.map(t=>t.categoryId).filter(Boolean))].map(c=><Radio key={c} label={'Cat. '+c} selected={group==='c:'+c} disabled={saving} run={()=>{setGroup('c:'+c);setLimit(25)}}/>)}</View><Link label="Réinitialiser" run={()=>{setGroup('');setPeriod('all');setLimit(25)}}/></>}</>}
    {mode!=='copies'&&mode!=='legacy'&&<TextInput accessibilityLabel="Rechercher une opération" placeholder="Rechercher par libellé, date ou pochette" style={s.input} value={query} onChangeText={v=>{setQuery(v);setLimit(25);setExpanded(null)}}/>}
    {mode==='ignored'?<>{included.map(x=><View key={x.account.id}><Text style={s.label}>{x.account.name}</Text><IgnoredMovements {...props} row={x} forcedOpen query={query}/></View>)}</>:mode==='copies'?(copyCount?<>{included.filter(x=>copies.some(c=>c.accountId===x.account.id)).map(x=><TestCopies key={x.account.id} {...props} row={x}/>)}</>:<Text>Aucune copie de test. Ouvre une transaction puis « Copie de test ».</Text>):mode==='legacy'?<>
    {old.map(({f,paid,choices})=><View key={f.id} style={s.entry}><Text>{f.label} · {formatEUR(-f.amountCents)} · {paid?'Payée':'À payer'}</Text>
      {paid?<Link label="Dissocier sans supprimer le paiement" disabled={saving} run={()=>{void save(r=>matchCharge(r,f.accountId!,f.id,paid.id,true),'Lien retiré, paiement conservé.')}}/>:
      choices.map((t,i)=><Link key={t.id} disabled={saving} label={'Associer au paiement '+(i+1)+' : '+t.label+' · '+t.date} run={()=>{void save(r=>matchCharge(r,f.accountId!,f.id,t.id),'Associé, aucun nouveau débit.')}}/>)}
      {!paid&&<Remove label={'Supprimer la prévision '+f.label} detail="Retirer cette prévision ? Aucun paiement ne sera effacé." disabled={saving}
        remove={()=>save(r=>r.removeCreated('plan',f.accountId!,f.id),'Prévision supprimée.')}/>}</View>)}
    </>:<>
      <Text style={s.note}>{txs.length} opération(s)</Text><View style={s.row}><Text>Entrées {formatEUR(txs.reduce((n,t)=>n+Math.max(0,t.amountCents),0))}</Text><Text>Sorties {formatEUR(txs.reduce((n,t)=>n+Math.min(0,t.amountCents),0))}</Text></View>
      {!txs.length&&<Text>Aucune opération ne correspond.</Text>}
      {txs.slice(0,limit).map(t=>{const account=rows.find(x=>x.account.id===t.accountId)!;return <View key={t.id} style={s.listItem}>
       <Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===t.id}} onPress={()=>setExpanded(expanded===t.id?null:t.id)} disabled={saving} style={s.txLine}>
        <View style={{flex:1,minWidth:0,gap:3}}><Text numberOfLines={2} style={s.label}>{t.label||'Sans libellé'}</Text>
          <Text style={s.muted}>{frenchDate(t.date)} · {account.account.name}{(t.date<account.account.openingDate||data.bankHistoryOnlyIds?.includes(t.id))?' · historique':''}{t.pocketAssignments[0]?' · '+(names[t.pocketAssignments[0].pocketId]??'Pochette archivée'):''}</Text></View>
        <Text style={[s.amount,t.amountCents<0?{color:'#ebebf4'}:{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text><Text style={s.muted}>{expanded===t.id?'▴':'▾'}</Text>
       </Pressable>
       {expanded===t.id&&(t.amountCents<0?<HistoryRow {...props} row={account} tx={t}/> :<View style={s.entry}><SalaryCredit tx={t} {...props} row={account}/><ManualEdit tx={t} {...props} row={account}/>{t.source==='manual'&&t.amountCents>0&&!t.forecastOccurrenceId&&<Remove label="Supprimer le revenu" detail="Retirer cette saisie manuelle ?" disabled={saving} remove={()=>save(r=>eraseManualCredit(r,t.id),'Revenu supprimé.')}/>}<CopyButton tx={t} {...props} row={account}/><MarkMovementButton tx={t} {...props} row={account}/></View>)}
      </View>})}
      {txs.length>limit&&<Button label={'Afficher '+Math.min(25,txs.length-limit)+' autres opérations'} disabled={saving} onPress={()=>setLimit(limit+25)}/>}
    </>}
  </View>;
}
function PayPeriod({row,data,day,save,saving}:Shared) {
  const accountId=row.account.id, current=monthKeyOf(day), next=addMonths(current,1);
  const monthly=row.view.pockets.filter(p=>p.budgetFrequency==='monthly');
  const latest=(data.renewals??[]).filter(e=>e.accountId===accountId).sort((a,b)=>b.month.localeCompare(a.month))[0];
  const [mode,setMode]=useState<'closed'|'preview'|'undo'>('closed');
  const [month,choose]=useState(()=>inferFundsMonth(day));
  const monthLabel=(m:string)=>['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][Number(m.slice(5))-1]+' '+m.slice(0,4);
  const [until,changeUntil]=useState(()=>nextPay(day));
  const dated=row.view.pockets.filter(p=>p.schedule&&(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly'));
  const goals=row.view.pockets.filter(p=>p.budgetFrequency==='goal'&&(p.paydayFundingCents??0)>0);
  if(!monthly.length&&!dated.length&&!goals.length&&!latest)return null;
  const lines=monthly.map(p=>({p,...envelopeFigures(data,p,day)}));
  const upgrade=latest&&!latest.until&&latest.month===month;
  const blocked=!upgrade&&!!latest&&(latest.month>=month||latest.day>=day);
  let after=data,err='';
  if(mode==='preview'&&!blocked)try{const e=planMonthly(data,accountId,day,month,until);if(e)after={...data,renewals:[...(data.renewals??[]).filter(x=>x.month!==e.month||x.accountId!==accountId),e]};}catch(e){err=(e as Error).message;}
  const newAvailable=reservationView(after,accountId,day).unallocatedCents;
  return <View style={s.card}><Text style={s.heading}>De paie à paie · {row.account.name}</Text>
    {latest&&<Text>Période confirmée : {monthLabel(latest.month)}.</Text>}
    {mode==='closed'?<>
      {!!(monthly.length+dated.length+goals.length)&&<Button label="Ma paie est arrivée" disabled={saving||(!!latest?.until&&latest.day===day)} onPress={()=>{choose(inferFundsMonth(day));changeUntil(nextPay(day));setMode('preview')}}/>}
      {latest&&!latest.until&&!!dated.length&&<Link label="Provisionner la paie déjà confirmée" run={()=>{choose(latest.month);changeUntil(nextPay(day));setMode('preview')}}/>}
      {latest&&<Link label="Annuler la dernière confirmation" run={()=>setMode('undo')} disabled={saving}/>}
    </>:mode==='preview'?<>
      <Text style={s.label}>Quel mois cette paie finance-t-elle ?</Text>
      <View style={s.chips}>{[current,next].map(m=><Radio key={m} label={monthLabel(m)} selected={month===m} disabled={saving} run={()=>choose(m)}/>)}</View>
      <Field label="Prochaine paie prévue (AAAA-MM-JJ)" value={until} set={changeUntil}/>
      <Text>Réinitialise les budgets et provisionne semaines/annuels. Ne pas répéter si déjà réparti.</Text>
      {!!err&&<Text style={s.warn}>{err}</Text>}
      {!err&&!blocked&&dated.map(p=>{const dates=weeklyDates(after,p,day),f=envelopeFigures(after,p,day),n=protectedFuture(after,p,day);
        return <Text key={p.id}>{p.name} : {p.budgetFrequency==='weekly'?formatEUR(Math.max(0,f.left))+' utilisables cette semaine + '+dates.length+' semaines à venir ('+formatEUR(n)+') = '+formatEUR(Math.max(0,f.left)+n)+' réservés. '+dates.map(frenchDate).join(', '):formatEUR(n-protectedFuture(data,p,day))+' mis de côté à cette paie ; '+formatEUR(n)+' prévus pour le '+frenchDate(nextBoundary(p.schedule!,day))+'.'}</Text>})}
      {!upgrade&&!err&&!blocked&&goals.map(p=>{const before=goalProgress(data,p,day),end=goalProgress(after,p,day);return <Text key={p.id}>{p.name} : {formatEUR(end.saved-before.saved)} ajoutés, total {formatEUR(end.saved)} / {formatEUR(end.target)}.</Text>})}
      {upgrade&&<Text>La paie est déjà confirmée : tes pochettes mensuelles restent intactes.</Text>}
      {!upgrade&&lines.map(x=><Text key={x.p.id}>{x.p.name} : {formatEUR(x.left)} → {formatEUR(x.funded)}</Text>)}
      <Text style={s.label}>Disponible hors pochettes après confirmation : {formatEUR(newAvailable)}</Text>
      {newAvailable<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible sera négatif. Tu peux confirmer quand même.</Text>}
      {blocked&&<Text>Cette période ou une plus récente a déjà été confirmée.</Text>}
      <Button label="Confirmer le renouvellement" disabled={saving||blocked||!!err||!(lines.length+dated.length+goals.length)} onPress={async()=>{
        if(await save(r=>r.confirmSalaryPeriod(accountId,day,month,until),'Paie confirmée, provisions mises à jour. Solde bancaire inchangé.'))setMode('closed');
      }}/><Link label="Annuler" disabled={saving} run={()=>setMode('closed')}/>
    </>:latest?<>
      <Text>Annuler le renouvellement de {monthLabel(latest.month)} ? Les dépenses restent dans ton historique.</Text>
      <Button label="Oui, annuler le renouvellement" disabled={saving} onPress={async()=>{
        if(await save(r=>r.cancelMonthly(accountId,latest.month),'Renouvellement annulé, dépenses conservées.'))setMode('closed');
      }}/><Link label="Conserver la période" disabled={saving} run={()=>setMode('closed')}/>
    </>:null}</View>;
}

function ExpenseEstimator({data,rows,day,initialAccount,saving,goal,schedule}:{data:AlfredData;rows:Row[];day:string;initialAccount:string;saving:boolean;goal:number;schedule?:PaydaySchedule}){
  const [accountId,chooseAccount]=useState(initialAccount),[pocketId,choosePocket]=useState<string|null>(null),[amount,setAmount]=useState(''),[choose,setChoose]=useState(false);
  const target=rows.find(x=>x.account.id===accountId)??rows.find(x=>x.account.id===initialAccount)??rows[0];
  const selected=target?.view.pockets.find(p=>p.id===pocketId);
  const value=readCents(amount);
  let result:ReturnType<typeof estimatePurchase>|null=null,error='';
  if(target&&value!==null&&value>0)try{result=estimatePurchase(data,target.account.id,selected?.id??null,value,day,schedule)}catch(e){error=e instanceof Error?e.message:'Estimation indisponible.'}
  if(!target)return null;
  return <View style={s.card}><Text accessibilityRole="header" style={s.heading}>Estimer une dépense</Text>
    <Text style={s.note}>Simulation seulement.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:choose}} disabled={saving} onPress={()=>setChoose(!choose)} style={s.accountPicker}><View style={{flex:1,minWidth:0}}><Text style={s.muted}>Compte utilisé</Text><Text style={s.label}>{target.account.name}</Text></View><Text>{choose?'▴':'▾'}</Text></Pressable>
    {choose&&<View style={s.chips}>{rows.map(x=><Radio key={x.account.id} label={x.account.name} selected={x.account.id===target.account.id} disabled={saving} run={()=>{chooseAccount(x.account.id);choosePocket(null);setChoose(false)}}/>)}</View>}
    <Field label="Montant envisagé (€)" numeric value={amount} set={setAmount}/>
    <Text style={s.label}>Financement</Text>
    <View style={s.chips}><Radio label="Hors pochettes" selected={!selected} disabled={saving} run={()=>choosePocket(null)}/>
      {target.view.pockets.map(p=><Radio key={p.id} label={p.name} selected={selected?.id===p.id} disabled={saving} run={()=>choosePocket(p.id)}/>)}</View>
    {!!amount&&value===null&&<Text style={s.warn}>Indique un montant en euros valide.</Text>}
    {!!error&&<Text style={s.warn}>{error}</Text>}
    {result&&<View style={s.entry}><Text style={s.label}>Avant → Après la dépense simulée</Text>
      {([[data.bankBalanceReferences?.[target.account.id]?'Solde disponible bancaire':'Sur le compte','real'],['Réservé en pochettes','reserved'],['Disponible hors pochettes','available']] as const).map(([label,key])=><View key={key} style={s.row}><Text>{label}</Text><Text style={[s.amount,key==='available'&&result!.after[key]<0?{color:'#ffe1a0'}:{}]}>{formatEUR(result!.before[key])} → {formatEUR(result!.after[key])}</Text></View>)}
      {result.pocket&&<><Text style={s.label}>{result.pocket.name} : {formatEUR(result.pocket.before)} → {formatEUR(result.pocket.after)} utilisables</Text>
        {result.pocket.protected>0&&<Text style={s.note}>{formatEUR(result.pocket.protected)} de provisions futures restent protégées.</Text>}
        {result.pocket.overflow>0&&<Text style={s.warn}>Dépassement du montant utilisable : {formatEUR(result.pocket.overflow)} ; ce surplus réduit le disponible hors pochettes.</Text>}</>}
      {result.after.real<0&&<Text style={s.warn}>Le solde simulé devient négatif.</Text>}
      {result.after.available<0&&<Text style={s.warn}>Le disponible hors pochettes simulé devient négatif. Aucun budget réel n’est modifié.</Text>}
      {result.daily?<><Text style={s.label}>Marge quotidienne hors pochettes</Text><Text>{result.daily.days} jour(s) · {result.daily.payday?'jusqu’à la paie prévue le '+frenchDate(result.daily.payday):'mois civil estimé'}.</Text>
        <Text style={s.amount}>{formatEUR(result.daily.before)}/j → {formatEUR(result.daily.after)}/j</Text>{result.daily.days>1&&<Text>Demain : {formatEUR(Math.floor(result.after.available/(result.daily.days-1)))}/j</Text>}{result.beforeWeather&&result.afterWeather&&<Text>{result.beforeWeather.icon} {result.beforeWeather.label} → {result.afterWeather.icon} {result.afterWeather.label}{result.tomorrowWeather?' · dem. '+result.tomorrowWeather.icon+' '+result.tomorrowWeather.label:''}</Text>}<Text style={s.note}>Hors recettes futures.</Text></>:<Text style={s.note}>Configure le jour de paie.</Text>}
      <Link label="Effacer l’estimation" run={()=>setAmount('')}/>
    </View>}
  </View>;
}
const donutColors=(light:boolean):Record<BudgetSliceLabel,string>=>({
 Besoins:'#00d4ff',Envies:'#ffff78','Épargne':'#00ff88',Dette:light?'#7b8496':'#9292a2','À classer':'#818cf8',Reste:light?'#e7e9ef':'#343447'
});
function BudgetDonut({data,day,prefs,onPockets}:{data:AlfredData;day:string;prefs:BudgetPrefs;onPockets:()=>void}){
 const [selected,setSelected]=useState<BudgetSliceLabel|null>(null);
 const v=budgetDistribution(data,day,prefs.pocketRules),colors=donutColors(!!prefs.lightTheme);
 const selection=v.slices.find(x=>x.label===selected)??v.slices.find(x=>x.label==='Reste')!;
 let cumulative=0;const circ=2*Math.PI*70;
 const segments=v.slices.filter(x=>x.label!=='Reste'&&x.amount>0&&v.total>0).map(x=>{
  const length=x.amount/v.total*circ,offset=-cumulative;cumulative+=length;return {x,length,offset};
 });
 return <View style={s.card}><Text style={s.cardTitle}>Répartition du budget</Text>
 {prefs.hideAmounts?<Text style={s.note}>Montants masqués.</Text>:<>
  {v.total>0?<View style={{alignItems:'center',gap:12}}>
   <View style={{width:200,height:200,alignItems:'center',justifyContent:'center'}}>
    <Svg width={200} height={200} viewBox="0 0 200 200">
     <Circle cx={100} cy={100} r={70} stroke={colors.Reste} strokeWidth={28} fill="none" strokeOpacity={selected&&selected!=='Reste'?.35:1}/>
     {segments.map(({x,length,offset})=><Circle key={x.label} cx={100} cy={100} r={70} stroke={colors[x.label]} strokeWidth={26} fill="none" strokeOpacity={selected&&selected!==x.label?.22:1} strokeDasharray={[length,circ]} strokeDashoffset={offset} transform="rotate(-90 100 100)"/>)}
    </Svg>
    <View pointerEvents="none" style={{position:'absolute',top:77,alignItems:'center',width:116}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={[s.amount,selection.amount<0&&{color:'#f87171'}]}>{formatEUR(selection.amount)}</Text><Text style={s.muted}>{selection.percent===null?'Déficit':selection.percent+' %'}</Text><Text style={s.muted}>{selection.label}</Text></View>
   </View>
  </View>:<View style={{alignItems:'center',gap:4}}><Text style={[s.amount,v.remaining<0&&{color:'#f87171'}]}>{formatEUR(v.remaining)}</Text><Text style={s.muted}>{v.remaining<0?'Reste négatif':'Données indisponibles'}</Text></View>}
  <View style={{gap:4}}>{v.slices.map(x=><Pressable key={x.label} accessibilityRole="button" accessibilityState={{selected:selected===x.label}} onPress={()=>setSelected(old=>old===x.label?null:x.label)} style={[s.txLine,{minHeight:36,paddingVertical:4},selected===x.label&&s.active]}><View style={{width:10,height:10,borderRadius:5,backgroundColor:colors[x.label]}}/><Text style={{flex:1}}>{x.label}</Text><Text style={[s.amount,x.amount<0&&{color:'#f87171'}]}>{formatEUR(x.amount)}</Text></Pressable>)}</View>
  {v.remaining<0&&<Text style={s.warn}>Réserves supérieures au solde. Le déficit n’est pas un segment.</Text>}
  {!!v.uncategorized&&<Text style={s.muted}>Attribue une règle aux pochettes à classer.</Text>}
  <Text style={s.muted}>Réserves restantes + disponible hors pochettes.</Text>
 </>}
 <Link label={v.uncategorized?'Classer les pochettes →':'Voir les pochettes →'} run={onPockets}/></View>;
}
function DailyBudgetCard({row,data,day,prefs,save,saving,onPay}:Shared&{prefs:BudgetPrefs;onPay:()=>void}){
 const [edit,setEdit]=useState(false),[goal,setGoal]=useState(String(prefs.dailyGoalEuros)),[detail,setDetail]=useState(false);
 const v=dailyBudget(data,row.account.id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule);
 const value=Number(goal),valid=/^\d+$/.test(goal.trim())&&Number.isSafeInteger(value)&&Number.isSafeInteger(value*100);
 return <View style={s.meteo}><Text style={s.cardTitle}>Météo budgétaire</Text><Text style={s.muted}>{row.account.name} · disponible hors pochettes</Text>
   {v.margin!==null?<><View style={s.row}>{v.weather?<Text style={[s.weatherBadge,{color:v.weather.color}]}>{v.weather.icon} {v.weather.label}</Text>:<Text style={s.muted}>Marge quotidienne</Text>}<Text style={[s.amount,v.margin<0&&{color:"#f87171"}]}>{formatEUR(v.margin)} / j</Text></View>
    <Text style={s.muted}>{v.days} jour(s) restant(s) · {v.payday?(v.estimated?'paie estimée':'paie prévue')+' le '+frenchDate(v.payday):'mois civil (jour de paie à définir)'}.</Text>
    {v.goalMet!==null&&<Text style={v.goalMet?s.note:s.warn}>{v.goalMet?'🎯 Objectif de '+prefs.dailyGoalEuros+' €/j tenable jusqu’à la paie.':'🎯 À '+prefs.dailyGoalEuros+' €/j, autonomie estimée : '+v.runway+' jour(s).'}</Text>}
    {v.weather?.ratio!==null&&v.weather&&<Text style={s.muted}>{Math.round(v.weather.ratio*100)} % du rythme initial {v.initialSource==='linked'?'(paie reçue)':'(estimé)'}</Text>}{v.initialPace===null&&<Text style={s.muted}>{v.initial!==null&&v.initial<=0?'Budget initial nul ou négatif.':'Budget initial à définir.'}</Text>}{v.cycleKind==='calendar'&&<Link label="Configurer le jour de paie" run={onPay}/>}
   </>:<><Text style={s.note}>Jour de paie à définir.</Text><Link label="Configurer ma paie" run={onPay}/></>}
   {v.margin!==null&&<><Link label={detail?'Fermer les paliers':'Paliers météo'} run={()=>setDetail(!detail)}/>{detail&&<View style={s.entry}>{[[-1,'< 0 %'],[.1,'0–20 %'],[.3,'20–50 %'],[.6,'50–80 %'],[1,'80–110 %'],[1.2,'≥ 110 %']].map(([ratio,label])=>{const w=weatherForRatio(Number(ratio),Number(ratio)<0?-1:1);return <View key={String(label)} style={s.row}><Text style={{color:w.color}}>{w.icon} {w.label}{v.weather?.label===w.label?' ✓':''}</Text><Text>{label}</Text></View>})}{v.initialPace!==null&&v.days!==null&&<><Text style={s.note}>Rythme de départ : {formatEUR(Math.floor(v.initialPace))}/j · budget {formatEUR(v.initial!)}</Text><Text style={s.note}>Dépense aujourd’hui à rythme constant : {formatEUR(Math.max(0,Math.floor(v.available-v.initialPace*(v.days-1))))}.</Text></>}</View>}</>}
   {edit?<><Field label="Objectif quotidien (€ entiers, 0 = désactivé)" numeric value={goal} set={setGoal}/>
    <Button label="Enregistrer l’objectif" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{dailyGoalEuros:value}),'Objectif journalier enregistré.'))setEdit(false)}}/><Link label="Annuler" run={()=>setEdit(false)}/></>:<Link label={prefs.dailyGoalEuros?'Modifier l’objectif ('+prefs.dailyGoalEuros+' €/j)':'Définir un objectif de dépense / jour'} run={()=>{setGoal(String(prefs.dailyGoalEuros));setEdit(true)}}/>}
 </View>;
}
function SalaryPanel({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
  const salary=data.salary,[edit,setEdit]=useState(false),[id,setId]=useState(''),[amount,setAmount]=useState(''),[payDay,setPayDay]=useState('');
  const receiver=rows.find(x=>x.account.id===salary?.accountId),v=readCents(amount),nDay=Number(payDay),dayValid=/^\d{1,2}$/.test(payDay)&&nDay>=1&&nDay<=31;
  return <View style={s.card}><Text style={s.heading}>Ma paie</Text>
    <Text>{receiver&&salary?receiver.account.name+' · '+formatEUR(salary.monthlyCents)+' nets en moyenne par mois.'+(prefs.paydaySchedule?.accountId===salary.accountId?' · le '+prefs.paydaySchedule.dayOfMonth:' · jour de paie à définir.'):'Choisis une fois le compte qui reçoit ta paie.'}</Text>
    {edit?<><Text style={s.label}>Compte de paie</Text>{rows.map(x=><Radio key={x.account.id} label={x.account.name} selected={id===x.account.id} disabled={saving} run={()=>{setId(x.account.id);setPayDay(prefs.paydaySchedule?.accountId===x.account.id?String(prefs.paydaySchedule.dayOfMonth):'')}}/>)}
      <Field label="Salaire net mensuel moyen (€)" value={amount} numeric set={setAmount}/><Field label="Jour habituel de paie (1–31)" value={payDay} numeric set={setPayDay}/><Text style={s.note}>31 = dernier jour du mois. Associe la paie réelle dans Opérations.</Text>
      <Text style={s.note}>Estimation uniquement.</Text>
      <Button label="Enregistrer ma paie" disabled={saving||v===null||!id||!dayValid} onPress={async()=>{if(v!==null&&await save(async r=>{await r.setSalary({accountId:id,monthlyCents:v});await saveBudgetPrefs(r,{paydaySchedule:{accountId:id,dayOfMonth:nDay,...(prefs.paydaySchedule?.accountId===id&&prefs.paydaySchedule.linkedCreditId?{linkedCreditId:prefs.paydaySchedule.linkedCreditId}:{})}})},'Réglages de paie enregistrés.'))setEdit(false)}}/>
      <Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      <Link label={salary?'Modifier les réglages de paie':'Configurer ma paie'} disabled={saving} run={()=>{setId(salary?.accountId??(rows.length===1?rows[0]!.account.id:''));setAmount(salary?euroInput(salary.monthlyCents):'');setPayDay(prefs.paydaySchedule&&prefs.paydaySchedule.accountId===salary?.accountId?String(prefs.paydaySchedule.dayOfMonth):'');setEdit(true)}}/>}
    {receiver&&salary&&!edit&&<>
      <PayPeriod key={receiver.account.id} row={receiver} data={data} day={day} save={save} saving={saving}/>
    </>}
  </View>;
}

function Transfers({row,data,day,save,saving,rows}:Shared&{rows:Row[]}) {
  const source=row.account, options=rows.filter(x=>x.account.id!==source.id&&!x.account.id.startsWith('eb:')&&!data.bankBalanceReferences?.[x.account.id]);
  const [form,setForm]=useState(false),[dest,setDest]=useState(''),[amount,setAmount]=useState(''),[label,setLabel]=useState('');
  const key=useRef(''),v=readCents(amount),other=options.find(x=>x.account.id===dest);
  const t={id:key.current,fromAccountId:source.id,toAccountId:dest,amountCents:v??0,date:day,label:label.trim()||'Virement entre mes comptes'};
  let preview:ReturnType<typeof previewTransfer>|null=null,problem='';
  if(form&&other&&v)try{preview=previewTransfer(data,t,day)}catch(e){problem=e instanceof Error?e.message:'Montant invalide.'}
  const history=data.transfers.filter(x=>x.fromAccountId===source.id||x.toAccountId===source.id).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  const names=new Map(data.accounts.map(a=>[a.id,a.name]));
  return <View style={s.card}><Text style={s.heading}>Virements entre mes comptes</Text>
    {form?<><Text style={s.label}>Depuis : {source.name}</Text><Text>Vers quel compte ?</Text>
      {options.map(x=><Radio key={x.account.id} label={x.account.name} selected={dest===x.account.id} disabled={saving} run={()=>setDest(x.account.id)}/>)}
      <Field label="Montant du virement (€)" numeric value={amount} set={setAmount}/>
      <Field label="Libellé du virement (facultatif)" value={label} set={setLabel}/>
      <Text style={s.note}>Date : {frenchDate(day)}. À noter seulement si le mouvement a déjà eu lieu et n’est pas inclus dans les soldes de départ. Alfred n’envoie pas d’argent.</Text>
      {preview&&other&&<><Text style={s.label}>Après enregistrement</Text>
        <Text>{source.name} : {formatEUR(preview.sourceBalance)} sur le compte, dont {formatEUR(preview.sourceFree)} hors pochettes.</Text>
        <Text>{other.account.name} : {formatEUR(preview.destBalance)} sur le compte, dont {formatEUR(preview.destFree)} hors pochettes.</Text>
        {preview.sourceFree<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes deviendra négatif : {formatEUR(preview.sourceFree)}. Tu peux enregistrer quand même.</Text>}</>}
      {!!problem&&<Text accessibilityRole="alert" style={s.warn}>{problem}</Text>}
      <Button label="Enregistrer un virement déjà effectué" disabled={saving||!preview} onPress={async()=>{if(preview&&await save(r=>bookTransfer(r,t,day),'Virement noté sur les deux comptes. Aucun ordre bancaire envoyé.'))setForm(false);}}/>
      <Link label="Annuler" disabled={saving} run={()=>setForm(false)}/></>:options.length?
      <Link label="Noter un virement depuis ce compte" disabled={saving} run={()=>{key.current=newId('transfer');setDest('');setLabel('');setAmount('');setForm(true);}}/>:
      <Text style={s.note}>Ajoute un deuxième compte en euros pour noter un virement.</Text>}
    {history.map(x=><View key={x.id} style={s.entry}><Text style={s.label}>{x.label} · {formatEUR(x.fromAccountId===source.id?-x.amountCents:x.amountCents)}</Text>
      <Text>{names.get(x.fromAccountId)} → {names.get(x.toAccountId)} · {frenchDate(x.date)}</Text>
      {!x.forecastOccurrenceId&&<Remove label={'Effacer le virement : '+x.label} detail="Effacer cette écriture des deux comptes et rétablir les deux soldes ? Cela n’annule pas le virement à la banque." disabled={saving}
        remove={()=>save(r=>eraseTransfer(r,x.id,source.id,day),'Écriture effacée des deux comptes.')}/>}</View>)}
    </View>;
}

function SavingsBook({row,data,day,save,saving}:Shared){
 const a=row.account,[amount,setAmount]=useState('0'), [edit,setEdit]=useState(false),[rate,setRate]=useState(''),[from,setFrom]=useState('');
 const monthly=readCents(amount),bps=readCents(rate);
 let projection:ReturnType<typeof bookOutlook>|null=null;
 try{if(monthly!==null&&a.savingsRules.length)projection=bookOutlook(data,a,day,monthly)}catch{}
 const dateOK=isCivilDate(from)&&['01','16'].includes(from.slice(-2))&&from>=quinzaineStart(a.openingDate);
 return <View style={s.card}><Text style={s.heading}>Mon livret · intérêts estimés</Text>
   <Text style={s.note}>Calcul par quinzaine au taux que tu renseignes. Une estimation ne crédite jamais le compte.</Text>
   {a.savingsRules.map(r=><View key={r.id} style={s.entry}><Text>{euroInput(r.rateBps)} % à partir du {frenchDate(r.effectiveFrom)}</Text>
     <Remove label={'Effacer le taux du '+frenchDate(r.effectiveFrom)} detail="Supprimer cette date de taux ? Les estimations seront recalculées, pas le solde réel." disabled={saving} remove={()=>save(repo=>saveBookRate(repo,a.id,r.effectiveFrom,null),'Taux effacé.')}/></View>)}
   {edit?<><Field label="Taux annuel (%)" value={rate} set={setRate} numeric/>
     <Field label="Date d’effet du taux (AAAA-MM-JJ)" value={from} set={setFrom}/>
     <Text style={s.note}>Le 1er ou le 16. Une date déjà enregistrée est corrigée ; les autres restent inchangées.</Text>
     <Button label="Enregistrer le taux" disabled={saving||bps===null||bps>10000||!dateOK} onPress={async()=>{if(bps!==null&&await save(r=>saveBookRate(r,a.id,from,bps),'Taux enregistré.'))setEdit(false)}}/>
     <Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:<Link label="Ajouter ou corriger un taux" disabled={saving} run={()=>{setRate('');setFrom(quinzaineStart(day));setEdit(true)}}/>}
   {a.savingsRules.length===0?<Text>Renseigne un taux pour obtenir une estimation.</Text>:<>
     <Text style={s.heading}>Simuler l’année prochaine</Text>
     <Field label="Versement mensuel simulé (€)" numeric value={amount} set={setAmount}/>
     {projection?<><Text>Intérêts estimés au 31/12/{projection.year} : {formatEUR(projection.annualInterest)}.</Text>
       <Text style={s.note}>À partir des opérations notées, sans autre mouvement cette année. En cas de début de suivi en cours d’année, le solde de départ produit des intérêts à partir de la quinzaine suivante. Les quinzaines sans taux valent zéro.</Text>
       <Text style={s.label}>Scénario au 31/12/{projection.next}</Text>
       <Text>Capital de départ : {formatEUR(projection.real)}. Versements simulés : {formatEUR(projection.paid)}.</Text>
       <Text>Intérêts bruts simulés : {formatEUR(projection.interest)}</Text><Text style={s.amount}>Solde simulé : {formatEUR(projection.projected)}</Text>
       <Text style={s.note}>Hypothèses : ton solde actuel est déjà sur le livret au 1er janvier ; versements le 1er de chaque mois, rémunérés dès le 16. Les taux saisis s’appliquent jusqu’au suivant. Hors fiscalité et plafonds, sans ajouter les intérêts estimés de cette année. Aucun versement enregistré.</Text></>:<Text style={s.warn}>Indique un montant valide pour cette simulation.</Text>}</>}
 </View>;
}
function ManualCredit({row,day,save,saving}:Shared){
 const [open,setOpen]=useState(false),[name,setName]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState(day),id=useRef(''),v=readCents(amount);
 return open?<View style={s.card}><Text style={s.heading}>Revenu reçu</Text><Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" numeric value={amount} set={setAmount}/><Field label="Date (AAAA-MM-JJ)" value={date} set={setDate}/>
 <Button label="Enregistrer" disabled={saving||!v||!name.trim()||!isCivilDate(date)||date<row.account.openingDate||date>day} onPress={async()=>{if(v&&await save(r=>recordManualCredit(r,row.account.id,name,v,date,day,id.current),'Revenu enregistré.'))setOpen(false)}}/><Link label="Annuler" run={()=>setOpen(false)}/></View>:
 <Button label="Noter un revenu" disabled={saving} onPress={()=>{id.current=newId('credit');setName('');setAmount('');setDate(day);setOpen(true)}}/>;
}
function ManualEdit({tx,day,save,saving}:Shared&{tx:Transaction}){
 const [open,setOpen]=useState(false),[name,setName]=useState(tx.label),[category,setCategory]=useState(tx.categoryId??''),[amount,setAmount]=useState(euroInput(Math.abs(tx.amountCents))),[date,setDate]=useState(tx.date);
 if(tx.source!=='manual'||tx.accountId.startsWith('eb:'))return null;
 const locked=!!(tx.forecastOccurrenceId||tx.pocketAssignments.length||tx.payConfirmed),v=signedInputCents(amount,tx.amountCents);
 return open?<View style={s.entry}><Field label="Libellé" value={name} set={setName}/><Field label="Catégorie" value={category} set={setCategory}/>
 {!locked&&<><Field label="Montant (€)" numeric value={amount} set={setAmount}/><Field label="Date (AAAA-MM-JJ)" value={date} set={setDate}/></>}
 {locked&&<Text style={s.note}>Dissocie la pochette/prévision pour modifier date ou montant.</Text>}
 <Button label="Enregistrer" disabled={saving||v===null||!v||!name.trim()||!isCivilDate(date)||date>day} onPress={async()=>{if(v!==null&&await save(r=>editManualOperation(r,tx.id,name,category,v,date,day),'Opération modifiée.'))setOpen(false)}}/>
 <Link label="Annuler" run={()=>setOpen(false)}/></View>:<Link label="Modifier l’opération" run={()=>{setName(tx.label);setCategory(tx.categoryId??'');setAmount(euroInput(Math.abs(tx.amountCents)));setDate(tx.date);setOpen(true)}}/>;
}
const signedInputCents=(x:string,sign:number)=>{const a=readCents(x);return a===null?null:a*Math.sign(sign)};
function FlowEditor({data,rows,day,save,saving,existing,close}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;existing?:RecurringForecast;close:()=>void}){
 const id=useRef(existing?.id??newId('flow')),[account,setAccount]=useState(existing?.accountId??(data.salary?.accountId??rows[0]?.account.id??'')),[kind,setKind]=useState<'income'|'expense'>(existing?.kind==='expense'?'expense':'income'),[name,setName]=useState(existing?.label??''),[value,setValue]=useState(existing?euroInput(Math.abs(existing.amountCents)):''),[start,setStart]=useState(existing?.startDate??day),[repeat,setRepeat]=useState(!!existing&&existing.startDate!==existing.endDate),[end,setEnd]=useState(existing?.endDate===existing?.startDate?'':existing?.endDate??''),[months,setMonths]=useState<number[]>(existing?.activeMonths??[]);
 const v=readCents(value),ok=!!account&&!!v&&!!name.trim()&&isCivilDate(start)&&(!repeat||!end||isCivilDate(end)&&end>=start);
 const f:RecurringForecast={id:id.current,accountId:account,kind,label:name.trim(),amountCents:(v??0)*(kind==='expense'?-1:1),startDate:start,endDate:repeat?end||undefined:start,intervalMonths:1,activeMonths:repeat&&months.length?months:undefined};
 return <View style={s.card}><Text style={s.heading}>{existing?'Modifier':'Nouvelle prévision'}</Text>
 <View style={s.chips}>{(['income','expense'] as const).map(x=><Radio key={x} label={x==='income'?'Revenu':'Dépense'} selected={kind===x} disabled={saving} run={()=>setKind(x)}/>)}</View>
 {kind==='expense'&&<Text style={s.warn}>À prévoir seulement si hors pochettes.</Text>}
 <Text style={s.label}>Compte</Text><View style={s.chips}>{rows.map(r=><Radio key={r.account.id} label={r.account.name} selected={account===r.account.id} disabled={saving} run={()=>setAccount(r.account.id)}/>)}</View>
 <Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" numeric value={value} set={setValue}/><Field label="Date (AAAA-MM-JJ)" value={start} set={setStart}/>
 <View style={s.chips}><Radio label="Ponctuel" selected={!repeat} disabled={saving} run={()=>setRepeat(false)}/><Radio label="Mensuel / mois choisis" selected={repeat} disabled={saving} run={()=>setRepeat(true)}/></View>
 {repeat&&<><Field label="Fin (facultative)" value={end} set={setEnd}/><Text style={s.muted}>Mois actifs · aucun choix = tous</Text><View style={s.chips}>{['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'].map((m,i)=><Radio key={m} label={m} selected={months.includes(i+1)} disabled={saving} run={()=>setMonths(x=>x.includes(i+1)?x.filter(n=>n!==i+1):[...x,i+1])}/>)}</View></>}
 <Button label="Enregistrer" disabled={saving||!ok} onPress={async()=>{if(ok&&await save(r=>saveCashflow(r,f,!!existing),'Prévision enregistrée.'))close()}}/><Link label="Annuler" run={close}/></View>;
}
function FlowOccurrence({o,data,day,save,saving,prefs}:{o:ForecastOccurrence;data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(''),linked=linkedFlow(data,o),choices=matchingCashflowCredits(data,o,day,prefs.paydaySchedule?.linkedCreditId);
 return <View style={s.entry}><View style={s.row}><Text>{frenchDate(o.date)} · {linked?'Rapprochée':o.date<day?'En retard':'Prévue'}</Text><Text style={s.amount}>{formatEUR(o.amountCents)}</Text></View>
 {linked?<><Text style={s.muted}>{linked.label} · {frenchDate(linked.date)}</Text><ConfirmMovementAction label="Dissocier" detail="Conserver l’opération réelle, rétablir la prévision ?" saving={saving} act={()=>save(r=>linkCashflow(r,o.id,linked.id,day,prefs.paydaySchedule?.linkedCreditId,true),'Rapprochement retiré.')}/></>:
 choices.length?<>{open?<><Text style={s.muted}>Même montant et compte, sans pochette. Choisis l’opération réelle.</Text>{choices.map(t=><Radio key={t.id} label={t.label+' · '+frenchDate(t.date)} selected={selected===t.id} disabled={saving} run={()=>setSelected(t.id)}/>)}<Button label="Confirmer le rapprochement" disabled={saving||!selected} onPress={async()=>{if(await save(r=>linkCashflow(r,o.id,selected,day,prefs.paydaySchedule?.linkedCreditId),'Rapprochée, aucun mouvement ajouté.'))setOpen(false)}}/><Link label="Annuler" run={()=>setOpen(false)}/></>:<Link label="Rapprocher" run={()=>setOpen(true)}/>}</>:null}
 </View>;
}
function PlannedFlows({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [edit,setEdit]=useState<RecurringForecast|'new'|null>(null),[expanded,setExpanded]=useState(''),[all,setAll]=useState(false);
 const plans=extras(data),horizon=monthEnd(addMonths(monthKeyOf(day),prefs.forecastHorizonMonths));
 return <><View style={s.card}><Text style={s.heading}>Revenus et dépenses prévus</Text><Text style={s.muted}>Hors pochettes · sans mouvement réel</Text><Button label="Ajouter" disabled={saving||!rows.length} onPress={()=>setEdit('new')}/></View>
 {edit&&<FlowEditor data={data} rows={rows} day={day} save={save} saving={saving} existing={edit==='new'?undefined:edit} close={()=>setEdit(null)}/>}
 {!plans.length&&<Text style={s.note}>Aucune prévision.</Text>}
 {plans.map(f=>{const occurrences=generateOccurrences(f,f.startDate,horizon>f.startDate?horizon:f.startDate);
 const linked=data.transactions.concat(data.bankInternalMovements??[]).some(t=>t.forecastOccurrenceId?.startsWith(f.id+'@'));
 const near=occurrences.filter(o=>o.date>=addDays(day,-90));
 const displayed=all?occurrences:(near.length?near.slice(0,8):occurrences.slice(-3));
 return <View key={f.id} style={s.card}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setExpanded(x=>x===f.id?'':f.id);setAll(false)}} style={s.txLine}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{f.label}</Text><Text style={s.muted}>{rows.find(r=>r.account.id===f.accountId)?.account.name} · {f.startDate===f.endDate?frenchDate(f.startDate):'Récurrent'}</Text></View><Text style={s.amount}>{formatEUR(f.amountCents)}</Text><Text>›</Text></Pressable>
 {expanded===f.id&&<>{displayed.map(o=><FlowOccurrence key={o.id} o={o} data={data} day={day} save={save} saving={saving} prefs={prefs}/>)}{occurrences.length>displayed.length&&<Link label={all?'Voir moins':'Toutes les échéances'} run={()=>setAll(!all)}/>}
 {!linked&&<><Link label="Modifier" run={()=>setEdit(f)}/><Remove label="Supprimer" detail="Supprimer la prévision seulement ?" disabled={saving} remove={()=>save(r=>eraseCashflow(r,f.id),'Prévision supprimée.')}/></>}
 {f.startDate!==f.endDate&&f.startDate<=day&&(!f.endDate||f.endDate>day)&&<ConfirmMovementAction label="Arrêter la récurrence" detail="Conserver l’historique rapproché, arrêter les échéances futures ?" saving={saving} act={()=>save(r=>stopCashflow(r,f.id,day),"Récurrence arrêtée.")}/>}
 {linked&&<Text style={s.note}>Historique rapproché conservé.</Text>}</>}
 </View>})}</>;
}
function Outlook({data,day,save,saving,prefs,onPlans}:{data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs;onPlans:()=>void}){
 const [open,setOpen]=useState(''),[custom,setCustom]=useState(false),[horizon,setHorizon]=useState(String(prefs.forecastHorizonMonths)),[help,setHelp]=useState(false);
 const n=Number(horizon),valid=/^\d+$/.test(horizon)&&n>=1&&n<=24;
 let projected:ReturnType<typeof portfolioOutlook>=[],err='';try{projected=portfolioOutlook(data,day,prefs.forecastHorizonMonths)}catch{err='Prévision indisponible.'}
 return <View style={s.card}><Text style={s.cardTitle}>Prévisionnel · disponible estimé</Text>
 <View style={s.chips}>{[3,6,12,24].map(x=><Radio key={x} label={x+' m'} selected={x===prefs.forecastHorizonMonths} disabled={saving} run={()=>{void save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:x}),'Horizon enregistré.')}}/>)}</View>
 {custom?<><Field label="Nombre de mois (1–24)" numeric value={horizon} set={setHorizon}/><Button label="Appliquer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:n}),'Horizon enregistré.'))setCustom(false)}}/></>:<Link label="Durée personnalisée" run={()=>{setHorizon(String(prefs.forecastHorizonMonths));setCustom(true)}}/>}
 {projected.map(m=><View key={m.month} style={s.listItem}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===m.month}} onPress={()=>setOpen(x=>x===m.month?'':m.month)} style={s.txLine}><Text style={{flex:1}}>{m.month.slice(5)}/{m.month.slice(0,4)}</Text><Text style={[s.amount,m.available<0&&{color:'#f87171'}]}>{formatEUR(m.available)}</Text><Text>›</Text></Pressable>{open===m.month&&m.rows.map(r=><View key={r.id} style={s.row}><Text>{r.name}</Text><Text style={s.amount}>{formatEUR(r.available)}{r.extra?' · prév. '+formatEUR(r.extra):''}</Text></View>)}</View>)}
 {!!err&&<Text style={s.warn}>{err}</Text>}
 <Link label="Gérer les revenus et dépenses prévus" run={onPlans}/><Link label={help?'Masquer l’aide':'Hypothèses'} run={()=>setHelp(!help)}/>{help&&<Text style={s.note}>Solde disponible actuel + paies estimées − provisions prévues + opérations hors pochettes non rapprochées. Autres comptes stables hors prévisions saisies. Aucun intérêt futur ajouté, aucun mouvement réel ; échéances dépassées à rapprocher dans Tâches.</Text>}</View>;
}
function MonthlyAnalysis({data,rows,day,prefs}:{data:AlfredData;rows:Row[];day:string;prefs:BudgetPrefs}){
 const [month,setMonth]=useState(monthKeyOf(day)),[account,setAccount]=useState<string|null>(null),[by,setBy]=useState<'pockets'|'categories'|'rules'>('pockets');
 const a=monthlyAnalysis(data,month,account,day,prefs.pocketRules);
 return <View style={s.card}><Text style={s.cardTitle}>Synthèse mensuelle</Text><View style={s.row}><Link label="‹" run={()=>setMonth(m=>addMonths(m,-1))}/><Text style={s.heading}>{month.slice(5)}/{month.slice(0,4)}</Text><Link label="›" disabled={month>=monthKeyOf(day)} run={()=>setMonth(m=>addMonths(m,1))}/></View>
 <View style={s.chips}><Radio label="Tous" selected={!account} disabled={false} run={()=>setAccount(null)}/>{rows.map(r=><Radio key={r.account.id} label={r.account.name} selected={account===r.account.id} disabled={false} run={()=>setAccount(r.account.id)}/>)}</View>
 <View style={s.row}><Text>Entrées</Text><Text style={[s.amount,{color:'#34d399'}]}>{formatEUR(a.income)}</Text></View><View style={s.row}><Text>Sorties</Text><Text style={s.amount}>{formatEUR(a.expense)}</Text></View><View style={s.row}><Text>Flux net</Text><Text style={s.amount}>{formatEUR(a.net)}</Text></View>
 <Text style={s.muted}>{a.count} opérations connues{a.history?' · '+a.history+' historiques':''} · hors déplacements ignorés/virements internes notés</Text>
 <View style={s.chips}><Radio label="Pochettes" selected={by==='pockets'} disabled={false} run={()=>setBy('pockets')}/><Radio label="Catégories" selected={by==='categories'} disabled={false} run={()=>setBy('categories')}/><Radio label="Règles" selected={by==='rules'} disabled={false} run={()=>setBy('rules')}/></View>
 {a[by].map(x=><View key={x.label} style={s.entry}><View style={s.row}><Text>{x.label}</Text><Text style={s.amount}>{formatEUR(x.cents)}</Text></View><View style={{height:6,borderRadius:5,backgroundColor:'#292843',overflow:'hidden'}}><View style={{width:((a.expense?Math.min(100,x.cents/a.expense*100):0)+'%') as `${number}%`,height:6,backgroundColor:'#818cf8'}}/></View></View>)}
 </View>;
}
function SettingsPanel({prefs,save,saving}:{prefs:BudgetPrefs;save:Save;saving:boolean}){
 const flip=(patch:Partial<BudgetPrefs>)=>{void save(r=>saveBudgetPrefs(r,patch),'Réglage enregistré.')};
 return <View style={s.card}><Text style={s.cardTitle}>Apparence</Text><Radio label="Thème clair" selected={!!prefs.lightTheme} disabled={saving} run={()=>flip({lightTheme:!prefs.lightTheme})}/><Radio label="Masquer les montants affichés" selected={!!prefs.hideAmounts} disabled={saving} run={()=>flip({hideAmounts:!prefs.hideAmounts})}/>
 {prefs.hideAmounts&&<Text style={s.note}>Les champs de saisie restent lisibles.</Text>}
 <Radio label="Masquer les libellés de navigation" selected={!!prefs.hideNavLabels} disabled={saving} run={()=>flip({hideNavLabels:!prefs.hideNavLabels})}/><Text style={s.label}>Transactions récentes</Text><View style={s.chips}>{[1,2,3,4,5].map(x=><Radio key={x} label={String(x)} selected={(prefs.transLimit??5)===x} disabled={saving} run={()=>flip({transLimit:x})}/>)}</View><Text style={s.muted}>Alfred 0.6.1 · données locales</Text></View>;
}

function AccountDisplay({row,save,saving,prefs}:Shared&{prefs:BudgetPrefs}){
 const [edit,setEdit]=useState(false),[name,setName]=useState(row.account.name);
 const hidden=(prefs.hiddenAccountIds??[]).includes(row.account.id);
 return <><Radio label="Afficher sur Budget" selected={!hidden} disabled={saving} run={()=>{const hiddenAccountIds=hidden?(prefs.hiddenAccountIds??[]).filter(id=>id!==row.account.id):[...(prefs.hiddenAccountIds??[]),row.account.id];void save(r=>saveBudgetPrefs(r,{hiddenAccountIds}),'Affichage enregistré.')}}/>
 {edit?<><Field label="Nom du compte" value={name} set={setName}/><Button label="Enregistrer" disabled={saving||!name.trim()||name.length>130} onPress={async()=>{if(await save(r=>r.updateAccount({...row.account,name:name.trim()}),'Compte renommé.'))setEdit(false)}}/><Link label="Annuler" run={()=>setEdit(false)}/></>:<Link label="Renommer" run={()=>{setName(row.account.name);setEdit(true)}}/>}</>;
}
function Screen() {
  const insets=useSafeAreaInsets(),[navHeight,setNavHeight]=useState(64),[keyboardOpen,setKeyboardOpen]=useState(false);
  useEffect(()=>{const shown=Keyboard.addListener("keyboardDidShow",()=>setKeyboardOpen(true)),hidden=Keyboard.addListener("keyboardDidHide",()=>setKeyboardOpen(false));return ()=>{shown.remove();hidden.remove();};},[]);
  const repo = useRef<LiveRepository | null>(null), busy = useRef(false);
  const [data,setData] = useState<AlfredData | null>(null), [saving,setSaving] = useState(false);
  const [pullRefreshing,setPullRefreshing]=useState(false),[pullProgress,setPullProgress]=useState(0);
  const scrollY=useRef(0),pullStart=useRef<{x:number;y:number}|null>(null);
  const [copies,setCopies]=useState<TestCopy[]>([]);
  const [prefs,setPrefs]=useState<BudgetPrefs>(()=>budgetPrefs(null));
  useEffect(()=>{if(Platform.OS==='android')NavigationBar.setStyle(prefs.lightTheme?'dark':'light');},[prefs.lightTheme]);
  const [selected,setSelected] = useState(''), [adding,setAdding] = useState(false);
  const [section,setSection]=useState<NavSection>('home'),[chooseAccount,setChooseAccount]=useState(false),[manualActions,setManualActions]=useState(false);
  const scroll=useRef<ScrollView>(null);const [initialTx,setInitialTx]=useState<string|null>(null);
  const navigate=(next:NavSection)=>{setInitialTx(null);setSection(next);setChooseAccount(false);scroll.current?.scrollTo({y:0,animated:false});};
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(keyboardOpen||section==='home')return false;navigate(['accounts','pockets','operations','plans','analysis','tasks','settings'].includes(section)?'menu':'home');return true});return ()=>sub.remove();},[section,keyboardOpen]);
  const [book,setBook]=useState(false),[rate,setRate]=useState('');
  const [name,setName] = useState(''), [opening,setOpening] = useState('');
  const [error,setError] = useState(''), [notice,setNotice] = useState('');
  const [day,setDay]=useState(today);
  const refresh=async(pull=false)=>{
    if(!repo.current||busy.current){setPullProgress(0);return;}
    busy.current=true;setSaving(true);
    const started=Date.now();if(pull){pullStart.current=null;setPullRefreshing(true);setPullProgress(0);setNotice('');}
    try{const snapshot=await refreshLocalBudget(repo.current,today());setData(snapshot.data);setCopies(snapshot.copies);setPrefs(snapshot.prefs);setDay(snapshot.day);setError('');}
    catch(e){setError(e instanceof Error?e.message:'Impossible d’actualiser les pochettes.');}
    finally{if(pull){const remaining=550-(Date.now()-started);if(remaining>0)await new Promise(r=>setTimeout(r,remaining));setPullRefreshing(false);setPullProgress(0);}busy.current=false;setSaving(false);}
  };
  useEffect(()=>{
    let mounted=true;
    (async()=>{const instance=await openLiveRepository();if(mounted){repo.current=instance;await refresh();}})()
      .catch(()=>{if(mounted)setError('Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.');});
    const sub=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
    // A session left open across midnight is updated, even without background/foreground.
    let last=today();const timer=setInterval(()=>{const now=today();if(last!==now&&!busy.current){last=now;void refresh();}},15000);
    return ()=>{mounted=false;sub.remove();clearInterval(timer);repo.current=null;};
  },[]);
  const portfolio = data ? euroPortfolio(data, day) : null, rows = portfolio?.rows ?? [];
  const active = rows.find(row => row.account.id === selected) ?? rows[0], initial = readCents(opening,true);
  const save: Save = async (fn, message) => {
    if (!repo.current || busy.current) return false;
    busy.current = true; setSaving(true); setError(''); setNotice('');
    try { if(today()!==day){const current=today();await repo.current.refreshCalendar(current);setData(await repo.current.loadAll());setCopies(await repo.current.listTestCopies());setPrefs(budgetPrefs(await repo.current.getPreferencesJson()));setDay(current);setNotice("Nouvelle journée : vérifie puis confirme à nouveau.");return false;} await fn(repo.current); setData(await repo.current.loadAll());setCopies(await repo.current.listTestCopies());setPrefs(budgetPrefs(await repo.current.getPreferencesJson())); setNotice(message); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'Échec de l’enregistrement.'); return false; }
    finally { busy.current = false; setSaving(false); }
  };
  const pick=(id:string)=>{setSelected(id);setAdding(false);setChooseAccount(false);setError('');setNotice('');scroll.current?.scrollTo({y:0,animated:false});};
  const openNew=()=>{setAdding(true);navigate('accounts')};
  const shared=active&&data?{row:active,data,day,save,saving}:null;
  const dailyRow=rows.find(x=>x.account.id===data?.salary?.accountId)??active;
  const suggested=data?suggestedSalaryCredit(data,day,prefs.paydaySchedule):null;
  const taskRows=data?localTasks(data,day,prefs.paydaySchedule):[];
  const currentTitle=tabs.find(x=>x.id===section)?.label??sections.find(x=>x.id===section)?.label??({plans:'Prévisions',analysis:'Synthèse',tasks:'Tâches',settings:'Paramètres'} as Record<string,string>)[section]??'Budget';
  return <ThemeProvider value={{light:!!prefs.lightTheme,hideAmounts:!!prefs.hideAmounts}}><SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:prefs.lightTheme?'#f8fafc':'#0d0d1a'}}><StatusBar style={prefs.lightTheme?'dark':'light'}/>
    {section!=='home'&&<View style={s.header}><View style={{flex:1}}><Text style={s.kicker}>ALFRED</Text><Text accessibilityRole="header" style={s.title}>{currentTitle}</Text></View></View>}
    {active&&section!=='home'&&section!=='forecast'&&section!=='estimate'&&section!=='menu'&&section!=='analysis'&&section!=='tasks'&&section!=='plans'&&section!=='settings'&&<View style={s.accountBar}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:chooseAccount}} disabled={saving} onPress={()=>setChooseAccount(!chooseAccount)} style={s.accountPicker}><View style={{flex:1}}><Text style={s.muted}>{section==='operations'?'Compte pour la saisie manuelle':'Compte sélectionné'}</Text><Text style={s.label} numberOfLines={1}>{active.account.name}</Text></View><Text style={s.amount}>{formatEUR(active.view.unallocatedCents)}</Text><Text>{chooseAccount?'▴':'▾'}</Text></Pressable>
      {chooseAccount&&<ScrollView style={{maxHeight:215}} keyboardShouldPersistTaps="handled">{rows.map(x=><Pressable key={x.account.id} accessibilityRole="radio" accessibilityState={{checked:x.account.id===active.account.id}} onPress={()=>pick(x.account.id)} style={[s.accountPicker,x.account.id===active.account.id&&s.active]}><Text style={{flex:1}}>{x.account.name}</Text><Text>{formatEUR(x.view.unallocatedCents)}{x.account.id===active.account.id?' ✓':''}</Text></Pressable>)}</ScrollView>}
    </View>}
    {(error||notice||(saving&&!pullRefreshing))&&<View accessibilityLiveRegion="polite" style={[s.banner,error?{backgroundColor:'#403222'}:{}]}><Text accessibilityRole={error?'alert':undefined} style={{flex:1,color:error?'#ffe1a0':'#ebebf4'}}>{error||notice||'Actualisation…'}</Text>
      {!saving&&<Pressable accessibilityRole="button" accessibilityLabel="Fermer le message" onPress={()=>{setError('');setNotice('')}} style={{padding:8}}><Text>×</Text></Pressable>}</View>}
    <ScrollView ref={scroll} style={{flex:1}} contentContainerStyle={[s.page,{paddingBottom:keyboardOpen?24:navHeight+34+insets.bottom}]} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={pullRefreshing} enabled={!saving&&!keyboardOpen||pullRefreshing} onRefresh={()=>{void refresh(true)}} colors={['#00000000']} progressBackgroundColor="#00000000" tintColor="transparent"/>}
      accessibilityActions={[{name:"refresh",label:"Actualiser les données locales"}]} onAccessibilityAction={e=>{if(e.nativeEvent.actionName==="refresh"&&!saving)void refresh(true)}}
      onScroll={e=>{scrollY.current=e.nativeEvent.contentOffset.y}} scrollEventThrottle={32}
      onTouchStart={e=>{const t=e.nativeEvent.touches;if(t.length===1&&scrollY.current<=1&&!saving&&!keyboardOpen)pullStart.current={x:t[0]!.pageX,y:t[0]!.pageY};else pullStart.current=null;}}
      onTouchMove={e=>{const start=pullStart.current,t=e.nativeEvent.touches[0];if(!start||!t||e.nativeEvent.touches.length!==1)return;const dy=t.pageY-start.y,dx=Math.abs(t.pageX-start.x);if(dy<-5||dx>Math.max(8,dy)){pullStart.current=null;setPullProgress(0);}else if(dy>0)setPullProgress(Math.min(1,dy/150));}}
      onTouchEnd={()=>{pullStart.current=null;setPullProgress(0)}} onTouchCancel={()=>{pullStart.current=null;setPullProgress(0)}}>
      {!data&&!error&&<Text>Ouverture…</Text>}
      {section==='home'&&data&&portfolio&&<>
        <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Budget disponible</Text><Text style={s.muted}>{day.slice(5,7)}/{day.slice(0,4)}</Text></View>
         <Text style={[s.heroAmount,portfolio.available<0&&{color:'#f87171'}]}>{formatEUR(portfolio.available)}</Text>
         <Text style={s.muted}>Disponible hors pochettes · tous les comptes</Text>
         <View style={s.row}><Text style={s.heroSub}>Sur les comptes · {formatEUR(portfolio.real)}</Text><Text style={s.heroSub}>Réservé · {formatEUR(portfolio.reserved)}</Text></View>
         {!!Object.keys(data.bankBalanceReferences??{}).length&&<Text style={s.muted}>Derniers soldes connus de la banque</Text>}
         {!!taskRows.length&&<Link label={'Tâches ('+taskRows.length+')'} run={()=>navigate('tasks')}/>}
         {suggested&&<Link label={'Paie possible à confirmer · '+frenchDate(suggested.date)} run={()=>{navigate('operations');setInitialTx(suggested.id)}}/>}
         {dailyRow&&<DailyBudgetCard key={dailyRow.account.id} row={dailyRow} data={data} day={day} save={save} saving={saving} prefs={prefs} onPay={()=>navigate('forecast')}/>}
        </View>
        <View style={s.card}><Text style={s.cardTitle}>Mes comptes</Text>{!!prefs.hiddenAccountIds?.length&&<Text style={s.muted}>Cartes masquées incluses au total.</Text>}
          {!rows.length&&<Text style={s.note}>Ajoute un compte ou connecte ta banque pour commencer.</Text>}
          {rows.filter(x=>!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>{pick(x.account.id);navigate('accounts')}} style={s.txLine}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{x.account.name}</Text><Text style={s.muted}>Disponible hors pochettes</Text></View><Text style={s.amount}>{formatEUR(x.view.unallocatedCents)}</Text><Text>›</Text></Pressable>)}
          <Link label="Gérer mes comptes et synchroniser" disabled={saving} run={()=>navigate('accounts')}/>
        </View>
        <View style={s.card}><Text style={s.cardTitle}>Transactions récentes</Text>
         {operationList(data.transactions.filter(t=>rows.some(r=>r.account.id===t.accountId)),null,'all','').slice(0,prefs.transLimit??5).map(t=><Pressable key={t.id} accessibilityRole="button" onPress={()=>{navigate('operations');setInitialTx(t.id)}} style={[s.txLine,s.listItem]}><Text style={s.muted}>{t.date.slice(8)}/{t.date.slice(5,7)}</Text><View style={{flex:1,minWidth:0}}><Text style={s.label} numberOfLines={1}>{t.label}</Text><Text style={s.muted}>{rows.find(r=>r.account.id===t.accountId)?.account.name}</Text></View><Text style={[s.amount,t.amountCents>0&&{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text></Pressable>)}
         {!data.transactions.length&&<Text style={s.note}>Aucune transaction.</Text>}
         <View style={s.row}><Link label="Tout afficher" run={()=>navigate('operations')}/><Link label="Synthèse" run={()=>navigate('analysis')}/></View>
        </View>
        <BudgetDonut data={data} day={day} prefs={prefs} onPockets={()=>navigate('pockets')}/>
      </>}
      {section==='accounts'&&data&&<>
        {!adding&&active&&<View style={s.card}><Text style={s.heading}>{active.account.name}</Text><Figures real={active.view.real} reserved={active.view.totalReservedCents} available={active.view.unallocatedCents} bankAvailable={!!data.bankBalanceReferences?.[active.account.id]}/>
          {data.bankBalanceReferences?.[active.account.id]&&<Text style={s.note}>Dernier relevé : {frenchDate(data.bankBalanceReferences[active.account.id]!.asOf)} · attente bancaire incluse si fournie.</Text>}
          {active.view.unallocatedCents<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes est négatif.</Text>}
          <View style={s.chips}><Link label="Voir les pochettes" run={()=>navigate('pockets')}/><Link label="Voir les opérations" run={()=>navigate('operations')}/></View>
          <AccountDisplay key={active.account.id} row={active} data={data} day={day} save={save} saving={saving} prefs={prefs}/>
          <Remove key={active.account.id+':remove'} label={'Supprimer le compte '+active.account.name}
            detail="Suppression du compte vide, de ses réglages et de son solde de départ. " disabled={saving}
            remove={()=>save(r=>r.removeCreated('account',active.account.id,active.account.id),'Compte supprimé.')}/>
        </View>}
        <Button label={adding?'Fermer le formulaire':'Ajouter un compte manuel'} disabled={saving} onPress={()=>setAdding(!adding)}/>
        {adding&&<View style={s.card}><Text style={s.heading}>Nouveau compte en euros</Text>
        <View style={s.chips}><Radio label="Compte courant" selected={!book} disabled={saving} run={()=>setBook(false)}/><Radio label="Livret à quinzaine" selected={book} disabled={saving} run={()=>setBook(true)}/></View>
        {book&&<><Field label="Taux annuel du livret (%)" value={rate} numeric set={setRate}/><Text style={s.note}>Taux à renseigner, pas un taux officiel fourni par Alfred. Le livret est un compte réel, pas une pochette.</Text></>}
        <Field label="Nom du compte" value={name} set={setName}/><Field label="Solde réel de départ (€)" numeric value={opening} set={setOpening}/>
        <Button label="Créer le compte" disabled={saving||!name.trim()||initial===null||(book&&(initial<0||readCents(rate)===null||readCents(rate)!>10000))} onPress={async()=>{if(initial===null)return;let id='';if(await save(async r=>{id=book?await createBook(r,name,initial,day,readCents(rate)!):await createTestAccount(r,name,initial,day)},'Compte créé.')){setSelected(id);setAdding(false);setName('');setOpening('');setBook(false);setRate('')}}}/>
        </View>}
      </>}
      {/* Keep the same banking component mounted across navigation, including a consent round-trip. */}
      {data&&repo.current&&<View style={{display:section==='accounts'?'flex':'none'}}><LiveBankPanel repo={repo.current} hiddenReferences={(data.bankInternalMovements??[]).map(t=>t.externalId??'')} commit={async statement=>{let n=0;const ok=await save(async()=>{n=await repo.current!.importStatement(statement);},'Relevé bancaire actualisé.');return ok?n:null;}} commitHistory={async statement=>{let n=0;const ok=await save(async()=>{n=await repo.current!.importHistorical(statement);},'Historique importé. Solde et budget actuels inchangés.');return ok?n:null;}} locked={saving}/></View>}
      {data&&section!=='home'&&section!=='accounts'&&!['menu','settings','tasks','plans','analysis'].includes(section)&&!active&&<View style={s.card}><Text>Aucun compte pour le moment.</Text><Button label="Ajouter ou connecter un compte" disabled={saving} onPress={()=>navigate('accounts')}/></View>}
      {section==='pockets'&&shared&&<><View style={s.card}><Figures real={active!.view.real} reserved={active!.view.totalReservedCents} available={active!.view.unallocatedCents} bankAvailable={!!data?.bankBalanceReferences?.[active!.account.id]}/></View>
        <PocketList key={'pockets:'+active!.account.id} {...shared} prefs={prefs}/><Link label="Gérer ma paie et les renouvellements" run={()=>navigate('forecast')}/></>}
      {section==='operations'&&shared&&<>
        {(data!.bankBalanceReferences?.[active!.account.id]||active!.account.id.startsWith('eb:'))?<View style={s.card}><Text style={s.note}>Compte synchronisé · lecture bancaire.</Text><Link label="Synchroniser ma banque" run={()=>navigate('accounts')}/></View>:<View style={s.card}><Link label={manualActions?'Masquer la saisie manuelle':'Saisir une dépense ou un virement'} run={()=>setManualActions(!manualActions)}/>{manualActions&&<><Expense key={'expense:'+active!.account.id} {...shared}/><ManualCredit key={'credit:'+active!.account.id} {...shared}/><Transfers key={'transfers:'+active!.account.id} rows={rows} {...shared}/></>}</View>}
        <History {...shared} copies={copies} rows={rows} prefs={prefs} initialTx={initialTx}/>
      </>}
      {section==='estimate'&&shared&&<ExpenseEstimator data={data!} rows={rows} day={day} initialAccount={active!.account.id} saving={saving} goal={prefs.dailyGoalEuros} schedule={prefs.paydaySchedule}/>}
      {section==='menu'&&<View style={s.card}><Text style={s.cardTitle}>Menu</Text>{([['tasks','✓ Tâches'+(taskRows.length?' ('+taskRows.length+')':'')],['accounts','▤ Comptes'],['pockets','▦ Pochettes'],['operations','⇄ Opérations'],['plans','＋ Prévisions'],['analysis','◉ Synthèse'],['forecast','◷ Ma paie'],['settings','⚙ Paramètres']] as [NavSection,string][]).map(([id,label])=><Pressable key={id} accessibilityRole="button" onPress={()=>navigate(id)} style={[s.txLine,s.listItem]}><Text style={[s.label,{flex:1}]}>{label}</Text><Text>›</Text></Pressable>)}</View>}
      {section==='tasks'&&<View style={s.card}><Text style={s.cardTitle}>Tâches locales</Text>{!taskRows.length&&<Text>Tout est à jour.</Text>}{taskRows.map(t=><Pressable key={t.id} accessibilityRole="button" onPress={()=>{if(t.accountId)pick(t.accountId);navigate(t.section);if(t.txId)setInitialTx(t.txId)}} style={[s.txLine,s.listItem]}><Text style={{flex:1}}>{t.title}</Text><Text>›</Text></Pressable>)}</View>}
      {section==='settings'&&<SettingsPanel prefs={prefs} save={save} saving={saving}/>}
      {section==='analysis'&&data&&<MonthlyAnalysis data={data} rows={rows} day={day} prefs={prefs}/>}
      {section==='plans'&&data&&<PlannedFlows data={data} rows={rows} day={day} save={save} saving={saving} prefs={prefs}/>}
      {section==='forecast'&&shared&&<><Outlook data={data!} day={day} save={save} saving={saving} prefs={prefs} onPlans={()=>navigate('plans')}/><SalaryPanel rows={rows} data={data!} day={day} save={save} saving={saving} prefs={prefs}/>
        {rows.filter(x=>x.account.type==='regulated_savings').map(x=><SavingsBook key={'book:'+x.account.id} row={x} data={data!} day={day} save={save} saving={saving}/>)}</>}
    </ScrollView>
    {!keyboardOpen&&<View onLayout={e=>setNavHeight(e.nativeEvent.layout.height)} style={[s.nav,{bottom:insets.bottom+10,backgroundColor:prefs.lightTheme?"rgba(255,255,255,0.84)":"rgba(36,36,53,0.82)"}]}>{tabs.map(x=>{const selected=section===x.id||(x.id==='menu'&&['accounts','pockets','operations','plans','analysis','tasks','settings'].includes(section));return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{selected}} onPress={()=>navigate(x.id)} style={s.navTab}><NavIcon id={x.id} color={prefs.lightTheme?(selected?'#6366f1':'#64748b'):(selected?'#818cf8':'#aaaabd')}/>{!prefs.hideNavLabels&&<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[s.navLabel,selected&&s.navSelected]}>{x.label}</Text>}</Pressable>})}</View>}
    <PullLoader loading={pullRefreshing} progress={pullProgress} top={insets.top}/>
  </SafeAreaView></ThemeProvider>;

}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
 cardTitle:{fontSize:12,fontWeight:'700',letterSpacing:1.2,textTransform:'uppercase',color:'#b0b0c2'},meteo:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:12,marginTop:4},
  entry:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  link:{color:'#a5b4fc',fontWeight:'600',textDecorationLine:'underline'},
  choice:{borderWidth:1,borderColor:'#4c4d69',padding:12,borderRadius:6}, active:{backgroundColor:'#292843'},
  weatherBadge:{fontWeight:'700',backgroundColor:'#222238',paddingHorizontal:10,paddingVertical:5,borderRadius:14},
  header:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingTop:5,paddingBottom:5,backgroundColor:'#0d0d1a'},
  refresh:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#222238'},
  accountBar:{backgroundColor:'#20202f',paddingHorizontal:12,paddingBottom:5}, accountPicker:{flexDirection:'row',gap:10,alignItems:'center',padding:9,minHeight:44,backgroundColor:'#222238',borderRadius:9},
  banner:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#292843',paddingHorizontal:14,paddingVertical:5},
  hero:{backgroundColor:'#3730a3',borderRadius:20,padding:16,gap:10},heroAmount:{color:'#ebebf4',fontSize:40,fontWeight:'800',fontVariant:['tabular-nums']},heroSub:{color:'#b0b0c2',fontSize:13},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},shortcut:{flexBasis:'47%',flexGrow:1,backgroundColor:'#222238',borderRadius:10,padding:12,minHeight:60,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  muted:{color:'#b0b0c2',fontSize:12},listItem:{borderBottomWidth:1,borderColor:'#3e3d50'},txLine:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:11,minHeight:48},
  nav:{position:'absolute',left:15,right:15,zIndex:10,flexDirection:'row',borderWidth:1,borderColor:'#3e3d50',borderRadius:50,paddingVertical:5,paddingHorizontal:8,elevation:7},
  navTab:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:5,minHeight:52,borderRadius:10,gap:3},navActive:{backgroundColor:'#292843',borderRadius:20},navIcon:{fontSize:21,color:'#b0b0c2'},navLabel:{fontSize:11,color:'#b0b0c2'},navSelected:{color:'#a5b4fc',fontWeight:'700'},
  page: { padding: 16, gap: 16, paddingBottom:24 }, kicker: { color: '#6366f1', fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#ebebf4', fontSize: 20, fontWeight: '700' }, note: { color: '#b0b0c2', lineHeight: 21 },
  heading: { fontSize: 18, fontWeight: '700', color: '#ebebf4' }, card: { backgroundColor: '#20202f', borderRadius: 20, borderWidth:1,borderColor:'#3e3d50',padding: 15, gap: 10 },
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#64647d', color: '#ebebf4', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700',fontVariant:['tabular-nums'] },
  button: { backgroundColor: '#6366f1', alignItems: 'center', padding: 13, borderRadius: 8 },
  warn: { color: '#ffe1a0', backgroundColor: '#403222', padding: 10, borderRadius: 6 },
});
