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
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { planMonthly, legacyAvailable } from './src/data/monthly';
import { protectedFuture, weeklyDates, annualOutlook,nextPay } from './src/data/provisions';
import { euroPortfolio, reservationView, createTestAccount, readCents } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, matchCharge } from './src/data/reconciliation';
import type { BudgetFrequency, Pocket, Transaction } from './src/domain/types';
import { rhythm, suggestions, envelopeFigures, saveEnvelope, resolveEnvelope, recordMatched, reassign } from './src/data/envelopes';
import type { Choice } from './src/data/envelopes';
import { goalProgress,saveGoal } from './src/data/goals';
import { forecastMonths } from './src/data/budgetTools';
import { inferFundsMonth } from './src/domain/period';
import { monthKeyOf, addMonths } from './src/domain/dates';
import { annualRule, nextBoundary, frenchDate, ruleLabel, weekNames, validRule } from './src/domain/calendar';
import { formatEUR } from './src/domain/money';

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
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{paddingVertical:8}}><Text style={s.link}>{label}</Text></Pressable>;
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
  const proposed:Pocket={id:key.current,name,color:'#146047',accountId:row.account.id,budgetFrequency:frequency,budgetCents:amount??0,schedule:dated&&ready?{rule,since:pocket?.schedule?.rule===rule?pocket.schedule.since:day}:undefined};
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
    <Text style={s.note}>Par exemple : « Free, Freebox » pour Internet. Alfred cherche ces mots dans le libellé ou la catégorie, sur ce compte seulement.</Text>
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes passera à {formatEUR(free)}. Tu peux quand même enregistrer.</Text>}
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
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes passera à {formatEUR(free)}. Tu peux enregistrer quand même.</Text>}
    {t!==null&&v!==null&&v>t&&v!==prev&&<Text style={s.warn}>Le total réservé dépasse la cible.</Text>}
    <Button label="Enregistrer l’objectif" disabled={saving||!name.trim()||!t||v===null||m===null||(v>t&&v!==prev)} onPress={async()=>{
      if(t&&v!==null&&m!==null&&await save(r=>saveGoal(r,row.account.id,{id:key.current,name,target:t,saved:v,step:m,words:words.split(',')},day,!pocket),'Objectif enregistré. Aucun mouvement bancaire.'))close();
    }}/><Link label="Annuler" disabled={saving} run={close}/></View>;
}
function PocketList(props:Shared){
  const {row,data,day,saving}=props, [editor,setEditor]=useState<string|null>(null),[preview,setPreview]=useState<string|null>(null);
  return <View style={s.card}><Text style={s.heading}>Mes pochettes</Text>
    <Text style={s.note}>Une pochette = un budget. Chaque dépense qui y est classée réduit ce qu’il reste à dépenser.</Text>
    {!row.view.pockets.length&&!editor&&<Text>Exemples : Courses pour l’alimentation, Internet pour la box.</Text>}
    {row.view.pockets.map(p=>{const f=envelopeFigures(data,p,day),future=protectedFuture(data,p,day),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,legacyAvailable(data,p,day)):null;
      if(p.budgetFrequency==='goal'){
        if(editor===p.id)return <GoalForm key={p.id} pocket={p} {...props} close={()=>setEditor(null)}/>;
        const g=goalProgress(data,p,day);
        return <View key={p.id} style={s.entry}><Text style={s.heading}>{p.name}</Text><Text>Objectif d’épargne · {formatEUR(g.target)}</Text>
          <Text style={s.label}>Déjà de côté : {formatEUR(g.saved)} · Reste à constituer : {formatEUR(g.remaining)}</Text>
          <Text>{g.step?formatEUR(g.step)+' par paie confirmée.':'Alimentation manuelle.'} {g.periods===0?'Objectif atteint.':g.periods!==null?g.periods+' paie(s) restante(s).':'Pas de date estimée.'}</Text>
          {g.estimate&&<Text style={s.note}>Atteinte estimée le {frenchDate(g.estimate)}, si les prochaines paies suivent le calendrier prévu.</Text>}
          <Link label={'Ajuster '+p.name} disabled={saving} run={()=>setEditor(p.id)}/>
          <Remove label={'Supprimer la pochette '+p.name} detail="Le montant réservé sera libéré. Les paiements resteront sur le compte." disabled={saving} remove={()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Objectif supprimé, paiements conservés.')}/></View>;
      }
      return editor===p.id?<PocketForm key={p.id} pocket={p} {...props} close={()=>setEditor(null)}/>:
        <View key={p.id} style={s.entry}><Text style={s.heading}>{p.name}</Text>
          <Text>{p.budgetFrequency?rhythm[p.budgetFrequency]+' · ':''}Budget : {formatEUR(f.funded)}</Text>
          <Text>Dépensé sur la période : {formatEUR(f.spent)}</Text><Text style={s.label}>{f.left<0?'Budget dépassé de '+formatEUR(-f.left):'Reste dans la pochette : '+formatEUR(f.left)}</Text>
          {p.budgetFrequency==='weekly'&&<><Text>Utilisable cette semaine : {formatEUR(Math.max(0,f.left))}</Text><Text>Semaines à venir : {formatEUR(future)} ({weeklyDates(data,p,day).length} échéances)</Text><Text>Total mis de côté : {formatEUR(Math.max(0,f.left)+future)}</Text></>}
          {annual&&<><Text>Mis de côté pour le {frenchDate(annual.due)} : {formatEUR(annual.saved)} · objectif {formatEUR(f.funded)}.</Text>{annual.shortfall>0&&<Text style={s.warn}>À ce rythme, il manquera {formatEUR(annual.shortfall)} à l’échéance.</Text>}</>}
          {(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly')&&(p.schedule?<>
            <Text>{ruleLabel(p.schedule.rule)} · prochain : {frenchDate(nextBoundary(p.schedule,day))}</Text>
            <Link label={preview===p.id?'Fermer l’aperçu':'Aperçu du renouvellement de '+p.name} run={()=>setPreview(preview===p.id?null:p.id)}/>
            {preview===p.id&&<Text style={s.note}>Simulation sans écriture : à la prochaine échéance, {formatEUR(f.left)} aujourd’hui → budget de {formatEUR(annual?annual.saved+legacyAvailable(data,p,day):f.funded)} {annual?'avec les sommes déjà mises de côté, hors prochaines paies.':'avant les dépenses du nouveau jour.'} Pas de cumul ni de mouvement bancaire.</Text>}
          </>:<Text style={s.warn}>Date à configurer : pas de renouvellement automatique.</Text>)}
          <Link label={'Modifier '+p.name} disabled={saving} run={()=>setEditor(p.id)}/>
          <Remove label={'Supprimer la pochette '+p.name} detail="Le budget sera libéré. Les dépenses resteront sur le compte, sans cette pochette." disabled={saving}
            remove={()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Pochette supprimée, dépenses conservées.')}/></View>})}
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
  const [open,setOpen]=useState(false),[field,setField]=useState('libelle'),[value,setValue]=useState(tx.label),[operator,setOperator]=useState<CustomMovementRule['operator']>('exact'),[direction,setDirection]=useState<CustomMovementRule['direction']>(tx.amountCents<0?'out':'in'),[preview,setPreview]=useState(false);
  const fields=movementFields(data,tx);
  const rule:CustomMovementRule={id:'preview',accountId:tx.accountId,field,value,operator,direction};
  const candidates=customCandidates(data,rule);
  if(!isBankMovementCandidate(data,tx))return null;
  if(!open)return <Link label="Métadonnées et filtre personnalisé" disabled={saving} run={()=>setOpen(true)}/>;
  return <View style={s.entry}><Text style={s.label}>Métadonnées bancaires (locales)</Text>
    {!data.bankMetadata?.[tx.id]&&<Text style={s.note}>Ancien import ou service non mis à jour. Relis le compte avec métadonnées pour enrichir cette opération.</Text>}
    <Text style={s.note}>Choisis un champ et sa valeur. Les identifiants bancaires, secrets et autres données sans rapport avec le classement ne sont pas collectés ici.</Text>
    {Object.entries(fields).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=><Radio key={k} label={k+' : '+String(v)} selected={field===k} disabled={saving} run={()=>{setField(k);setValue(String(v));setOperator('exact');setPreview(false)}}/>)}
    <Text style={s.label}>Opérateur</Text>
    {(['exact','prefix','contains'] as const).map(x=><Radio key={x} label={x==='exact'?'Égal à':x==='prefix'?'Commence par (mot complet)':'Contient'} selected={operator===x} disabled={saving||typeof fields[field]!=='string'&&x!=='exact'} run={()=>{setOperator(x);setPreview(false)}}/>)}
    <Field label="Valeur du filtre" value={value} set={v=>{setValue(v);setPreview(false)}}/>
    {(['in','out','both'] as const).map(x=><Radio key={x} label={x==='in'?'Crédits':x==='out'?'Débits':'Débits et crédits'} selected={direction===x} disabled={saving} run={()=>{setDirection(x);setPreview(false)}}/>)}
    <Button label="Voir les correspondances" disabled={saving||!validCustomRule(rule)} onPress={()=>setPreview(true)}/>
    {preview&&<><Text style={s.warn}>Ce filtre s’appliquera à ce compte uniquement. Vérifie que toutes les opérations de l’aperçu sont réellement internes. Une règle de type générique peut masquer un vrai paiement. La règle est réversible ; le solde de référence est inchangé.</Text>
     <Text style={s.label}>{candidates.length} correspondance(s)</Text>
     {candidates.map(t=><Text key={t.id}>{frenchDate(t.date)} · {t.label} · {formatEUR(t.amountCents)}</Text>)}
     <Button label="Confirmer et ignorer ces correspondances" disabled={saving||!validCustomRule(rule)} onPress={async()=>{if(await save(r=>r.addCustomMovementRule({...rule,id:newId('custom-filter')},candidates.map(t=>t.id)),'Filtre enregistré. Solde bancaire inchangé.')){setOpen(false);setPreview(false)}}}/></>}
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
function IgnoredMovements({row,data,save,saving}:Shared){
  const [open,setOpen]=useState(false);
  const items=(data.bankInternalMovements??[]).filter(t=>t.accountId===row.account.id).slice().reverse();
  const rules=(data.bankMovementRules??[]).filter(r=>r.accountId===row.account.id);
  const custom=(data.customMovementRules??[]).filter(r=>r.accountId===row.account.id);
  if(!items.length&&!rules.length&&!custom.length)return null;
  return <View style={s.entry}>
    <Link label={(open?'Masquer':'Voir')+' les déplacements ignorés ('+items.length+')'} disabled={saving} run={()=>setOpen(!open)}/>
    {open&&<><Text style={s.note}>Ces mouvements ne comptent ni comme dépense ni comme revenu et ne sont pas affectés aux pochettes d’Alfred. Les références sont conservées uniquement pour le contrôle du relevé et du solde.</Text>
      {!!rules.length&&<Text style={s.label}>Règles actives</Text>}
      {rules.map(r=><View key={r.id} style={s.entry}><Text>{r.kind==='to-eur-prefix'?(r.label==='To EUR'?'To EUR… (ancien filtre)':r.label+' (préfixe)'):r.label} · {r.direction==='out'?'Débits':'Crédits'}</Text>
        <ConfirmMovementAction label="Désactiver cette règle" detail="Les futurs mouvements seront de nouveau visibles ; les exclusions automatiques dues à cette règle seront restaurées. Les choix manuels resteront conservés." saving={saving}
          act={()=>save(x=>x.removePocketMovementRule(r.id),'Règle désactivée. Les choix manuels sont conservés.')}/></View>)}
      {custom.map(r=><View key={r.id} style={s.entry}><Text>{r.field} · {r.operator} · {r.value} · {r.direction==='both'?'Débits et crédits':r.direction==='in'?'Crédits':'Débits'}</Text>
       <ConfirmMovementAction label="Désactiver ce filtre personnalisé" detail="Les exclusions automatiques dues à ce filtre seront restaurées. Les choix manuels resteront conservés." saving={saving}
        act={()=>save(x=>x.removeCustomMovementRule(r.id),'Filtre désactivé.')}/></View>)}
      {items.map(t=><View key={t.id} style={s.entry}><Text style={s.label}>{t.label} · {formatEUR(t.amountCents)}</Text><Text>{frenchDate(t.date)} · déplacement ignoré</Text>
        <ConfirmMovementAction label="Restaurer cette opération" detail="Elle redeviendra une opération visible et pourra être classée dans le budget. Le solde bancaire ne changera pas." saving={saving}
          act={()=>save(r=>r.markCustomMovement(t.id,false),'Opération restaurée. Solde bancaire inchangé.')}/>
        <MetadataFilter tx={t} row={row} data={data} save={save} saving={saving} day={t.date}/>
        {canClassifyPocketMovement(data,t)&&specificMovementLabel(t.label)&&!rules.some(r=>r.kind==='exact'&&r.label===t.label&&r.direction===bankMovementDirection(t.amountCents))&&
          <ConfirmMovementAction label="Ignorer les futurs mouvements de ce libellé exact" detail="Règle réservée à ce compte Revolut, au même libellé exact et au même sens. Ne la crée que si ce texte désigne exclusivement des mouvements de pochette, jamais un vrai paiement. Tu pourras restaurer une exception ou désactiver la règle." saving={saving}
            act={()=>save(r=>r.addPocketMovementRule(t.id),'Règle enregistrée pour les futurs imports.')}/>}
      </View>)}</>}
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
  return <View style={[s.card,{backgroundColor:'#fff1cf'}]}><Text style={s.heading}>Simulation · copies de test ({list.length})</Text>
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
  return <View style={s.entry}><Text style={s.label}>{tx.label} · {formatEUR(-tx.amountCents)}</Text>
    <Text>{tx.date.split('-').reverse().join('/')} · {assignment?(row.view.pockets.find(p=>p.id===assignment.pocketId)?.name??'Pochette archivée'):'Sans pochette'}</Text>
    {edit?<><PocketSelect row={row} saving={saving} choice={which} set={setWhich}/>
      <Button label="Appliquer le classement" disabled={saving} onPress={async()=>{
        if(which!=='auto'&&await save(r=>reassign(r,row.account.id,tx.id,which,day),'Classement corrigé, aucun nouveau débit.'))setEdit(false)
      }}/><Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      tx.pocketAssignments.length<=1&&<Link label="Corriger la pochette" disabled={saving} run={()=>{setWhich(assignment?.pocketId??null);setEdit(true)}}/>}
    {tx.source==='manual'&&<Remove label={'Supprimer la dépense '+tx.label} detail="Son débit sera retiré du solde Alfred. Si elle appartient à la période en cours, son montant sera rendu à la pochette. Aucun remboursement bancaire."
      disabled={saving} remove={()=>save(r=>r.removeCreated('expense',row.account.id,tx.id),'Dépense supprimée.')}/>}
    {tx.status==='booked'&&<CopyButton tx={tx} row={row} day={day} save={save} saving={saving} {...rest}/>}
    <MarkMovementButton tx={tx} row={row} day={day} save={save} saving={saving} {...rest}/>
    </View>;
}
function History(props:Shared){
  const {row,data,save,saving}=props,[open,setOpen]=useState(false),[other,setOther]=useState(false),[legacy,setLegacy]=useState(false);
  const txs=data.transactions.filter(t=>t.accountId===row.account.id&&t.amountCents<0).reverse(), old=charges(data,row.account.id);
  const others=data.transactions.filter(t=>t.accountId===row.account.id&&t.amountCents>=0&&t.status==='booked').reverse();
  return <View style={s.card}><Link label={(open?'Masquer':'Voir')+' les dépenses ('+txs.length+')'} disabled={saving} run={()=>setOpen(!open)}/>
    {open&&txs.map(t=><HistoryRow {...props} key={t.id} tx={t}/>)}
    {!!others.length&&<Link label={(other?'Masquer':'Voir')+' les autres transactions ('+others.length+')'} disabled={saving} run={()=>setOther(!other)}/>}
    {other&&others.map(t=><View key={t.id} style={s.entry}><Text style={s.label}>{t.label||'Sans libellé'} · {formatEUR(t.amountCents)}</Text><Text>{frenchDate(t.date)}</Text><CopyButton tx={t} {...props}/><MarkMovementButton tx={t} {...props}/></View>)}
    <Text style={s.note}>Pour ignorer un type de mouvement, ouvre « Métadonnées et filtre personnalisé » sur une opération.</Text>
    <IgnoredMovements {...props}/>
    {!!old.length&&<Link label={(legacy?'Masquer':'Voir')+' les prévisions de l’ancienne version ('+old.length+')'} run={()=>setLegacy(!legacy)} disabled={saving}/>}
    {legacy&&old.map(({f,paid,choices})=><View key={f.id} style={s.entry}><Text>{f.label} · {formatEUR(-f.amountCents)} · {paid?'Payée':'À payer'}</Text>
      {paid?<Link label="Dissocier sans supprimer le paiement" disabled={saving} run={()=>{void save(r=>matchCharge(r,row.account.id,f.id,paid.id,true),'Lien retiré, paiement conservé.')}}/>:
      choices.map((t,i)=><Link key={t.id} disabled={saving} label={'Associer au paiement '+(i+1)+' : '+t.label+' · '+t.date} run={()=>{void save(r=>matchCharge(r,row.account.id,f.id,t.id),'Associé, aucun nouveau débit.')}}/>)}
      {!paid&&<Remove label={'Supprimer la prévision '+f.label} detail="Retirer cette prévision ? Aucun paiement ne sera effacé." disabled={saving}
        remove={()=>save(r=>r.removeCreated('plan',row.account.id,f.id),'Prévision supprimée.')}/>}</View>)}</View>;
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
      <Text>Les budgets mensuels repartent à leur montant. Les semaines jusqu’à la prochaine paie sont mises de côté ; l’annuel reçoit un douzième. Aucun mouvement bancaire.</Text>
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

function SalaryPanel({data,rows,day,save,saving}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean}){
  const salary=data.salary,[edit,setEdit]=useState(false),[id,setId]=useState(''),[amount,setAmount]=useState('');
  const [show,setShow]=useState(false),[count,setCount]=useState<3|6>(3);
  const receiver=rows.find(x=>x.account.id===salary?.accountId),v=readCents(amount);
  let f:ReturnType<typeof forecastMonths>=null, err='';
  if(show&&salary)try{f=forecastMonths(data,day,count)}catch{err='Montants trop élevés pour calculer la projection.'}
  return <View style={s.card}><Text style={s.heading}>Ma paie</Text>
    <Text>{receiver&&salary?receiver.account.name+' · '+formatEUR(salary.monthlyCents)+' nets en moyenne par mois.':'Choisis une fois le compte qui reçoit ta paie.'}</Text>
    {edit?<><Text style={s.label}>Compte qui reçoit la paie</Text>{rows.map(x=><Radio key={x.account.id} label={x.account.name} selected={id===x.account.id} disabled={saving} run={()=>setId(x.account.id)}/>)}
      <Field label="Salaire net mensuel moyen (€)" value={amount} numeric set={setAmount}/>
      <Text style={s.note}>Ce montant sert uniquement aux estimations. Il ne crédite pas le compte.</Text>
      <Button label="Enregistrer ma paie" disabled={saving||v===null||!id} onPress={async()=>{if(v!==null&&await save(r=>r.setSalary({accountId:id,monthlyCents:v}),'Réglages de paie enregistrés.'))setEdit(false)}}/>
      <Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      <Link label={salary?'Modifier les réglages de paie':'Configurer ma paie'} disabled={saving} run={()=>{setId(salary?.accountId??(rows.length===1?rows[0]!.account.id:''));setAmount(salary?euroInput(salary.monthlyCents):'');setEdit(true)}}/>}
    {receiver&&salary&&!edit&&<>
      <PayPeriod key={receiver.account.id} row={receiver} data={data} day={day} save={save} saving={saving}/>
      <Link label={show?'Masquer le prévisionnel':'Voir le prévisionnel'} run={()=>setShow(!show)}/>
      {show&&<><Text style={s.heading}>Disponible estimé · {receiver.account.name}</Text>
        <View style={s.chips}>{([3,6] as const).map(n=><Radio key={n} label={n+' mois'} selected={n===count} disabled={saving} run={()=>setCount(n)}/>)}</View>
        {f&&<><Text>Point de départ : {formatEUR(f.real)} sur le compte − {formatEUR(f.reserved)} en pochettes = {formatEUR(f.start)} disponibles.</Text>
          <Text>Chaque mois : + {formatEUR(f.monthlyCents)} de paie estimée − {formatEUR(f.budget)} de budgets mensuels.</Text>
          {f.months.some(m=>m.savings>0)&&<Text style={s.note}>Épargne : seulement les nouvelles sommes mises de côté à chaque paie estimée, dans la limite de la cible.</Text>}
          {f.months.map(m=><View key={m.month} style={s.row}><Text>{m.month.slice(5)+'/'+m.month.slice(0,4)} · budgets datés : {formatEUR(m.recurring)}{m.savings>0?' · épargne : '+formatEUR(m.savings):''}{m.bridge>0?' (dont '+formatEUR(m.bridge)+' avant ce mois)':''}</Text><Text style={s.amount}>{formatEUR(m.available)}</Text></View>)}
          {!!f.pending.length&&<Text style={s.warn}>Sans date, non projetées : {f.pending.join(', ')}.</Text>}
          <Text style={s.note}>À partir du prochain mois non financé. Le disponible actuel exclut déjà les sommes en pochettes. Hypothèse : salaire stable et budgets entièrement utilisés. Les semaines déjà provisionnées ne sont pas soustraites de nouveau. Pour l’annuel, on prévoit les mensualités puis seulement le manque éventuel à l’échéance. Les futures paies sont supposées mensuelles à la date prévue. Les dépenses libres et autres mouvements ne sont pas projetés. Aucun montant ne sera inscrit au compte.</Text></>}
        {!!err&&<Text style={s.warn}>{err}</Text>}</>}
    </>}
  </View>;
}

function Transfers({row,data,day,save,saving,rows}:Shared&{rows:Row[]}) {
  const source=row.account, options=rows.filter(x=>x.account.id!==source.id&&!data.bankBalanceReferences?.[x.account.id]);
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
function Screen() {
  const repo = useRef<LiveRepository | null>(null), busy = useRef(false);
  const [data,setData] = useState<AlfredData | null>(null), [saving,setSaving] = useState(false);
  const [copies,setCopies]=useState<TestCopy[]>([]);
  const [selected,setSelected] = useState(''), [adding,setAdding] = useState(false);
  const [book,setBook]=useState(false),[rate,setRate]=useState('');
  const [name,setName] = useState(''), [opening,setOpening] = useState('');
  const [error,setError] = useState(''), [notice,setNotice] = useState('');
  const [day,setDay]=useState(today);
  const refresh=async()=>{
    if(!repo.current||busy.current)return;
    busy.current=true;setSaving(true);
    try{const current=today();await repo.current.refreshCalendar(current);const snapshot=await repo.current.loadAll();setData(snapshot);setCopies(await repo.current.listTestCopies());setDay(current);setError('');}
    catch(e){setError(e instanceof Error?e.message:'Impossible d’actualiser les pochettes.');}
    finally{busy.current=false;setSaving(false);}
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
    try { if(today()!==day){const current=today();await repo.current.refreshCalendar(current);setData(await repo.current.loadAll());setCopies(await repo.current.listTestCopies());setDay(current);setNotice("Nouvelle journée : vérifie puis confirme à nouveau.");return false;} await fn(repo.current); setData(await repo.current.loadAll());setCopies(await repo.current.listTestCopies()); setNotice(message); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'Échec de l’enregistrement.'); return false; }
    finally { busy.current = false; setSaving(false); }
  };
  return <SafeAreaView style={{flex:1,backgroundColor:'#f6f7fa'}}><StatusBar style="dark"/>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.kicker}>ALFRED  ·  BANQUE</Text><Text accessibilityRole="header" style={s.title}>Mes comptes</Text>
      <Text style={s.note}>Tes pochettes répartissent ton budget. Elles ne déplacent pas ton argent.</Text>
      {data&&repo.current&&<LiveBankPanel repo={repo.current} hiddenReferences={(data.bankInternalMovements??[]).map(t=>t.externalId??'')} commit={async statement=>{let n=0;const ok=await save(async()=>{n=await repo.current!.importStatement(statement);},'Relevé bancaire actualisé.');return ok?n:null;}} locked={saving}/>}
      {data&&<Link label="Actualiser les échéances" disabled={saving} run={()=>{void refresh()}}/>}
      {!data && !error && <Text>Ouverture…</Text>}
      {!!rows.length && portfolio && <>{rows.length>1&&<View style={s.card}><Text style={s.heading}>Total des comptes en euros</Text>
        <Figures real={portfolio.real} reserved={portfolio.reserved} available={portfolio.available}/>{Object.keys(data?.bankBalanceReferences??{}).length>0&&<Text style={s.note}>Total basé notamment sur les derniers soldes disponibles bancaires.</Text>}</View>}
        <View style={s.card}><Text style={s.heading}>Choisir un compte</Text>
          {rows.map(({account}) => <Pressable key={account.id} accessibilityRole="button"
            accessibilityState={{selected:active?.account.id===account.id,disabled:saving}} disabled={saving}
            onPress={() => {setSelected(account.id);setAdding(false);setError('');setNotice('');}} style={[s.choice, active?.account.id===account.id && s.active]}>
            <Text style={s.label}>{account.name}{active?.account.id===account.id ? '  ✓' : ''}</Text></Pressable>)}
          <Button label={adding ? 'Fermer le formulaire' : 'Ajouter un compte'} disabled={saving} onPress={()=>setAdding(!adding)}/></View></>}
      {data && (!rows.length || adding) && <View style={s.card}><Text style={s.heading}>Nouveau compte en euros</Text>
        <View style={s.chips}><Radio label="Compte courant" selected={!book} disabled={saving} run={()=>setBook(false)}/><Radio label="Livret à quinzaine" selected={book} disabled={saving} run={()=>setBook(true)}/></View>
        {book&&<><Field label="Taux annuel du livret (%)" value={rate} numeric set={setRate}/><Text style={s.note}>Taux à renseigner, pas un taux officiel fourni par Alfred. Le livret est un compte réel, pas une pochette.</Text></>}
        <Field label="Nom du compte" value={name} set={setName}/>
        <Field label="Solde réel de départ (€)" numeric value={opening} set={setOpening}/>
        <Button label="Créer le compte" disabled={saving || !name.trim() || initial===null || (book&&(initial<0||readCents(rate)===null||readCents(rate)!>10000))} onPress={async () => {
          if (initial===null) return;
          let id='';
          if (await save(async r=>{ id=book?await createBook(r,name,initial,day,readCents(rate)!):await createTestAccount(r,name,initial,day); }, 'Compte créé.')) {
            setSelected(id);setAdding(false);setName('');setOpening('');setBook(false);setRate('');
          }
        }}/></View>}
      {active&&data&&!adding&&<>
        <View style={s.card}><Text style={s.heading}>{active.account.name}</Text><Figures real={active.view.real} reserved={active.view.totalReservedCents} available={active.view.unallocatedCents} bankAvailable={!!data.bankBalanceReferences?.[active.account.id]}/>
          {data.bankBalanceReferences?.[active.account.id]&&<Text style={s.note}>Dernier relevé : {frenchDate(data.bankBalanceReferences[active.account.id]!.asOf)}. La banque peut déjà tenir compte d’opérations en attente ; Alfred ne les déduit pas une deuxième fois. Les pochettes sont débitées seulement après confirmation.</Text>}
          {active.view.unallocatedCents<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes est négatif.</Text>}
          <Remove key={active.account.id} label={'Supprimer le compte '+active.account.name}
            detail="Le compte doit être vide de dépenses, virements, pochettes et prévisions. Son solde de départ, ses taux, ses confirmations de période et son éventuel réglage de paie seront effacés d’Alfred. Les autres comptes ne changent pas." disabled={saving}
            remove={()=>save(r=>r.removeCreated('account',active.account.id,active.account.id),'Compte supprimé.')}/></View>
        {active.account.type==='regulated_savings'&&<SavingsBook key={'book:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>}
        {data.bankBalanceReferences?.[active.account.id]?<Text style={s.note}>Les dépenses et virements de ce compte sont importés par la banque ; pas de saisie en double. Tu peux toujours corriger leur pochette.</Text>:<><Transfers key={'transfers:'+active.account.id} row={active} rows={rows} data={data} day={day} save={save} saving={saving}/>
        <Expense key={'expense:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/></>}
        <PocketList key={'pockets:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>
        <SalaryPanel rows={rows} data={data} day={day} save={save} saving={saving}/>
        <TestCopies key={'copies:'+active.account.id} copies={copies} row={active} data={data} day={day} save={save} saving={saving}/>
        <History key={'history:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>
      </>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.warn}>{error}</Text>}
    </ScrollView></SafeAreaView>;
}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
  entry:{gap:6,borderTopWidth:1,borderColor:'#ccd7d1',paddingTop:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  link:{color:'#146047',fontWeight:'600',textDecorationLine:'underline'},
  choice:{borderWidth:1,borderColor:'#9aa9a2',padding:12,borderRadius:6}, active:{backgroundColor:'#d9eee4'},
  page: { padding: 22, gap: 16 }, kicker: { color: '#426157', fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#153c32', fontSize: 33, fontWeight: '700' }, note: { color: '#495852', lineHeight: 21 },
  heading: { fontSize: 21, fontWeight: '700', color: '#173c32' }, card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, gap: 13 },
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#899891', color: '#182b24', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700' },
  button: { backgroundColor: '#146047', alignItems: 'center', padding: 13, borderRadius: 8 },
  warn: { color: '#784000', backgroundColor: '#fff1cf', padding: 10, borderRadius: 6 },
});
