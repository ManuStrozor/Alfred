import {SwipeRow} from './src/design/SwipeRow';
import {accountScope,estimateAccount,pocketSubtitle,toastTimeout} from './src/design/interaction';
import {Icon,type IconName} from './src/design/PocketIcons';
import {pocketPalette,pocketSymbol,pocketColor,symbols,groupedPocketIcons,validColor,progressRatio,type PocketSymbol} from './src/design/pocketAppearance';
import {budgetMonthLabel} from './src/data/dailyBudget';
import {LocalBudgetLifecycle,displayedMonth,parisBudgetDay,type LocalSnapshot} from './src/data/localRefresh';
import {budgetDistribution,type BudgetSliceLabel} from './src/data/budgetDistribution';
import {pendingDisplay,type PendingDisplay} from './src/data/bankPending';
import {candidateMatches,observationGapLabel,type ReconcileSlot} from './src/data/bankReconcile';
import {PullSurface} from './src/design/PullSurface';
import {PullLoader} from './src/design/PullLoader';
import {extras,saveCashflow,eraseCashflow,stopCashflow,linkedFlow,matchingCashflowCredits,linkCashflow,recordManualCredit,eraseManualCredit,editManualOperation,portfolioOutlook,monthlyAnalysis} from './src/data/parity';
import {generateOccurrences} from './src/domain/forecast';
import * as NavigationBar from 'expo-navigation-bar';
import {dailyBudget,budgetRules,budgetPrefs,saveBudgetPrefs,pocketRulePreferences,confirmLinkedSalary,previewSalaryAssociation,budgetPeriod,paydayExpenseBoundary,setPaydayExpensePeriod,eligibleSalaryCredit,estimatedPayday,rhythmRate,type BudgetRhythm,type BudgetPrefs,type PaydaySchedule,type BudgetRule} from './src/data/dailyBudget';
import {groupedCategories,isMatchable,matcherFrom,matchingCandidates,matcherApplicable,suggestedMatches,validCategory,type OperationMatcher} from './src/data/operationMatching';
import {weatherForRatio} from './src/domain/budget';
import {estimatePurchase} from './src/data/expenseEstimate';
import {sections,operationList,historyStart,normalizeSearch, type Section,type OperationMode} from './src/design/operationList';
import {movementFields,validCustomRule,customCandidates,isBankMovementCandidate,type CustomMovementRule} from './src/data/customMovementRules';
import {LiveBankPanel,type BankRefreshHandle} from './LiveBankPanel';
import {LiveRepository,openLiveRepository} from './src/data/liveBank';
import { bookOutlook, createBook, saveBookRate } from './src/data/savingsBook';
import { isCivilDate } from './src/domain/dates';
import { quinzaineStart } from './src/domain/interest';
import { bookTransfer, eraseTransfer, previewTransfer } from './src/data/bookedTransfers';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Switch, Alert, AppState, BackHandler, Keyboard, Modal, Platform, ScrollView, StyleSheet,useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg,{Path,Rect,Line,Circle} from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { planMonthly, legacyAvailable } from './src/data/monthly';
import { protectedFuture, weeklyDates, annualOutlook,nextPay } from './src/data/provisions';
import { euroPortfolio, monthlyBudgetPortfolio, isSavingsAccount, reservationView, createTestAccount, readCents } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, matchCharge } from './src/data/reconciliation';
import type { BudgetFrequency, Pocket, Transaction, RecurringForecast, ForecastOccurrence } from './src/domain/types';
import { rhythm, suggestions, envelopeFigures, saveEnvelope, resolveEnvelope, recordMatched, reassign } from './src/data/envelopes';
import type { Choice } from './src/data/envelopes';
import { goalProgress,saveGoal } from './src/data/goals';
import { inferFundsMonth } from './src/domain/period';
import { monthKeyOf, addMonths, monthEnd,addDays,dateInMonth } from './src/domain/dates';
import { annualRule, nextBoundary, frenchDate, ruleLabel, weekNames, validRule } from './src/domain/calendar';
import { formatEUR } from './src/domain/money';

import {effectiveUi,uiPreset,presetNames,presets,homeNames,navIds,navNames,customize,moveItem,accentColor,routeScope,type UiProfile,type HomeId,type NavId} from './src/design/uiProfile';
import {maskMoneyText} from './src/design/privacy';
import {Text,TextInput,View,Pressable,ThemeProvider,usePresentation} from './src/design/nativeTheme';
type NavSection=Section|'estimate'|'menu'|'plans'|'analysis'|'settings'|'budget-settings'|'matching'|'connections'|'verification'|'identity'|'movements'|'personalize';
const tabs=[{id:'home',label:'Budget'},{id:'estimate',label:'Estimer'},{id:'forecast',label:'Analyse'},{id:'menu',label:'Menu'}] as const;
function NavIcon({id,color}:{id:string;color:string}){
 if(id==='accounts'||id==='pockets'||id==='operations'||id==='plans')return <Icon name={id==='accounts'?'bank':id==='pockets'?'pockets':id==='operations'?'history':'calendar'} color={color}/>;
 const props={stroke:color,strokeWidth:2,fill:'none',strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
 return <Svg width={23} height={23} viewBox="0 0 24 24">{id==='home'?<><Path {...props} d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><Path {...props} d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><Path {...props} d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></>:id==='estimate'?<><Rect {...props} x={2} y={3} width={20} height={18} rx={2}/>{[8,12,16].map(y=><Line key={y} stroke={color} strokeWidth={1} x1={3} x2={21} y1={y} y2={y}/>)}{[[7,8],[12,8],[16,12],[11,12],[7,16],[18,16]].map(([x,y])=><Circle key={x+':'+y} cx={x} cy={y} r={1.9} fill={color}/>)}</>:id==='forecast'?<><Rect {...props} x={3} y={4} width={18} height={18} rx={2}/><Path {...props} d="M16 2v4 M8 2v4 M4 10h16"/></>:<Path {...props} d="M3 6h18 M3 12h18 M3 18h18"/>}</Svg>;
}
function today(){return parisBudgetDay();}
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
    <Text style={selected?{color:'#a5b4fc',fontWeight:'700'}:{color:'#b0b0c2'}}>{label}</Text></Pressable>;
}
function Remove({label,detail,disabled,remove,typed=false}:{label:string;detail:string;disabled:boolean;remove:()=>Promise<boolean>;typed?:boolean}){
  const [confirm,setConfirm]=useState(false),[word,setWord]=useState('');
  return confirm?<View style={s.entry}><Text>{detail}</Text>
    {typed&&<Field label="Saisis SUPPRIMER" value={word} set={setWord}/>}<Button label={'Confirmer : '+label} disabled={disabled||(typed&&word.trim()!=='SUPPRIMER')} onPress={async()=>{if(await remove())setConfirm(false)}}/>
    <Link label="Ne pas supprimer" disabled={disabled} run={()=>setConfirm(false)}/></View>:
    <Link label={label} disabled={disabled} run={()=>setConfirm(true)}/>;
}
function Toggle({label,selected,disabled,run}:{label:string;selected:boolean;disabled:boolean;run:()=>void}){return <View style={[s.row,{alignItems:'center',flexWrap:'nowrap',minHeight:48}]}><Text style={{flex:1}}>{label}</Text><Switch accessibilityLabel={label} value={selected} disabled={disabled} onValueChange={run} trackColor={{false:'#64647d',true:'#818cf8'}} thumbColor='#ebebf4'/></View>}
function IconAction({icon,label,run,selected=false,disabled=false,color='#a5b4fc'}:{icon:IconName;label:string;run:()=>void;selected?:boolean;disabled?:boolean;color?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} onPress={run} disabled={disabled} style={[s.iconButton,selected&&s.iconSelected,disabled&&{opacity:.5}]}><Icon name={icon} color={color}/></Pressable>;
}
function PocketBadge({p}:{p:Pocket}){return <View style={[s.iconButton,{borderColor:pocketColor(p),borderWidth:1}]}><Icon name={pocketSymbol(p)} color={pocketColor(p)}/></View>;}
const FormFeedback=React.createContext({error:'',light:false});
function FormScreen({title,close,saving,children}:{title:string;close:()=>void;saving:boolean;children:React.ReactNode}){
 const {error,light}=React.useContext(FormFeedback),{reduceMotion}=usePresentation();
 return <Modal visible animationType={reduceMotion?"none":"slide"} presentationStyle="fullScreen" onRequestClose={()=>{if(!saving)close()}}><SafeAreaView style={{flex:1,backgroundColor:light?'#f8fafc':'#0d0d1a'}} edges={['top','left','right','bottom']}><View style={s.header}><IconAction icon="close" label="Fermer" disabled={saving} run={close}/><Text accessibilityRole="header" style={[s.heading,{flex:1,marginLeft:12}]}>{title}</Text></View>{!!error&&<Text accessibilityRole="alert" style={s.warn}>{error}</Text>}<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>{children}</ScrollView></SafeAreaView></Modal>;
}
function CategoryPicker({data,prefs,value,set,saving}:{data:AlfredData;prefs?:BudgetPrefs;value:string;set:(v:string)=>void;saving:boolean}){
 const [expanded,setExpanded]=useState(false),[query,setQuery]=useState(''),choices=groupedCategories(data,prefs?.operationCategories,query);
 return <View style={s.field}><Text style={s.label}>Catégorie (facultatif)</Text><TextInput accessibilityLabel="Catégorie" placeholder="Sans catégorie" style={s.input} value={value} onChangeText={set} maxLength={100}/><View style={s.chips}><Link label={expanded?'Fermer les catégories':'Choisir une catégorie'} run={()=>{setExpanded(!expanded);setQuery('')}} disabled={saving}/> {!!value&&<Link label="Effacer" disabled={saving} run={()=>set('')}/>}</View>{expanded&&<><TextInput accessibilityLabel="Chercher une catégorie" placeholder="Rechercher" style={s.input} value={query} onChangeText={setQuery}/>{choices.map(g=><View key={g.name} style={{gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.values.map(x=><Radio key={x} label={x} selected={x===value} disabled={saving} run={()=>{set(x);setExpanded(false);setQuery('')}}/>)}</View></View>)}</>}</View>;
}
function Appearance({icon,color,setIcon,setColor,saving}:{icon:PocketSymbol;color:string;setIcon:(v:PocketSymbol)=>void;setColor:(v:string)=>void;saving:boolean}){
 const [show,setShow]=useState<'icon'|'color'|null>(null),[query,setQuery]=useState('');
 return <><View style={[s.row,{alignItems:'center'}]}><Text style={s.label}>Apparence</Text><View style={s.chips}><IconAction icon={icon} color={color} label="Choisir une icône" selected={show==='icon'} run={()=>setShow(x=>x==='icon'?null:'icon')}/><Pressable accessibilityRole="button" accessibilityLabel="Choisir une couleur" onPress={()=>setShow(x=>x==='color'?null:'color')} style={[s.iconButton,{backgroundColor:color},show==='color'&&s.iconSelected]}/></View></View>
 {show==='color'&&<View style={s.chips}>{pocketPalette.map(c=><Pressable key={c} accessibilityRole="radio" accessibilityLabel={'Couleur '+c} accessibilityState={{checked:color===c}} disabled={saving} onPress={()=>{setColor(c);setShow(null)}} style={[s.swatch,{backgroundColor:c,borderColor:color===c?'#ebebf4':c,borderWidth:color===c?3:1}]}/>)}</View>}
 {show==='icon'&&<><TextInput accessibilityLabel="Chercher une icône" placeholder="Rechercher une icône" style={s.input} value={query} onChangeText={setQuery}/>{groupedPocketIcons(query).map(g=><View key={g.name} style={{gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.icons.map(k=><IconAction key={k} icon={k} color={color} label={symbols[k]} selected={k===icon} disabled={saving} run={()=>{setIcon(k);setShow(null);setQuery('')}}/>)}</View></View>)}</>}</>;
}
function Progress({amount,total,color,hidden=false}:{amount:number;total:number;color:string;hidden?:boolean}){
 if(hidden)return null;
 return <View style={s.progressTrack}><View style={[s.progressFill,{backgroundColor:amount>total?'#f87171':color,width:`${progressRatio(amount,total)*100}%`}]}/></View>;
}
function confirmAction(title:string,detail:string,act:()=>Promise<boolean>,destructive=true){
 Alert.alert(title,detail,[{text:'Annuler',style:'cancel'},{text:'Confirmer',style:destructive?'destructive':'default',onPress:()=>{void act()}}]);
}
function PocketGrid({pockets,choice,set,saving,emptyLabel='Sans pochette'}:{pockets:Pocket[];choice:Choice;set:(v:Choice)=>void;saving:boolean;emptyLabel?:string}){
 return <><View style={s.chips}><IconAction icon="wallet" label={emptyLabel} selected={choice===null} disabled={saving} run={()=>set(null)}/>{pockets.map(p=><IconAction key={p.id} icon={pocketSymbol(p)} color={pocketColor(p)} label={p.name} selected={choice===p.id} disabled={saving} run={()=>set(p.id)}/>)}</View><Text style={s.muted}>{pockets.find(p=>p.id===choice)?.name??emptyLabel}</Text></>;
}
function PocketSelect({row,choice,set,saving,includeAuto=false}:{row:Row;choice:Choice;set:(v:Choice)=>void;saving:boolean;includeAuto?:boolean}){
 return <View style={s.field}>{includeAuto&&<Radio label="Choix automatique" selected={choice==='auto'} disabled={saving} run={()=>set('auto')}/>}<PocketGrid pockets={row.view.pockets} choice={choice} set={set} saving={saving}/></View>;
}
function PocketForm({row,data,day,save,saving,pocket,close,prefs}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs}&Shared){
  const key=useRef(pocket?.id??newId('pocket'));const [budgetRule,setBudgetRule]=useState<BudgetRule|undefined>(pocket?prefs.pocketRules?.[pocket.id]:undefined);
  const previous=pocket?envelopeFigures(data,pocket,day):{funded:0,spent:0,left:0};
  const [name,setName]=useState(pocket?.name??''),[budget,setBudget]=useState(pocket?euroInput(previous.funded):'');
  const [icon,setIcon]=useState<PocketSymbol>(pocket?pocketSymbol(pocket):'wallet'),[color,setColor]=useState(pocket?pocketColor(pocket):pocketPalette[0]);
  const [frequency,setFrequency]=useState<BudgetFrequency>(pocket?.budgetFrequency??(pocket?'once':'monthly'));
  const [weekly,setWeekly]=useState(pocket?.schedule?.rule.startsWith('W')?pocket.schedule.rule:'');
  const annual=pocket?.schedule?.rule.startsWith('A')?pocket.schedule.rule:'';
  const [annDay,setAnnDay]=useState(annual.slice(4,6)),[annMonth,setAnnMonth]=useState(annual.slice(1,3));
  const dated=frequency==='weekly'||frequency==='yearly';
  const rule=frequency==='weekly'?weekly:annualRule(annDay,annMonth);
  const ready=!dated||validRule(rule,frequency);
  const [words,setWords]=useState<string|null>(pocket?(pocket.merchantPatterns??[]).join(', '):null);
  const rules=words??suggestions(name).join(', '), amount=readCents(budget);
  const proposed:Pocket={id:key.current,name,color,icon,accountId:row.account.id,budgetFrequency:frequency,budgetCents:amount??0,schedule:dated&&ready?{rule,since:pocket?.schedule?.rule===rule?pocket.schedule.since:day}:undefined};
  const proposedFuture=protectedFuture(data,proposed,day),oldFuture=pocket?protectedFuture(data,pocket,day):0;
  const free=amount===null?null:row.view.unallocatedCents+Math.max(0,previous.left)+oldFuture-Math.max(0,frequency==='yearly'?previous.left:amount-previous.spent)-proposedFuture;
  return <View style={s.card}><Text style={s.heading}>{pocket?'Modifier la pochette':'Nouvelle pochette'}</Text>
    <Field label="Nom de la pochette" value={name} set={setName}/><Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
    <RulePicker value={budgetRule} set={setBudgetRule} saving={saving}/><Field label="Budget de la pochette (€)" numeric value={budget} set={setBudget}/>
    <Text style={s.label}>Fréquence du budget</Text><View style={s.chips}>{(Object.keys(rhythm) as BudgetFrequency[]).filter(k=>k!=='goal'&&k!=='once').map(k=>
      <Radio key={k} label={rhythm[k]} selected={frequency===k} disabled={saving} run={()=>setFrequency(k)}/>)}</View>
    {frequency==='once'&&<Text style={s.note}>Ancienne pochette ponctuelle conservée si tu ne changes pas la fréquence.</Text>}{frequency==='monthly'&&<Text style={s.note}>Renouvellement à la paie confirmée sur le compte de paie.</Text>}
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
      if(amount!==null&&await save(async r=>saveEnvelope(r,row.account.id,{id:key.current,name,budget:amount,frequency,calendarRule:dated?rule:undefined,words:rules.split(','),icon,color},day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,budgetRule)),'Pochette enregistrée. Aucun débit.'))close();
    }}/><Link label="Annuler" disabled={saving} run={close}/></View>;
}
function GoalForm({row,data,day,save,saving,pocket,close,prefs}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs}&Shared){
  const [budgetRule,setBudgetRule]=useState<BudgetRule|undefined>(pocket?prefs.pocketRules?.[pocket.id]:undefined);const key=useRef(pocket?.id??newId('goal')),prev=pocket?goalProgress(data,pocket,day).saved:0;
  const auto=row.account.id===data.salary?.accountId;
  const [name,setName]=useState(pocket?.name??''),[target,setTarget]=useState(pocket?euroInput(pocket.targetCents!):'');
  const [icon,setIcon]=useState<PocketSymbol>(pocket?pocketSymbol(pocket):'pig'),[color,setColor]=useState(pocket?pocketColor(pocket):pocketPalette[0]);
  const [saved,setSaved]=useState(euroInput(prev)),[step,setStep]=useState(euroInput(auto?pocket?.paydayFundingCents??0:0));
  const [words,setWords]=useState((pocket?.merchantPatterns??[]).join(', '));
  const t=readCents(target),v=readCents(saved),m=auto?readCents(step):0;
  const free=v===null?null:row.view.unallocatedCents+prev-v;
  return <View style={s.card}><Text style={s.heading}>{pocket?'Ajuster l’objectif':'Nouvel objectif d’épargne'}</Text>
    <Field label="Nom de l’objectif" value={name} set={setName}/><Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
    <RulePicker value={budgetRule} set={setBudgetRule} saving={saving}/><Field label="Somme à atteindre (€)" numeric value={target} set={setTarget}/>
    <Field label="Total à garder de côté aujourd’hui (€)" numeric value={saved} set={setSaved}/>
    <Text style={s.note}>Indique le total, pas le montant à ajouter. Le diminuer libère la différence, sans virement.</Text>
    {auto?<><Field label="À ajouter par paie confirmée (€)" numeric value={step} set={setStep}/>
      <Text style={s.note}>0 pour alimenter à la main. Les réservations s’accumulent jusqu’à la cible.</Text></>:<Text style={s.note}>Alimentation manuelle : ce compte ne reçoit pas la paie configurée.</Text>}
    <Field label="Mots à reconnaître (facultatif)" value={words} set={setWords}/>
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Disponible après : {formatEUR(free)}. Tu peux enregistrer quand même.</Text>}
    {t!==null&&v!==null&&v>t&&v!==prev&&<Text style={s.warn}>Le total réservé dépasse la cible.</Text>}
    <Button label="Enregistrer l’objectif" disabled={saving||!name.trim()||!t||v===null||m===null||(v>t&&v!==prev)} onPress={async()=>{
      if(t&&v!==null&&m!==null&&await save(async r=>saveGoal(r,row.account.id,{id:key.current,name,target:t,saved:v,step:m,words:words.split(','),icon,color},day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,budgetRule)),'Objectif enregistré. Aucun mouvement bancaire.'))close();
    }}/><Link label="Annuler" disabled={saving} run={close}/></View>;
}
async function persistPocketRule(r:LiveRepository,id:string,rule:BudgetRule|undefined){const pocketRules={...budgetPrefs(await r.getPreferencesJson()).pocketRules};if(pocketRules[id]===rule)return;if(rule)pocketRules[id]=rule;else delete pocketRules[id];await saveBudgetPrefs(r,{pocketRules});}
function RulePicker({value,set,saving}:{value:BudgetRule|undefined;set:(v:BudgetRule|undefined)=>void;saving:boolean}){return <><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(rule=><Radio key={rule??'none'} label={rule??'Aucune'} selected={rule===value} disabled={saving} run={()=>set(rule)}/>)}</View></>;}
function PocketRule({id,prefs,save,saving}:{id:string;prefs:BudgetPrefs;save:Save;saving:boolean}){
 return <RulePicker value={prefs.pocketRules?.[id]} set={rule=>{void save(r=>persistPocketRule(r,id,rule),'Règle enregistrée.')}} saving={saving}/>;
}
function PocketList(props:Shared&{prefs:BudgetPrefs;allAccounts?:boolean}){
  const [detail,setDetail]=useState<string|null>(null),[swiped,setSwiped]=useState<string|null>(null);
  const {row,data,day,saving}=props, [editor,setEditor]=useState<string|null>(null),[preview,setPreview]=useState<string|null>(null);
  const configured=props.prefs.paydaySchedule?.accountId===row.account.id?props.prefs.paydaySchedule:undefined;
  const projectedPay=configured?estimatedPayday(data,row.account.id,day,configured)?.date:undefined;
  const missingEditor=!!editor&&editor!=='new'&&editor!=='goal'&&!row.view.pockets.some(p=>p.id===editor);
  useEffect(()=>{if(missingEditor)setEditor(null)},[missingEditor]);
  return <View style={s.card}><Text style={s.heading}>{props.allAccounts?row.account.name:'Mes pochettes'}</Text>
    {!row.view.pockets.length&&!editor&&<Text>Exemples : Courses pour l’alimentation, Internet pour la box.</Text>}
    {row.view.pockets.map(p=>{const f=envelopeFigures(data,p,day),future=protectedFuture(data,p,day),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,legacyAvailable(data,p,day),projectedPay,configured?.dayOfMonth):null;
      if(p.budgetFrequency==='goal'){
        if(editor===p.id)return <FormScreen key={p.id} title="Modifier l’objectif" close={()=>setEditor(null)} saving={saving}><GoalForm pocket={p} {...props} close={()=>setEditor(null)}/></FormScreen>;
        const g=goalProgress(data,p,day,projectedPay,configured?.dayOfMonth);
        return <View key={p.id} style={s.entry}><SwipeRow open={swiped===p.id} setOpen={v=>setSwiped(v?p.id:null)} edit={()=>{setEditor(p.id);setDetail(null)}} remove={()=>confirmAction('Supprimer cet objectif ?','Les opérations réelles resteront.',()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Objectif supprimé, paiements conservés.'))} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:detail===p.id}} onPress={()=>{setSwiped(null);setDetail(x=>x===p.id?null:p.id)}} style={s.txLine}><PocketBadge p={p}/><View style={{flex:1}}><Text style={s.heading}>{p.name}</Text><Text style={s.muted}>Objectif · {formatEUR(g.target)}</Text><Progress amount={g.saved} total={g.target} color={pocketColor(p)} hidden={props.prefs.hideAmounts}/></View><Text>{detail===p.id?"▴":"▾"}</Text></Pressable></SwipeRow>{detail===p.id&&<>
          <Text style={s.label}>Déjà de côté : {formatEUR(g.saved)} · Reste à constituer : {formatEUR(g.remaining)}</Text>
          <Text>{g.step?formatEUR(g.step)+' par paie confirmée.':'Alimentation manuelle.'} {g.periods===0?'Objectif atteint.':g.periods!==null?g.periods+' paie(s) restante(s).':'Pas de date estimée.'}</Text>
          {g.estimate&&<Text style={s.note}>Atteinte estimée le {frenchDate(g.estimate)}, si les prochaines paies suivent le calendrier prévu.</Text>}
          <PocketRule id={p.id} prefs={props.prefs} save={props.save} saving={saving}/></>}</View>;
      }
      return editor===p.id?<FormScreen key={p.id} title="Modifier la pochette" close={()=>setEditor(null)} saving={saving}><PocketForm pocket={p} {...props} close={()=>setEditor(null)}/></FormScreen>:
        <View key={p.id} style={s.entry}><SwipeRow open={swiped===p.id} setOpen={v=>setSwiped(v?p.id:null)} edit={()=>{setEditor(p.id);setDetail(null)}} remove={()=>confirmAction('Supprimer cette pochette ?','Les opérations réelles resteront.',()=>props.save(r=>r.removeCreated('pocket',row.account.id,p.id),'Pochette supprimée, dépenses conservées.'))} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:detail===p.id}} onPress={()=>{setSwiped(null);setDetail(x=>x===p.id?null:p.id)}} style={s.txLine}><PocketBadge p={p}/><View style={{flex:1}}><Text style={s.heading}>{p.name}</Text><Text style={s.muted}>{p.budgetFrequency==='yearly'?'Annuel · '+formatEUR(annual?.reserved??legacyAvailable(data,p,day))+' / '+formatEUR(p.budgetCents??0)+' mis de côté':(p.budgetFrequency?rhythm[p.budgetFrequency]:'Ponctuel')+' · '+formatEUR(f.funded)}</Text><Progress amount={annual?annual.reserved:f.spent} total={p.budgetFrequency==='yearly'?p.budgetCents??0:f.funded} color={pocketColor(p)} hidden={props.prefs.hideAmounts}/></View><Text>{detail===p.id?"▴":"▾"}</Text></Pressable></SwipeRow>{detail===p.id&&<>
          {!annual&&<><Text>Dépensé sur la période : {formatEUR(f.spent)}</Text><Text style={s.label}>{f.left<0?'Budget dépassé de '+formatEUR(-f.left):'Reste dans la pochette : '+formatEUR(f.left)}</Text></>}
          {p.budgetFrequency==='weekly'&&<><Text>Utilisable cette semaine : {formatEUR(Math.max(0,f.left))}</Text><Text>Semaines à venir : {formatEUR(future)} ({weeklyDates(data,p,day).length} échéances)</Text><Text>Total mis de côté : {formatEUR(Math.max(0,f.left)+future)}</Text></>}
          {annual&&<><Text style={s.label}>Mis de côté : {formatEUR(annual.reserved)} / {formatEUR(f.funded)}</Text><Text>Provision mensuelle : {formatEUR(annual.monthly)} · échéance {frenchDate(annual.due)}</Text>{f.left>0&&legacyAvailable(data,p,day)===0&&<Text>Déjà disponible pour l’échéance passée : {formatEUR(f.left)}</Text>}{annual.saved===0&&<Text style={s.muted}>La première provision suit la confirmation de la paie.</Text>}{annual.shortfall>0&&<Text style={s.warn}>À ce rythme, il manquera {formatEUR(annual.shortfall)} à l’échéance.</Text>}</>}
          {(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly')&&(p.schedule?<>
            <Text>{ruleLabel(p.schedule.rule)} · prochain : {frenchDate(nextBoundary(p.schedule,day))}</Text>
            <Link label={preview===p.id?'Fermer l’aperçu':'Aperçu du renouvellement de '+p.name} run={()=>setPreview(preview===p.id?null:p.id)}/>
            {preview===p.id&&<Text style={s.note}>Simulation sans écriture : à la prochaine échéance, {formatEUR(f.left)} aujourd’hui → budget de {formatEUR(annual?annual.saved+legacyAvailable(data,p,day):f.funded)} {annual?'avec les sommes déjà mises de côté, hors prochaines paies.':'avant les dépenses du nouveau jour.'} Pas de cumul ni de mouvement bancaire.</Text>}
          </>:<Text style={s.warn}>Date à configurer : pas de renouvellement automatique.</Text>)}
          <PocketRule id={p.id} prefs={props.prefs} save={props.save} saving={saving}/></>}</View>})}
    {editor==='goal'?<FormScreen title="Nouvel objectif" close={()=>setEditor(null)} saving={saving}><GoalForm {...props} close={()=>setEditor(null)}/></FormScreen>:null}
    {!editor&&<Button label={props.allAccounts?'Objectif · '+row.account.name:'Ajouter un objectif d’épargne'} disabled={saving} onPress={()=>setEditor('goal')}/>}
    {editor==='new'?<FormScreen title="Nouvelle pochette" close={()=>setEditor(null)} saving={saving}><PocketForm {...props} close={()=>setEditor(null)}/></FormScreen>:!editor&&<Button label={props.allAccounts?'Pochette · '+row.account.name:'Ajouter une pochette'} disabled={saving} onPress={()=>setEditor('new')}/>}
  </View>;
}
function Expense(props:Shared){
  const {row,day,save,saving}=props;
  const [open,setOpen]=useState(false),[label,setLabel]=useState(''),[value,setValue]=useState(''),[category,setCategory]=useState('');
  const [choice,setChoice]=useState<Choice>('auto'),[adjust,setAdjust]=useState(false);
  const id=useRef(''),amount=readCents(value), result=resolveEnvelope(row.view.pockets,row.account.id,label,category,choice);
  const picked=row.view.pockets.find(p=>p.id===result.id);
  if(!open)return <Button label="Noter une dépense" disabled={saving} onPress={()=>{id.current=newId('expense');setLabel('');setValue('');setCategory('');setChoice('auto');setAdjust(false);setOpen(true)}}/>;
  return <FormScreen title={'Dépense sur '+row.account.name} close={()=>setOpen(false)} saving={saving}><View style={s.card}>
    <Field label="Libellé ou commerçant" value={label} set={setLabel}/><Field label="Montant payé (€)" numeric value={value} set={setValue}/>
    <CategoryPicker data={props.data} value={category} set={setCategory} saving={saving}/>
    {choice==='auto'&&result.matches.length===1?<Text style={s.label}>Pochette : {picked?.name} · mot reconnu : « {result.matches[0]?.term} »</Text>:
      result.ambiguous?<Text style={s.warn}>Plusieurs pochettes correspondent. Laquelle utiliser ?</Text>:
      <Text style={s.label}>{picked?'Pochette : '+picked.name:choice===null?'Sans pochette':'Aucune correspondance : dépense sans pochette.'}</Text>}
    {(adjust||result.ambiguous)?<PocketSelect row={row} choice={choice} set={setChoice} saving={saving} includeAuto/>:
      !!row.view.pockets.length&&<Link label="Changer de pochette" disabled={saving} run={()=>setAdjust(true)}/>}
    {picked&&amount!==null&&amount>Math.max(0,envelopeFigures(props.data,picked,day).left)&&<Text style={s.warn}>Cette dépense dépasse le montant utilisable. Tu peux la noter : le surplus réduit le disponible hors pochettes, pas les provisions à venir.</Text>}
    <Button label="Enregistrer la dépense" disabled={saving||!amount||!label.trim()||result.ambiguous} onPress={async()=>{
      if(amount&&await save(r=>recordMatched(r,row.account.id,label,category,amount,day,id.current,choice),'Dépense enregistrée.'))setOpen(false)
    }}/><Link label="Annuler" disabled={saving} run={()=>setOpen(false)}/></View></FormScreen>;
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
  if(!open)return <Link label="Créer un filtre" disabled={saving} run={()=>setOpen(true)}/>;
  return <View style={s.entry}><Text style={s.label}>Critère du filtre</Text>
    {!data.bankMetadata?.[tx.id]&&<Text style={s.note}>Ancien import ou service non mis à jour. Relis le compte avec métadonnées pour enrichir cette opération.</Text>}
    <Text style={s.note}>Secrets et identifiants exclus.</Text>
    <Text style={s.label}>Champ : {field} · {String(fields[field]??'')}</Text>
    <Link label={showFields?'Fermer les critères':'Choisir un critère avancé ('+Object.keys(fields).length+')'} disabled={saving} run={()=>setShowFields(!showFields)}/>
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
    <Link label="Fermer le filtre" disabled={saving} run={()=>{setOpen(false);setPreview(false)}}/>
  </View>;
}
function MarkMovementButton(props:{tx:Transaction}&Shared){
  const {tx,data,save,saving}=props;
  if(!isBankMovementCandidate(data,tx))return null;
  return <><ConfirmMovementAction label="Ignorer" saving={saving}
    detail="Confirme que c’est seulement un mouvement entre tes propres comptes ou pochettes, pas une dépense, un prélèvement ou un virement externe. L’opération sera retirée du budget, pas du solde bancaire."
    act={()=>save(r=>r.markCustomMovement(tx.id,true),'Déplacement ignoré. Solde bancaire inchangé.')}/>
    </>;
}
function BankRules({row,data,save,saving,day}:Shared){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[sample,setSample]=useState<string|null>(null);
 const rules=(data.bankMovementRules??[]).filter(r=>r.accountId===row.account.id);
 const custom=(data.customMovementRules??[]).filter(r=>r.accountId===row.account.id);
 const candidates=operationList([...data.transactions,...(data.bankInternalMovements??[])].filter(t=>isBankMovementCandidate(data,t)),row.account.id,'all',query);
 const tx=candidates.find(t=>t.id===sample);
 return <View style={s.entry}><Link label={open?'Fermer les filtres bancaires':'Filtres bancaires'} run={()=>setOpen(!open)}/>{open&&<>
 {rules.map(r=><View key={r.id} style={s.entry}><Text>{r.label} · {r.direction==='out'?'Débits':'Crédits'}</Text><ConfirmMovementAction label="Désactiver" detail="Restaurer les exclusions automatiques, sans modifier les choix manuels ?" saving={saving} act={()=>save(x=>x.removePocketMovementRule(r.id),'Règle désactivée.')}/></View>)}
 {custom.map(r=><View key={r.id} style={s.entry}><Text>{r.field==='libelle'?'Libellé':'Critère bancaire'} · {r.operator} · {r.value}</Text><ConfirmMovementAction label="Désactiver" detail="Restaurer les exclusions automatiques, sans modifier les choix manuels ?" saving={saving} act={()=>save(x=>x.removeCustomMovementRule(r.id),'Filtre désactivé.')}/></View>)}
 <Field label="Choisir une opération pour créer un filtre" value={query} set={v=>{setQuery(v);setSample(null)}}/>
 {candidates.slice(0,10).map(t=><Pressable key={t.id} accessibilityRole="button" style={[s.txLine,sample===t.id&&s.active]} onPress={()=>setSample(t.id)}><Text style={{flex:1}}>{t.label}</Text><Text>{formatEUR(t.amountCents)}</Text></Pressable>)}
 {tx&&<MetadataFilter key={tx.id} tx={tx} row={row} data={data} save={save} saving={saving} day={day}/>}
 </>}</View>;
}
function HistoryRow({tx,row,day,save,saving,data,done,prefs}:{tx:Transaction;done:()=>void;prefs:BudgetPrefs}&Shared){
 const assignment=tx.pocketAssignments[0];
 const boundary=paydayExpenseBoundary(data,tx,day);
 const [inCurrent,setInCurrent]=useState(boundary?.inCurrent);
 const [which,setWhich]=useState<Choice>(assignment?.pocketId??null),[rule,setRule]=useState<BudgetRule|undefined>(prefs.operationRules?.[tx.id]),[category,setCategory]=useState(tx.categoryId??'');
 const historical=tx.date<row.account.openingDate||data.bankHistoryOnlyIds?.includes(tx.id);
 const mayAssign=!isSavingsAccount(row.account)&&tx.amountCents<0&&tx.status==='booked'&&!historical&&tx.pocketAssignments.length<=1;
 return <FormScreen title="Modifier l’opération" close={done} saving={saving}><View style={s.card}><Text style={s.heading}>{tx.label}</Text><Text style={s.muted}>{frenchDate(tx.date)} · {row.account.name}</Text><Text style={s.amount}>{formatEUR(tx.amountCents)}</Text>
 {mayAssign&&<><Text style={s.label}>Pochette</Text><PocketSelect row={row} saving={saving} choice={which} set={setWhich}/></>}
 <Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Automatique'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View>
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 {boundary&&<><Text style={s.label}>{(boundary.event.until??'')>day?'Compter dans la période en cours ?':'Compter dans la période ouverte le '+frenchDate(boundary.event.day)+' ?'}</Text><Text style={s.muted}>Même jour que la paie, heure inconnue.</Text><View style={s.chips}><Radio label="Oui" selected={inCurrent===true} disabled={saving} run={()=>setInCurrent(true)}/><Radio label="Non · période précédente" selected={inCurrent===false} disabled={saving} run={()=>setInCurrent(false)}/></View></>}
 <Button label="Appliquer le classement" disabled={saving||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(await save(async r=>{await r.saveOperationClassification(tx.id,tx.accountId,day,mayAssign&&which!=='auto'?which:undefined,rule??null,category.trim()||null);if(boundary&&inCurrent!==undefined&&inCurrent!==boundary.inCurrent)await setPaydayExpensePeriod(r,tx.id,tx.accountId,boundary.event.day,boundary.event.month,day,inCurrent);},'Classement corrigé, aucun nouveau débit.'))done()}}/><Link label="Annuler" run={done}/>
 {tx.source==='manual'&&<ManualEdit key={tx.id} tx={tx} row={row} data={data} day={day} save={save} saving={saving} initialOpen done={done}/>}
 </View></FormScreen>;
}
function SalaryCredit({tx,data,day,save,saving,prefs,initialOpen=false}:{tx:Transaction;prefs:BudgetPrefs;initialOpen?:boolean}&Shared){
 const [open,setOpen]=useState(initialOpen),[anchor,setAnchor]=useState(String(prefs.paydaySchedule?.accountId===tx.accountId?prefs.paydaySchedule.dayOfMonth:Number(tx.date.slice(8))));
 if(!eligibleSalaryCredit(data,tx.accountId,tx.id,day))return null;
 const linked=prefs.paydaySchedule?.accountId===tx.accountId&&prefs.paydaySchedule.linkedCreditId===tx.id;
 const v=Number(anchor),valid=/^\d{1,2}$/.test(anchor)&&v>=1&&v<=31;
 let preview:ReturnType<typeof previewSalaryAssociation>|undefined,err='';
 if(open&&valid)try{preview=previewSalaryAssociation(data,tx.id,tx.accountId,day,v);}catch(e){err=(e as Error).message;}
 return <View style={s.entry}>{linked&&<Text style={s.label}>✓ Paie associée à cette opération</Text>}
 {open?<><Text>Confirme que ce crédit est ta paie. Aucun crédit bancaire ne sera ajouté.</Text>
 <Field label="Jour habituel de paie (1–31)" numeric value={anchor} set={setAnchor}/>
 {preview&&<><Text style={s.label}>{budgetMonthLabel(preview.month+'-01',null)} · {frenchDate(preview.day)} → {frenchDate(addDays(preview.until,-1))}</Text>
 {preview.kind==='already'?<Text style={s.note}>Période déjà provisionnée, pas de double réservation.</Text>:preview.kind==='repair'?<><Text style={s.note}>Corrige la date de départ à celle du crédit. Les provisions déjà effectuées sont conservées et les dépenses de la période recalculées.</Text><Text style={s.label}>Disponible après : {formatEUR(preview.available)}</Text></>:<><Text style={s.note}>Renouvelle les pochettes mensuelles sur cette période. Les dépenses après la paie restent comptées ; les débits déjà importés le même jour restent dans la période précédente.</Text>{preview.event?.annual?.map(a=><Text key={a.id}>{data.pockets.find(p=>p.id===a.id)?.name??'Annuel'} : +{formatEUR(a.amount)} mis de côté</Text>)}<Text style={s.label}>Disponible après : {formatEUR(preview.available)}</Text></>}
 </>}{err&&<Text style={s.warn}>{err}</Text>}
 <Button label={preview?.kind==='repair'?'Confirmer la correction':'Confirmer la paie et les provisions'} disabled={saving||!valid||!preview} onPress={async()=>{if(await save(r=>confirmLinkedSalary(r,tx.id,tx.accountId,day,v),'Paie associée ; provisions actualisées.'))setOpen(false)}}/>
 <Link label="Annuler" run={()=>setOpen(false)}/></>:<Link label={linked?'Gérer ma paie et les provisions':'Associer à ma paie'} run={()=>{setAnchor(String(prefs.paydaySchedule?.accountId===tx.accountId?prefs.paydaySchedule.dayOfMonth:Number(tx.date.slice(8))));setOpen(true)}}/>}
 </View>;
}
function LegacyPlans({data,rows,save,saving}:{data:AlfredData;rows:Row[];save:Save;saving:boolean}){
 const old=rows.flatMap(x=>charges(data,x.account.id));const [open,setOpen]=useState(false),[swiped,setSwiped]=useState<string|null>(null),[expanded,setExpanded]=useState<string|null>(null),[editing,setEditing]=useState<string|null>(null),[label,setLabel]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState('');
 if(!old.length)return null;
 return <View style={s.card}><Link label="Anciennes prévisions" run={()=>setOpen(!open)}/>{open&&old.map(({f,paid,choices})=><View key={f.id} style={s.entry}>
 <SwipeRow open={swiped===f.id} setOpen={v=>setSwiped(v?f.id:null)} edit={paid?undefined:()=>{setExpanded(f.id);setEditing(f.id);setLabel(f.label);setAmount(euroInput(-f.amountCents));setDate(f.startDate)}} remove={paid?undefined:()=>confirmAction('Supprimer la prévision ?','Aucun paiement ne sera effacé.',()=>save(r=>r.removeCreated('plan',f.accountId!,f.id),'Prévision supprimée.'))} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setSwiped(null);setEditing(null);setExpanded(x=>x===f.id?null:f.id)}} style={s.txLine}><Text style={{flex:1}}>{f.label} · {paid?'Payée':'À payer'}</Text><Text>{formatEUR(-f.amountCents)}</Text></Pressable></SwipeRow>
 {expanded===f.id&&<>{editing===f.id&&!paid?<><Field label="Libellé" value={label} set={setLabel}/><Field label="Montant (€)" value={amount} numeric set={setAmount}/><Field label="Date (AAAA-MM-JJ)" value={date} set={setDate}/><Button label="Enregistrer" disabled={saving||!label.trim()||!readCents(amount)||!isCivilDate(date)} onPress={async()=>{const v=readCents(amount);if(v&&await save(async r=>{const fresh=await r.loadAll(),current=charges(fresh,f.accountId!).find(x=>x.f.id===f.id),a=fresh.accounts.find(x=>x.id===f.accountId);if(!current||current.paid||!a||date<a.openingDate)throw Error('Échéance déjà rapprochée ou date invalide.');await r.updateRecurring({...current.f,label:label.trim(),amountCents:-v,startDate:date,endDate:date})},'Prévision modifiée.'))setEditing(null)}}/><Link label="Annuler" run={()=>setEditing(null)}/></>:paid?<Link label="Dissocier sans supprimer le paiement" disabled={saving} run={()=>{void save(r=>matchCharge(r,f.accountId!,f.id,paid.id,true),'Lien retiré, paiement conservé.')}}/>:choices.map(t=><Link key={t.id} disabled={saving} label={'Associer : '+t.label+' · '+t.date} run={()=>{void save(r=>matchCharge(r,f.accountId!,f.id,t.id),'Associé, aucun nouveau débit.')}}/>)}</>}
 </View>)}</View>;
}
function BankReviews({data,scope,save,saving}:{data:AlfredData;scope:string|null;save:Save;saving:boolean}){
 const [open,setOpen]=useState(false),[ignored,setIgnored]=useState(false),[expanded,setExpanded]=useState<string|null>(null);
 const items=Object.entries(data.bankReconciliation??{}).filter(([id])=>!scope||scope===id).flatMap(([accountId,state])=>state.slots.filter(s=>s.status==='pending'||s.status==='ignored').map(slot=>({accountId,state,slot})));
 const pending=items.filter(x=>x.slot.status==='pending'),ignoredCount=items.length-pending.length;
 if(!items.length)return null;
 const act=(accountId:string,slot:ReconcileSlot,choice:'associate'|'distinct'|'ignore'|'restore',target?:string)=>save(r=>r.resolveBankReview(accountId,slot.id,choice,target),choice==='ignore'?'Observation ignorée. Solde bancaire inchangé.':choice==='restore'?'Observation à vérifier.':'Rapprochement enregistré. Solde bancaire inchangé.');
 return <View style={s.card}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={s.txLine}><Text style={{flex:1,fontWeight:'600'}}>{pending.length?pending.length+' opération(s) à vérifier':'Vérifications bancaires'}</Text><Text>{open?'▴':'▾'}</Text></Pressable>
 {open&&<><Text style={s.note}>Vérifie les opérations ambiguës avec ton relevé bancaire. Aucun paiement ne sera créé ni exécuté.</Text>{ignoredCount>0&&<Link label={ignored?'Masquer les ignorées':'Voir les ignorées ('+ignoredCount+')'} run={()=>setIgnored(!ignored)}/>}
 {items.filter(x=>ignored?x.slot.status==='ignored':x.slot.status==='pending').map(({accountId,state,slot})=>{const o=slot.observation,known=[...data.transactions,...(data.bankInternalMovements??[])].filter(t=>t.accountId===accountId),matches=candidateMatches(slot,known,state.observedExternalIds);return <View key={accountId+':'+slot.id} style={s.entry}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===slot.id}} style={s.txLine} onPress={()=>setExpanded(expanded===slot.id?null:slot.id)}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{o.label}</Text><Text style={s.muted}>{o.dateSource==='transaction'?'Date de transaction à vérifier : ':o.dateSource==='value'?'Date de valeur à vérifier : ':''}{frenchDate(o.date)} · {state.accountName}{!slot.seen?' · ancienne lecture':''}</Text></View><Text style={s.amount}>{formatEUR(o.cents)}</Text><Text>{expanded===slot.id?'▴':'▾'}</Text></Pressable>
 {expanded===slot.id&&(slot.status==='ignored'?<Link label="Réintégrer pour vérification" disabled={saving} run={()=>{void act(accountId,slot,'restore')}}/>:<>{matches.length>0&&<Text style={s.muted}>Opérations existantes possibles</Text>}{matches.map(t=><Link key={t.externalId} label={'Associer : '+t.label+' · '+frenchDate(t.date)+' · '+formatEUR(t.amountCents)} disabled={saving||!slot.seen} run={()=>confirmAction('Associer cette observation ?','Aucune nouvelle opération ne sera créée.',()=>act(accountId,slot,'associate',t.externalId),false)}/>)}
 <Button label="Confirmer une opération distincte" disabled={saving||!slot.seen} onPress={()=>confirmAction('Opération distincte ?',(o.dateSource&&o.dateSource!=='booking'?'La banque ne fournit pas la date comptable. Confirme que la date affichée correspond bien à cette opération réelle. ':'')+'Confirme qu’elle existe réellement et n’est pas déjà dans Alfred. Le solde communiqué par la banque ne sera pas débité une seconde fois.',()=>act(accountId,slot,'distinct'),false)}/>
 <Link label="Ignorer cette observation" disabled={saving} run={()=>confirmAction('Ignorer cette observation ?','Elle restera consultable et pourra être réintégrée à la vérification.',()=>act(accountId,slot,'ignore'),false)}/></>)}</View>})}</>}
 </View>;
}
function PendingLine({row,account,run}:{row:PendingDisplay;account?:string;run?:()=>void}){
 const content=<><Text style={s.muted}>{row.date?frenchDate(row.date):'—'}</Text><View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={2} style={s.label}>{row.label||'Sans libellé'}</Text><Text style={s.muted}>En attente{row.stale?' · non vérifiée':''}{account?' · '+account:''}</Text></View><Text style={s.amount}>{formatEUR(row.cents)}</Text></>;
 return run?<Pressable accessibilityRole="button" onPress={run} style={[s.txLine,s.listItem]}>{content}</Pressable>:<View style={[s.txLine,s.listItem]}>{content}</View>;
}
/** Classification rules are not bank identity reconciliation: they never join or
 * duplicate postings; a matched new debit retains its real bank reference. */
function MatcherEditor({example,existing,row,data,day,prefs,save,saving,close}:{example?:Transaction;existing?:OperationMatcher;prefs:BudgetPrefs;close:()=>void}&Shared){
 const ruleId=useRef(existing?.id??newId('matcher'));
 const [pocket,setPocket]=useState<Choice>(existing?existing.pocketId:example?.pocketAssignments[0]?.pocketId??null);
 const [rule,setRule]=useState<BudgetRule|undefined>(existing?.budgetRule??(example?prefs.operationRules?.[example.id]:undefined));
 const [category,setCategory]=useState(existing?.category??example?.categoryId??''),[test,setTest]=useState(false),[apply,setApply]=useState(!existing&&!!example&&isMatchable(data,example));
 let draft:OperationMatcher|undefined;
 try{if(pocket!=='auto')draft=existing?{...existing,pocketId:pocket,budgetRule:rule,category:category.trim()||undefined}:example?matcherFrom(data,example,ruleId.current,day,pocket,rule,category.trim()||undefined):undefined;}catch{}
 const matching=draft?data.transactions.filter(t=>matchingCandidates(data,t,[{...draft!,enabled:true}],true).length):[];
 return <FormScreen title={existing?'Modifier un rapprochement':'Nouveau rapprochement'} close={close} saving={saving}><View style={s.card}>
 <Text style={s.heading}>{existing?.label??example?.label}</Text><Text style={s.muted}>{row.account.name} · {draft?.criterion==='mandate'?'Mandat SEPA reconnu':'Libellé exact normalisé'}</Text>
 {example&&<Text style={s.amount}>{formatEUR(example.amountCents)} · {frenchDate(example.date)}</Text>}
 <Text style={s.label}>Pochette</Text><PocketSelect row={row} saving={saving} choice={pocket} set={setPocket}/>
 <Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Automatique'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View>
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 <Text style={s.muted}>Même compte, montant variable. En cas de conflit, Alfred te demandera de vérifier.</Text>
 {example&&!existing&&isMatchable(data,example)&&<Toggle label="Classer aussi cette opération" selected={apply} disabled={saving} run={()=>setApply(!apply)}/>}
 <Link label={test?'Masquer le test':'Tester sur l’historique ('+matching.length+')'} disabled={saving||!draft} run={()=>setTest(!test)}/>
 {test&&<>{matching.slice(0,15).map(t=><View key={t.id} style={s.row}><Text style={{flex:1}}>{frenchDate(t.date)} · {t.label}</Text><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></View>)}{matching.length>15&&<Text style={s.muted}>… et {matching.length-15} autres.</Text>}</>}
 <Button label="Enregistrer" disabled={saving||!draft||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(draft&&await save(r=>r.saveOperationMatcher(draft!,day,apply),'Rapprochement enregistré.'))close()}}/>
 <Link label="Annuler" disabled={saving} run={close}/>
 </View></FormScreen>;
}
function MatchingPage({data,rows,day,prefs,save,saving,scope}:{data:AlfredData;rows:Row[];day:string;prefs:BudgetPrefs;save:Save;saving:boolean;scope:string|null}){
 const rules=prefs.operationMatchers??[],[query,setQuery]=useState(''),[choose,setChoose]=useState(false),[example,setExample]=useState<Transaction|null>(null),[editing,setEditing]=useState<OperationMatcher|null>(null),[limit,setLimit]=useState(30);
 const allowed=new Set(rows.filter(r=>!scope||r.account.id===scope).map(r=>r.account.id));
 const suggestions=suggestedMatches(data,rules).filter(x=>allowed.has(x.example.accountId));
 const debits=operationList(data.transactions.filter(t=>allowed.has(t.accountId)&&isMatchable(data,t,true)),null,'all',query).filter(t=>t.amountCents<0);
 const currentRow=rows.find(r=>r.account.id===(editing?.accountId??example?.accountId));
 const close=()=>{setExample(null);setEditing(null);setChoose(false)};
 const persist=async(next:OperationMatcher[])=>save(r=>saveBudgetPrefs(r,{operationMatchers:next}),'Rapprochements actualisés.');
 return <>
 <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Rapprochements automatiques</Text><IconAction icon="plus" label="Créer un rapprochement" disabled={saving} run={()=>{setChoose(true);setQuery('');setLimit(30)}}/></View>
 {!rules.some(r=>allowed.has(r.accountId))&&<Text style={s.muted}>Aucune règle. Choisis un débit pour classer les prochains.</Text>}
 {rules.filter(r=>allowed.has(r.accountId)).map(r=><View key={r.id} style={s.entry}><View style={s.row}><View style={{flex:1}}><Text style={s.label}>{r.label}</Text><Text style={s.muted}>{rows.find(x=>x.account.id===r.accountId)?.account.name} · {data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette'}{r.category?' · '+r.category:''}</Text></View><IconAction icon="edit" label={'Modifier '+r.label} disabled={saving} run={()=>setEditing(r)}/><IconAction icon="close" label={'Supprimer '+r.label} color="#f87171" disabled={saving} run={()=>confirmAction('Supprimer ce rapprochement ?','Les opérations déjà classées restent inchangées.',()=>persist(rules.filter(x=>x.id!==r.id)))}/></View><Toggle label="Actif" selected={r.enabled} disabled={saving} run={()=>{void persist(rules.map(x=>x.id===r.id?{...x,enabled:!x.enabled}:x))}}/></View>)}
 </View>
 {suggestions.length>0&&<View style={s.card}><Text style={s.cardTitle}>Récurrences repérées</Text>{suggestions.slice(0,12).map(({example:t,count})=><Pressable key={t.id} accessibilityRole="button" onPress={()=>setExample(t)} style={s.txLine}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{rows.find(x=>x.account.id===t.accountId)?.account.name} · {count} opérations</Text></View><Icon name="plus"/></Pressable>)}</View>}
 {(prefs.matchingReviewIds??[]).some(id=>data.transactions.some(t=>t.id===id&&allowed.has(t.accountId)))&&<View style={s.card}><Text style={s.cardTitle}>À vérifier</Text>{(prefs.matchingReviewIds??[]).map(id=>{const t=data.transactions.find(x=>x.id===id&&allowed.has(x.accountId));if(!t)return null;return <View key={id} style={s.entry}><Text style={s.label}>{t.label} · {formatEUR(t.amountCents)}</Text>{matchingCandidates(data,t,rules).filter(r=>matcherApplicable(data,t,r)).map(r=><Button key={r.id} label={'Appliquer : '+(data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette')+(r.budgetRule?' · '+r.budgetRule:'')+(r.category?' · '+r.category:'')} disabled={saving} onPress={()=>confirmAction('Confirmer le classement ?',r.label,()=>save(repo=>repo.resolveOperationMatching(id,r.id,day),'Rapprochement confirmé.'),false)}/>)}<Link label="Conserver le classement actuel" disabled={saving} run={()=>{void save(repo=>repo.resolveOperationMatching(id,null,day),'Vérification terminée.')}}/></View>})}</View>}
 {choose&&!example&&!editing&&<FormScreen title="Choisir une opération" close={close} saving={saving}><View style={s.card}><TextInput accessibilityLabel="Rechercher un débit" placeholder="Netflix, abonnement…" style={s.input} value={query} onChangeText={v=>{setQuery(v);setLimit(30)}}/>{debits.slice(0,limit).map(t=><Pressable key={t.id} accessibilityRole="button" style={s.txLine} onPress={()=>setExample(t)}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{frenchDate(t.date)} · {rows.find(x=>x.account.id===t.accountId)?.account.name}</Text></View><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></Pressable>)}{!debits.length&&<Text>Aucun débit correspondant.</Text>}{debits.length>limit&&<Link label="Afficher plus" run={()=>setLimit(limit+30)}/>}</View></FormScreen>}
 {currentRow&&(example||editing)&&<MatcherEditor key={editing?.id??example!.id} example={example??undefined} existing={editing??undefined} row={currentRow} data={data} day={day} prefs={prefs} save={save} saving={saving} close={close}/>}
 </>;
}
function History(props:Shared&{rows:Row[];prefs:BudgetPrefs;initialTx:string|null;scope:string|null}){
 const {data,save,saving,rows}=props;
 const [mode,setMode]=useState<OperationMode>('all'),[query,setQuery]=useState(''),[swiped,setSwiped]=useState<string|null>(props.initialTx),[editing,setEditing]=useState<string|null>(null),[salaryEditor,setSalaryEditor]=useState<string|null>(null),
 [limit,setLimit]=useState(()=>props.initialTx?Math.max(25,operationList(data.transactions,null,'all','').findIndex(t=>t.id===props.initialTx)+1):25);
 const [focused,setFocused]=useState(props.initialTx);const scope=props.scope;const [period,setPeriod]=useState<'all'|30|60|90|'month'>('all'),[explicitMonth,setMonth]=useState<string|null>(null),[group,setGroup]=useState(''),[filters,setFilters]=useState(false),[search,setSearch]=useState(false);
 const month=displayedMonth(props.day,explicitMonth),included=rows.filter(x=>!scope||x.account.id===scope),allowed=new Set(included.map(x=>x.account.id));
 const owned=(mode==='ignored'?data.bankInternalMovements??[]:data.transactions).filter(t=>allowed.has(t.accountId));
 const names=Object.fromEntries(included.flatMap(x=>x.view.pockets.map(p=>[p.id,p.name])));
 const validGroup=!group||(group.startsWith('p:')?Object.hasOwn(names,group.slice(2)):owned.some(t=>t.categoryId===group.slice(2)));
 useEffect(()=>{if(!validGroup)setGroup('')},[validGroup]);
 const txs=operationList(owned,scope,mode,query,names,typeof period==='number'?historyStart(props.day,period):undefined).filter(t=>(period!=='month'||t.date.startsWith(month+'-'))&&(!group||!validGroup||(group.startsWith('p:')?t.pocketAssignments.some(x=>x.pocketId===group.slice(2)):t.categoryId===group.slice(2))));
 const provisional=useMemo(()=>pendingDisplay(data),[data]);
 const pendingRows=provisional.filter(t=>allowed.has(t.accountId)&&(mode==='ignored'?t.ignored:!t.ignored)&&(mode==='debits'?t.cents<0:mode==='credits'?t.cents>=0:true)&&(!group||!validGroup)&&(period==='all'||!!t.date&&(period==='month'?t.date.startsWith(month+'-'):t.date>=historyStart(props.day,period)))&&(!query||normalizeSearch([t.label,t.date??'',t.date?.split('-').reverse().join('/')??''].join(' ')).includes(normalizeSearch(query))));
 const pendingUnavailable=included.filter(x=>data.bankPending?.[x.account.id]?.status==='unavailable');
 const pendingBooked=included.some(x=>pendingRows.some(t=>t.accountId===x.account.id)&&['ITBD','CLBD'].includes(data.bankBalanceReferences?.[x.account.id]?.balanceType??''));
 const reset=()=>{setFocused(null);setEditing(null);setSalaryEditor(null);setSwiped(null);setLimit(25);};
 const modes:[OperationMode,string][]=[['all','Tout'],['debits','Débits'],['credits','Crédits'],['ignored','Ignorés']];
 return <View style={s.card}><View style={[s.row,{alignItems:'center'}]}><Text style={s.cardTitle}>{mode==='ignored'?'Opérations ignorées':'Relevé'}</Text><View style={{flexDirection:'row',gap:4}}><IconAction icon="search" label="Rechercher" selected={search||!!query} run={()=>{setSearch(!search);if(search){setQuery('');reset();}}}/><IconAction icon="filter" label="Filtres" selected={filters||mode!=='all'||period!=='all'||!!group} run={()=>setFilters(!filters)}/></View></View>
 {search&&<TextInput accessibilityLabel="Rechercher une opération" placeholder="Rechercher" style={s.input} value={query} onChangeText={v=>{setQuery(v);reset()}}/>}
 {filters&&<View style={s.entry}>
 <Text style={s.muted}>Type</Text><View style={s.chips}>{modes.map(([id,label])=><Radio key={id} label={label} selected={mode===id} disabled={saving} run={()=>{setMode(id);setGroup('');reset()}}/>)}</View>
 <Text style={s.muted}>Période</Text><View style={s.chips}>{(['all',30,60,90,'month'] as const).map(p=><Radio key={p} label={p==='all'?'Tout':p==='month'?'Mois':p+' j'} selected={period===p} disabled={saving} run={()=>{setPeriod(p);reset()}}/>)}</View>
 {period==='month'&&<View style={s.row}><Link label="‹" run={()=>{setMonth(addMonths(month,-1));reset()}}/><Text>{budgetMonthLabel(month+'-01',null)}</Text><Link label="›" disabled={month>=monthKeyOf(props.day)} run={()=>{setMonth(addMonths(month,1)>=monthKeyOf(props.day)?null:addMonths(month,1));reset()}}/></View>}
 {mode!=='ignored'&&<><Text style={s.muted}>Pochette / catégorie</Text><View style={s.chips}><PocketGrid pockets={included.flatMap(r=>r.view.pockets)} choice={group.startsWith('p:')?group.slice(2):null} set={v=>{setGroup(v?'p:'+v:'');reset()}} saving={saving} emptyLabel="Toutes les pochettes"/>{groupedCategories({...data,transactions:owned}).map(g=>({name:g.name,values:g.values.filter(c=>owned.some(t=>t.categoryId===c))})).filter(g=>g.values.length>0).map(g=><View key={g.name} style={{width:'100%',gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.values.map(c=><Radio key={c} label={c} selected={group==='c:'+c} disabled={saving} run={()=>{setGroup('c:'+c);reset()}}/>)}</View></View>)}</View></>}
 <Link label="Réinitialiser" run={()=>{setMode('all');setPeriod('all');setMonth(null);setGroup('');setQuery('');reset()}}/></View>}
 {focused&&<View style={s.row}><Text style={s.muted}>Opération sélectionnée</Text><Link label="Tout le relevé" run={()=>{setFocused(null);setSwiped(null);setLimit(25)}}/></View>}
 {pendingUnavailable.length>0&&<Text style={s.muted}>En attente non vérifiées : {pendingUnavailable.map(x=>x.account.name).join(', ')}.</Text>}
 {pendingRows.length>0&&<><Text style={s.muted}>En attente · non comptabilisées{pendingBooked?' · solde comptabilisé non anticipé':''}</Text>{pendingRows.filter(t=>!focused||t.id===focused).slice(0,limit).map(t=><PendingLine key={t.id} row={t} account={rows.find(x=>x.account.id===t.accountId)?.account.name}/>)}</>}
 {focused&&!txs.some(t=>t.id===focused)&&!pendingRows.some(t=>t.id===focused)&&<Text style={s.note}>Cette opération a changé ou n’est plus disponible. Ouvre le relevé complet.</Text>}
 {!focused&&!txs.length&&!pendingRows.length&&<Text style={s.muted}>Aucune opération{pendingUnavailable.length?' comptabilisée':''}.</Text>}
 {txs.filter(t=>!focused||t.id===focused).slice(0,limit).map(t=>{const account=rows.find(x=>x.account.id===t.accountId)!;const ignored=mode==='ignored';
 const local=t.source==='manual'&&!t.accountId.startsWith('eb:');
 const canEdit=!ignored&&t.status==='booked',salaryEligible=!!eligibleSalaryCredit(data,t.accountId,t.id,props.day),pocket=account.view.pockets.find(p=>p.id===t.pocketAssignments[0]?.pocketId);
 const canIgnore=isBankMovementCandidate(data,t);
 const canRemove=local&&!t.forecastOccurrenceId&&!t.payConfirmed;
 const chooseEdit=canEdit?()=>{setSalaryEditor(null);setEditing(t.id)}:undefined;
 const chooseRemove=canIgnore?()=>confirmAction(ignored?'Réintégrer cette opération ?':'Ignorer cette opération ?',ignored?'Le solde bancaire ne change pas.':'Confirme un mouvement entre tes propres comptes ou pochettes, pas une dépense ou un virement externe. Il sera retiré du budget, pas du solde bancaire.',()=>save(r=>r.markCustomMovement(t.id,!ignored),ignored?'Opération réintégrée.':'Déplacement ignoré. Solde bancaire inchangé.'),false):canRemove?()=>confirmAction('Supprimer la saisie manuelle ?','Seule l’écriture locale sera retirée ; aucun mouvement bancaire.',()=>save(r=>t.amountCents>0?eraseManualCredit(r,t.id):r.removeCreated('expense',account.account.id,t.id),'Saisie supprimée.')):undefined;
 return <View key={t.id} style={s.listItem}>
 <SwipeRow tapToReveal open={swiped===t.id} setOpen={v=>{setSwiped(v?t.id:null);if(v){setEditing(null);setSalaryEditor(null)}}} edit={chooseEdit} remove={chooseRemove} removeLabel={canIgnore?(ignored?'Réintégrer':'Ignorer'):'Supprimer'} extra={salaryEligible&&!ignored?{name:'pay',label:'Paie',icon:'wallet',run:()=>{setEditing(null);setSalaryEditor(t.id)}}:undefined} disabled={saving}>
 <Pressable accessibilityRole="button" accessibilityState={{expanded:swiped===t.id}} onPress={()=>{setEditing(null);setSalaryEditor(null)}} disabled={saving} style={s.txLine}><Text style={s.muted}>{t.date.slice(8)}/{t.date.slice(5,7)}</Text><View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={2} style={s.label}>{t.label||'Sans libellé'}</Text><Text style={s.muted}>{account.account.name}</Text></View>{pocket&&<View accessibilityLabel={'Pochette '+pocket.name}><Icon name={pocketSymbol(pocket)} color={pocketColor(pocket)}/></View>}<Text style={[s.amount,t.amountCents>0&&{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text></Pressable></SwipeRow>
 {editing===t.id&&<HistoryRow key={t.id} {...props} row={account} tx={t} done={()=>setEditing(null)}/>} {salaryEditor===t.id&&<SalaryCredit tx={t} {...props} row={account} key={t.id} initialOpen/>}</View>})}
 {!focused&&(txs.length>limit||pendingRows.length>limit)&&<Link label="Afficher plus" run={()=>setLimit(limit+25)}/>}</View>;
}
function PayPeriod({row,data,day,save,saving,prefs}:Shared&{prefs:BudgetPrefs}) {
  const accountId=row.account.id, current=monthKeyOf(day), next=addMonths(current,1);
  const monthly=row.view.pockets.filter(p=>p.budgetFrequency==='monthly');
  const latest=(data.renewals??[]).filter(e=>e.accountId===accountId).sort((a,b)=>b.month.localeCompare(a.month))[0];
  const [mode,setMode]=useState<'closed'|'preview'|'undo'>('closed');
  const [month,choose]=useState(()=>inferFundsMonth(day));
  const monthLabel=(m:string)=>['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][Number(m.slice(5))-1]+' '+m.slice(0,4);
  const configured=prefs.paydaySchedule?.accountId===accountId?prefs.paydaySchedule.dayOfMonth:undefined;
  const defaultUntil=configured?dateInMonth(addMonths(monthKeyOf(day),1),configured):nextPay(day);
  const [until,changeUntil]=useState(defaultUntil);
  useEffect(()=>{setMode('closed');choose(inferFundsMonth(day));changeUntil(defaultUntil);},[day,defaultUntil]);
  const dated=row.view.pockets.filter(p=>p.schedule&&(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly'));
  const goals=row.view.pockets.filter(p=>p.budgetFrequency==='goal'&&(p.paydayFundingCents??0)>0);
  if(!monthly.length&&!dated.length&&!goals.length&&!latest)return null;
  const lines=monthly.map(p=>({p,...envelopeFigures(data,p,day)}));
  const upgrade=latest&&!latest.until&&latest.month===month;
  const blocked=!upgrade&&!!latest&&(latest.month>=month||latest.day>=day);
  let linkedPreview:ReturnType<typeof previewSalaryAssociation>|undefined,linkedError='';
  const linkedId=prefs.paydaySchedule?.accountId===accountId?prefs.paydaySchedule.linkedCreditId:undefined;
  const linkedCredit=linkedId?eligibleSalaryCredit(data,accountId,linkedId,day):undefined;
  if(linkedCredit&&configured){try{linkedPreview=previewSalaryAssociation(data,linkedCredit.id,accountId,day,configured);}catch(e){linkedError=(e as Error).message;}}
  let after=data,err='';
  if(mode==='preview'&&!blocked&&!linkedPreview)try{const e=planMonthly(data,accountId,day,month,until);if(e)after={...data,renewals:[...(data.renewals??[]).filter(x=>x.month!==e.month||x.accountId!==accountId),e]};}catch(e){err=(e as Error).message;}
  const newAvailable=reservationView(after,accountId,day).unallocatedCents;
  return <View style={s.card}><Text style={s.heading}>De paie à paie · {row.account.name}</Text>
    {latest&&<Text>Période confirmée : {monthLabel(latest.month)}.</Text>}
    {mode==='closed'?<>
      {!!(monthly.length+dated.length+goals.length)&&<Button label={linkedPreview?.kind==='repair'?'Corriger la date de paie':'Ma paie est arrivée'} disabled={saving||linkedPreview?.kind==='already'||(!linkedPreview&&!!latest?.until&&latest.day===day)} onPress={()=>{choose(inferFundsMonth(day));changeUntil(defaultUntil);setMode('preview')}}/>}
      {latest&&!latest.until&&!!dated.length&&<Link label="Provisionner la paie déjà confirmée" run={()=>{choose(latest.month);changeUntil(defaultUntil);setMode('preview')}}/>}
      {latest&&<Link label="Annuler la dernière confirmation" run={()=>setMode('undo')} disabled={saving}/>}
    </>:mode==='preview'&&linkedPreview?<>
      <Text style={s.label}>{monthLabel(linkedPreview.month)} · {frenchDate(linkedPreview.day)} → {frenchDate(addDays(linkedPreview.until,-1))}</Text>
      <Text>{linkedPreview.kind==='repair'?'Corrige la date de départ sur le crédit associé, sans renouveler les provisions.':'Renouvelle les pochettes à la date du crédit associé à ta paie.'}</Text>
      <Text style={s.label}>Disponible après : {formatEUR(linkedPreview.available)}</Text>
      <Button label={linkedPreview.kind==='repair'?'Confirmer la correction':'Confirmer le renouvellement'} disabled={saving||linkedPreview.kind==='already'} onPress={async()=>{if(configured&&linkedCredit&&await save(r=>confirmLinkedSalary(r,linkedCredit.id,accountId,day,configured),'Paie actualisée, solde bancaire inchangé.'))setMode('closed');}}/>
      <Link label="Annuler" disabled={saving} run={()=>setMode('closed')}/>
    </>:mode==='preview'?<>
      {linkedError&&<Text style={s.note}>Le crédit précédemment associé ne peut pas ouvrir cette période. Associe la nouvelle opération de paie ou confirme une période manuelle.</Text>}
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

function ExpenseEstimator({data,rows,day,accountId,saving,goal,schedule,unit}:{data:AlfredData;rows:Row[];day:string;accountId:string|null;saving:boolean;goal:number;schedule?:PaydaySchedule;unit?:BudgetRhythm}){
  const [pocketId,choosePocket]=useState<string|null>(null),[amount,setAmount]=useState('');
  useEffect(()=>choosePocket(null),[accountId]);
  const target=rows.find(x=>x.account.id===accountId);
  const selected=target?.view.pockets.find(p=>p.id===pocketId);
  const value=readCents(amount);
  let result:ReturnType<typeof estimatePurchase>|null=null,error='';
  if(target&&value!==null&&value>0)try{result=estimatePurchase(data,target.account.id,selected?.id??null,value,day,schedule)}catch(e){error=e instanceof Error?e.message:'Estimation indisponible.'}
  if(!target)return <View style={s.card}><Text>Choisis le compte utilisé pour cette estimation.</Text></View>;
  return <View style={s.card}><Text accessibilityRole="header" style={s.heading}>Estimer une dépense</Text>

    <Field label="Montant envisagé (€)" numeric value={amount} set={setAmount}/>
    <Text style={s.label}>Financement</Text>
    <PocketGrid pockets={target.view.pockets} choice={selected?.id??null} set={choosePocket} saving={saving} emptyLabel="Hors pochettes"/>
    {!!amount&&value===null&&<Text style={s.warn}>Indique un montant en euros valide.</Text>}
    {!!error&&<Text style={s.warn}>{error}</Text>}
    {result&&<View style={s.entry}><Text style={s.muted}>Reste à vivre après la dépense</Text><Text style={[s.heroAmount,result.after.available<0&&{color:'#f87171'}]}>{formatEUR(result.after.available)}</Text><Text style={s.muted}>Avant : {formatEUR(result.before.available)} · Variation : {formatEUR(result.after.available-result.before.available)}</Text>
      {result.pocket&&<><Text style={s.label}>{result.pocket.name} : {formatEUR(result.pocket.after)} restants</Text>{result.pocket.overflow>0&&<Text style={s.warn}>Dépassement : {formatEUR(result.pocket.overflow)}.</Text>}</>}
      {result.after.real<0&&<Text style={s.warn}>Le solde simulé devient négatif.</Text>}
      {result.after.available<0&&<Text style={s.warn}>Le disponible devient négatif.</Text>}
      {result.daily&&<View style={s.row}><Text>{result.afterWeather?.icon} {result.afterWeather?.label}</Text><Text style={s.amount}>{formatEUR(rhythmRate(unit==='week'?result.after.available/result.daily.days:result.daily.after,unit))} / {unit==='week'?'sem.':'j'}</Text></View>}
      <Text style={s.muted}>Simulation uniquement</Text><Link label="Effacer" run={()=>setAmount('')}/>
    </View>}
  </View>;
}
const donutColors=(light:boolean):Record<BudgetSliceLabel,string>=>({
 Besoins:'#00d4ff',Envies:'#ffff78','Épargne':'#00ff88',Dette:light?'#7b8496':'#9292a2','À classer':'#818cf8',Reste:light?'#e7e9ef':'#343447'
});
function ChartRing({slices,total,label,amount,caption,background}:{slices:{id:string;amount:number;color:string}[];total:number;label:string;amount:number;caption:string;background:string}){
 const circ=2*Math.PI*70;let cumulative=0;
 const segments=slices.filter(x=>x.amount>0&&total>0).map(x=>{const length=x.amount/total*circ,offset=-cumulative;cumulative+=length;return {...x,length,offset};});
 return <View style={{alignItems:'center',gap:12}}><View style={{width:200,height:200,alignItems:'center',justifyContent:'center'}}>
 <Svg width={200} height={200} viewBox="0 0 200 200">
 <Circle cx={100} cy={100} r={70} stroke={background} strokeWidth={28} fill="none"/>
 {segments.map(x=><Circle key={x.id} cx={100} cy={100} r={70} stroke={x.color} strokeWidth={26} fill="none" strokeDasharray={[x.length,circ]} strokeDashoffset={x.offset} transform="rotate(-90 100 100)"/>)}
 </Svg><View pointerEvents="none" style={{position:'absolute',top:77,alignItems:'center',width:116}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={[s.amount,amount<0&&{color:'#f87171'}]}>{formatEUR(amount)}</Text><Text style={s.muted}>{caption}</Text><Text numberOfLines={1} style={s.muted}>{label}</Text></View>
 </View></View>;
}
function BudgetDonutPage({data,day,prefs,onPockets,scope}:{data:AlfredData;day:string;prefs:BudgetPrefs;onPockets:(account:string)=>void;scope:string}){
 const [selected,setSelected]=useState<BudgetSliceLabel|null>(null);
 const v=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,scope),colors=donutColors(!!prefs.lightTheme);
 const selection=v.slices.find(x=>x.label===selected)??v.slices.find(x=>x.label==='Reste')!;
 const detail=selected&&selected!=='Reste',used=new Set<string>();
 const details=(v.ruleDetails[selection.label]??[]).map((x,i)=>{const unique=validColor(x.color)&&!used.has(x.color)?x.color:pocketPalette.find(c=>!used.has(c))??pocketPalette[i%pocketPalette.length]!;used.add(unique);return {...x,color:unique};});
 const segments=v.slices.filter(x=>x.label!=='Reste').map(x=>({id:x.label,amount:x.amount,color:colors[x.label]}));
 return <View style={{gap:8}}>
 {prefs.hideAmounts?<Text style={s.note}>Montants masqués.</Text>:<>
 {detail?<View style={{gap:8}}><Link label="‹ Répartition" run={()=>setSelected(null)}/>
 <ChartRing slices={details} total={selection.amount} amount={selection.amount} caption={selection.amount>0?'100 %':'Aucun montant'} label={selection.label} background={colors.Reste}/>
 <View style={s.row}><Text style={s.muted}>Réserve : {formatEUR(selection.reserved)}</Text><Text style={s.muted}>Dépensé : {formatEUR(selection.spent)}</Text></View>
 {details.map(x=><View key={x.id} style={[s.txLine,{minHeight:36,paddingVertical:4}]}><View style={{width:10,height:10,borderRadius:5,backgroundColor:x.color}}/><View style={{flex:1,minWidth:0}}><Text>{x.label}</Text><Text style={s.muted}>{x.kind==='pocket'?'Pochette':'Catégorie · hors pochettes'}</Text></View><Text style={s.amount}>{formatEUR(x.amount)}</Text></View>)}
 {!details.length&&<Text style={s.note}>Aucun montant dans cette règle pour ce cycle.</Text>}
 </View>:v.total>0?<ChartRing slices={segments} total={v.total} amount={selection.amount} caption={selection.percent===null?'Déficit':selection.percent+' %'} label={selection.label} background={colors.Reste}/>:<View style={{alignItems:'center',gap:4}}><Text style={[s.amount,v.remaining<0&&{color:'#f87171'}]}>{formatEUR(v.remaining)}</Text><Text style={s.muted}>{v.remaining<0?'Reste négatif':'Données indisponibles'}</Text></View>}
 {!detail&&<View style={{gap:4}}>{v.slices.map(x=><Pressable key={x.label} accessibilityRole="button" accessibilityState={{selected:selected===x.label}} onPress={()=>setSelected(old=>old===x.label?null:x.label)} style={[s.txLine,{minHeight:36,paddingVertical:4},selected===x.label&&s.active]}><View style={{width:10,height:10,borderRadius:5,backgroundColor:colors[x.label]}}/><Text style={{flex:1}}>{x.label}</Text><Text style={[s.amount,x.amount<0&&{color:'#f87171'}]}>{formatEUR(x.amount)}</Text></Pressable>)}</View>}
 {v.remaining<0&&<Text style={s.warn}>Réserves supérieures au solde. Le déficit est exclu du cercle.</Text>}
 {!!v.uncategorized&&<Text style={s.muted}>Des montants restent à classer.</Text>}
 <Text style={s.muted}>Depuis le {frenchDate(v.from)} : dépenses réalisées + réserves restantes + reste.</Text>
 </>}
 <Link label="Voir les pochettes →" run={()=>onPockets(scope)}/></View>;
}
function BudgetDonut(props:{data:AlfredData;day:string;prefs:BudgetPrefs;onPockets:(account:string)=>void}){
 const rows=monthlyBudgetPortfolio(props.data,props.day).rows;
 const scopes=rows.map(r=>({id:r.account.id,name:r.account.name}));
 const [width,setWidth]=useState(0),[page,setPage]=useState(0),{reduceMotion}=usePresentation();
 const ref=useRef<ScrollView>(null);
 const go=(i:number)=>{const index=Math.max(0,Math.min(scopes.length-1,i));setPage(index);ref.current?.scrollTo({x:index*width,animated:!reduceMotion});};
 useEffect(()=>{if(page>=scopes.length)go(0)},[scopes.length,page]);
 if(!scopes.length)return null;
 return <View style={s.card}><Text style={s.cardTitle}>Répartition du cycle</Text><View style={s.row}><Link label="‹" disabled={!page} run={()=>go(page-1)}/><Text style={{flex:1,textAlign:'center',fontWeight:'600'}}>{scopes[page]?.name??scopes[0]?.name} · {Math.min(page+1,scopes.length)}/{scopes.length}</Text><Link label="›" disabled={page>=scopes.length-1} run={()=>go(page+1)}/></View>
 <View onLayout={e=>{const w=e.nativeEvent.layout.width;if(w!==width){setWidth(w);setPage(0);}}}>{width>0&&<ScrollView key={width} ref={ref} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={e=>setPage(Math.max(0,Math.min(scopes.length-1,Math.round(e.nativeEvent.contentOffset.x/width))))}>{scopes.map(x=><View key={x.id} style={{width,paddingHorizontal:1}}><BudgetDonutPage {...props} scope={x.id}/></View>)}</ScrollView>}</View>
 </View>;
}
function DailyBudgetCard({row,data,day,prefs,onPay,save,saving}:Shared&{prefs:BudgetPrefs;onPay:()=>void}){
 const [detail,setDetail]=useState(false),v=dailyBudget(data,row.account.id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule),unit=prefs.budgetRhythm??'day';
 return <View style={s.meteo}><Text style={s.muted}>Météo · {row.account.name}</Text><Pressable accessibilityRole="button" accessibilityLabel="Détails et paliers de la météo budgétaire" accessibilityState={{expanded:detail}} onPress={()=>setDetail(!detail)} style={[s.row,{minHeight:44,alignItems:'center'}]}><Text style={[s.weatherBadge,{color:prefs.hideAmounts?'#a5b4fc':v.weather?.color??'#a5b4fc'}]}>{prefs.hideAmounts?'Météo':v.weather? v.weather.icon+' '+v.weather.label:'Météo'}</Text><Text style={[s.amount,v.margin!==null&&v.margin<0&&{color:'#f87171'}]}>{v.margin===null?'—':formatEUR(rhythmRate(unit==='week'&&v.days?v.available/v.days:v.margin,unit))+' / '+(unit==='week'?'sem.':'j')}</Text></Pressable>
 {detail&&<View style={s.entry}><View style={s.chips}>{(['day','week'] as const).map(x=><Radio key={x} label={x==='day'?'Jour':'Semaine'} selected={unit===x} disabled={saving} run={()=>{void save(r=>saveBudgetPrefs(r,{budgetRhythm:x}),'Rythme enregistré.')}}/>)}</View>{unit==='week'&&<Text style={s.muted}>Rythme moyen sur sept jours, pas une enveloppe supplémentaire.</Text>}<Text style={s.muted}>{row.account.name} · {v.days??'—'} jour(s) restant(s){v.payday?' · paie le '+frenchDate(v.payday):''}</Text>
 {!prefs.hideAmounts&&v.goalMet!==null&&<Text style={v.goalMet?s.note:s.warn}>{v.goalMet?'Objectif journalier tenable':'Autonomie estimée : '+v.runway+' j'}</Text>}
 {!prefs.hideAmounts&&v.weather?.ratio!==null&&v.weather&&<Text style={s.muted}>{Math.round(v.weather.ratio*100)} % du rythme initial {v.initialSource==='linked'?'(paie reçue)':'(estimé)'}</Text>}
 {v.initialPace===null&&<Text style={s.muted}>Budget initial à définir.</Text>}
 {(!v.payday||v.cycleKind==='calendar')&&<Link label="Configurer ma paie" run={onPay}/>}
 {([[-1,'< 0 %'],[.1,'0–20 %'],[.3,'20–50 %'],[.6,'50–80 %'],[1,'80–110 %'],[1.2,'≥ 110 %']] as const).map(([ratio,label])=>{const w=weatherForRatio(ratio,ratio<0?-1:1);return <View key={label} style={s.row}><Text style={{color:w.color}}>{w.icon} {w.label}{!prefs.hideAmounts&&v.weather?.label===w.label?' ✓':''}</Text><Text>{label}</Text></View>})}
 {!prefs.hideAmounts&&v.initialPace!==null&&v.days!==null&&<Text style={s.note}>Rythme de départ : {formatEUR(rhythmRate(v.initialPace,unit))}/{unit==='week'?'sem.':'j'}. Dépense aujourd’hui à rythme constant : {formatEUR(Math.max(0,Math.floor(v.available-v.initialPace*(v.days-1))))}.</Text>}
 </View>}</View>;
}
function DailyGoalSettings({prefs,save,saving}:{prefs:BudgetPrefs;save:Save;saving:boolean}){
 const [edit,setEdit]=useState(false),[goal,setGoal]=useState(String(prefs.dailyGoalEuros));
 const value=Number(goal),valid=/^\d+$/.test(goal.trim())&&Number.isSafeInteger(value)&&value>=0&&Number.isSafeInteger(value*100);
 return <View style={s.card}><Text style={s.cardTitle}>Objectif quotidien</Text><Text style={s.amount}>{prefs.dailyGoalEuros?prefs.dailyGoalEuros+' €/j':'Non défini'}</Text>{edit?<><Field label="Montant en euros (0 = désactivé)" numeric value={goal} set={setGoal}/><Button label="Enregistrer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{dailyGoalEuros:value}),'Objectif enregistré.'))setEdit(false)}}/><Link label="Annuler" run={()=>setEdit(false)}/></>:<IconAction icon="edit" label="Modifier l’objectif" run={()=>{setGoal(String(prefs.dailyGoalEuros));setEdit(true)}}/>}</View>;
}
function SalaryPanel({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
  const salary=data.salary,[edit,setEdit]=useState(false),[id,setId]=useState(''),[amount,setAmount]=useState(''),[payDay,setPayDay]=useState('');
  const receiver=rows.find(x=>x.account.id===salary?.accountId),v=readCents(amount),nDay=Number(payDay),dayValid=/^\d{1,2}$/.test(payDay)&&nDay>=1&&nDay<=31;
  return <View style={s.card}><Text style={s.heading}>Ma paie</Text>
    <Text>{receiver&&salary?receiver.account.name+' · '+formatEUR(salary.monthlyCents)+' nets en moyenne par mois.'+(prefs.paydaySchedule?.accountId===salary.accountId?' · le '+prefs.paydaySchedule.dayOfMonth:' · jour de paie à définir.'):'Choisis une fois le compte qui reçoit ta paie.'}</Text>
    {edit?<><Text style={s.label}>Compte de paie</Text>{rows.map(x=><Radio key={x.account.id} label={x.account.name} selected={id===x.account.id} disabled={saving} run={()=>{setId(x.account.id);setPayDay(prefs.paydaySchedule?.accountId===x.account.id?String(prefs.paydaySchedule.dayOfMonth):'')}}/>)}
      <Field label="Salaire net mensuel moyen (€)" value={amount} numeric set={setAmount}/><Field label="Jour habituel de paie (1–31)" value={payDay} numeric set={setPayDay}/><Text style={s.note}>31 = dernier jour du mois. Associe la paie réelle dans Opérations.</Text>
      <Text style={s.note}>Estimation uniquement.</Text>
      <Button label="Enregistrer ma paie" disabled={saving||v===null||!rows.some(r=>r.account.id===id)||!dayValid} onPress={async()=>{if(v!==null&&await save(async r=>{const current=budgetPrefs(await r.getPreferencesJson()).paydaySchedule;await r.setSalary({accountId:id,monthlyCents:v});await saveBudgetPrefs(r,{paydaySchedule:{accountId:id,dayOfMonth:nDay,...(current?.accountId===id&&current.linkedCreditId?{linkedCreditId:current.linkedCreditId}:{})}})},'Réglages de paie enregistrés.'))setEdit(false)}}/>
      <Link label="Annuler" disabled={saving} run={()=>setEdit(false)}/></>:
      <Link label={salary?'Modifier les réglages de paie':'Configurer ma paie'} disabled={saving} run={()=>{setId(receiver?.account.id??(rows.length===1?rows[0]!.account.id:''));setAmount(salary?euroInput(salary.monthlyCents):'');setPayDay(prefs.paydaySchedule&&prefs.paydaySchedule.accountId===salary?.accountId?String(prefs.paydaySchedule.dayOfMonth):'');setEdit(true)}}/>}
    {receiver&&salary&&!edit&&<>
      <PayPeriod key={receiver.account.id} row={receiver} data={data} day={day} save={save} saving={saving} prefs={prefs}/>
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
 return open?<FormScreen title="Revenu reçu" close={()=>setOpen(false)} saving={saving}><View style={s.card}><Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" numeric value={amount} set={setAmount}/><Field label="Date (AAAA-MM-JJ)" value={date} set={setDate}/>
 <Button label="Enregistrer" disabled={saving||!v||!name.trim()||!isCivilDate(date)||date<row.account.openingDate||date>day} onPress={async()=>{if(v&&await save(r=>recordManualCredit(r,row.account.id,name,v,date,day,id.current),'Revenu enregistré.'))setOpen(false)}}/><Link label="Annuler" run={()=>setOpen(false)}/></View></FormScreen>:
 <Button label="Noter un revenu" disabled={saving} onPress={()=>{id.current=newId('credit');setName('');setAmount('');setDate(day);setOpen(true)}}/>;
}
function ManualEdit({tx,day,save,saving,initialOpen=false,done}:Shared&{tx:Transaction;initialOpen?:boolean;done?:()=>void}){
 const [open,setOpen]=useState(initialOpen),[name,setName]=useState(tx.label),[category,setCategory]=useState(tx.categoryId??''),[amount,setAmount]=useState(euroInput(Math.abs(tx.amountCents))),[date,setDate]=useState(tx.date);
 if(tx.source!=='manual'||tx.accountId.startsWith('eb:'))return null;
 const locked=!!(tx.forecastOccurrenceId||tx.pocketAssignments.length||tx.payConfirmed),v=signedInputCents(amount,tx.amountCents);
 return open?<View style={s.entry}><Field label="Libellé" value={name} set={setName}/>
 {!locked&&<><Field label="Montant (€)" numeric value={amount} set={setAmount}/><Field label="Date (AAAA-MM-JJ)" value={date} set={setDate}/></>}
 {locked&&<Text style={s.note}>Dissocie la pochette/prévision pour modifier date ou montant.</Text>}
 <Button label="Enregistrer" disabled={saving||v===null||!v||!name.trim()||!isCivilDate(date)||date>day} onPress={async()=>{if(v!==null&&await save(r=>editManualOperation(r,tx.id,name,category,v,date,day),'Opération modifiée.')){setOpen(false);done?.()}}}/>
 <Link label="Annuler" run={()=>{setOpen(false);done?.()}}/></View>:initialOpen?null:<Link label="Modifier l’opération" run={()=>{setName(tx.label);setCategory(tx.categoryId??'');setAmount(euroInput(Math.abs(tx.amountCents)));setDate(tx.date);setOpen(true)}}/>;
}
const signedInputCents=(x:string,sign:number)=>{const a=readCents(x);return a===null?null:a*Math.sign(sign)};
function FlowEditor({data,rows,day,save,saving,existing,close}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;existing?:RecurringForecast;close:()=>void}){
 const id=useRef(existing?.id??newId('flow')),[account,setAccount]=useState(existing?.accountId??(rows.length===1?rows[0]!.account.id:'')),[kind,setKind]=useState<'income'|'expense'>(existing?.kind==='expense'?'expense':'income'),[name,setName]=useState(existing?.label??''),[value,setValue]=useState(existing?euroInput(Math.abs(existing.amountCents)):''),[start,setStart]=useState(existing?.startDate??day),[repeat,setRepeat]=useState(!!existing&&existing.startDate!==existing.endDate),[end,setEnd]=useState(existing?.endDate===existing?.startDate?'':existing?.endDate??''),[months,setMonths]=useState<number[]>(existing?.activeMonths??[]);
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
 const [edit,setEdit]=useState<RecurringForecast|'new'|null>(null),[expanded,setExpanded]=useState(''),[all,setAll]=useState(false),[swiped,setSwiped]=useState<string|null>(null);
 const plans=extras(data).filter(f=>rows.some(r=>r.account.id===f.accountId)),horizon=monthEnd(addMonths(monthKeyOf(day),prefs.forecastHorizonMonths));
 return <><View style={s.card}><Text style={s.heading}>Revenus et dépenses prévus</Text><Text style={s.muted}>Hors pochettes · sans mouvement réel</Text><Button label="Ajouter" disabled={saving||!rows.length} onPress={()=>setEdit('new')}/></View>
 {edit&&<FlowEditor data={data} rows={rows} day={day} save={save} saving={saving} existing={edit==='new'?undefined:edit} close={()=>setEdit(null)}/>}
 {!plans.length&&<Text style={s.note}>Aucune prévision.</Text>}
 {plans.map(f=>{const occurrences=generateOccurrences(f,f.startDate,horizon>f.startDate?horizon:f.startDate);
 const linked=data.transactions.concat(data.bankInternalMovements??[]).some(t=>t.forecastOccurrenceId?.startsWith(f.id+'@'));
 const near=occurrences.filter(o=>o.date>=addDays(day,-90));
 const displayed=all?occurrences:(near.length?near.slice(0,8):occurrences.slice(-3));
 return <View key={f.id} style={s.card}><SwipeRow open={swiped===f.id} setOpen={v=>setSwiped(v?f.id:null)} edit={!linked?()=>setEdit(f):undefined} remove={!linked?()=>confirmAction('Supprimer la prévision ?','Aucune opération réelle ne sera effacée.',()=>save(r=>eraseCashflow(r,f.id),'Prévision supprimée.')):undefined} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setSwiped(null);setExpanded(x=>x===f.id?'':f.id);setAll(false)}} style={s.txLine}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{f.label}</Text><Text style={s.muted}>{rows.find(r=>r.account.id===f.accountId)?.account.name} · {f.startDate===f.endDate?frenchDate(f.startDate):'Récurrent'}</Text></View><Text style={s.amount}>{formatEUR(f.amountCents)}</Text><Text>›</Text></Pressable></SwipeRow>
 {expanded===f.id&&<>{displayed.map(o=><FlowOccurrence key={o.id} o={o} data={data} day={day} save={save} saving={saving} prefs={prefs}/>)}{occurrences.length>displayed.length&&<Link label={all?'Voir moins':'Toutes les échéances'} run={()=>setAll(!all)}/>}

 {f.startDate!==f.endDate&&f.startDate<=day&&(!f.endDate||f.endDate>day)&&<ConfirmMovementAction label="Arrêter la récurrence" detail="Conserver l’historique rapproché, arrêter les échéances futures ?" saving={saving} act={()=>save(r=>stopCashflow(r,f.id,day),"Récurrence arrêtée.")}/>}
 {linked&&<Text style={s.note}>Historique rapproché conservé.</Text>}</>}
 </View>})}</>;
}
function ForecastChart({values,light}:{values:number[];light:boolean}){
 if(!values.length)return null;
 const low=Math.min(0,...values),high=Math.max(0,...values),span=high-low||1;
 const y=(v:number)=>110-100*(v-low)/span, px=(i:number)=>values.length===1?150:10+280*i/(values.length-1);
 const d=values.map((v,i)=>(i?'L':'M')+px(i)+' '+y(v)).join(' ');
 return <Svg width="100%" height={120} viewBox="0 0 300 120" accessibilityLabel="Évolution du disponible prévisionnel"><Line x1={10} x2={290} y1={y(0)} y2={y(0)} stroke={light?'#94a3b8':'#64647d'} strokeDasharray="4 4"/><Path d={d} stroke={light?'#4338ca':'#818cf8'} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round"/>{values.map((v,i)=><Circle key={i} cx={px(i)} cy={y(v)} r={3} fill={v<0?'#f87171':'#818cf8'}/>)}</Svg>;
}
function Outlook({data,day,save,saving,prefs,onPlans,account}:{data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs;onPlans:()=>void;account:string|null}){
 const [open,setOpen]=useState(''),[custom,setCustom]=useState(false),[horizon,setHorizon]=useState(String(prefs.forecastHorizonMonths)),[help,setHelp]=useState(false);
 const n=Number(horizon),valid=/^\d+$/.test(horizon)&&n>=1&&n<=24;
 let projected:ReturnType<typeof portfolioOutlook>=[],err='';try{projected=portfolioOutlook(data,day,prefs.forecastHorizonMonths,prefs.paydaySchedule).map(m=>{const rows=account?m.rows.filter(r=>r.id===account):m.rows;return {...m,rows,available:rows.reduce((n,r)=>n+r.available,0)}})}catch{err='Prévision indisponible.'}
 return <View style={s.card}><Text style={s.cardTitle}>Prévisionnel · disponible estimé</Text>{account&&!data.accounts.some(a=>a.id===account&&!a.excludedFromBudget&&!isSavingsAccount(a))&&<Text style={s.muted}>Ce compte est hors budget mensuel.</Text>}
 <View style={s.chips}>{[3,6,12,24].map(x=><Radio key={x} label={x+' m'} selected={x===prefs.forecastHorizonMonths} disabled={saving} run={()=>{void save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:x}),'Horizon enregistré.')}}/>)}</View>
 {custom?<><Field label="Nombre de mois (1–24)" numeric value={horizon} set={setHorizon}/><Button label="Appliquer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:n}),'Horizon enregistré.'))setCustom(false)}}/></>:<Link label="Durée personnalisée" run={()=>{setHorizon(String(prefs.forecastHorizonMonths));setCustom(true)}}/>}
 {!prefs.hideAmounts&&!!projected.length&&<ForecastChart values={projected.map(m=>m.available)} light={!!prefs.lightTheme}/>}
 {projected.map(m=><View key={m.month} style={s.listItem}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===m.month}} onPress={()=>setOpen(x=>x===m.month?'':m.month)} style={s.txLine}><Text style={{flex:1}}>{budgetMonthLabel(m.month+'-01',null)}</Text><Text style={[s.amount,m.available<0&&{color:'#f87171'}]}>{formatEUR(m.available)}</Text><Text>›</Text></Pressable>{open===m.month&&m.rows.map(r=><View key={r.id} style={s.row}><Text>{r.name}</Text><Text style={s.amount}>{formatEUR(r.available)}{r.extra?' · prév. '+formatEUR(r.extra):''}</Text></View>)}</View>)}
 {!!err&&<Text style={s.warn}>{err}</Text>}
 <Link label="Gérer les revenus et dépenses prévus" run={onPlans}/><Link label={help?'Masquer l’aide':'Hypothèses'} run={()=>setHelp(!help)}/>{help&&<Text style={s.note}>Solde disponible actuel + paies estimées − provisions prévues + opérations hors pochettes non rapprochées. Autres comptes stables hors prévisions saisies. Aucun intérêt futur ajouté, aucun mouvement réel ; échéances dépassées à rapprocher dans Revenus et dépenses prévus.</Text>}</View>;
}
function MonthlyAnalysis({data,day,prefs,account}:{data:AlfredData;day:string;prefs:BudgetPrefs;account:string|null}){
 const [offset,setOffset]=useState(0),[by,setBy]=useState<'pockets'|'categories'|'rules'>('pockets');
 const period=budgetPeriod(data,day,prefs.paydaySchedule,offset),month=period.month,a=monthlyAnalysis(data,month,account,day,prefs.pocketRules,prefs.operationRules,period);
 return <View style={s.card}><Text style={s.cardTitle}>Synthèse du cycle</Text><View style={s.row}><Link label="‹" disabled={offset>=120} run={()=>setOffset(x=>x+1)}/><Text style={s.heading}>{budgetMonthLabel(month+'-01',null)}</Text><Link label="›" disabled={offset===0} run={()=>setOffset(x=>Math.max(0,x-1))}/></View><Text style={s.muted}>{frenchDate(period.from)} → {frenchDate(addDays(period.end,-1))} · {period.calendar?'mois civil':period.estimated?'estimé':'confirmé'}</Text>

 <View style={s.row}><Text>Entrées</Text><Text style={[s.amount,{color:'#34d399'}]}>{formatEUR(a.income)}</Text></View><View style={s.row}><Text>Sorties</Text><Text style={s.amount}>{formatEUR(a.expense)}</Text></View><View style={s.row}><Text>Flux net</Text><Text style={s.amount}>{formatEUR(a.net)}</Text></View>
 <Text style={s.muted}>{a.count} opérations · hors déplacements internes</Text>
 <View style={s.chips}><Radio label="Pochettes" selected={by==='pockets'} disabled={false} run={()=>setBy('pockets')}/><Radio label="Catégories" selected={by==='categories'} disabled={false} run={()=>setBy('categories')}/><Radio label="Règles" selected={by==='rules'} disabled={false} run={()=>setBy('rules')}/></View>
 {a[by].map(x=><View key={x.label} style={s.entry}><View style={s.row}><Text>{x.label}</Text><Text style={s.amount}>{formatEUR(x.cents)}</Text></View>{!prefs.hideAmounts&&<View style={{height:6,borderRadius:5,backgroundColor:'#292843',overflow:'hidden'}}><View style={{width:((a.expense?Math.min(100,x.cents/a.expense*100):0)+'%') as `${number}%`,height:6,backgroundColor:'#818cf8'}}/></View>}</View>)}
 </View>;
}
function HomeSummary({data,day,prefs,account,open}:{data:AlfredData;day:string;prefs:BudgetPrefs;account:string|null;open:()=>void}){const period=budgetPeriod(data,day,prefs.paydaySchedule,0),a=monthlyAnalysis(data,period.month,account,day,prefs.pocketRules,prefs.operationRules,period);return <View style={s.card}><Text style={s.cardTitle}>Synthèse du cycle</Text><Text style={s.muted}>{data.accounts.find(x=>x.id===account)?.name??'Tous les comptes du budget'}</Text><View style={s.row}><Text>Entrées</Text><Text style={s.amount}>{formatEUR(a.income)}</Text></View><View style={s.row}><Text>Sorties</Text><Text style={s.amount}>{formatEUR(a.expense)}</Text></View><Link label="Analyse" run={open}/></View>}
function HomeProjection({data,day,prefs,account,open}:{data:AlfredData;day:string;prefs:BudgetPrefs;account:string|null;open:()=>void}){let value:ReturnType<typeof portfolioOutlook>=[];try{value=portfolioOutlook(data,day,Math.min(3,prefs.forecastHorizonMonths),prefs.paydaySchedule)}catch{}return <View style={s.card}><Text style={s.cardTitle}>Disponible estimé</Text><Text style={s.muted}>{data.accounts.find(x=>x.id===account)?.name??'Tous les comptes du budget'}</Text>{value.map(m=><View key={m.month} style={s.row}><Text>{budgetMonthLabel(m.month+'-01',null)}</Text><Text style={s.amount}>{formatEUR(account?m.rows.filter(r=>r.id===account).reduce((sum,r)=>sum+r.available,0):m.available)}</Text></View>)}{!value.length&&<Text style={s.note}>Prévision indisponible.</Text>}<Link label="Analyse" run={open}/></View>}
function PersonalizePanel({profile,save,saving,done}:{profile:UiProfile;save:Save;saving:boolean;done:()=>void}){
 const [draft,setDraft]=useState(profile),[part,setPart]=useState<'home'|'nav'|'display'|'behavior'>('home');
 const patch=(p:Partial<Omit<UiProfile,'version'|'preset'>>)=>setDraft(x=>customize(x,p));
 const changeBlock=(id:HomeId,delta:Partial<Pick<UiProfile['blocks'][number],'visible'|'collapsed'>>)=>patch({blocks:draft.blocks.map(b=>b.id===id?{...b,...delta}:b)});
 const toggleNav=(id:NavId)=>patch({nav:draft.nav.includes(id)?draft.nav.filter(x=>x!==id):[...draft.nav,id]});
 const previewColor=accentColor(draft.accent,draft.theme==='light');
 return <><View style={s.card}><Text style={s.cardTitle}>Profils</Text><View style={s.chips}>{presets.map(p=><Radio key={p} label={presetNames[p]} selected={draft.preset===p} disabled={saving} run={()=>setDraft(p==='custom'?{...draft,preset:'custom'}:uiPreset(p,{lightTheme:draft.theme==='light',hideAmounts:draft.hideAmounts,hideNavLabels:draft.hideNavLabels}))}/>)}</View>
 <Text style={s.muted}>Aucune modification de tes données ni des calculs.</Text><View style={{padding:10,borderRadius:12,backgroundColor:draft.theme==='light'?'#f8fafc':'#242435',gap:5}}>{draft.blocks.filter(b=>b.visible).map(b=><View key={b.id} style={{padding:6,borderRadius:6,borderWidth:1,borderColor:previewColor}}><Text style={{color:draft.theme==='light'?'#0f172a':'#ebebf4'}}>{homeNames[b.id]}{b.collapsed?' ▾':''}</Text></View>)}<View style={{flexDirection:'row',justifyContent:'space-around',gap:5}}>{draft.nav.map(n=><NavIcon key={n} id={n} color={previewColor}/>)}<NavIcon id="menu" color={previewColor}/></View></View>
 <Text style={s.muted}>Aperçu de la disposition</Text></View>
 <View style={s.card}><View style={s.chips}>{([['home','Accueil'],['nav','Navigation'],['display','Affichage'],['behavior','Comportement']] as const).map(([id,label])=><Radio key={id} label={label} selected={part===id} disabled={saving} run={()=>setPart(id)}/>)}</View>
 {part==='home'&&draft.blocks.map((b,i)=><View key={b.id} style={s.entry}><Toggle label={homeNames[b.id]} selected={b.visible} disabled={saving||b.id==='budget'} run={()=>changeBlock(b.id,{visible:!b.visible})}/>{b.visible&&<View style={s.chips}><Link label="Monter ↑" disabled={saving||i===0} run={()=>patch({blocks:moveItem(draft.blocks,i,-1)})}/><Link label="Descendre ↓" disabled={saving||i===draft.blocks.length-1} run={()=>patch({blocks:moveItem(draft.blocks,i,1)})}/>{b.id!=='budget'&&<Radio label="Replié" selected={b.collapsed} disabled={saving} run={()=>changeBlock(b.id,{collapsed:!b.collapsed})}/>}</View>}</View>)}
 {part==='nav'&&<><Text style={s.muted}>Budget et Menu restent accessibles. Choisis 1 ou 2 autres onglets.</Text>{navIds.map(n=><Toggle key={n} label={navNames[n]} selected={draft.nav.includes(n)} disabled={saving||n==='home'||(draft.nav.includes(n)?draft.nav.length<=2:draft.nav.length>=3)} run={()=>toggleNav(n)}/>)}{draft.nav.map((n,i)=><View key={n} style={s.row}><Text>{navNames[n]}</Text><View style={s.chips}><Link label="↑" disabled={saving||i===0} run={()=>patch({nav:moveItem(draft.nav,i,-1)})}/><Link label="↓" disabled={saving||i===draft.nav.length-1} run={()=>patch({nav:moveItem(draft.nav,i,1)})}/></View></View>)}<Text style={s.label}>Au démarrage</Text><View style={s.chips}>{navIds.map(n=><Radio key={n} label={navNames[n]} selected={draft.start===n} disabled={saving} run={()=>patch({start:n})}/>)}</View></>}
 {part==='display'&&<><Text style={s.label}>Thème</Text><View style={s.chips}>{([['dark','Sombre'],['light','Clair'],['system','Système']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.theme===x} disabled={saving} run={()=>patch({theme:x})}/>)}</View><Text style={s.label}>Accent</Text><View style={s.chips}>{([['indigo','Violet'],['teal','Turquoise'],['blue','Bleu']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.accent===x} disabled={saving} run={()=>patch({accent:x})}/>)}</View><Text style={s.label}>Densité</Text><View style={s.chips}>{([['compact','Compacte'],['normal','Normale'],['airy','Aérée']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.density===x} disabled={saving} run={()=>patch({density:x})}/>)}</View><Toggle label="Masquer les montants" selected={draft.hideAmounts} disabled={saving} run={()=>patch({hideAmounts:!draft.hideAmounts})}/><Text style={s.muted}>Les champs financiers nécessaires à la saisie restent lisibles.</Text><Toggle label="Masquer les libellés de navigation" selected={draft.hideNavLabels} disabled={saving} run={()=>patch({hideNavLabels:!draft.hideNavLabels})}/><Toggle label="Animations de navigation réduites" selected={draft.reduceMotion} disabled={saving} run={()=>patch({reduceMotion:!draft.reduceMotion})}/></>}
 {part==='behavior'&&<><Text style={s.label}>Compte par défaut à la navigation</Text><View style={s.chips}>{([['shared','Conserver le choix'],['main','Principal'],['all','Tous']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.scope===x} disabled={saving} run={()=>patch({scope:x})}/>)}</View><Text style={s.muted}>Les liens contextualisés restent prioritaires. Le compte de paie ne change pas.</Text><Text style={s.label}>Transactions récentes</Text><View style={s.chips}>{Array.from({length:10},(_,i)=>i+1).map(n=><Radio key={n} label={String(n)} selected={draft.recent===n} disabled={saving} run={()=>patch({recent:n})}/>)}</View></>}
 </View><View style={s.card}><Button label="Appliquer mon profil" disabled={saving} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{uiProfile:draft}),'Présentation enregistrée.'))done()}}/><Link label="Annuler" disabled={saving} run={done}/><Link label="Restaurer Alfred actuel" disabled={saving} run={()=>setDraft(uiPreset('current',{hideAmounts:draft.hideAmounts}))}/></View></>;
}
function HomeFrame({block,children}:{block:UiProfile['blocks'][number];children:React.ReactNode}){const [open,setOpen]=useState(!block.collapsed);return open?<>{block.collapsed&&<Link label={homeNames[block.id]+' ▴'} run={()=>setOpen(false)}/>}{children}</>:<View style={s.card}><Link label={homeNames[block.id]+' ▾'} run={()=>setOpen(true)}/></View>;}
async function patchCurrentAccount(r:LiveRepository,id:string,patch:Partial<AlfredData['accounts'][number]>){const fresh=(await r.loadAll()).accounts.find(a=>a.id===id);if(!fresh)throw Error('Compte introuvable.');await r.updateAccount({...fresh,...patch});}
function AccountDisplay({row,data,save,saving,prefs}:Shared&{prefs:BudgetPrefs}){
 const [edit,setEdit]=useState(false),[name,setName]=useState(row.account.name);
 const hidden=(prefs.hiddenAccountIds??[]).includes(row.account.id),other=data.bankBalanceReferences?.[row.account.id]?.balanceType==='OTHR';
 return <>
 {data.salary?.accountId===row.account.id&&<Text style={s.note}>Compte de paie · indépendant du compte principal.</Text>}
 {row.account.type==='checking'&&<Toggle label="Compte principal · navigation" selected={prefs.mainAccountId===row.account.id} disabled={saving||prefs.mainAccountId===row.account.id} run={()=>{void save(r=>saveBudgetPrefs(r,{mainAccountId:row.account.id}),'Compte principal enregistré.')}}/>}
 {row.account.id.startsWith('eb:')&&<View style={s.entry}><Text style={s.muted}>Type de compte</Text><View style={s.chips}>{(['checking','bank_savings'] as const).map(type=><Radio key={type} label={type==='checking'?'Courant':'Épargne'} selected={type==='bank_savings'?isSavingsAccount(row.account):!isSavingsAccount(row.account)} disabled={saving} run={()=>{if((type==='bank_savings')===isSavingsAccount(row.account))return;confirmAction('Changer le type de compte ?',type==='bank_savings'?'Le solde ne financera plus le budget mensuel. Les données restent intactes.':'Le solde sera inclus dans le budget mensuel. À utiliser seulement pour un compte courant.',()=>save(r=>patchCurrentAccount(r,row.account.id,{type}),'Type de compte enregistré.'),false)}}/>)}</View></View>}
 {!row.account.id.startsWith('eb:')&&isSavingsAccount(row.account)&&data.accounts.some(a=>a.id.startsWith('eb:')&&!a.archivedAt&&isSavingsAccount(a))&&<Toggle label="Livret déjà synchronisé · exclure ce doublon du total" selected={(prefs.duplicateSavingsIds??[]).includes(row.account.id)} disabled={saving} run={()=>{const was=(prefs.duplicateSavingsIds??[]).includes(row.account.id);const duplicateSavingsIds=was?(prefs.duplicateSavingsIds??[]).filter(id=>id!==row.account.id):[...(prefs.duplicateSavingsIds??[]),row.account.id];confirmAction(was?'Réintégrer le livret manuel au total ?':'Ce livret manuel représente-t-il le même compte que le livret bancaire connecté ?','Les écritures et le solde d’origine resteront consultables.',()=>save(r=>saveBudgetPrefs(r,{duplicateSavingsIds}),'Total épargne mis à jour.'),false)}}/>}
 <Toggle label="Afficher sur Budget"  selected={!hidden} disabled={saving} run={()=>{const hiddenAccountIds=hidden?(prefs.hiddenAccountIds??[]).filter(id=>id!==row.account.id):[...(prefs.hiddenAccountIds??[]),row.account.id];void save(r=>saveBudgetPrefs(r,{hiddenAccountIds}),'Affichage enregistré.')}}/>
 {!isSavingsAccount(row.account)&&<Toggle label="Inclure dans le budget disponible" selected={!row.account.excludedFromBudget} disabled={saving} run={()=>{const change=()=>save(r=>patchCurrentAccount(r,row.account.id,{excludedFromBudget:!row.account.excludedFromBudget}),'Budget mis à jour.');if(other&&row.account.excludedFromBudget)confirmAction('Ce solde est-il bien de l’argent disponible ?', 'La banque indique un solde OTHR sans nature garantie. Compare-le au solde en espèces de ta banque. N’inclus pas la valeur de titres ou placements.',change,false);else void change()}}/>}
 {other&&<Text style={s.note}>OTHR : solde fourni par la banque, nature non précisée. Vérifie qu’il s’agit de liquidités avant de l’inclure.</Text>}
 {edit?<><Field label="Nom du compte" value={name} set={setName}/><Button label="Enregistrer" disabled={saving||!name.trim()||name.length>130} onPress={async()=>{if(await save(r=>patchCurrentAccount(r,row.account.id,{name:name.trim()}),'Compte renommé.'))setEdit(false)}}/><Link label="Annuler" run={()=>setEdit(false)}/></>:<Link label="Renommer" run={()=>{setName(row.account.name);setEdit(true)}}/>}</>;
}
function AccountSelector({rows,selected,allowAll,expanded,onExpand,onPick,saving,onLayout}:{rows:Row[];selected:string|null;allowAll:boolean;expanded:boolean;onExpand:()=>void;onPick:(id:string)=>void;saving:boolean;onLayout:(height:number)=>void}){
 const label=allowAll?'Compte':'Compte utilisé',name=rows.find(r=>r.account.id===selected)?.account.name??(allowAll?'Tous les comptes':'Choisir un compte');
 const choices=[...(allowAll?[null]:[]),...rows.map(r=>r.account.id)];
 return <View style={s.accountBar} onLayout={e=>onLayout(e.nativeEvent.layout.height)}>
  <Pressable accessibilityRole="button" accessibilityLabel={label+' : '+name} accessibilityState={{expanded}} disabled={saving} onPress={onExpand} style={s.accountPicker}><View style={{flex:1}}><Text style={s.muted}>{label}</Text><Text style={s.label} numberOfLines={1}>{name}</Text></View><Text>{expanded?'▴':'▾'}</Text></Pressable>
  {expanded&&<ScrollView style={{maxHeight:215}} keyboardShouldPersistTaps="handled">{choices.map(id=><Pressable key={id??'all'} accessibilityRole="radio" accessibilityState={{checked:id===selected}} onPress={()=>onPick(id??'')} style={[s.accountPicker,id===selected&&s.active]}><Text style={{flex:1}}>{rows.find(r=>r.account.id===id)?.account.name??'Tous les comptes'}</Text></Pressable>)}</ScrollView>}
 </View>;
}
function Screen() {
  const insets=useSafeAreaInsets(),[navHeight,setNavHeight]=useState(64),[keyboardOpen,setKeyboardOpen]=useState(false);
  useEffect(()=>{const shown=Keyboard.addListener("keyboardDidShow",()=>setKeyboardOpen(true)),hidden=Keyboard.addListener("keyboardDidHide",()=>setKeyboardOpen(false));return ()=>{shown.remove();hidden.remove();};},[]);
  const repo = useRef<LiveRepository | null>(null), busy = useRef(false);
  const [snapshot,setSnapshot]=useState<LocalSnapshot|null>(null),[saving,setSaving]=useState(false);
  const lifecycle=useRef<LocalBudgetLifecycle<LiveRepository>|null>(null),pendingLocal=useRef(0),refreshNeeded=useRef(false);
  const data=snapshot?.data??null,storedPrefs=snapshot?.prefs??budgetPrefs(null),profile=effectiveUi(storedPrefs),systemScheme=useColorScheme(),prefs={...storedPrefs,lightTheme:profile.theme==='system'?systemScheme==='light':profile.theme==='light',hideAmounts:profile.hideAmounts,hideNavLabels:profile.hideNavLabels,transLimit:profile.recent},day=snapshot?.day??today();
  const beginLocal=()=>{pendingLocal.current++;busy.current=true;setSaving(true)};
  const endLocal=()=>{pendingLocal.current--;busy.current=pendingLocal.current>0;setSaving(busy.current)};
  const install=(instance:LiveRepository)=>{repo.current=instance;lifecycle.current=new LocalBudgetLifecycle(instance,today,s=>{lastCalendarDay.current=s.day;setSnapshot(s);refreshNeeded.current=s.day!==today()});};
  const [{loading:pullRefreshing,epoch:pullEpoch},setPullView]=useState({loading:false,epoch:0});
  // One render at the bank decision, never one render per touch sample.
  const settlePull=(loading:boolean)=>setPullView(v=>({loading,epoch:v.epoch+1}));
  const bankRefresh=useRef<BankRefreshHandle>(null),pullInFlight=useRef(false);
  useEffect(()=>{if(Platform.OS==='android')NavigationBar.setStyle(prefs.lightTheme?'dark':'light');},[prefs.lightTheme]);
  const [selected,setSelected] = useState<string|null|undefined>(undefined), [adding,setAdding] = useState(false);
  const [section,setSection]=useState<NavSection>('home'),[chooseAccount,setChooseAccount]=useState(false),[manualActions,setManualActions]=useState(false),[accountDetail,setAccountDetail]=useState(false),[accountSettings,setAccountSettings]=useState(false);
  const scroll=useRef<ScrollView>(null);const [initialTx,setInitialTx]=useState<string|null>(null);
  const stack=useRef<{section:NavSection;selected:string|null|undefined;tx:string|null;detail:boolean}[]>([]),started=useRef(false);
  useEffect(()=>{if(snapshot&&!started.current){started.current=true;setSection(profile.start)}},[snapshot]);
  const showRoute=(next:NavSection,scope?:string|null,tx:string|null=null,detail=false)=>{setInitialTx(tx);setSection(next);setSelected(routeScope(profile.scope,selected,scope));setChooseAccount(false);setManualActions(false);setAccountSettings(false);setAdding(false);setAccountDetail(detail);scroll.current?.scrollTo({y:0,animated:false});};
  const navigate=(next:NavSection,scope?:string|null,tx:string|null=null,detail=false)=>{if(next!==section){stack.current.push({section,selected,tx:initialTx,detail:accountDetail});if(stack.current.length>30)stack.current.shift();}showRoute(next,scope,tx,detail);};
  const tabTo=(next:NavSection)=>{stack.current=[];showRoute(next)};
  const back=()=>{const prev=stack.current.pop();if(prev){showRoute(prev.section,prev.selected,prev.tx,prev.detail);setSelected(prev.selected);}else tabTo('home');};
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(keyboardOpen||section==='home'&&!stack.current.length)return false;back();return true});return ()=>sub.remove();},[section,keyboardOpen,selected,initialTx,accountDetail,profile.scope]);
  const [book,setBook]=useState(false),[rate,setRate]=useState('');
  const [name,setName] = useState(''), [opening,setOpening] = useState('');
  const [error,setError] = useState(''), [notice,setNotice] = useState(''),[lastError,setLastError]=useState('');
  const [headerHeight,setHeaderHeight]=useState(54),[selectorHeight,setSelectorHeight]=useState(53);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),toastTimeout('notice')!);return ()=>clearTimeout(t)},[notice]);
  useEffect(()=>{if(!error)return;setLastError(error);const t=setTimeout(()=>setError(''),toastTimeout('error')!);return ()=>clearTimeout(t)},[error]);
  const lastCalendarDay=useRef<string|null>(null);
  const refresh=async(pull=false)=>{
    if(!lifecycle.current||busy.current||(pull&&pullInFlight.current)){if(pull&&!pullInFlight.current)settlePull(false);else if(!pull)refreshNeeded.current=true;return;}
    if(pull){
      pullInFlight.current=true;setNotice('');setError('');
      // Gesture is bank-only. Defer loader until an eligible bank read is claimed.
      try{const result=await bankRefresh.current?.sync(()=>settlePull(true))??{message:'Aucun compte bancaire à synchroniser.',warning:false};if(result.warning)setError(result.message);else setNotice(result.message);}
      catch(e){setError(e instanceof Error?e.message:'Lecture bancaire indisponible.');}
      finally{pullInFlight.current=false;settlePull(false);}
      return;
    }
    beginLocal();
    try{await lifecycle.current.refresh();setError('');}
    catch(e){refreshNeeded.current=true;setError(e instanceof Error?e.message:'Impossible d’actualiser les pochettes.');}
    finally{endLocal();}
  };
  useEffect(()=>{
    let mounted=true;
    (async()=>{const instance=await openLiveRepository();if(mounted){install(instance);await refresh();}})()
      .catch(()=>{if(mounted)setError('Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.');});
    const sub=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
    // A session left open across midnight is updated, even without background/foreground.
    const timer=setInterval(()=>{if(AppState.currentState==='active'&&(refreshNeeded.current||lastCalendarDay.current!==today())&&!busy.current)void refresh();},15000);
    return ()=>{mounted=false;sub.remove();clearInterval(timer);repo.current=null;lifecycle.current=null;};
  },[]);
  const total=useMemo(()=>data?euroPortfolio(data,day):null,[data,day]),portfolio=useMemo(()=>data&&total?monthlyBudgetPortfolio(data,day,total):null,[data,day,total]),rows=total?.rows??[],budgetRows=portfolio?.rows??[],checkingRows=rows.filter(r=>!isSavingsAccount(r.account)),savingsRows=portfolio?.savingsRows??[];
  const pendingRecent=useMemo(()=>data?pendingDisplay(data).filter(t=>!t.ignored&&budgetRows.some(r=>r.account.id===t.accountId)):[],[data,portfolio]);
  const duplicateSavings=new Set(savingsRows.some(r=>r.account.id.startsWith('eb:'))?(prefs.duplicateSavingsIds??[]):[]);
  const displayedSavings=savingsRows.filter(r=>!duplicateSavings.has(r.account.id)&&data?.bankBalanceReferences?.[r.account.id]?.balanceType!=='OTHR').reduce((n,r)=>n+r.view.real,0);
  const selectable=section==='estimate'?budgetRows:section==='pockets'?checkingRows:rows;
  const preferred=prefs.mainAccountId&&checkingRows.some(r=>r.account.id===prefs.mainAccountId&&r.account.type==='checking')?prefs.mainAccountId:checkingRows[0]?.account.id;
  const scope=accountScope(rows.map(r=>r.account.id),preferred,selected);const estimateScope=estimateAccount(budgetRows.map(r=>r.account.id),scope??preferred??null);const scopedRows=scope?rows.filter(r=>r.account.id===scope):rows;
  const active = selectable.find(row => row.account.id === (section==='estimate'?estimateScope:scope)) ?? selectable[0], initial = readCents(opening,true);
  const saveLocal=async(fn:(r:LiveRepository)=>Promise<void>,message:string,bank=false)=>{
    if(!lifecycle.current||(!bank&&busy.current))return false;
    beginLocal();setError('');setNotice('');
    try {
      const result=await lifecycle.current.mutate(fn,bank?undefined:day);
      if(result.refreshError){refreshNeeded.current=true;setError(result.applied?'Enregistrement effectué. Actualisation locale en attente.':'Impossible d’actualiser les données locales.');return result.applied;}
      if(result.dayChanged){setNotice('Nouvelle journée : vérifie puis confirme à nouveau.');return false;}
      if(!result.applied){const e=result.mutationError;setError(e instanceof Error?e.message:'Échec de l’enregistrement.');return false;}
      setNotice(message);return true;
    }finally{endLocal();}
  };
  const save:Save=(fn,message)=>saveLocal(fn,message);
  const pick=(id:string)=>{setSelected(id||null);setAdding(false);setChooseAccount(false);setError('');setNotice('');scroll.current?.scrollTo({y:0,animated:false});};

  const shared=active&&data?{row:active,data,day,save,saving}:null;
  const dailyRow=budgetRows.find(x=>x.account.id===data?.salary?.accountId)??budgetRows[0];
  const monthLabel=data&&dailyRow?budgetMonthLabel(day,dailyBudget(data,dailyRow.account.id,day,0,prefs.paydaySchedule).payday):budgetMonthLabel(day,null);
  const commonScope=['pockets','operations','plans','forecast','analysis','matching','verification','identity','movements'].includes(section),isEstimate=section==='estimate',selectorRows=isEstimate?budgetRows:rows,showSelector=(commonScope||isEstimate)&&selectorRows.length>0;
  const currentTitle=tabs.find(x=>x.id===section)?.label??sections.find(x=>x.id===section)?.label??({plans:'Prévisions',analysis:'Synthèse',settings:'Paramètres','budget-settings':'Réglages du budget',matching:'Classement automatique',verification:'Règles et vérifications',identity:'Identité bancaire',movements:'Déplacements internes',connections:'Connexions bancaires',personalize:'Personnaliser'} as Record<string,string>)[section]??'Budget';
  const navigation=[...profile.nav.map(id=>({id,label:navNames[id]})),{id:'menu' as const,label:'Menu'}];
  return <ThemeProvider value={{light:!!prefs.lightTheme,hideAmounts:!!prefs.hideAmounts,accent:profile.accent,density:profile.density,reduceMotion:profile.reduceMotion}}><FormFeedback.Provider value={{error,light:!!prefs.lightTheme}}><SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:prefs.lightTheme?'#f8fafc':'#0d0d1a'}}><StatusBar style={prefs.lightTheme?'dark':'light'}/>
    {section!=='home'&&<View style={s.header} onLayout={e=>setHeaderHeight(e.nativeEvent.layout.height)}><View style={{flex:1}}><Text style={s.kicker}>ALFRED</Text><Text accessibilityRole="header" style={s.title}>{currentTitle}</Text></View><Link label="‹ Retour" run={back}/></View>}
    {showSelector&&<AccountSelector rows={selectorRows} selected={isEstimate?estimateScope:scope} allowAll={!isEstimate} expanded={chooseAccount} onExpand={()=>setChooseAccount(!chooseAccount)} onPick={pick} saving={saving} onLayout={setSelectorHeight}/>}
    <PullSurface style={{flex:1}} collapsable={false} pullTop={insets.top} pullEpoch={pullEpoch} pullEnabled={!saving&&!keyboardOpen&&!pullRefreshing} onAlfredPull={e=>{if(e.nativeEvent.phase==='release'&&e.nativeEvent.armed){if(!saving&&!keyboardOpen)void refresh(true);else settlePull(false);}}}>
    <ScrollView ref={scroll} style={{flex:1}} contentContainerStyle={[s.page,profile.density==='compact'?{padding:10,gap:10}:profile.density==='airy'?{padding:20,gap:22}:{},{paddingBottom:keyboardOpen?24:navHeight+34+insets.bottom}]} keyboardShouldPersistTaps="handled" overScrollMode="never" bounces={false}
      accessibilityActions={[{name:"refresh",label:"Synchroniser les comptes bancaires"}]} onAccessibilityAction={e=>{if(e.nativeEvent.actionName==="refresh"&&!saving)void refresh(true)}}>
      {!data&&(!lastError&&!error?<Text>Ouverture…</Text>:<View style={s.card}><Text accessibilityRole="alert">{error||lastError}</Text><Link label="Réessayer" disabled={saving} run={()=>{void (async()=>{try{if(!repo.current)install(await openLiveRepository());await refresh()}catch(e){setError(e instanceof Error?e.message:'Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.')}})()}}/></View>)}
      {section==='home'&&data&&portfolio&&profile.blocks.filter(b=>b.visible).map((b,i,list)=>{
        // Keep the 0.12.4 accounts/savings card when adjacent and unfolded.
        const joinSavings=b.id==='accounts'&&!b.collapsed&&list[i+1]?.id==='savings'&&!list[i+1]?.collapsed;
        if(b.id==='savings'&&list[i-1]?.id==='accounts'&&!b.collapsed&&!list[i-1]?.collapsed)return null;
        return <HomeFrame key={b.id+':'+b.collapsed} block={b}>{b.id==='budget'?<View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Budget disponible</Text><Text style={s.muted}>{monthLabel}</Text></View>
         <Text style={[s.heroAmount,portfolio.available<0&&{color:'#f87171'}]}>{formatEUR(portfolio.available)}</Text>
         <View style={s.row}><Text style={s.heroSub}>Solde · {formatEUR(portfolio.real)}</Text><Text style={s.heroSub}>Réservé · {formatEUR(portfolio.reserved)}</Text></View>
         {dailyRow&&<DailyBudgetCard key={dailyRow.account.id} row={dailyRow} data={data} day={day} save={save} saving={saving} prefs={prefs} onPay={()=>navigate('budget-settings')}/>}
<View style={s.chips}><Link label="Synchroniser" disabled={saving||pullRefreshing} run={()=>{void refresh(true)}}/><Link label="Banques" run={()=>navigate('connections')}/></View></View>:b.id==='donut'?<BudgetDonut data={data} day={day} prefs={prefs} onPockets={id=>navigate('pockets',id)}/>:b.id==='accounts'?<View style={s.card}><Text style={s.cardTitle}>Mes comptes</Text>{!!prefs.hiddenAccountIds?.length&&<Text style={s.muted}>L’affichage et le calcul du budget sont indépendants.</Text>}
          {!rows.length&&<Text style={s.note}>Ajoute un compte ou connecte ta banque pour commencer.</Text>}
          {checkingRows.filter(x=>!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>{navigate('accounts',x.account.id,null,true)}} style={s.txLine}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{x.account.name}</Text>{pocketSubtitle(x.view.pockets)&&<Text style={s.muted}>{pocketSubtitle(x.view.pockets)}</Text>}{x.account.excludedFromBudget&&<Text style={s.muted}>{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?'Solde bancaire · hors budget':'Hors budget'}</Text>}</View><Text style={s.amount}>{formatEUR(data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?x.view.real:x.view.unallocatedCents)}</Text><Text>›</Text></Pressable>)}
          {joinSavings&&!!savingsRows.length&&<><View style={s.row}><Text style={s.cardTitle}>Épargne réelle</Text><Text style={s.amount}>{formatEUR(displayedSavings)}</Text></View>{savingsRows.filter(x=>!duplicateSavings.has(x.account.id)&&!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>{navigate('accounts',x.account.id,null,true)}} style={s.txLine}><Text style={{flex:1}}>{x.account.name}{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?' · hors total':''}</Text><Text style={s.amount}>{formatEUR(x.view.real)}</Text><Text>›</Text></Pressable>)}</>}<Link label="Gérer mes comptes" disabled={saving} run={()=>navigate('accounts')}/>
        </View>:b.id==='savings'?(savingsRows.length?<View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Épargne réelle</Text><Text style={s.amount}>{formatEUR(displayedSavings)}</Text></View>{savingsRows.filter(x=>!duplicateSavings.has(x.account.id)&&!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>{navigate('accounts',x.account.id,null,true)}} style={s.txLine}><Text style={{flex:1}}>{x.account.name}{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?' · hors total':''}</Text><Text style={s.amount}>{formatEUR(x.view.real)}</Text><Text>›</Text></Pressable>)}</View>:null):b.id==='recent'?<View style={s.card}><Text style={s.cardTitle}>Transactions récentes</Text>
         {pendingRecent.slice(0,prefs.transLimit??5).map(t=><PendingLine key={t.id} row={t} run={()=>{navigate('operations',t.accountId,t.id)}}/>)}
         {operationList(data.transactions.filter(t=>budgetRows.some(r=>r.account.id===t.accountId)),null,'all','').slice(0,Math.max(0,(prefs.transLimit??5)-pendingRecent.length)).map(t=><Pressable key={t.id} accessibilityRole="button" onPress={()=>{navigate('operations',t.accountId,t.id)}} style={[s.txLine,s.listItem]}><Text style={s.muted}>{t.date.slice(8)}/{t.date.slice(5,7)}</Text><View style={{flex:1,minWidth:0}}><Text style={s.label} numberOfLines={1}>{t.label}</Text></View><Text style={[s.amount,t.amountCents>0&&{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text></Pressable>)}
         {!data.transactions.length&&!pendingRecent.length&&<Text style={s.note}>Aucune transaction.</Text>}
         <Link label="Tout afficher" run={()=>navigate('operations',null)}/>
        </View>:b.id==='summary'?<HomeSummary data={data} day={day} prefs={prefs} account={scope} open={()=>navigate('forecast',scope)}/>:<HomeProjection data={data} day={day} prefs={prefs} account={scope} open={()=>navigate('forecast',scope)}/>}</HomeFrame>;
      })}
      {section==='accounts'&&data&&<>
        <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Mes comptes</Text><Text style={s.muted}>Budget · {formatEUR(portfolio?.available??0)}</Text></View>{[...checkingRows,...savingsRows].map(a=><Pressable key={a.account.id} accessibilityRole="button" accessibilityState={{expanded:accountDetail&&a.account.id===active?.account.id}} onPress={()=>{const was=accountDetail&&a.account.id===active?.account.id;pick(a.account.id);setAccountDetail(!was);setManualActions(false);setAccountSettings(false)}} style={s.txLine}><View style={{flex:1}}><Text style={{fontWeight:'600'}}>{a.account.name}</Text>{preferred===a.account.id&&<Text style={s.muted}>Compte principal</Text>}{data.salary?.accountId===a.account.id&&<Text style={s.muted}>Compte de paie</Text>}{pocketSubtitle(a.view.pockets)&&<Text style={s.muted}>{pocketSubtitle(a.view.pockets)}</Text>}{a.account.excludedFromBudget&&!isSavingsAccount(a.account)&&<Text style={s.muted}>Hors budget</Text>}{data.bankBalanceReferences?.[a.account.id]?.balanceType==='OTHR'&&<Text style={s.muted}>Solde bancaire</Text>}{isSavingsAccount(a.account)&&<Text style={s.muted}>Épargne réelle{duplicateSavings.has(a.account.id)?' · doublon exclu':''}</Text>}</View><Text style={s.amount}>{formatEUR(isSavingsAccount(a.account)||data.bankBalanceReferences?.[a.account.id]?.balanceType==='OTHR'?a.view.real:a.view.unallocatedCents)}</Text><Text>{accountDetail&&a.account.id===active?.account.id?'▴':'▾'}</Text></Pressable>)}{!!savingsRows.length&&<View style={s.row}><Text style={s.muted}>Total épargne · hors budget</Text><Text style={s.amount}>{formatEUR(displayedSavings)}</Text></View>}<View style={{flexDirection:'row',justifyContent:'flex-end',gap:8}}><IconAction icon="plus" label="Ajouter un compte manuel" run={()=>setAdding(!adding)} disabled={saving}/></View></View>
        {!adding&&accountDetail&&active&&<View style={s.card}><Text style={s.heading}>{active.account.name}</Text>{data.bankBalanceReferences?.[active.account.id]?.balanceType==='OTHR'?<><Text style={s.muted}>Solde communiqué par la banque</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text><Text style={s.note}>{active.account.excludedFromBudget||isSavingsAccount(active.account)?'Hors budget et total épargne':'Inclus au budget après confirmation.'}</Text></>:isSavingsAccount(active.account)?<><Text style={s.muted}>Solde d’épargne · hors budget mensuel</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text></>:<Figures real={active.view.real} reserved={active.view.totalReservedCents} available={active.view.unallocatedCents} bankAvailable={['ITAV','CLAV'].includes(data.bankBalanceReferences?.[active.account.id]?.balanceType??'')}/>}
          {data.bankReferenceGaps?.[active.account.id]&&<Text style={s.note}>Historique incomplet · {data.bankReferenceGaps?.[active.account.id]?.withheld} élément(s) à vérifier dans Opérations. Solde bancaire indépendant. {data.bankReferenceGaps?.[active.account.id]?.observationGap?observationGapLabel(data.bankReferenceGaps[active.account.id]!.observationGap!):''}</Text>}
          {data.bankBalanceReferences?.[active.account.id]&&<Text style={s.note}>Dernière lecture : {new Date(data.bankBalanceReferences[active.account.id]!.observedAt).toLocaleString('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'})} · {data.bankBalanceReferences[active.account.id]!.balanceType==='OTHR'?(data.bankBalanceReferences[active.account.id]!.referenceDateKnown?'nature non précisée.':'date de référence non fournie ; nature non précisée.'):data.bankBalanceReferences[active.account.id]!.balanceType==='XPCD'?'solde instantané fourni, non comptabilisé.':['ITBD','CLBD'].includes(data.bankBalanceReferences[active.account.id]!.balanceType)?'solde comptabilisé communiqué.':'attente bancaire incluse si fournie.'}</Text>}
          {active.view.unallocatedCents<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible hors pochettes est négatif.</Text>}
          <View style={s.chips}>{!isSavingsAccount(active.account)&&<Link label="Voir les pochettes" run={()=>navigate('pockets',active.account.id)}/>}<Link label="Voir les opérations" run={()=>navigate('operations',active.account.id)}/></View>
          <IconAction icon="settings" label="Réglages du compte" selected={accountSettings} run={()=>setAccountSettings(!accountSettings)}/>
          {accountSettings&&<><AccountDisplay key={active.account.id} row={active} data={data} day={day} save={save} saving={saving} prefs={prefs}/>
          <Remove key={active.account.id+':remove'} label={'Supprimer le compte '+active.account.name}
            typed detail="Supprime définitivement ce compte dans Alfred, ses opérations, pochettes, prévisions et réglages. Les autres comptes et les données de ta banque ne changent pas. Le compte ne sera plus importé automatiquement." disabled={saving}
            remove={async()=>{const ok=await save(r=>r.deleteAccountCascade(active.account.id,'SUPPRIMER'),'Compte et données locales supprimés.');if(ok){setSelected(undefined);setAccountDetail(false);setAccountSettings(false);}return ok;}}/><Link label="Règles de déplacements internes" run={()=>navigate('movements',active.account.id)}/></>}
          {!data.bankBalanceReferences?.[active.account.id]&&!active.account.id.startsWith('eb:')&&<><Link label="Saisie manuelle" run={()=>setManualActions(!manualActions)}/>{manualActions&&<><Expense key={'expense:'+active.account.id} {...shared!}/><ManualCredit key={'credit:'+active.account.id} {...shared!}/><Transfers key={'transfers:'+active.account.id} rows={rows} {...shared!}/></>}</>}
          {active.account.type==='regulated_savings'&&!active.account.id.startsWith('eb:')&&<SavingsBook key={'book:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>}
        </View>}
        <View style={s.card}><Link label="Connexions bancaires" run={()=>navigate('connections')}/></View>{adding&&<View style={s.card}><Text style={s.heading}>Nouveau compte en euros</Text>
        <View style={s.chips}><Radio label="Compte courant" selected={!book} disabled={saving} run={()=>setBook(false)}/><Radio label="Livret manuel à quinzaine" selected={book} disabled={saving} run={()=>setBook(true)}/></View>
        {book&&<><Text style={s.note}>Connecte d’abord ta banque. Crée ce livret seulement s’il n’est pas accessible via Enable Banking.</Text><Field label="Taux annuel du livret (%)" value={rate} numeric set={setRate}/><Text style={s.note}>Taux à renseigner, pas un taux officiel fourni par Alfred. Le livret est un compte réel, pas une pochette.</Text></>}
        <Field label="Nom du compte" value={name} set={setName}/><Field label="Solde réel de départ (€)" numeric value={opening} set={setOpening}/>
        <Button label="Créer le compte" disabled={saving||!name.trim()||initial===null||(book&&(initial<0||readCents(rate)===null||readCents(rate)!>10000))} onPress={async()=>{if(initial===null)return;let id='';if(await save(async r=>{id=book?await createBook(r,name,initial,day,readCents(rate)!):await createTestAccount(r,name,initial,day)},'Compte créé.')){setSelected(id);setAccountDetail(true);setAdding(false);setName('');setOpening('');setBook(false);setRate('')}}}/>
        </View>}
      </>}
      {/* Keep the same banking component mounted across navigation, including a consent round-trip. */}
      {data&&repo.current&&<View style={{display:section==='connections'?'flex':'none'}}><LiveBankPanel refreshRef={bankRefresh} onReturn={()=>navigate('connections')} visible={section==='connections'} localAccess={fn=>lifecycle.current!.access(fn)} hiddenReferences={(data.bankInternalMovements??[]).map(t=>t.externalId??'')} commit={async statement=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importStatement(statement);},'Relevé bancaire actualisé.',true);return ok?n:null;}} commitHistory={async statement=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importHistorical(statement);},'Historique importé. Solde et budget actuels inchangés.',true);return ok?n:null;}} locked={saving}/></View>}
      {data&&section!=='home'&&section!=='accounts'&&!['menu','settings','plans','analysis','budget-settings','connections','verification','identity','movements','personalize','matching'].includes(section)&&!active&&<View style={s.card}><Text>Aucun compte pour le moment.</Text><Button label="Ajouter ou connecter un compte" disabled={saving} onPress={()=>{navigate('accounts')}}/></View>}
      {section==='pockets'&&data&&<>{scopedRows.filter(r=>!isSavingsAccount(r.account)).map(row=><PocketList key={'pockets:'+row.account.id} row={row} data={data} day={day} save={save} saving={saving} prefs={prefs} allAccounts={!scope}/>)}{scopedRows.every(r=>isSavingsAccount(r.account))&&<Text>Aucune pochette sur ce compte.</Text>}<Link label="Gérer ma paie et les renouvellements" run={()=>navigate('budget-settings')}/></>}
      {section==='matching'&&data&&<MatchingPage data={data} rows={rows} day={day} prefs={prefs} save={save} saving={saving} scope={scope}/>}
      {section==='verification'&&data&&<View style={s.card}><Link label="Identité bancaire · opérations à vérifier" run={()=>navigate('identity',scope)}/><Link label="Classement automatique · pochettes et catégories" run={()=>navigate('matching',scope)}/><Link label="Déplacements internes · exclusions" run={()=>navigate('movements',scope)}/><Link label="Prévisions à rapprocher" run={()=>navigate('plans',scope)}/></View>}
      {section==='identity'&&data&&<><BankReviews data={data} scope={scope} save={save} saving={saving}/><Text style={s.muted}>Les observations traitées restent consultables selon les états du relevé.</Text></>}
      {section==='movements'&&data&&<>{scopedRows.map(row=><View key={row.account.id} style={s.card}><Text style={s.heading}>{row.account.name}</Text><BankRules row={row} data={data} day={day} save={save} saving={saving}/></View>)}</>}
      {section==='operations'&&data&&<View style={s.card}><Link label="Règles et vérifications" run={()=>navigate('verification',scope)}/>{Object.entries(data.bankReferenceGaps??{}).some(([id,g])=>(!scope||id===scope)&&g.withheld>0)&&<Text accessibilityRole="alert" style={s.warn}>Des observations bancaires sont à vérifier.</Text>}</View>}
      {section==='operations'&&shared&&<History key={(scope??'all')+':'+(initialTx??'history')} {...shared} rows={rows} prefs={prefs} initialTx={initialTx} scope={scope}/>}
      {section==='estimate'&&data&&budgetRows.length>0&&<ExpenseEstimator data={data} rows={budgetRows} day={day} accountId={estimateScope} saving={saving} goal={prefs.dailyGoalEuros} schedule={prefs.paydaySchedule} unit={prefs.budgetRhythm}/>}
      {section==='menu'&&([['Mon budget',[['home','Budget','wallet'],['estimate','Estimer','wallet'],['forecast','Analyse','calendar'],['accounts','Comptes','bank'],['pockets','Pochettes','pockets'],['operations','Opérations','history'],['verification','Règles et vérifications','sync']]],['Organisation',[['plans','Revenus et dépenses prévus','calendar'],['budget-settings','Réglages du budget','wallet'],['connections','Connexions bancaires','bank'],['personalize','Personnaliser','settings'],['settings','Paramètres','settings']]]] as [string,[NavSection,string,IconName][]][]).map(([title,items])=><View key={title} style={s.card}><Text style={s.cardTitle}>{title}</Text>{items.map(([id,label,icon])=><Pressable key={id} accessibilityRole="button" onPress={()=>navigate(id)} style={s.txLine}><Icon name={icon}/><Text style={[s.label,{flex:1}]}>{label}</Text><Text>›</Text></Pressable>)}</View>)}
      {section==='settings'&&<><View style={s.card}><Link label="Personnaliser l’apparence" run={()=>navigate('personalize')}/><Link label="Connexions bancaires et confidentialité" run={()=>navigate('connections')}/></View><Text style={[s.muted,{textAlign:'center'}]}>Alfred {Constants.nativeAppVersion??Constants.expoConfig?.version??''}</Text></>}

      {section==='personalize'&&<PersonalizePanel profile={profile} saving={saving} save={save} done={back}/>}
      {section==='plans'&&data&&<><PlannedFlows key={scope??'all'} data={data} rows={scopedRows} day={day} save={save} saving={saving} prefs={prefs}/><LegacyPlans data={data} rows={scopedRows} save={save} saving={saving}/></>}
      {(section==='forecast'||section==='analysis')&&data&&<><MonthlyAnalysis data={data} day={day} prefs={prefs} account={scope}/><Outlook data={data} day={day} save={save} saving={saving} prefs={prefs} account={scope} onPlans={()=>navigate('plans',scope)}/></>}
      {section==='budget-settings'&&data&&<><SalaryPanel rows={budgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs}/><DailyGoalSettings prefs={prefs} save={save} saving={saving}/></>}
    </ScrollView></PullSurface>
    {!keyboardOpen&&<View onLayout={e=>setNavHeight(e.nativeEvent.layout.height)} style={[s.nav,{bottom:insets.bottom+10,backgroundColor:prefs.lightTheme?"rgba(255,255,255,0.84)":"rgba(36,36,53,0.82)"}]}>{navigation.map(x=>{const selected=section===x.id||(x.id==='menu'&&!profile.nav.includes(section as NavId));return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{selected}} onPress={()=>tabTo(x.id)} style={s.navTab}><NavIcon id={x.id} color={selected?accentColor(profile.accent,!!prefs.lightTheme):prefs.lightTheme?'#64748b':'#aaaabd'}/>{!prefs.hideNavLabels&&<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[s.navLabel,selected&&s.navSelected]}>{x.label}</Text>}</Pressable>})}</View>}
    {!!lastError&&!error&&<View style={[s.errorRecall,{bottom:keyboardOpen?12:navHeight+insets.bottom+25}]}><Pressable accessibilityRole="button" accessibilityLabel="Consulter la dernière erreur" onPress={()=>Alert.alert('Dernière erreur',prefs.hideAmounts?maskMoneyText(lastError):lastError,[{text:'Effacer',onPress:()=>setLastError('')},{text:'Fermer',style:'cancel'}])} style={s.recallButton}><Text style={{color:'#ffe1a0',fontWeight:'700'}}>!</Text></Pressable></View>}
    {(error||notice||(saving&&!pullRefreshing))&&<View pointerEvents="box-none" style={[s.toastHost,{top:insets.top+(section==='home'?0:headerHeight)+(showSelector?selectorHeight:0)+8}]}><View accessibilityLiveRegion={error?'assertive':'polite'} style={[s.toast,error?{backgroundColor:'#403222',borderColor:'#ffe1a0'}:{}]}><Text accessibilityRole={error?'alert':undefined} style={{flex:1,color:error?'#ffe1a0':'#ebebf4'}}>{error||notice||'Actualisation…'}</Text>{!saving&&<Pressable accessibilityRole="button" accessibilityLabel="Fermer le message" onPress={()=>{setError('');setNotice('')}} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Text>×</Text></Pressable>}</View></View>}
    <PullLoader loading={pullRefreshing} top={insets.top}/>
  </SafeAreaView></FormFeedback.Provider></ThemeProvider>;

}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
 iconButton:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#222238',borderRadius:10},iconSelected:{borderWidth:2,borderColor:'#818cf8'},swatch:{width:34,height:34,borderRadius:17},progressTrack:{height:5,borderRadius:3,backgroundColor:'#3e3d50',overflow:'hidden',marginTop:8},progressFill:{height:5,borderRadius:3},
 cardTitle:{fontSize:12,fontWeight:'700',letterSpacing:1.2,textTransform:'uppercase',color:'#b0b0c2'},meteo:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:12,marginTop:4},
  entry:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  link:{color:'#a5b4fc',fontWeight:'600',textDecorationLine:'underline'},
  choice:{borderWidth:1,borderColor:'#3e3d50',paddingHorizontal:12,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:18,backgroundColor:'#20202f'}, active:{backgroundColor:'#292843',borderColor:'#818cf8'},
  weatherBadge:{fontWeight:'700',backgroundColor:'#222238',paddingHorizontal:10,paddingVertical:5,borderRadius:14},
  header:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingTop:5,paddingBottom:5,backgroundColor:'#0d0d1a'},
  refresh:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#222238'},
  accountBar:{backgroundColor:'#20202f',paddingHorizontal:12,paddingBottom:5}, accountPicker:{flexDirection:'row',gap:10,alignItems:'center',padding:9,minHeight:44,backgroundColor:'#222238',borderRadius:9},
  toastHost:{position:'absolute',left:14,right:14,zIndex:50},toast:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#292843',paddingHorizontal:14,paddingVertical:5,borderRadius:14,borderWidth:1,borderColor:'#4c4d69',elevation:10,minHeight:50},errorRecall:{position:'absolute',right:16,zIndex:30},recallButton:{minWidth:44,minHeight:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#403222',elevation:5},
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
