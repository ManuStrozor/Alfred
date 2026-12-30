import {DateSelector} from './src/design/DateSelector';
import {KeyboardScroll} from './src/design/KeyboardScroll';
import {AlertPanel,AlfredMessageHost,AlfredSheets,BottomSheet,showAlfredMessage} from './src/design/AlertPanel';
import {ringSegments,ringHit} from './src/design/chartRing';
import {AccountCarousel} from './src/design/AccountCarousel';
import {cardSurface} from './src/design/cardSurface';
import {BudgetAtmosphere,RhythmGauge} from './src/design/BudgetIndicators';
import {rhythmLevel,comfortLevel,RHYTHM_LEVELS,COMFORT_LEVELS,DEFAULT_COMFORT_THRESHOLDS,validComfortThresholds} from './src/domain/budgetIndicators';
import {BankLogo} from './src/design/BankLogo';
import {type BankBrands} from './src/design/bankBrands';
import {SwipeRow} from './src/design/SwipeRow';
import {accountScope,estimateAccount,pocketSubtitle,toastTimeout,importantAlert} from './src/design/interaction';
import {Icon,type IconName} from './src/design/PocketIcons';
import {pocketPalette,pocketSymbol,pocketColor,symbols,groupedPocketIcons,validColor,progressRatio,type PocketSymbol} from './src/design/pocketAppearance';
import {budgetMonthLabel} from './src/data/dailyBudget';
import {LocalBudgetLifecycle,displayedMonth,parisBudgetDay,type LocalSnapshot} from './src/data/localRefresh';
import {linkedPlanRule} from './src/data/plannedReservations';
import {budgetDistribution,type BudgetSliceLabel} from './src/data/budgetDistribution';
import {pendingDisplay,pendingTransaction,type PendingDisplay} from './src/data/bankPending';
import {candidateMatches,observationGapLabel,type ReconcileSlot} from './src/data/bankReconcile';
import {PullSurface} from './src/design/PullSurface';
import {PullLoader} from './src/design/PullLoader';
import {extras,saveCashflow,setCashflowBudgetRule,eraseCashflow,stopCashflow,linkedFlow,matchingCashflowCredits,linkCashflow,recordManualCredit,eraseManualCredit,editManualOperation,portfolioOutlook,monthlyAnalysis} from './src/data/parity';
import {generateOccurrences} from './src/domain/forecast';
import * as NavigationBar from 'expo-navigation-bar';
import {dailyBudget,accountDailyBudget,accountRhythm,saveAccountRhythm,accountComfortThresholds,saveAccountComfortThresholds,budgetRules,budgetPrefs,saveBudgetPrefs,pocketRulePreferences,confirmLinkedSalary,previewSalaryAssociation,budgetPeriod,paydayExpenseBoundary,setPaydayExpensePeriod,eligibleSalaryCredit,estimatedPayday,rhythmRate,type BudgetRhythm,type BudgetPrefs,type PaydaySchedule,type BudgetRule} from './src/data/dailyBudget';
import {groupedCategories,isMatchable,matcherFrom,matchingCandidates,matcherApplicable,suggestedMatches,validCategory,type OperationMatcher} from './src/data/operationMatching';
import {validWeatherThresholds,DEFAULT_WEATHER_THRESHOLDS,type WeatherThresholds} from './src/domain/budget';
import {estimatePurchase} from './src/data/expenseEstimate';
import {sections,operationList,historyStart,normalizeSearch,hasBankReviewWarning, type Section,type OperationMode} from './src/design/operationList';
import {movementFields,validCustomRule,customCandidates,isBankMovementCandidate,type CustomMovementRule} from './src/data/customMovementRules';
import {LiveBankPanel,type BankRefreshHandle} from './LiveBankPanel';
import {LiveRepository,openLiveRepository} from './src/data/liveBank';
import { bookOutlook, saveBookRate } from './src/data/savingsBook';
import { isCivilDate } from './src/domain/dates';
import { quinzaineStart } from './src/domain/interest';
import { bookTransfer, eraseTransfer, previewTransfer } from './src/data/bookedTransfers';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Switch, AppState, BackHandler, Keyboard, Platform, ScrollView, StyleSheet,useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg,{Path,Rect,Line,Circle} from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import type { AlfredRepository, AlfredData } from './src/data/repositories';
import { planMonthly, legacyAvailable } from './src/data/monthly';
import { protectedFuture, weeklyDates, annualOutlook,nextPay } from './src/data/provisions';
import { euroPortfolio, monthlyBudgetPortfolio, isSavingsAccount, reservationView, readCents } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, matchCharge } from './src/data/reconciliation';
import type { BudgetFrequency, Pocket, Transaction, RecurringForecast, ForecastOccurrence } from './src/domain/types';
import { rhythm, suggestions, envelopeFigures, saveEnvelope, resolveEnvelope, recordMatched, reassign } from './src/data/envelopes';
import type { Choice } from './src/data/envelopes';
import { goalProgress,saveTransferGoal } from './src/data/goals';
import { inferFundsMonth } from './src/domain/period';
import { monthKeyOf, addMonths, monthEnd,addDays,dateInMonth } from './src/domain/dates';
import { annualRule, nextBoundary, frenchDate, ruleLabel, weekNames, validRule } from './src/domain/calendar';
import { formatEUR } from './src/domain/money';

import {stableUi,accentColor,routeScope,type UiProfile} from './src/design/uiProfile';
import {maskMoneyText} from './src/design/privacy';
import {Text,TextInput,View,Pressable,ThemeProvider,usePresentation} from './src/design/nativeTheme';
type NavSection=Exclude<Section,'accounts'>|'estimate'|'menu'|'plans'|'analysis'|'settings'|'budget-settings'|'weather-settings'|'matching'|'connections'|'verification'|'identity'|'movements';
const tabs=[{id:'home',label:'Budget'},{id:'pockets',label:'Pochettes'},{id:'forecast',label:'Analyse'},{id:'menu',label:'Menu'}] as const;
function NavIcon({id,color}:{id:string;color:string}){
 if(id==='accounts'||id==='pockets'||id==='operations'||id==='plans')return <Icon name={id==='accounts'?'bank':id==='pockets'?'pockets':id==='operations'?'history':'calendar'} color={color}/>;
 const props={stroke:color,strokeWidth:2,fill:'none',strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
 return <Svg width={23} height={23} viewBox="0 0 24 24">{id==='home'?<><Path {...props} d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><Path {...props} d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><Path {...props} d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></>:id==='estimate'?<><Rect {...props} x={2} y={3} width={20} height={18} rx={2}/>{[8,12,16].map(y=><Line key={y} stroke={color} strokeWidth={1} x1={3} x2={21} y1={y} y2={y}/>)}{[[7,8],[12,8],[16,12],[11,12],[7,16],[18,16]].map(([x,y])=><Circle key={x+':'+y} cx={x} cy={y} r={1.9} fill={color}/>)}</>:id==='forecast'?<><Rect {...props} x={3} y={4} width={18} height={18} rx={2}/><Path {...props} d="M16 2v4 M8 2v4 M4 10h16"/></>:<Path {...props} d="M3 6h18 M3 12h18 M3 18h18"/>}</Svg>;
}
function today(){return parisBudgetDay();}
function Field({ label, value, set, numeric, placeholder }: { label: string; value: string; set: (s: string) => void; numeric?: boolean; placeholder?:string }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput style={s.input} accessibilityLabel={label}
    placeholder={placeholder} keyboardType={numeric ? 'decimal-pad' : 'default'} value={value} onChangeText={set} /></View>;
}
function Button({ label, onPress, disabled, destructive=false }: { label: string; onPress: () => void; disabled: boolean; destructive?:boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, destructive&&{backgroundColor:'#b91c1c'}, disabled && { opacity: 0.45 }]}>
    <Text style={{ color: 'white', fontWeight: '700' }}>{label}</Text></Pressable>;
}
type Row = ReturnType<typeof euroPortfolio>['rows'][number];
type Save = (fn: (r: LiveRepository) => Promise<void>, message: string) => Promise<boolean>;
function Figures({ real, reserved, available, planned=0, bankAvailable=false }: { real: number; reserved: number; available: number; planned?:number; bankAvailable?:boolean }) {
  return <>{([[bankAvailable?'Solde disponible bancaire':'Sur le compte', real], ['Réservé en pochettes', reserved-planned], ...(planned?[['Dépenses prévues réservées',planned] as const]:[]), ['Budget disponible', available]] as const).map(([label, amount]) =>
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
  return confirm?<BottomSheet title={label} dismissible={!disabled} close={()=>{setConfirm(false);setWord('')}}><Text>{detail}</Text>
    {typed&&<Field label="Saisis SUPPRIMER" value={word} set={setWord}/>}<Button label={'Confirmer : '+label} disabled={disabled||(typed&&word.trim()!=='SUPPRIMER')} onPress={async()=>{if(await remove())setConfirm(false)}}/>
    <Link label="Ne pas supprimer" disabled={disabled} run={()=>{setConfirm(false);setWord('')}}/></BottomSheet>:
    <Link label={label} disabled={disabled} run={()=>setConfirm(true)}/>;
}
function Toggle({label,selected,disabled,run}:{label:string;selected:boolean;disabled:boolean;run:()=>void}){return <View style={[s.row,{alignItems:'center',flexWrap:'nowrap',minHeight:48}]}><Text style={{flex:1}}>{label}</Text><Switch accessibilityLabel={label} value={selected} disabled={disabled} onValueChange={run} trackColor={{false:'#64647d',true:'#818cf8'}} thumbColor='#ebebf4'/></View>}
function IconAction({icon,label,run,selected=false,disabled=false,color='#a5b4fc'}:{icon:IconName;label:string;run:()=>void;selected?:boolean;disabled?:boolean;color?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} onPress={run} disabled={disabled} style={[s.iconButton,selected&&s.iconSelected,disabled&&{opacity:.5}]}><Icon name={icon} color={color}/></Pressable>;
}
function PocketBadge({p}:{p:Pocket}){return <View style={[s.iconButton,{borderColor:pocketColor(p),borderWidth:1}]}><Icon name={pocketSymbol(p)} color={pocketColor(p)}/></View>;}
function FormPanel({title,close,saving,children,editableTitle}:{title:string;close:()=>void;saving:boolean;children:React.ReactNode;editableTitle?:{value:string;set:(v:string)=>void;placeholder:string}}){
 return <BottomSheet title={title} close={close} editableTitle={editableTitle} dismissible={!saving}>{children}</BottomSheet>;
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
 showAlfredMessage(title,detail,[{text:'Annuler',style:'cancel'},{text:'Confirmer',style:destructive?'destructive':'default',onPress:()=>{void act()}}]);
}
function PocketGrid({pockets,choice,set,saving,emptyLabel='Sans pochette'}:{pockets:Pocket[];choice:Choice;set:(v:Choice)=>void;saving:boolean;emptyLabel?:string}){
 return <><View style={s.chips}><IconAction icon="wallet" label={emptyLabel} selected={choice===null} disabled={saving} run={()=>set(null)}/>{pockets.map(p=><IconAction key={p.id} icon={pocketSymbol(p)} color={pocketColor(p)} label={p.name} selected={choice===p.id} disabled={saving} run={()=>set(p.id)}/>)}</View><Text style={s.muted}>{pockets.find(p=>p.id===choice)?.name??emptyLabel}</Text></>;
}
function PocketSelect({row,choice,set,saving,includeAuto=false}:{row:Row;choice:Choice;set:(v:Choice)=>void;saving:boolean;includeAuto?:boolean}){
 return <View style={s.field}>{includeAuto&&<Radio label="Choix automatique" selected={choice==='auto'} disabled={saving} run={()=>set('auto')}/>}<PocketGrid pockets={row.view.pockets} choice={choice} set={set} saving={saving}/></View>;
}
function PocketForm({row,data,day,save,saving,pocket,close,prefs,remove,name}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs;remove?:()=>void;name:string}&Shared){
  const key=useRef(pocket?.id??newId('pocket'));const [budgetRule,setBudgetRule]=useState<BudgetRule|undefined>(pocket?prefs.pocketRules?.[pocket.id]:undefined);
  const previous=pocket?envelopeFigures(data,pocket,day):{funded:0,spent:0,left:0};
  const [budget,setBudget]=useState(pocket?euroInput(previous.funded):'');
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
  return <View style={{gap:12}}>
    <View style={s.entry}><InlineAmount label="Budget de la pochette (€)" value={budget} set={setBudget} saving={saving}/>{pocket&&<PocketDetails pocket={pocket} {...{row,data,day,save,saving,prefs}}/>}</View><Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
    <RulePicker value={budgetRule} set={setBudgetRule} saving={saving}/>
    <Text style={s.label}>Fréquence du budget</Text><View style={s.chips}>{(Object.keys(rhythm) as BudgetFrequency[]).filter(k=>k!=='goal'&&k!=='once').map(k=>
      <Radio key={k} label={rhythm[k]} selected={frequency===k} disabled={saving} run={()=>setFrequency(k)}/>)}</View>
    {frequency==='once'&&<Text style={s.note}>Ancienne pochette ponctuelle conservée si tu ne changes pas la fréquence.</Text>}
    {frequency==='weekly'&&<><Text style={s.label}>Quel jour renouveler cette pochette ?</Text><View style={s.chips}>{[1,2,3,4,5,6,0].map(n=><Radio key={n} label={weekNames[n]!} selected={weekly==='W'+n} disabled={saving} run={()=>setWeekly('W'+n)}/>)}</View></>}
    {frequency==='yearly'&&<><Text style={s.label}>Date anniversaire annuelle</Text>
      <DateSelector label="Anniversaire" mode="annual" value={rule?'2000-'+rule.slice(1):''} set={v=>{setAnnMonth(v.slice(5,7));setAnnDay(v.slice(8,10))}} disabled={saving}/>
      {annDay&&annMonth&&!ready?<Text style={s.warn}>Cette date n’existe pas.</Text>:null}
      {rule==='A02-29'&&<Text>Le 29 février devient le 28 février les années non bissextiles.</Text>}</>}
    {dated&&<Text style={s.note}>{ready?'Prochain renouvellement : '+frenchDate(nextBoundary({rule,since:day},day))+'. Le reste ne change pas aujourd’hui si le budget est inchangé.':'Choisis la date pour activer le renouvellement.'}</Text>}
    {frequency==='yearly'&&<Text style={s.note}>Objectif annuel, pas une réserve immédiate : une part sur douze à chaque paie, utilisable à l’échéance.</Text>}
    <Field label="Mots à reconnaître (séparés par des virgules)" placeholder="Ex. Free, Freebox" value={rules} set={setWords}/>
    {free!==null&&free<0&&<Text accessibilityRole="alert" style={s.warn}>Disponible après : {formatEUR(free)}. </Text>}
    <Button label="Enregistrer la pochette" disabled={saving||amount===null||!name.trim()||!ready} onPress={async()=>{
      if(amount!==null&&await save(async r=>saveEnvelope(r,row.account.id,{id:key.current,name,budget:amount,frequency,calendarRule:dated?rule:undefined,words:rules.split(','),icon,color},day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,budgetRule)),'Pochette enregistrée. Aucun débit.'))close();
    }}/>{remove&&<Button label="Supprimer la pochette" destructive disabled={saving} onPress={remove}/>}</View>;
}
function InlineAmount({label,value,set,saving}:{label:string;value:string;set:(v:string)=>void;saving:boolean}){
 const input=useRef<React.ElementRef<typeof import('react-native').TextInput>>(null);
 return <View style={[s.row,{alignItems:'center',flexWrap:'nowrap'}]}><TextInput ref={input} accessibilityLabel={label} editable={!saving} placeholder={label} keyboardType="decimal-pad" style={[s.input,{flex:1,fontSize:21,fontWeight:'700'}]} value={value} onChangeText={set}/><IconAction icon="edit" label={'Modifier : '+label} disabled={saving} run={()=>input.current?.focus()}/></View>;
}
function GoalForm({row,data,day,save,saving,pocket,close,prefs,remove,name}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs;remove?:()=>void;name:string}&Shared){
 const key=useRef(pocket?.id??newId('goal'));
 const [target,setTarget]=useState(pocket?euroInput(pocket.targetCents!):'');
 const [icon,setIcon]=useState<PocketSymbol>(pocket?pocketSymbol(pocket):'pig'),[color,setColor]=useState(pocket?pocketColor(pocket):pocketPalette[0]);
 const [words,setWords]=useState((pocket?.merchantPatterns??[]).join(', '));
 const t=readCents(target);
 return <View style={{gap:12}}>
  <View style={s.entry}><InlineAmount label="Somme à atteindre (€)" value={target} set={setTarget} saving={saving}/>{pocket&&<PocketDetails pocket={pocket} {...{row,data,day,save,saving,prefs}}/>}</View>
  <Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
  <Field label="Mots à reconnaître (facultatif)" placeholder="Ex. Virement épargne" value={words} set={setWords}/>
  <Button label="Enregistrer l’objectif" disabled={saving||!name.trim()||!t} onPress={async()=>{
   if(t&&await save(async r=>saveTransferGoal(r,row.account.id,{id:key.current,name,target:t,words:words.split(','),icon,color},day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,'Épargne')),'Objectif enregistré. Aucun mouvement bancaire.'))close();
  }}/>{remove&&<Button label="Supprimer la pochette" destructive disabled={saving} onPress={remove}/>}
 </View>;
}
function RulePicker({value,set,saving}:{value:BudgetRule|undefined;set:(v:BudgetRule|undefined)=>void;saving:boolean}){return <><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(rule=><Radio key={rule??'none'} label={rule??'Aucune'} selected={rule===value} disabled={saving} run={()=>set(rule)}/>)}</View></>;}
function PocketDetails({pocket:p,row,data,day,prefs}:{pocket:Pocket;prefs:BudgetPrefs}&Shared){
 const [preview,setPreview]=useState(false);
 const configured=prefs.paydaySchedule?.accountId===row.account.id?prefs.paydaySchedule:undefined,projectedPay=configured?estimatedPayday(data,row.account.id,day,configured)?.date:undefined;
 const f=envelopeFigures(data,p,day),future=protectedFuture(data,p,day),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,legacyAvailable(data,p,day),projectedPay,configured?.dayOfMonth):null;
 if(p.budgetFrequency==='goal'){
  const g=goalProgress(data,p,day,projectedPay,configured?.dayOfMonth);
  return <View style={s.entry}><Text style={s.label}>Déjà de côté : {formatEUR(g.saved)} · Reste à constituer : {formatEUR(g.remaining)}</Text>
   <Progress amount={g.saved} total={g.target} color={pocketColor(p)} hidden={prefs.hideAmounts}/>
   <Text>{g.remaining===0?'Objectif atteint.':'Progression par transferts d’épargne confirmés et associés.'}</Text>
   {g.estimate&&<Text style={s.note}>Atteinte estimée le {frenchDate(g.estimate)}, si les prochaines paies suivent le calendrier prévu.</Text>}</View>;
 }
 return <View style={s.entry}>
   {!annual&&<><Text>Dépensé sur la période : {formatEUR(f.spent)}</Text><Text style={s.label}>{f.left<0?'Budget dépassé de '+formatEUR(-f.left):'Reste dans la pochette : '+formatEUR(f.left)}</Text></>}
   {p.budgetFrequency==='weekly'&&<><Text>Utilisable cette semaine : {formatEUR(Math.max(0,f.left))}</Text><Text>Semaines à venir : {formatEUR(future)} ({weeklyDates(data,p,day).length} échéances)</Text><Text>Total mis de côté : {formatEUR(Math.max(0,f.left)+future)}</Text></>}
   {annual&&<><Text style={s.label}>Mis de côté : {formatEUR(annual.reserved)} / {formatEUR(f.funded)}</Text><Text>Provision mensuelle : {formatEUR(annual.monthly)} · échéance {frenchDate(annual.due)}</Text>{f.left>0&&legacyAvailable(data,p,day)===0&&<Text>Déjà disponible pour l’échéance passée : {formatEUR(f.left)}</Text>}{annual.saved===0&&<Text style={s.muted}>La première provision suit la confirmation de la paie.</Text>}{annual.shortfall>0&&<Text style={s.warn}>À ce rythme, il manquera {formatEUR(annual.shortfall)} à l’échéance.</Text>}</>}
   {(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly')&&(p.schedule?<>
     <Text>{ruleLabel(p.schedule.rule)} · prochain : {frenchDate(nextBoundary(p.schedule,day))}</Text>
     <Link label={preview?'Fermer l’aperçu':'Aperçu du renouvellement'} run={()=>setPreview(!preview)}/>
     {preview&&<Text style={s.note}>Simulation sans écriture : à la prochaine échéance, {formatEUR(f.left)} aujourd’hui → budget de {formatEUR(annual?annual.saved+legacyAvailable(data,p,day):f.funded)} {annual?'avec les sommes déjà mises de côté, hors prochaines paies.':'avant les dépenses du nouveau jour.'} Pas de cumul ni de mouvement bancaire.</Text>}
   </>:<Text style={s.warn}>Date à configurer : pas de renouvellement automatique.</Text>)}
 </View>;
}
function PocketEditor({pocket,close,remove,startConfirm=false,...props}:{pocket?:Pocket;close:()=>void;remove?:()=>Promise<void>;startConfirm?:boolean;prefs:BudgetPrefs}&Shared){
 const [name,setName]=useState(pocket?.name??'');
 const [kind,setKind]=useState<'budget'|'goal'>(pocket?.budgetFrequency==='goal'?'goal':'budget'),[confirm,setConfirm]=useState(startConfirm);
 return <FormPanel title={confirm?'Supprimer '+pocket?.name+' ?':pocket?pocket.name:'Nouvelle pochette'} close={confirm?()=>setConfirm(false):close} saving={props.saving} editableTitle={confirm?undefined:{value:name,set:setName,placeholder:kind==='goal'?'Nom de l’objectif':'Nom de la pochette'}}>
   <View style={{display:confirm?'none':'flex',gap:12}}>
   {!pocket&&<View style={s.chips}><Radio label="Budget" selected={kind==='budget'} disabled={props.saving} run={()=>setKind('budget')}/><Radio label="Objectif d’épargne" selected={kind==='goal'} disabled={props.saving} run={()=>setKind('goal')}/></View>}
   {kind==='goal'?<GoalForm {...props} name={name} pocket={pocket} close={close} remove={remove?()=>setConfirm(true):undefined}/>:<PocketForm {...props} name={name} pocket={pocket} close={close} remove={remove?()=>setConfirm(true):undefined}/>}
   </View>
   {confirm&&remove&&<><Text>Les opérations réelles resteront.</Text><Button label="Confirmer la suppression" disabled={props.saving} onPress={()=>{void remove()}}/></>}
 </FormPanel>;
}
function PocketList(props:Shared&{prefs:BudgetPrefs;allAccounts?:boolean}){
  const [swiped,setSwiped]=useState<string|null>(null),[editor,setEditor]=useState<string|null>(null),[deleting,setDeleting]=useState(false);
  const {row,data,day,saving}=props;
  const configured=props.prefs.paydaySchedule?.accountId===row.account.id?props.prefs.paydaySchedule:undefined;
  const projectedPay=configured?estimatedPayday(data,row.account.id,day,configured)?.date:undefined;
  const selected=row.view.pockets.find(p=>p.id===editor),missingEditor=!!editor&&editor!=='new'&&!selected;
  useEffect(()=>{if(missingEditor){setEditor(null);setDeleting(false)}},[missingEditor]);
  const open=(id:string)=>{setSwiped(null);setEditor(id);setDeleting(false)};
  const close=()=>{setEditor(null);setDeleting(false)};
  const remove=(p:Pocket)=>{open(p.id);setDeleting(true)};
  const deleteSelected=async()=>{if(selected&&await props.save(r=>r.removeCreated('pocket',row.account.id,selected.id),'Pochette supprimée, opérations conservées.'))close()};
  return <View style={s.card}>{props.allAccounts&&<Text style={s.heading}>{row.account.name}</Text>}
    {!row.view.pockets.length&&<Text>Exemples : Courses pour l’alimentation, Internet pour la box.</Text>}
    {row.view.pockets.map(p=>{const f=envelopeFigures(data,p,day),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,legacyAvailable(data,p,day),projectedPay,configured?.dayOfMonth):null;
      const goal=p.budgetFrequency==='goal'?goalProgress(data,p,day,projectedPay,configured?.dayOfMonth):null;
      return <View key={p.id} style={s.entry}><SwipeRow open={swiped===p.id} setOpen={v=>setSwiped(v?p.id:null)} edit={()=>open(p.id)} remove={()=>remove(p)} disabled={saving}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Détails et modification de '+p.name} onPress={()=>open(p.id)} disabled={saving} style={s.txLine}><PocketBadge p={p}/><View style={{flex:1}}><Text style={s.heading}>{p.name}</Text><Text style={s.muted}>{goal?'Objectif · '+formatEUR(goal.target):p.budgetFrequency==='yearly'?'Annuel · '+formatEUR(annual?.reserved??legacyAvailable(data,p,day))+' / '+formatEUR(p.budgetCents??0)+' mis de côté':(p.budgetFrequency?rhythm[p.budgetFrequency]:'Ponctuel')+' · '+formatEUR(f.funded)}</Text><Progress amount={goal?goal.saved:annual?annual.reserved:f.spent} total={goal?goal.target:p.budgetFrequency==='yearly'?p.budgetCents??0:f.funded} color={pocketColor(p)} hidden={props.prefs.hideAmounts}/></View></Pressable>
      </SwipeRow></View>})}
    <Button label="＋ Ajouter" disabled={saving} onPress={()=>open('new')}/>
    {editor&&(selected||editor==='new')&&<PocketEditor key={editor} {...props} pocket={selected} close={close} startConfirm={deleting} remove={selected?deleteSelected:undefined}/>}
  </View>;
}
function Expense(props:Shared){
  const {row,day,save,saving}=props;
  const [open,setOpen]=useState(false),[label,setLabel]=useState(''),[value,setValue]=useState(''),[category,setCategory]=useState('');
  const [choice,setChoice]=useState<Choice>('auto'),[adjust,setAdjust]=useState(false);
  const id=useRef(''),amount=readCents(value), result=resolveEnvelope(row.view.pockets,row.account.id,label,category,choice);
  const picked=row.view.pockets.find(p=>p.id===result.id);
  if(!open)return <Button label="Noter une dépense" disabled={saving} onPress={()=>{id.current=newId('expense');setLabel('');setValue('');setCategory('');setChoice('auto');setAdjust(false);setOpen(true)}}/>;
  return <FormPanel title={'Dépense sur '+row.account.name} close={()=>setOpen(false)} saving={saving}><View style={s.card}>
    <Field label="Libellé ou commerçant" value={label} set={setLabel}/><Field label="Montant payé (€)" numeric value={value} set={setValue}/>
    <CategoryPicker data={props.data} value={category} set={setCategory} saving={saving}/>
    {choice==='auto'&&result.matches.length===1?<Text style={s.label}>Pochette : {picked?.name} · mot reconnu : « {result.matches[0]?.term} »</Text>:
      result.ambiguous?<Text style={s.warn}>Plusieurs pochettes correspondent. Laquelle utiliser ?</Text>:
      <Text style={s.label}>{picked?'Pochette : '+picked.name:choice===null?'Sans pochette':'Aucune correspondance : dépense sans pochette.'}</Text>}
    {(adjust||result.ambiguous)?<PocketSelect row={row} choice={choice} set={setChoice} saving={saving} includeAuto/>:
      !!row.view.pockets.length&&<Link label="Changer de pochette" disabled={saving} run={()=>setAdjust(true)}/>}
    {picked&&amount!==null&&amount>Math.max(0,envelopeFigures(props.data,picked,day).left)&&<Text style={s.warn}>Cette dépense dépasse le montant utilisable. Tu peux la noter : le surplus réduit le budget disponible, pas les provisions à venir.</Text>}
    <Button label="Enregistrer la dépense" disabled={saving||!amount||!label.trim()||result.ambiguous} onPress={async()=>{
      if(amount&&await save(r=>recordMatched(r,row.account.id,label,category,amount,day,id.current,choice),'Dépense enregistrée.'))setOpen(false)
    }}/></View></FormPanel>;
}
function ConfirmMovementAction({label,detail,saving,act}:{label:string;detail:string;saving:boolean;act:()=>Promise<boolean>}){
  const [confirm,setConfirm]=useState(false);
  return confirm?<BottomSheet title={label} dismissible={!saving} close={()=>setConfirm(false)}><Text>{detail}</Text>
    <Button label="Confirmer" disabled={saving} onPress={async()=>{if(await act())setConfirm(false)}}/>
    </BottomSheet>:
    <Link label={label} disabled={saving} run={()=>setConfirm(true)}/>;
}
function MetadataFilter({tx,data,save,saving}: {tx:Transaction}&Shared){
  const [open,setOpen]=useState(false),[field,setField]=useState('libelle'),[value,setValue]=useState(tx.label),[operator,setOperator]=useState<CustomMovementRule['operator']>('exact'),[direction,setDirection]=useState<CustomMovementRule['direction']>(tx.amountCents<0?'out':'in'),[preview,setPreview]=useState(false),[showFields,setShowFields]=useState(false),[fieldQuery,setFieldQuery]=useState(''),[previewLimit,setPreviewLimit]=useState(25);
  const fields=movementFields(data,tx);
  const rule:CustomMovementRule={id:'preview',accountId:tx.accountId,field,value,operator,direction};
  const candidates=customCandidates(data,rule);
  if(!isBankMovementCandidate(data,tx))return null;
  if(!open)return <Link label="Créer un filtre" disabled={saving} run={()=>setOpen(true)}/>;
  return <BottomSheet title="Critère du filtre" close={()=>{setOpen(false);setPreview(false)}} dismissible={!saving}>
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
     {candidates.some(t=>data.bankMovementIncludedIds?.includes(t.id))&&<Text style={s.note}>Les correspondances précédemment réintégrées seront également ignorées par ce nouveau filtre.</Text>}
     {candidates.slice(0,previewLimit).map(t=><Text key={t.id}>{frenchDate(t.date)} · {t.label} · {formatEUR(t.amountCents)}</Text>)}
     {candidates.length>previewLimit&&<Link label={'Voir '+Math.min(25,candidates.length-previewLimit)+' autres correspondances'} run={()=>setPreviewLimit(previewLimit+25)}/>}
     <Button label="Confirmer et ignorer ces correspondances" disabled={saving||!validCustomRule(rule)||candidates.length>previewLimit} onPress={async()=>{if(await save(r=>r.addCustomMovementRule({...rule,id:newId('custom-filter')},candidates.map(t=>t.id)),'Filtre enregistré. Solde bancaire inchangé.')){setOpen(false);setPreview(false)}}}/></>}
    <Link label="Fermer le filtre" disabled={saving} run={()=>{setOpen(false);setPreview(false)}}/>
  </BottomSheet>;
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
 return <View style={s.entry}><Link label={open?'Fermer les filtres bancaires':'Filtres bancaires'} run={()=>setOpen(!open)}/>{open&&<BottomSheet title="Filtres bancaires" close={()=>{setOpen(false);setSample(null);setQuery('')}} dismissible={!saving}>
 {rules.map(r=><View key={r.id} style={s.entry}><Text>{r.label} · {r.direction==='out'?'Débits':'Crédits'}</Text><ConfirmMovementAction label="Désactiver" detail="Restaurer les exclusions automatiques, sans modifier les choix manuels ?" saving={saving} act={()=>save(x=>x.removePocketMovementRule(r.id),'Règle désactivée.')}/></View>)}
 {custom.map(r=><View key={r.id} style={s.entry}><Text>{r.field==='libelle'?'Libellé':'Critère bancaire'} · {r.operator} · {r.value}</Text><ConfirmMovementAction label="Désactiver" detail="Restaurer les exclusions automatiques, sans modifier les choix manuels ?" saving={saving} act={()=>save(x=>x.removeCustomMovementRule(r.id),'Filtre désactivé.')}/></View>)}
 <Field label="Choisir une opération pour créer un filtre" value={query} set={v=>{setQuery(v);setSample(null)}}/>
 {candidates.slice(0,10).map(t=><Pressable key={t.id} accessibilityRole="button" style={[s.txLine,sample===t.id&&s.active]} onPress={()=>setSample(t.id)}><Text style={{flex:1}}>{t.label}</Text><Text>{formatEUR(t.amountCents)}</Text></Pressable>)}
 {tx&&<MetadataFilter key={tx.id} tx={tx} row={row} data={data} save={save} saving={saving} day={day}/>}
 </BottomSheet>}</View>;
}
function HistoryRow({tx,row,day,save,saving,data,done,prefs,pending}:{tx:Transaction;done:()=>void;prefs:BudgetPrefs;pending?:PendingDisplay}&Shared){
 const assignment=tx.pocketAssignments[0];
 const boundary=pending?undefined:paydayExpenseBoundary(data,tx,day);
 const [inCurrent,setInCurrent]=useState(boundary?.inCurrent);
 const [which,setWhich]=useState<Choice>(pending&&!row.view.pockets.some(p=>p.id===assignment?.pocketId)?null:assignment?.pocketId??null),[rule,setRule]=useState<BudgetRule|undefined>(pending?pending.edit?.classification?.budgetRule??undefined:prefs.operationRules?.[tx.id]),[category,setCategory]=useState(tx.categoryId??'');
 const historical=!pending&&(tx.date<row.account.openingDate||data.bankHistoryOnlyIds?.includes(tx.id));
 const goalSelected=row.view.pockets.some(p=>p.id===which&&p.budgetFrequency==='goal'),[confirmGoal,setConfirmGoal]=useState(!!pending?.edit?.classification?.goalTransfer);
 const mayAssign=!isSavingsAccount(row.account)&&tx.amountCents<0&&(tx.status==='booked'||!!pending)&&!historical&&tx.pocketAssignments.length<=1;
 return <FormPanel title="Modifier l’opération" close={done} saving={saving}><View style={s.card}><Text style={s.heading}>{tx.label}</Text><Text style={s.muted}>{tx.date?frenchDate(tx.date):'—'} · {row.account.name}{pending?' · En attente'+(pending.stale?' · non vérifiée':''):''}</Text><Text style={s.amount}>{formatEUR(tx.amountCents)}</Text>
 {pending&&!pending.reference&&<Text style={s.muted}>La banque ne fournit pas de référence stable : le classement s’applique à cette lecture, sans rapprochement automatique.</Text>}
 {mayAssign&&<><Text style={s.label}>Pochette</Text><PocketSelect row={row} saving={saving} choice={which} set={v=>{setWhich(v);setConfirmGoal(false)}}/></>}
 {goalSelected? <>{tx.source==='bank'&&(!assignment?.goalTransfer||which!==assignment.pocketId)&&<Toggle label="Confirmer comme transfert d’épargne" selected={confirmGoal} disabled={saving} run={()=>setConfirmGoal(x=>!x)}/>}</>:<><Text style={s.label}>Règle budgétaire</Text>{!rule&&linkedPlanRule(data,tx)&&<Text style={s.muted}>Automatique : {linkedPlanRule(data,tx)} (prévision)</Text>}<View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Automatique'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View></>}
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 {boundary&&<><Text style={s.label}>{(boundary.event.until??'')>day?'Compter dans la période en cours ?':'Compter dans la période ouverte le '+frenchDate(boundary.day)+' ?'}</Text><Text style={s.muted}>Même jour que la paie, heure inconnue.</Text><View style={s.chips}><Radio label="Oui" selected={inCurrent===true} disabled={saving} run={()=>setInCurrent(true)}/><Radio label="Non · période précédente" selected={inCurrent===false} disabled={saving} run={()=>setInCurrent(false)}/></View></>}
 <Button label="Appliquer le classement" disabled={saving||goalSelected&&which!==assignment?.pocketId&&(tx.source!=='bank'||!confirmGoal)||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(await save(async r=>{if(pending){await r.editPendingOperation(pending,{classification:{...(mayAssign&&which!=='auto'?{pocketId:which}:{}),budgetRule:goalSelected?'Épargne':rule??null,category:category.trim()||null,goalTransfer:goalSelected&&(confirmGoal||!!assignment?.goalTransfer)}});return;}await r.saveOperationClassification(tx.id,tx.accountId,day,mayAssign&&which!=='auto'?which:undefined,goalSelected?'Épargne':rule??null,category.trim()||null,confirmGoal);if(boundary&&inCurrent!==undefined&&inCurrent!==boundary.inCurrent)await setPaydayExpensePeriod(r,tx.id,tx.accountId,boundary.day,boundary.event.month,day,inCurrent);},pending?'Classement provisoire enregistré.':'Classement corrigé, aucun nouveau débit.'))done()}}/>
 {!pending&&tx.source==='manual'&&<ManualEdit key={tx.id} tx={tx} row={row} data={data} day={day} save={save} saving={saving} initialOpen done={done}/>}
 </View></FormPanel>;
}
function SalaryCredit({tx,data,day,save,saving,prefs,initialOpen=false,done}:{tx:Transaction;prefs:BudgetPrefs;initialOpen?:boolean;done?:()=>void}&Shared){
 const [open,setOpen]=useState(initialOpen),[anchor,setAnchor]=useState(String(prefs.paydaySchedule?.accountId===tx.accountId?prefs.paydaySchedule.dayOfMonth:Number(tx.date.slice(8))));
 if(!eligibleSalaryCredit(data,tx.accountId,tx.id,day))return null;
 const close=()=>{setOpen(false);done?.()};
 const linked=prefs.paydaySchedule?.accountId===tx.accountId&&prefs.paydaySchedule.linkedCreditId===tx.id;
 const historical=data.renewals?.find(e=>e.salaryCreditId===tx.id&&e.historicalCreditDay);
 const v=Number(anchor),valid=/^\d{1,2}$/.test(anchor)&&v>=1&&v<=31;
 let preview:ReturnType<typeof previewSalaryAssociation>|undefined,err='';
 if(open&&valid)try{preview=previewSalaryAssociation(data,tx.id,tx.accountId,day,v);}catch(e){err=(e as Error).message;}
 return <View style={s.entry}>{(linked||historical)&&<Text style={s.label}>✓ Paie associée{historical?' · '+budgetMonthLabel(historical.month+'-01',null):' à cette opération'}</Text>}
 {open?<BottomSheet title="Associer à ma paie" dismissible={!saving} close={close}><Text>Confirme que ce crédit est ta paie. Aucun crédit bancaire ne sera ajouté.</Text>
 <DateSelector label="Jour habituel de paie (1–31)" mode="day" value={anchor} set={setAnchor} disabled={saving}/>
 {preview&&<><Text style={s.label}>{budgetMonthLabel(preview.month+'-01',null)} · {frenchDate(preview.day)} → {frenchDate(addDays(preview.until,-1))}</Text>
 {preview.kind==='historical'?<Text style={s.note}>Association historique uniquement. La paie actuelle, les soldes et les provisions restent inchangés.</Text>:preview.kind==='already'?<Text style={s.note}>Période déjà provisionnée, pas de double réservation.</Text>:preview.kind==='repair'?<><Text style={s.note}>Corrige la date de départ à celle du crédit. Les provisions déjà effectuées sont conservées et les dépenses de la période recalculées.</Text><Text style={s.label}>Disponible après : {formatEUR(preview.available)}</Text></>:<><Text style={s.note}>Renouvelle les pochettes mensuelles sur cette période. Les dépenses après la paie restent comptées ; les débits déjà importés le même jour restent dans la période précédente.</Text>{preview.event?.annual?.map(a=><Text key={a.id}>{data.pockets.find(p=>p.id===a.id)?.name??'Annuel'} : +{formatEUR(a.amount)} mis de côté</Text>)}<Text style={s.label}>Disponible après : {formatEUR(preview.available)}</Text></>}
 </>}{err&&<Text style={s.warn}>{err}</Text>}
 <Button label={preview?.kind==='historical'?'Associer la paie passée':preview?.kind==='repair'?'Confirmer la correction':'Confirmer la paie et les provisions'} disabled={saving||!valid||!preview} onPress={async()=>{if(await save(r=>confirmLinkedSalary(r,tx.id,tx.accountId,day,v),preview?.kind==='historical'?'Paie historique associée.':'Paie associée ; provisions actualisées.'))close()}}/>
 </BottomSheet>:<Link label={linked?'Gérer ma paie et les provisions':'Associer à ma paie'} run={()=>{setAnchor(String(prefs.paydaySchedule?.accountId===tx.accountId?prefs.paydaySchedule.dayOfMonth:Number(tx.date.slice(8))));setOpen(true)}}/>}
 </View>;
}
function LegacyPlans({data,rows,save,saving}:{data:AlfredData;rows:Row[];save:Save;saving:boolean}){
 const old=rows.flatMap(x=>charges(data,x.account.id));const [open,setOpen]=useState(false),[swiped,setSwiped]=useState<string|null>(null),[expanded,setExpanded]=useState<string|null>(null),[editing,setEditing]=useState<string|null>(null),[label,setLabel]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState('');
 if(!old.length)return null;
 return <View style={s.card}><Link label="Anciennes prévisions" run={()=>setOpen(!open)}/>{open&&old.map(({f,paid,choices})=><View key={f.id} style={s.entry}>
 <SwipeRow open={swiped===f.id} setOpen={v=>setSwiped(v?f.id:null)} edit={paid?undefined:()=>{setExpanded(f.id);setEditing(f.id);setLabel(f.label);setAmount(euroInput(-f.amountCents));setDate(f.startDate)}} remove={paid?undefined:()=>confirmAction('Supprimer la prévision ?','Aucun paiement ne sera effacé.',()=>save(r=>r.removeCreated('plan',f.accountId!,f.id),'Prévision supprimée.'))} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setSwiped(null);setEditing(null);setExpanded(x=>x===f.id?null:f.id)}} style={s.txLine}><Text style={{flex:1}}>{f.label} · {paid?'Payée':'À payer'}</Text><Text>{formatEUR(-f.amountCents)}</Text></Pressable></SwipeRow>
 {expanded===f.id&&<>{editing===f.id&&!paid?<BottomSheet title="Modifier la prévision" dismissible={!saving} close={()=>setEditing(null)}><Field label="Libellé" value={label} set={setLabel}/><Field label="Montant (€)" value={amount} numeric set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/><Button label="Enregistrer" disabled={saving||!label.trim()||!readCents(amount)||!isCivilDate(date)} onPress={async()=>{const v=readCents(amount);if(v&&await save(async r=>{const fresh=await r.loadAll(),current=charges(fresh,f.accountId!).find(x=>x.f.id===f.id),a=fresh.accounts.find(x=>x.id===f.accountId);if(!current||current.paid||!a||date<a.openingDate)throw Error('Échéance déjà rapprochée ou date invalide.');await r.updateRecurring({...current.f,label:label.trim(),amountCents:-v,startDate:date,endDate:date})},'Prévision modifiée.'))setEditing(null)}}/></BottomSheet>:paid?<Link label="Dissocier sans supprimer le paiement" disabled={saving} run={()=>confirmAction('Dissocier cette prévision ?','Le paiement réel est conservé.',()=>save(r=>matchCharge(r,f.accountId!,f.id,paid.id,true),'Lien retiré, paiement conservé.'),false)}/>:choices.map(t=><Link key={t.id} disabled={saving} label={'Associer : '+t.label+' · '+t.date} run={()=>confirmAction('Associer cette opération ?',t.label,()=>save(r=>matchCharge(r,f.accountId!,f.id,t.id),'Associé, aucun nouveau débit.'),false)}/>)}</>}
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
 {expanded===slot.id&&(slot.status==='ignored'?<Link label="Réintégrer pour vérification" disabled={saving} run={()=>confirmAction('Réintégrer pour vérification ?','Le solde bancaire reste inchangé.',()=>act(accountId,slot,'restore'),false)}/>:<>{matches.length>0&&<Text style={s.muted}>Opérations existantes possibles</Text>}{matches.map(t=><Link key={t.externalId} label={'Associer : '+t.label+' · '+frenchDate(t.date)+' · '+formatEUR(t.amountCents)} disabled={saving||!slot.seen} run={()=>confirmAction('Associer cette observation ?','Aucune nouvelle opération ne sera créée.',()=>act(accountId,slot,'associate',t.externalId),false)}/>)}
 <Button label="Confirmer une opération distincte" disabled={saving||!slot.seen} onPress={()=>confirmAction('Opération distincte ?',(o.dateSource&&o.dateSource!=='booking'?'La banque ne fournit pas la date comptable. Confirme que la date affichée correspond bien à cette opération réelle. ':'')+'Confirme qu’elle existe réellement et n’est pas déjà dans Alfred. Le solde communiqué par la banque ne sera pas débité une seconde fois.',()=>act(accountId,slot,'distinct'),false)}/>
 <Link label="Ignorer cette observation" disabled={saving} run={()=>confirmAction('Ignorer cette observation ?','Elle restera consultable et pourra être réintégrée à la vérification.',()=>act(accountId,slot,'ignore'),false)}/></>)}</View>})}</>}
 </View>;
}
/** Classification rules are not bank identity reconciliation: they never join or
 * duplicate postings; a matched new debit retains its real bank reference. */
function MatcherEditor({example,existing,row,data,day,prefs,save,saving,close}:{example?:Transaction;existing?:OperationMatcher;prefs:BudgetPrefs;close:()=>void}&Shared){
 const ruleId=useRef(existing?.id??newId('matcher'));
 const [pocket,setPocket]=useState<Choice>(existing?existing.pocketId:example?.pocketAssignments[0]?.pocketId??null);
 const [rule,setRule]=useState<BudgetRule|undefined>(existing?.budgetRule??(example?prefs.operationRules?.[example.id]:undefined));
 const [category,setCategory]=useState(existing?.category??example?.categoryId??''),[test,setTest]=useState(false),[apply,setApply]=useState(!existing&&!!example&&isMatchable(data,example));
 const goalSelected=row.view.pockets.some(p=>p.id===pocket&&p.budgetFrequency==='goal'),effectiveRule=goalSelected?'Épargne':rule;
 let draft:OperationMatcher|undefined;
 try{if(pocket!=='auto')draft=existing?{...existing,pocketId:pocket,budgetRule:effectiveRule,category:category.trim()||undefined}:example?matcherFrom(data,example,ruleId.current,day,pocket,effectiveRule,category.trim()||undefined):undefined;}catch{}
 const matching=draft?data.transactions.filter(t=>matchingCandidates(data,t,[{...draft!,enabled:true}],true).length):[];
 return <FormPanel title={existing?'Modifier un rapprochement':'Nouveau rapprochement'} close={close} saving={saving}><View style={s.card}>
 <Text style={s.heading}>{existing?.label??example?.label}</Text><Text style={s.muted}>{row.account.name} · {draft?.criterion==='mandate'?'Mandat SEPA reconnu':'Libellé exact normalisé'}</Text>
 {example&&<Text style={s.amount}>{formatEUR(example.amountCents)} · {frenchDate(example.date)}</Text>}
 <Text style={s.label}>Pochette</Text><PocketSelect row={row} saving={saving} choice={pocket} set={setPocket}/>
 {!goalSelected&&<><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Automatique'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View></>}
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 <Text style={s.muted}>Même compte, montant variable. En cas de conflit, Alfred te demandera de vérifier.</Text>
 {example&&!existing&&isMatchable(data,example)&&<Toggle label="Classer aussi cette opération" selected={apply} disabled={saving} run={()=>setApply(!apply)}/>}
 <Link label={test?'Masquer le test':'Tester sur l’historique ('+matching.length+')'} disabled={saving||!draft} run={()=>setTest(!test)}/>
 {test&&<>{matching.slice(0,15).map(t=><View key={t.id} style={s.row}><Text style={{flex:1}}>{frenchDate(t.date)} · {t.label}</Text><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></View>)}{matching.length>15&&<Text style={s.muted}>… et {matching.length-15} autres.</Text>}</>}
 <Button label="Enregistrer" disabled={saving||!draft||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(draft&&await save(r=>r.saveOperationMatcher(draft!,day,apply),'Rapprochement enregistré.'))close()}}/>
 
 </View></FormPanel>;
}
function MatchingPage({data,rows,day,prefs,save,saving,scope}:{data:AlfredData;rows:Row[];day:string;prefs:BudgetPrefs;save:Save;saving:boolean;scope:string|null}){
 const rules=prefs.operationMatchers??[],[query,setQuery]=useState(''),[choose,setChoose]=useState(false),[example,setExample]=useState<Transaction|null>(null),[editing,setEditing]=useState<OperationMatcher|null>(null),[limit,setLimit]=useState(30),[suggestionLimit,setSuggestionLimit]=useState(12);
 const allowed=new Set(rows.filter(r=>!scope||r.account.id===scope).map(r=>r.account.id));
 const suggestions=suggestedMatches(data,rules).filter(x=>allowed.has(x.example.accountId));
 useEffect(()=>{setSuggestionLimit(12)},[scope]);
 const debits=operationList(data.transactions.filter(t=>allowed.has(t.accountId)&&isMatchable(data,t,true)),null,'all',query).filter(t=>t.amountCents<0);
 const currentRow=rows.find(r=>r.account.id===(editing?.accountId??example?.accountId));
 const close=()=>{setExample(null);setEditing(null);setChoose(false)};
 const persist=async(next:OperationMatcher[])=>save(r=>saveBudgetPrefs(r,{operationMatchers:next}),'Rapprochements actualisés.');
 return <>
 <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>Rapprochements automatiques</Text><IconAction icon="plus" label="Créer un rapprochement" disabled={saving} run={()=>{setChoose(true);setQuery('');setLimit(30)}}/></View>
 {!rules.some(r=>allowed.has(r.accountId))&&<Text style={s.muted}>Aucune règle. Choisis un débit pour classer les prochains.</Text>}
 {rules.filter(r=>allowed.has(r.accountId)).map(r=><View key={r.id} style={s.entry}><View style={s.row}><View style={{flex:1}}><Text style={s.label}>{r.label}</Text><Text style={s.muted}>{rows.find(x=>x.account.id===r.accountId)?.account.name} · {data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette'}{r.category?' · '+r.category:''}</Text></View><IconAction icon="edit" label={'Modifier '+r.label} disabled={saving} run={()=>setEditing(r)}/><IconAction icon="close" label={'Supprimer '+r.label} color="#f87171" disabled={saving} run={()=>confirmAction('Supprimer ce rapprochement ?','Les opérations déjà classées restent inchangées.',()=>persist(rules.filter(x=>x.id!==r.id)))}/></View><Link label={r.enabled?"Actif · désactiver":"Inactif · activer"} disabled={saving} run={()=>confirmAction(r.enabled?"Désactiver ce rapprochement ?":"Activer ce rapprochement ?",r.label,()=>persist(rules.map(x=>x.id===r.id?{...x,enabled:!x.enabled}:x)),false)}/></View>)}
 </View>
 {suggestions.length>0&&<View style={s.card}><Text style={s.cardTitle}>Récurrences repérées · {suggestions.length}</Text>{suggestions.slice(0,suggestionLimit).map(({example:t,count})=><Pressable key={t.id} accessibilityRole="button" onPress={()=>setExample(t)} style={s.txLine}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{rows.find(x=>x.account.id===t.accountId)?.account.name} · {count} opérations</Text></View><Icon name="plus"/></Pressable>)}{suggestions.length>suggestionLimit&&<Link label="Afficher plus" run={()=>setSuggestionLimit(n=>n+12)}/>}</View>}
 {(prefs.matchingReviewIds??[]).some(id=>data.transactions.some(t=>t.id===id&&allowed.has(t.accountId)))&&<View style={s.card}><Text style={s.cardTitle}>À vérifier</Text>{(prefs.matchingReviewIds??[]).map(id=>{const t=data.transactions.find(x=>x.id===id&&allowed.has(x.accountId));if(!t)return null;return <View key={id} style={s.entry}><Text style={s.label}>{t.label} · {formatEUR(t.amountCents)}</Text>{data.pockets.filter(p=>p.accountId===t.accountId&&p.budgetFrequency==='goal'&&!p.archivedAt&&isMatchable(data,t)).map(p=><Button key={'goal:'+p.id} label={'Associer le transfert à '+p.name} disabled={saving} onPress={()=>confirmAction('Confirmer le transfert d’épargne ?',t.label,()=>save(repo=>repo.saveOperationClassification(id,t.accountId,day,p.id,'Épargne',undefined),'Transfert associé.'),false)}/>)}{matchingCandidates(data,t,rules).filter(r=>matcherApplicable(data,t,r)).map(r=><Button key={r.id} label={'Appliquer : '+(data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette')+(r.budgetRule?' · '+r.budgetRule:'')+(r.category?' · '+r.category:'')} disabled={saving} onPress={()=>confirmAction('Confirmer le classement ?',r.label,()=>save(repo=>repo.resolveOperationMatching(id,r.id,day),'Rapprochement confirmé.'),false)}/>)}<Link label="Conserver le classement actuel" disabled={saving} run={()=>confirmAction('Conserver le classement actuel ?',t.label,()=>save(repo=>repo.resolveOperationMatching(id,null,day),'Vérification terminée.'),false)}/></View>})}</View>}
 {choose&&!example&&!editing&&<FormPanel title="Choisir une opération" close={close} saving={saving}><View style={s.card}><TextInput accessibilityLabel="Rechercher un débit" placeholder="Netflix, abonnement…" style={s.input} value={query} onChangeText={v=>{setQuery(v);setLimit(30)}}/>{debits.slice(0,limit).map(t=><Pressable key={t.id} accessibilityRole="button" style={s.txLine} onPress={()=>setExample(t)}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{frenchDate(t.date)} · {rows.find(x=>x.account.id===t.accountId)?.account.name}</Text></View><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></Pressable>)}{!debits.length&&<Text>Aucun débit correspondant.</Text>}{debits.length>limit&&<Link label="Afficher plus" run={()=>setLimit(limit+30)}/>}</View></FormPanel>}
 {currentRow&&(example||editing)&&<MatcherEditor key={editing?.id??example!.id} example={example??undefined} existing={editing??undefined} row={currentRow} data={data} day={day} prefs={prefs} save={save} saving={saving} close={close}/>}
 </>;
}
/** Identical action strip and editor for the full statement and Budget's recent rows. */
function OperationRows(props:{txs:Transaction[];rows:Row[];data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs;ignored?:boolean;pendingRows?:PendingDisplay[]}){
 const {txs,rows,data,save,saving,ignored=false,pendingRows=[]}=props;
 const [swiped,setSwiped]=useState<string|null>(null),[editing,setEditing]=useState<string|null>(null),[salaryEditor,setSalaryEditor]=useState<string|null>(null);
 return <>{[...pendingRows.map(pendingTransaction),...txs].map(t=>{const pending=pendingRows.find(x=>x.id===t.id),account=rows.find(x=>x.account.id===t.accountId);if(!account)return null;
 const local=t.source==='manual'&&!t.accountId.startsWith('eb:');
 const canEdit=!ignored&&(t.status==='booked'||!!pending),salaryEligible=!pending&&!!eligibleSalaryCredit(data,t.accountId,t.id,props.day),pocket=account.view.pockets.find(p=>p.id===t.pocketAssignments[0]?.pocketId);
 const canIgnore=isBankMovementCandidate(data,t,!!pending);
 const canRemove=local&&!t.forecastOccurrenceId&&!t.payConfirmed;
 const chooseEdit=canEdit?()=>{setSalaryEditor(null);setEditing(t.id)}:undefined;
 const chooseRemove=canIgnore?()=>confirmAction(ignored?'Réintégrer cette opération ?':'Ignorer cette opération ?',ignored?'Le solde bancaire ne change pas.':'Confirme un mouvement entre tes propres comptes ou pochettes, pas une dépense ou un virement externe. Il sera retiré du budget, pas du solde bancaire.',()=>save(r=>pending?r.editPendingOperation(pending,{decision:ignored?'include':'exclude'}):r.markCustomMovement(t.id,!ignored),ignored?'Opération réintégrée.':'Déplacement ignoré. Solde bancaire inchangé.'),false):canRemove?()=>confirmAction('Supprimer la saisie manuelle ?','Seule l’écriture locale sera retirée ; aucun mouvement bancaire.',()=>save(r=>t.amountCents>0?eraseManualCredit(r,t.id):r.removeCreated('expense',account.account.id,t.id),'Saisie supprimée.')):undefined;
 return <View key={t.id} style={s.listItem}>
 <SwipeRow tapToReveal open={swiped===t.id} setOpen={v=>{setSwiped(v?t.id:null);if(v){setEditing(null);setSalaryEditor(null)}}} edit={chooseEdit} remove={chooseRemove} removeLabel={canIgnore?(ignored?'Réintégrer':'Ignorer'):'Supprimer'} extra={salaryEligible&&!ignored?{name:'pay',label:'Paie',icon:'wallet',run:()=>{setEditing(null);setSalaryEditor(t.id)}}:undefined} disabled={saving}>
 <Pressable accessibilityRole="button" accessibilityState={{expanded:swiped===t.id}} onPress={()=>{setEditing(null);setSalaryEditor(null)}} disabled={saving} style={s.txLine}><View style={s.homeRowIcon} accessibilityLabel={pocket?'Pochette '+pocket.name:undefined}><Icon name={pocket?pocketSymbol(pocket):'wallet'} color={pocket?pocketColor(pocket):undefined}/></View><View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={1} style={s.label}>{t.label||'Sans libellé'}</Text><Text style={s.muted}>{t.date?t.date.slice(8)+'/'+t.date.slice(5,7):'—'}{pending?' · En attente'+(pending.stale?' · non vérifiée':''):''} · {account.account.name}</Text></View><Text style={[s.amount,t.amountCents>0&&{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text></Pressable></SwipeRow>
 {editing===t.id&&<HistoryRow key={t.id} {...props} row={account} tx={t} pending={pending} done={()=>setEditing(null)}/>} {salaryEditor===t.id&&<SalaryCredit tx={t} {...props} row={account} key={t.id} initialOpen done={()=>setSalaryEditor(null)}/>}</View>})}</>;
}
function History(props:Shared&{rows:Row[];prefs:BudgetPrefs;scope:string|null}){
 const {data,save,saving,rows}=props;
 const [mode,setMode]=useState<OperationMode>('all'),[query,setQuery]=useState(''),[actionsEpoch,setActionsEpoch]=useState(0),[limit,setLimit]=useState(25);
 const scope=props.scope;const [period,setPeriod]=useState<'all'|30|60|90|'month'>('all'),[explicitMonth,setMonth]=useState<string|null>(null),[group,setGroup]=useState(''),[filters,setFilters]=useState(false),[search,setSearch]=useState(false);
 const month=displayedMonth(props.day,explicitMonth),included=rows.filter(x=>!scope||x.account.id===scope),allowed=new Set(included.map(x=>x.account.id));
 const owned=(mode==='ignored'?data.bankInternalMovements??[]:data.transactions).filter(t=>allowed.has(t.accountId));
 const names=Object.fromEntries(included.flatMap(x=>x.view.pockets.map(p=>[p.id,p.name])));
 const provisional=useMemo(()=>pendingDisplay(data),[data]);
 const pendingInScope=provisional.filter(t=>allowed.has(t.accountId)&&(mode==='ignored'?t.ignored:!t.ignored)),groupTransactions=[...owned,...pendingInScope.map(pendingTransaction)];
 const validGroup=!group||(group.startsWith('p:')?Object.hasOwn(names,group.slice(2)):groupTransactions.some(t=>t.categoryId===group.slice(2)));
 useEffect(()=>{if(!validGroup)setGroup('')},[validGroup]);
 const txs=operationList(owned,scope,mode,query,names,typeof period==='number'?historyStart(props.day,period):undefined).filter(t=>(period!=='month'||t.date.startsWith(month+'-'))&&(!group||!validGroup||(group.startsWith('p:')?t.pocketAssignments.some(x=>x.pocketId===group.slice(2)):t.categoryId===group.slice(2))));
 const pendingRows=pendingInScope.filter(t=>(mode==='debits'?t.cents<0:mode==='credits'?t.cents>=0:true)&&(!group||!validGroup||(group.startsWith('p:')?t.edit?.classification?.pocketId===group.slice(2):t.edit?.classification?.category===group.slice(2)))&&(period==='all'||!!t.date&&(period==='month'?t.date.startsWith(month+'-'):t.date>=historyStart(props.day,period)))&&(!query||normalizeSearch([t.label,t.date??'',t.date?.split('-').reverse().join('/')??'',names[t.edit?.classification?.pocketId??'']??'',t.edit?.classification?.category??''].join(' ')).includes(normalizeSearch(query))));
 const pendingUnavailable=included.filter(x=>data.bankPending?.[x.account.id]?.status==='unavailable');
 const pendingBooked=included.some(x=>pendingRows.some(t=>t.accountId===x.account.id)&&['ITBD','CLBD'].includes(data.bankBalanceReferences?.[x.account.id]?.balanceType??''));
 const reset=()=>{setActionsEpoch(n=>n+1);setLimit(25);};
 const modes:[OperationMode,string][]=[['all','Tout'],['debits','Débits'],['credits','Crédits'],['ignored','Ignorés']];
 return <View style={s.card}><View style={[s.row,{alignItems:'center'}]}><Text style={s.cardTitle}>{mode==='ignored'?'Opérations ignorées':'Relevé'}</Text><View style={{flexDirection:'row',gap:4}}><IconAction icon="search" label="Rechercher" selected={search||!!query} run={()=>{setSearch(!search);if(search){setQuery('');reset();}}}/><IconAction icon="filter" label="Filtres" selected={filters||mode!=='all'||period!=='all'||!!group} run={()=>setFilters(!filters)}/></View></View>
 {search&&<TextInput accessibilityLabel="Rechercher une opération" placeholder="Rechercher" style={s.input} value={query} onChangeText={v=>{setQuery(v);reset()}}/>}
 {filters&&<BottomSheet title="Filtres du relevé" close={()=>setFilters(false)} dismissible={!saving}>
 <Text style={s.muted}>Type</Text><View style={s.chips}>{modes.map(([id,label])=><Radio key={id} label={label} selected={mode===id} disabled={saving} run={()=>{setMode(id);setGroup('');reset()}}/>)}</View>
 <Text style={s.muted}>Période</Text><View style={s.chips}>{(['all',30,60,90,'month'] as const).map(p=><Radio key={p} label={p==='all'?'Tout':p==='month'?'Mois':p+' j'} selected={period===p} disabled={saving} run={()=>{setPeriod(p);reset()}}/>)}</View>
 {period==='month'&&<DateSelector label="Mois des opérations" mode="month" value={month} max={props.day} set={m=>{setMonth(m===monthKeyOf(props.day)?null:m);reset()}} disabled={saving}/>}
 {mode!=='ignored'&&<><Text style={s.muted}>Pochette / catégorie</Text><View style={s.chips}><PocketGrid pockets={included.flatMap(r=>r.view.pockets)} choice={group.startsWith('p:')?group.slice(2):null} set={v=>{setGroup(v?'p:'+v:'');reset()}} saving={saving} emptyLabel="Toutes les pochettes"/>{groupedCategories({...data,transactions:groupTransactions}).map(g=>({name:g.name,values:g.values.filter(c=>groupTransactions.some(t=>t.categoryId===c))})).filter(g=>g.values.length>0).map(g=><View key={g.name} style={{width:'100%',gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.values.map(c=><Radio key={c} label={c} selected={group==='c:'+c} disabled={saving} run={()=>{setGroup('c:'+c);reset()}}/>)}</View></View>)}</View></>}
 <Link label="Réinitialiser" run={()=>{setMode('all');setPeriod('all');setMonth(null);setGroup('');setQuery('');reset()}}/><Link label="Fermer" run={()=>setFilters(false)}/></BottomSheet>}
 {pendingUnavailable.length>0&&<Text style={s.muted}>En attente non vérifiées : {pendingUnavailable.map(x=>x.account.name).join(', ')}.</Text>}
 {pendingRows.length>0&&<><Text style={s.muted}>En attente · non comptabilisées{pendingBooked?' · solde comptabilisé non anticipé':''}</Text><OperationRows key={'pending:'+actionsEpoch} {...props} txs={[]} pendingRows={pendingRows.slice(0,limit)} ignored={mode==='ignored'}/></>}
 {!txs.length&&!pendingRows.length&&<Text style={s.muted}>Aucune opération{pendingUnavailable.length?' comptabilisée':''}.</Text>}
 <OperationRows key={actionsEpoch} {...props} txs={txs.slice(0,limit)} ignored={mode==='ignored'}/>
 {(txs.length>limit||pendingRows.length>limit)&&<Link label="Afficher plus" run={()=>setLimit(limit+25)}/>}</View>;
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
  const newAvailable=reservationView(after,accountId,day,prefs.paydaySchedule).unallocatedCents;
  return <View style={s.card}><Text style={s.heading}>De paie à paie · {row.account.name}</Text>
    {latest&&<Text>Période confirmée : {monthLabel(latest.month)}.</Text>}
    {mode==='closed'?<>
      {!!(monthly.length+dated.length+goals.length)&&<Button label={linkedPreview?.kind==='repair'?'Corriger la date de paie':'Ma paie est arrivée'} disabled={saving||linkedPreview?.kind==='already'||(!linkedPreview&&!!latest?.until&&latest.day===day)} onPress={()=>{choose(inferFundsMonth(day));changeUntil(defaultUntil);setMode('preview')}}/>}
      {latest&&!latest.until&&!!dated.length&&<Link label="Provisionner la paie déjà confirmée" run={()=>{choose(latest.month);changeUntil(defaultUntil);setMode('preview')}}/>}
      {latest&&<Link label="Annuler la dernière confirmation" run={()=>setMode('undo')} disabled={saving}/>}
    </>:<BottomSheet title="Gérer la période de paie" dismissible={!saving} close={()=>setMode('closed')}>{mode==='preview'&&linkedPreview?<>
      <Text style={s.label}>{monthLabel(linkedPreview.month)} · {frenchDate(linkedPreview.day)} → {frenchDate(addDays(linkedPreview.until,-1))}</Text>
      <Text>{linkedPreview.kind==='repair'?'Corrige la date de départ sur le crédit associé, sans renouveler les provisions.':'Renouvelle les pochettes à la date du crédit associé à ta paie.'}</Text>
      <Text style={s.label}>Disponible après : {formatEUR(linkedPreview.available)}</Text>
      <Button label={linkedPreview.kind==='repair'?'Confirmer la correction':'Confirmer le renouvellement'} disabled={saving||linkedPreview.kind==='already'} onPress={async()=>{if(configured&&linkedCredit&&await save(r=>confirmLinkedSalary(r,linkedCredit.id,accountId,day,configured),'Paie actualisée, solde bancaire inchangé.'))setMode('closed');}}/>
      
    </>:mode==='preview'?<>
      {linkedError&&<Text style={s.note}>Le crédit précédemment associé ne peut pas ouvrir cette période. Associe la nouvelle opération de paie ou confirme une période manuelle.</Text>}
      <Text style={s.label}>Quel mois cette paie finance-t-elle ?</Text>
      <View style={s.chips}>{[current,next].map(m=><Radio key={m} label={monthLabel(m)} selected={month===m} disabled={saving} run={()=>choose(m)}/>)}</View>
      <DateSelector label="Prochaine paie prévue" value={until} set={changeUntil} disabled={saving}/>
      <Text>Réinitialise les budgets et provisionne semaines/annuels. Ne pas répéter si déjà réparti.</Text>
      {!!err&&<Text style={s.warn}>{err}</Text>}
      {!err&&!blocked&&dated.map(p=>{const dates=weeklyDates(after,p,day),f=envelopeFigures(after,p,day),n=protectedFuture(after,p,day);
        return <Text key={p.id}>{p.name} : {p.budgetFrequency==='weekly'?formatEUR(Math.max(0,f.left))+' utilisables cette semaine + '+dates.length+' semaines à venir ('+formatEUR(n)+') = '+formatEUR(Math.max(0,f.left)+n)+' réservés. '+dates.map(frenchDate).join(', '):formatEUR(n-protectedFuture(data,p,day))+' mis de côté à cette paie ; '+formatEUR(n)+' prévus pour le '+frenchDate(nextBoundary(p.schedule!,day))+'.'}</Text>})}
      {!upgrade&&!err&&!blocked&&goals.map(p=>{const before=goalProgress(data,p,day),end=goalProgress(after,p,day);return <Text key={p.id}>{p.name} : {formatEUR(end.saved-before.saved)} ajoutés, total {formatEUR(end.saved)} / {formatEUR(end.target)}.</Text>})}
      {upgrade&&<Text>La paie est déjà confirmée : tes pochettes mensuelles restent intactes.</Text>}
      {!upgrade&&lines.map(x=><Text key={x.p.id}>{x.p.name} : {formatEUR(x.left)} → {formatEUR(x.funded)}</Text>)}
      <Text style={s.label}>Budget disponible après confirmation : {formatEUR(newAvailable)}</Text>
      {newAvailable<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible sera négatif. Tu peux confirmer quand même.</Text>}
      {blocked&&<Text>Cette période ou une plus récente a déjà été confirmée.</Text>}
      <Button label="Confirmer le renouvellement" disabled={saving||blocked||!!err||!(lines.length+dated.length+goals.length)} onPress={async()=>{
        if(await save(r=>r.confirmSalaryPeriod(accountId,day,month,until),'Paie confirmée, provisions mises à jour. Solde bancaire inchangé.'))setMode('closed');
      }}/>
    </>:latest?<>
      <Text>Annuler le renouvellement de {monthLabel(latest.month)} ? Les dépenses restent dans ton historique.</Text>
      <Button label="Oui, annuler le renouvellement" disabled={saving} onPress={async()=>{
        if(await save(r=>r.cancelMonthly(accountId,latest.month),'Renouvellement annulé, dépenses conservées.'))setMode('closed');
      }}/><Link label="Conserver la période" disabled={saving} run={()=>setMode('closed')}/>
    </>:null}</BottomSheet>}</View>;
}

function ExpenseEstimator({data,rows,day,accountId,saving,goal,schedule,unit,thresholds,operationRules}:{data:AlfredData;rows:Row[];day:string;accountId:string|null;saving:boolean;goal:number;schedule?:PaydaySchedule;unit?:BudgetRhythm;thresholds?:WeatherThresholds;operationRules?:Record<string,BudgetRule>}){
  const {hideAmounts}=usePresentation();
  const [pocketId,choosePocket]=useState<string|null>(null),[amount,setAmount]=useState('');
  useEffect(()=>choosePocket(null),[accountId]);
  const target=rows.find(x=>x.account.id===accountId);
  const selected=target?.view.pockets.find(p=>p.id===pocketId);
  const value=readCents(amount);
  let result:ReturnType<typeof estimatePurchase>|null=null,error='';
  if(target&&value!==null&&value>0)try{result=estimatePurchase(data,target.account.id,selected?.id??null,value,day,schedule,thresholds,operationRules)}catch(e){error=e instanceof Error?e.message:'Estimation indisponible.'}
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
      {result.daily&&<View style={s.row}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><RhythmGauge level={rhythmLevel(result.afterWeather?.ratio??null,result.daily.after,thresholds)}/><Text>{hideAmounts?'Rythme':rhythmLevel(result.afterWeather?.ratio??null,result.daily.after,thresholds)?.label??'Sans référence'}</Text></View><Text style={s.amount}>{formatEUR(rhythmRate(unit==='week'?result.after.available/result.daily.days:result.daily.after,unit))} / {unit==='week'?'sem.':'j'}</Text></View>}
      <Text style={s.muted}>Simulation uniquement</Text><Link label="Effacer" run={()=>setAmount('')}/>
    </View>}
  </View>;
}
const donutColors=(light:boolean):Record<BudgetSliceLabel,string>=>({
 Besoins:light?'#0369a1':'#22d3ee',Envies:light?'#a16207':'#facc15','Épargne':light?'#047857':'#34d399',Dette:light?'#64748b':'#8794ad','À classer':light?'#c2410c':'#fb923c',Reste:light?'#6d28d9':'#a78bfa'
});
function ChartRing({slices,total,label,amount,caption,background,onSlice,onBack}:{slices:{id:string;amount:number;color:string}[];total:number;label:string;amount:number;caption:string;background:string;onSlice:(id:string)=>void;onBack?:()=>void}){
 const segments=ringSegments(slices,total,87,9,5),[size,setSize]=useState(0);
 return <View style={{alignItems:'center',gap:12}}><View onLayout={e=>setSize(e.nativeEvent.layout.width)} style={{width:'100%',maxWidth:300,aspectRatio:1,alignItems:'center',justifyContent:'center'}}>
 <Svg width="100%" height="100%" viewBox="0 0 200 200" pointerEvents="none">
 {!segments.length&&<Circle cx={100} cy={100} r={87} stroke={background} strokeWidth={9} fill="none"/>}
 {segments.map(x=><Circle key={x.id} cx={100} cy={100} r={87} stroke={x.color} strokeWidth={x.width} strokeLinecap="round" fill="none" strokeDasharray={x.full?undefined:[x.length,x.circumference-x.length]} strokeDashoffset={x.full?undefined:x.offset} transform="rotate(-90 100 100)"/>)}
 </Svg><Pressable accessible={false} style={{position:'absolute',top:0,bottom:0,left:0,right:0}} onPress={e=>{const hit=ringHit(segments,e.nativeEvent.locationX,e.nativeEvent.locationY,size);if(hit==='centre')onBack?.();else if(hit)onSlice(hit);}}/>
 <View pointerEvents="none" style={{position:'absolute',left:'16%',right:'16%',top:0,bottom:0,alignItems:'center',justifyContent:'center',gap:6}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={s.ringLabel}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.42} style={[s.heroAmount,{fontSize:42,textAlign:'center'},amount<0&&{color:'#f87171'}]}>{formatEUR(amount)}</Text><Text style={[s.muted,{textAlign:'center'}]}>{caption}</Text>{!!onBack&&<Text style={s.muted}>← Retour</Text>}</View>
 {!!onBack&&<Pressable accessibilityRole="button" accessibilityLabel="Revenir au niveau précédent" style={{position:'absolute',top:'34%',bottom:'34%',left:'34%',right:'34%'}} onPress={onBack}/>}
 </View></View>;
}
type DrillNode={id:string;label:string;amount:number;color:string;caption:string;children:DrillNode[]};
function BudgetDonutPage({data,day,prefs,scope,weather}:{data:AlfredData;day:string;prefs:BudgetPrefs;scope:string;weather?:React.ReactNode}){
 const [rule,setRule]=useState<string|null>(null),[detail,setDetail]=useState<string|null>(null);
 const v=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,scope),colors=donutColors(!!prefs.lightTheme),track=prefs.lightTheme?'#cbd5e1':'#343447';
 const children:DrillNode[]=v.slices.map(x=>{
  const used=new Set<string>();
  return {id:x.label,label:x.label,amount:x.amount,color:colors[x.label],caption:x.label==='Reste'?'Reste de ce compte':'Réserve '+formatEUR(x.reserved)+' · Dépensé '+formatEUR(x.spent),children:(v.ruleDetails[x.label]??[]).map((d,i)=>{
   const color=validColor(d.color)&&!used.has(d.color)?d.color:pocketPalette.find(c=>!used.has(c))??pocketPalette[i%pocketPalette.length]!;used.add(color);
   return {id:d.id,label:d.label,amount:d.amount,color,caption:d.kind==='pocket'?'Pochette':d.kind==='plan'?'Dépense prévue':'Catégorie · hors pochettes',children:d.parts.map((part,j)=>({id:part.id,label:part.label,amount:part.amount,color:part.kind==='reserve'?colors.Reste:pocketPalette[j%pocketPalette.length]!,caption:part.kind==='reserve'?'Provision restante':'Dépense comptabilisée',children:[]}))};
  })};
 });
 const level=children.find(x=>x.id===rule),visible=level?.children??children,selectedDetail=(level?visible:children).find(x=>x.id===detail);
 const pick=(id:string)=>{const entry=visible.find(x=>x.id===id);if(!entry)return;if(!level&&entry.children.length){setDetail(null);setRule(id);}else setDetail(id);};
 const back=level?()=>{setDetail(null);setRule(null);}:undefined;
 const segments=visible.filter(x=>x.amount>0);
 const total=level?Math.max(0,level.amount):v.total;
 return <View style={{gap:8}}>
 {weather}
 {prefs.hideAmounts?<Text style={s.note}>Montants masqués.</Text>:<>
 <ChartRing slices={segments} total={total} amount={level?.amount??v.remaining} label={level?.label??"Reste disponible"} caption={level?.caption??(v.remaining<0?'Sur ce compte · déficit':v.total>0?'Sur ce compte · '+(v.slices.find(x=>x.label==='Reste')?.percent??0)+' %':'Données indisponibles')} background={track} onSlice={pick} onBack={back}/>
 {!!level&&<View style={s.row}><Text style={s.muted}>Reste de ce compte</Text><Text style={s.amount}>{formatEUR(v.remaining)}</Text></View>}
 <View style={s.ruleLegend}>{visible.map(x=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={x.label+' · '+formatEUR(x.amount)} onPress={()=>pick(x.id)} style={s.ruleLine}><View style={{width:12,height:12,borderRadius:6,backgroundColor:x.color}}/><View style={{flex:1,minWidth:0}}><Text style={{fontWeight:x.label==='Reste'?'700':'400'}}>{x.label}</Text>{!!level&&<Text style={s.muted}>{x.caption}</Text>}</View><Text style={[s.amount,x.amount<0&&{color:'#f87171'}]}>{formatEUR(x.amount)}</Text><Text style={s.legendChevron}>›</Text></Pressable>)}</View>
 {selectedDetail&&<BottomSheet title={selectedDetail.label} close={()=>setDetail(null)}><Text style={s.note}>{selectedDetail.caption}</Text><Text style={[s.heroAmount,{textAlign:'center'}]}>{formatEUR(selectedDetail.amount)}</Text>{selectedDetail.children.map(p=><View key={p.id} style={s.ruleLine}><View style={{flex:1}}><Text>{p.label}</Text><Text style={s.muted}>{p.caption}</Text></View><Text style={s.amount}>{formatEUR(p.amount)}</Text></View>)}{!selectedDetail.children.length&&<Text style={s.note}>{selectedDetail.id==='Reste'?'Disponible après les réserves de ce compte.':'Aucune opération ou réserve sur cette période.'}</Text>}</BottomSheet>}
 {v.remaining<0&&<Text style={s.warn}>Réserves supérieures au solde. Le déficit est exclu du cercle.</Text>}
 {!!v.uncategorized&&<Text style={s.muted}>Des montants restent à classer.</Text>}
 <Text style={s.muted}>Depuis le {frenchDate(v.from)} : dépenses réalisées + réserves restantes + reste.</Text>
 </>}
 </View>;
}
function BudgetDonut(props:{data:AlfredData;day:string;prefs:BudgetPrefs;save:Save;saving:boolean;onActive:(id:string|null)=>void}){
 const rows=monthlyBudgetPortfolio(props.data,props.day,euroPortfolio(props.data,props.day,props.prefs.paydaySchedule)).rows;
 const scopes=rows.map(r=>({id:r.account.id,name:r.account.name}));
 return <AccountCarousel scopes={scopes} initialId={props.prefs.mainAccountId} onActive={props.onActive} renderPage={id=>{const row=rows.find(r=>r.account.id===id);return row?<BudgetDonutPage {...props} scope={id} weather={<DailyBudgetCard row={row} {...props}/>}/>:null;}}/>;
}
function DailyBudgetCard({row,data,day,prefs,save,saving}:Shared&{prefs:BudgetPrefs}){
 const id=row.account.id,v=accountDailyBudget(data,id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules),unit=accountRhythm(prefs,id),isPay=data.salary?.accountId===id;
 const pace=rhythmLevel(v.weather?.ratio??null,v.margin,prefs.weatherThresholds),comfort=comfortLevel(v.margin,accountComfortThresholds(prefs,id));
 const weatherName=prefs.hideAmounts?'Rythme':pace?.label??(v.margin===null?'Indisponible':'Sans référence'),indicative=!prefs.hideAmounts&&v.weather?.ratio===null;
 const rhythmDetails=prefs.hideAmounts?'':(v.initialPace!==null?'\nRéférence : '+formatEUR(Math.floor(v.initialPace))+' / j':'')+(v.weather?.ratio!==null&&v.weather?.ratio!==undefined?'\nRatio : '+(v.weather.ratio*100).toFixed(1)+' %':'')+(v.savingsAdjustment>0?'\nÉpargne supplémentaire neutralisée dans le compteur uniquement : '+formatEUR(v.savingsAdjustment)+'. Elle ne redevient pas disponible.':'')+(v.margin!==null&&v.margin<0?'\nLe déficit réel reste prioritaire.':'');
 return <View style={s.budgetMetrics}><Pressable accessibilityRole="button" accessibilityLabel={'Choisir le rythme de '+row.account.name+(indicative?' · référence absente':'')+(!prefs.hideAmounts&&comfort?' · Confort : '+comfort:'')} disabled={saving} onPress={()=>showAlfredMessage('Rythme budgétaire',row.account.name+(!prefs.hideAmounts&&comfort?'\nConfort : '+comfort:'')+(!prefs.hideAmounts&&indicative?'\nPas de référence initiale positive pour ce compte.':'')+rhythmDetails,(['day','week'] as const).map(x=>({text:(x==='day'?'Jour':'Semaine')+(unit===x?' ✓':''),selected:x===unit,onPress:()=>{if(unit!==x)void save(r=>saveAccountRhythm(r,id,x),'Rythme enregistré.')}})))} style={s.budgetWeatherMetric}>
 <RhythmGauge level={pace}/><View style={{flex:1,minWidth:0,gap:3}}><Text style={s.label}>{weatherName}</Text><Text style={[s.muted,v.margin!==null&&v.margin<0&&!prefs.hideAmounts&&{color:'#f87171'}]}>{v.margin===null?'—':formatEUR(rhythmRate(unit==='week'&&v.days?v.available/v.days:v.margin,unit))+' / '+(unit==='week'?'sem.':'j')}</Text></View></Pressable>
 {isPay&&<><View style={s.metricDivider}/><View style={s.budgetPayMetric}><Text accessibilityLabel={v.estimated?'Paie estimée':'Prochaine paie'} style={s.label}>{v.payday?frenchDate(v.payday):'Paie à définir'}</Text>{v.days!==null&&<Text style={s.muted}>{v.days} j restant{v.days>1?'s':''}{v.estimated&&v.payday?' · estimé':''}</Text>}</View></>}
 </View>;
}
function WeatherSettings({prefs,save,saving,rows}:{prefs:BudgetPrefs;save:Save;saving:boolean;rows:Row[]}){
 const [edit,setEdit]=useState(false),[values,setValues]=useState((prefs.weatherThresholds??DEFAULT_WEATHER_THRESHOLDS).map(String));
 const [comfortId,setComfortId]=useState<string|null>(null),[comfortValues,setComfortValues]=useState<string[]>([]);
 const parsed=values.map(v=>v.trim()?Number(v.replace(',','.')):NaN),valid=validWeatherThresholds(parsed);
 const comfortParsed=comfortValues.map(v=>readCents(v)),comfortValid=validComfortThresholds(comfortParsed);
 const comfortRow=rows.find(r=>r.account.id===comfortId),comfortUnit=comfortRow?accountRhythm(prefs,comfortRow.account.id):'day';
 const comfortRange=(thresholds:readonly number[],unit:BudgetRhythm,i:number)=>i===0?'Moins de 0 €':i===1?'À partir de 0 €':'À partir de '+formatEUR(rhythmRate(thresholds[i-2]!,unit))+' / '+(unit==='week'?'sem.':'j');
 return <><View style={s.card}><Text style={s.heading}>Rythme budgétaire</Text>
 <Text>Rythme actuel = reste disponible du compte après réserves et dépenses prévues ÷ jours restants du cycle. Semaine = rythme moyen × 7. Le ratio compare au rythme de départ, établi sur la paie reçue ou estimée moins les budgets et provisions du cycle. Pour le compteur uniquement, l’épargne supplémentaire confirmée hors réserves est neutralisée : elle ne redevient jamais disponible. Les provisions et dépenses prévues déjà réservées ne sont pas ajoutées une seconde fois.</Text>
 <Text style={s.note}>Compteur rouge : pression forte sur le budget ; aiguille basse : rythme économe. Sans référence initiale positive propre au compte, pas de ratio ni d’aiguille inventés ; un déficit reste signalé. Les paliers ne modifient jamais le budget réel.</Text>
 {RHYTHM_LEVELS.map((w,i)=><View key={w.label} style={s.row}><RhythmGauge level={w}/><Text style={{flex:1}}>{w.label}</Text><Text style={s.muted}>{i===0?'Moins de 0 %':i===1?'À partir de 0 %':'À partir de '+(prefs.weatherThresholds??DEFAULT_WEATHER_THRESHOLDS)[i-2]+' %'}</Text></View>)}
 <Link label="Configurer les paliers de rythme" disabled={saving} run={()=>{setValues((prefs.weatherThresholds??DEFAULT_WEATHER_THRESHOLDS).map(String));setEdit(true)}}/>
 {edit&&<BottomSheet title="Paliers de rythme" close={()=>setEdit(false)} dismissible={!saving}>{RHYTHM_LEVELS.map((w,i)=><View key={w.label} style={s.entry}><View style={s.row}><RhythmGauge level={w}/><Text style={{flex:1,fontWeight:'700'}}>{w.label}</Text></View>{i<2?<Text style={s.muted}>{i===0?'Moins de 0 %':'À partir de 0 %'}</Text>:<Field label="À partir de (%)" value={values[i-2]!} set={v=>setValues(old=>old.map((x,j)=>j===i-2?v:x))} numeric/>}</View>)}
 {!valid&&<Text style={s.warn}>Entre quatre seuils strictement croissants, supérieurs à 0 et au plus 1000 %.</Text>}
 <Button label="Enregistrer les paliers" disabled={saving||!valid} onPress={async()=>{if(valid&&await save(r=>saveBudgetPrefs(r,{weatherThresholds:parsed}),'Paliers enregistrés.'))setEdit(false)}}/>
 <Link label="Rétablir les paliers par défaut" disabled={saving} run={()=>setValues(DEFAULT_WEATHER_THRESHOLDS.map(String))}/></BottomSheet>}
 </View><View style={s.card}><Text style={s.heading}>Confort budgétaire</Text>
 <Text>Le fond de la carte exprime le montant restant par jour, indépendamment du rythme relatif. Le confort peut être connu même sans référence initiale. En mode semaine, le montant et les seuils affichés sont multipliés par sept.</Text>
 <Text style={s.note}>Choisis les seuils adaptés à chaque compte. Ils sont enregistrés en euros par jour et ne changent aucun montant ni aucune réservation.</Text>
 {rows.map(row=>{const id=row.account.id,unit=accountRhythm(prefs,id),thresholds=accountComfortThresholds(prefs,id);return <View key={id} style={s.entry}><Text style={s.label}>{row.account.name}</Text>{COMFORT_LEVELS.map((w,i)=><Text key={w}>{w} · {comfortRange(thresholds,unit,i)}</Text>)}<Link label="Configurer le confort" disabled={saving} run={()=>{setComfortValues(thresholds.map(euroInput));setComfortId(id)}}/></View>})}
 {!rows.length&&<Text style={s.note}>Aucun compte budgétaire configuré.</Text>}
 {comfortRow&&<BottomSheet title="Paliers de confort" close={()=>setComfortId(null)} dismissible={!saving}><Text style={s.label}>{comfortRow.account.name}</Text>{COMFORT_LEVELS.map((w,i)=><View key={w} style={s.entry}><Text style={s.label}>{w}</Text>{i<2?<Text style={s.muted}>{comfortRange(DEFAULT_COMFORT_THRESHOLDS,'day',i)}</Text>:<Field label="À partir de (€/jour)" value={comfortValues[i-2]!} set={v=>setComfortValues(old=>old.map((x,j)=>j===i-2?v:x))} numeric/>}{i>=2&&comfortUnit==='week'&&comfortValid&&<Text style={s.muted}>{formatEUR(rhythmRate(comfortParsed[i-2]!,'week'))} / sem.</Text>}</View>)}
 {!comfortValid&&<Text style={s.warn}>Entre quatre seuils en euros strictement croissants et positifs (deux décimales au plus, maximum 1 000 000 € par jour).</Text>}
 <Button label="Enregistrer les paliers" disabled={saving||!comfortValid} onPress={async()=>{if(comfortValid&&await save(r=>saveAccountComfortThresholds(r,comfortRow.account.id,comfortParsed),'Paliers de confort enregistrés.'))setComfortId(null)}}/>
 <Link label="Rétablir les paliers par défaut" disabled={saving} run={()=>setComfortValues(DEFAULT_COMFORT_THRESHOLDS.map(euroInput))}/></BottomSheet>}
 </View></>;
}
function DailyGoalSettings({prefs,save,saving}:{prefs:BudgetPrefs;save:Save;saving:boolean}){
 const [edit,setEdit]=useState(false),[goal,setGoal]=useState(String(prefs.dailyGoalEuros));
 const value=Number(goal),valid=/^\d+$/.test(goal.trim())&&Number.isSafeInteger(value)&&value>=0&&Number.isSafeInteger(value*100);
 return <View style={s.card}><Text style={s.cardTitle}>Objectif quotidien</Text><Text style={s.amount}>{prefs.dailyGoalEuros?prefs.dailyGoalEuros+' €/j':'Non défini'}</Text>{edit?<BottomSheet title="Objectif quotidien" close={()=>setEdit(false)} dismissible={!saving}><Field label="Montant en euros (0 = désactivé)" numeric value={goal} set={setGoal}/><Button label="Enregistrer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{dailyGoalEuros:value}),'Objectif enregistré.'))setEdit(false)}}/></BottomSheet>:<IconAction icon="edit" label="Modifier l’objectif" run={()=>{setGoal(String(prefs.dailyGoalEuros));setEdit(true)}}/>}</View>;
}
function SalaryPanel({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
  const salary=data.salary,[edit,setEdit]=useState(false),[id,setId]=useState(''),[amount,setAmount]=useState(''),[payDay,setPayDay]=useState('');
  const receiver=rows.find(x=>x.account.id===salary?.accountId),v=readCents(amount),nDay=Number(payDay),dayValid=/^\d{1,2}$/.test(payDay)&&nDay>=1&&nDay<=31;
  return <View style={s.card}><Text style={s.heading}>Ma paie</Text>
    <Text>{receiver&&salary?receiver.account.name+' · '+formatEUR(salary.monthlyCents)+' nets en moyenne par mois.'+(prefs.paydaySchedule?.accountId===salary.accountId?' · le '+prefs.paydaySchedule.dayOfMonth:' · jour de paie à définir.'):'Choisis une fois le compte qui reçoit ta paie.'}</Text>
    {edit?<BottomSheet title="Configurer ma paie" close={()=>setEdit(false)} dismissible={!saving}><Text style={s.label}>Compte de paie</Text>{rows.map(x=><Radio key={x.account.id} label={x.account.name} selected={id===x.account.id} disabled={saving} run={()=>{setId(x.account.id);setPayDay(prefs.paydaySchedule?.accountId===x.account.id?String(prefs.paydaySchedule.dayOfMonth):'')}}/>)}
      <Field label="Salaire net mensuel moyen (€)" value={amount} numeric set={setAmount}/><DateSelector label="Jour habituel de paie (1–31)" mode="day" value={payDay} set={setPayDay} disabled={saving}/><Text style={s.note}>31 = dernier jour du mois. Associe la paie réelle dans Opérations.</Text>
      <Text style={s.note}>Estimation uniquement.</Text>
      <Button label="Enregistrer ma paie" disabled={saving||v===null||!rows.some(r=>r.account.id===id)||!dayValid} onPress={async()=>{if(v!==null&&await save(async r=>{const current=budgetPrefs(await r.getPreferencesJson()).paydaySchedule;await r.setSalary({accountId:id,monthlyCents:v});await saveBudgetPrefs(r,{paydaySchedule:{accountId:id,dayOfMonth:nDay,...(current?.accountId===id&&current.linkedCreditId?{linkedCreditId:current.linkedCreditId}:{})}})},'Réglages de paie enregistrés.'))setEdit(false)}}/>
      </BottomSheet>:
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
    {form?<BottomSheet title="Virement" close={()=>setForm(false)} dismissible={!saving}><Text style={s.label}>Depuis : {source.name}</Text><Text>Vers quel compte ?</Text>
      {options.map(x=><Radio key={x.account.id} label={x.account.name} selected={dest===x.account.id} disabled={saving} run={()=>setDest(x.account.id)}/>)}
      <Field label="Montant du virement (€)" numeric value={amount} set={setAmount}/>
      <Field label="Libellé du virement (facultatif)" value={label} set={setLabel}/>
      <Text style={s.note}>Date : {frenchDate(day)}. À noter seulement si le mouvement a déjà eu lieu et n’est pas inclus dans les soldes de départ. Alfred n’envoie pas d’argent.</Text>
      {preview&&other&&<><Text style={s.label}>Après enregistrement</Text>
        <Text>{source.name} : {formatEUR(preview.sourceBalance)} sur le compte, dont {formatEUR(preview.sourceFree)} hors pochettes.</Text>
        <Text>{other.account.name} : {formatEUR(preview.destBalance)} sur le compte, dont {formatEUR(preview.destFree)} hors pochettes.</Text>
        {preview.sourceFree<0&&<Text accessibilityRole="alert" style={s.warn}>Le budget disponible deviendra négatif : {formatEUR(preview.sourceFree)}. Tu peux enregistrer quand même.</Text>}</>}
      {!!problem&&<Text accessibilityRole="alert" style={s.warn}>{problem}</Text>}
      <Button label="Enregistrer un virement déjà effectué" disabled={saving||!preview} onPress={async()=>{if(preview&&await save(r=>bookTransfer(r,t,day),'Virement noté sur les deux comptes. Aucun ordre bancaire envoyé.'))setForm(false);}}/>
      </BottomSheet>:options.length?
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
   {edit?<BottomSheet title="Taux du livret" close={()=>setEdit(false)} dismissible={!saving}><Field label="Taux annuel (%)" value={rate} set={setRate} numeric/>
     <DateSelector label="Date d’effet du taux" value={from} set={setFrom} disabled={saving}/>
     <Text style={s.note}>Le 1er ou le 16. Une date déjà enregistrée est corrigée ; les autres restent inchangées.</Text>
     <Button label="Enregistrer le taux" disabled={saving||bps===null||bps>10000||!dateOK} onPress={async()=>{if(bps!==null&&await save(r=>saveBookRate(r,a.id,from,bps),'Taux enregistré.'))setEdit(false)}}/>
     </BottomSheet>:<Link label="Ajouter ou corriger un taux" disabled={saving} run={()=>{setRate('');setFrom(quinzaineStart(day));setEdit(true)}}/>}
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
 return open?<FormPanel title="Revenu reçu" close={()=>setOpen(false)} saving={saving}><View style={s.card}><Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" numeric value={amount} set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/>
 <Button label="Enregistrer" disabled={saving||!v||!name.trim()||!isCivilDate(date)||date<row.account.openingDate||date>day} onPress={async()=>{if(v&&await save(r=>recordManualCredit(r,row.account.id,name,v,date,day,id.current),'Revenu enregistré.'))setOpen(false)}}/></View></FormPanel>:
 <Button label="Noter un revenu" disabled={saving} onPress={()=>{id.current=newId('credit');setName('');setAmount('');setDate(day);setOpen(true)}}/>;
}
function ManualEdit({tx,day,save,saving,initialOpen=false,done}:Shared&{tx:Transaction;initialOpen?:boolean;done?:()=>void}){
 const [open,setOpen]=useState(initialOpen),[name,setName]=useState(tx.label),[category,setCategory]=useState(tx.categoryId??''),[amount,setAmount]=useState(euroInput(Math.abs(tx.amountCents))),[date,setDate]=useState(tx.date);
 if(tx.source!=='manual'||tx.accountId.startsWith('eb:'))return null;
 const locked=!!(tx.forecastOccurrenceId||tx.pocketAssignments.length||tx.payConfirmed),v=signedInputCents(amount,tx.amountCents);
 return open?<View style={s.entry}><Field label="Libellé" value={name} set={setName}/>
 {!locked&&<><Field label="Montant (€)" numeric value={amount} set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/></>}
 {locked&&<Text style={s.note}>Dissocie la pochette/prévision pour modifier date ou montant.</Text>}
 <Button label="Enregistrer" disabled={saving||v===null||!v||!name.trim()||!isCivilDate(date)||date>day} onPress={async()=>{if(v!==null&&await save(r=>editManualOperation(r,tx.id,name,category,v,date,day),'Opération modifiée.')){setOpen(false);done?.()}}}/>
 </View>:initialOpen?null:<Link label="Modifier l’opération" run={()=>{setName(tx.label);setCategory(tx.categoryId??'');setAmount(euroInput(Math.abs(tx.amountCents)));setDate(tx.date);setOpen(true)}}/>;
}
const signedInputCents=(x:string,sign:number)=>{const a=readCents(x);return a===null?null:a*Math.sign(sign)};
function FlowEditor({data,rows,day,save,saving,existing,close}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;existing?:RecurringForecast;close:()=>void}){
 const id=useRef(existing?.id??newId('flow')),[account,setAccount]=useState(existing?.accountId??(rows.length===1?rows[0]!.account.id:'')),[kind,setKind]=useState<'income'|'expense'>(existing?.kind==='expense'?'expense':'income'),[name,setName]=useState(existing?.label??''),[value,setValue]=useState(existing?euroInput(Math.abs(existing.amountCents)):''),[start,setStart]=useState(existing?.startDate??day),[repeat,setRepeat]=useState(!!existing&&existing.startDate!==existing.endDate),[end,setEnd]=useState(existing?.endDate===existing?.startDate?'':existing?.endDate??''),[months,setMonths]=useState<number[]>(existing?.activeMonths??[]);
 const [rule,setRule]=useState<BudgetRule|undefined>(existing?.budgetRule);
 const v=readCents(value),ok=!!account&&!!v&&!!name.trim()&&isCivilDate(start)&&(!repeat||!end||isCivilDate(end)&&end>=start);
 const f:RecurringForecast={id:id.current,accountId:account,kind,label:name.trim(),amountCents:(v??0)*(kind==='expense'?-1:1),startDate:start,endDate:repeat?end||undefined:start,intervalMonths:1,activeMonths:repeat&&months.length?months:undefined,budgetRule:kind==='expense'?rule:undefined};
 return <BottomSheet title={existing?'Modifier la prévision':'Nouvelle prévision'} close={close} dismissible={!saving}>
 <View style={s.chips}>{(['income','expense'] as const).map(x=><Radio key={x} label={x==='income'?'Revenu':'Dépense'} selected={kind===x} disabled={saving} run={()=>setKind(x)}/>)}</View>
 {kind==='expense'&&<><Text style={s.note}>Hors pochettes : réserve jusqu’à la prochaine paie, libérée au rapprochement. Une attente bancaire non confirmée ne suffit pas à rapprocher.</Text><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}><Radio label="À classer" selected={!rule} disabled={saving} run={()=>setRule(undefined)}/>{budgetRules.map(x=><Radio key={x} label={x} selected={rule===x} disabled={saving} run={()=>setRule(x)}/>)}</View></>}
 <Text style={s.label}>Compte</Text><View style={s.chips}>{rows.map(r=><Radio key={r.account.id} label={r.account.name} selected={account===r.account.id} disabled={saving} run={()=>setAccount(r.account.id)}/>)}</View>
 <Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" numeric value={value} set={setValue}/><DateSelector label="Date" value={start} set={setStart} disabled={saving}/>
 <View style={s.chips}><Radio label="Ponctuel" selected={!repeat} disabled={saving} run={()=>setRepeat(false)}/><Radio label="Mensuel / mois choisis" selected={repeat} disabled={saving} run={()=>setRepeat(true)}/></View>
 {repeat&&<><DateSelector label="Fin (facultative)" value={end} set={setEnd} min={isCivilDate(start)?start:undefined} optional disabled={saving}/><Text style={s.muted}>Mois actifs · aucun choix = tous</Text><View style={s.chips}>{['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'].map((m,i)=><Radio key={m} label={m} selected={months.includes(i+1)} disabled={saving} run={()=>setMonths(x=>x.includes(i+1)?x.filter(n=>n!==i+1):[...x,i+1])}/>)}</View></>}
 <Button label="Enregistrer" disabled={saving||!ok} onPress={async()=>{if(ok&&await save(r=>saveCashflow(r,f,!!existing),'Prévision enregistrée.'))close()}}/></BottomSheet>;
}
function FlowOccurrence({o,data,day,save,saving,prefs}:{o:ForecastOccurrence;data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(''),linked=linkedFlow(data,o),choices=matchingCashflowCredits(data,o,day,prefs.paydaySchedule?.linkedCreditId);
 return <View style={s.entry}><View style={s.row}><Text>{frenchDate(o.date)} · {linked?'Rapprochée':o.date<day?'En retard':'Prévue'}</Text><Text style={s.amount}>{formatEUR(o.amountCents)}</Text></View>
 {linked?<><Text style={s.muted}>{linked.label} · {frenchDate(linked.date)}</Text><ConfirmMovementAction label="Dissocier" detail="Conserver l’opération réelle, rétablir la prévision ?" saving={saving} act={()=>save(r=>linkCashflow(r,o.id,linked.id,day,prefs.paydaySchedule?.linkedCreditId,true),'Rapprochement retiré.')}/></>:
 choices.length?<>{open?<BottomSheet title="Rapprocher la prévision" close={()=>setOpen(false)} dismissible={!saving}><Text style={s.muted}>Même montant et compte, sans pochette. Choisis l’opération réelle.</Text>{choices.map(t=><Radio key={t.id} label={t.label+' · '+frenchDate(t.date)} selected={selected===t.id} disabled={saving} run={()=>setSelected(t.id)}/>)}<Button label="Confirmer le rapprochement" disabled={saving||!selected} onPress={async()=>{if(await save(r=>linkCashflow(r,o.id,selected,day,prefs.paydaySchedule?.linkedCreditId),'Rapprochée, aucun mouvement ajouté.'))setOpen(false)}}/></BottomSheet>:<Link label="Rapprocher" run={()=>setOpen(true)}/>}</>:null}
 </View>;
}
function PlannedFlows({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [edit,setEdit]=useState<RecurringForecast|'new'|null>(null),[expanded,setExpanded]=useState(''),[all,setAll]=useState(false),[swiped,setSwiped]=useState<string|null>(null);
 const plans=extras(data).filter(f=>rows.some(r=>r.account.id===f.accountId)),horizon=monthEnd(addMonths(monthKeyOf(day),prefs.forecastHorizonMonths));
 return <><View style={s.card}><Text style={s.heading}>Revenus et dépenses prévus</Text><Text style={s.muted}>Hors pochettes · réserves virtuelles, aucun mouvement réel</Text><Button label="Ajouter" disabled={saving||!rows.length} onPress={()=>setEdit('new')}/></View>
 {edit&&<FlowEditor data={data} rows={rows} day={day} save={save} saving={saving} existing={edit==='new'?undefined:edit} close={()=>setEdit(null)}/>}
 {!plans.length&&<Text style={s.note}>Aucune prévision.</Text>}
 {plans.map(f=>{const occurrences=generateOccurrences(f,f.startDate,horizon>f.startDate?horizon:f.startDate);
 const linked=data.transactions.concat(data.bankInternalMovements??[]).some(t=>t.forecastOccurrenceId?.startsWith(f.id+'@'));
 const near=occurrences.filter(o=>o.date>=addDays(day,-90));
 const displayed=all?occurrences:(near.length?near.slice(0,8):occurrences.slice(-3));
 return <View key={f.id} style={s.card}><SwipeRow open={swiped===f.id} setOpen={v=>setSwiped(v?f.id:null)} edit={!linked?()=>setEdit(f):undefined} remove={!linked?()=>confirmAction('Supprimer la prévision ?','Aucune opération réelle ne sera effacée.',()=>save(r=>eraseCashflow(r,f.id),'Prévision supprimée.')):undefined} disabled={saving}><Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setSwiped(null);setExpanded(x=>x===f.id?'':f.id);setAll(false)}} style={s.txLine}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{f.label}</Text><Text style={s.muted}>{rows.find(r=>r.account.id===f.accountId)?.account.name} · {f.startDate===f.endDate?frenchDate(f.startDate):'Récurrent'}</Text></View>{f.budgetRule&&<Text style={s.muted}>{f.budgetRule}</Text>}<Text style={s.amount}>{formatEUR(f.amountCents)}</Text><Text>›</Text></Pressable></SwipeRow>
 {expanded===f.id&&<>{displayed.map(o=><FlowOccurrence key={o.id} o={o} data={data} day={day} save={save} saving={saving} prefs={prefs}/>)}{occurrences.length>displayed.length&&<Link label={all?'Voir moins':'Toutes les échéances'} run={()=>setAll(!all)}/>}

 {f.startDate!==f.endDate&&f.startDate<=day&&(!f.endDate||f.endDate>day)&&<ConfirmMovementAction label="Arrêter la récurrence" detail="Conserver l’historique rapproché, arrêter les échéances futures ?" saving={saving} act={()=>save(r=>stopCashflow(r,f.id,day),"Récurrence arrêtée.")}/>}
 {linked&&<><Text style={s.note}>Historique rapproché conservé.</Text>{f.kind==='expense'&&<><Link label={'Règle budgétaire : '+(f.budgetRule??'À classer')} disabled={saving} run={()=>showAlfredMessage('Règle budgétaire',f.label,[undefined,...budgetRules].map(rule=>({text:rule??'À classer',selected:f.budgetRule===rule,onPress:()=>{void save(r=>setCashflowBudgetRule(r,f.id,rule),'Règle actualisée.')}})))}/></>}</>}</>}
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
 const [open,setOpen]=useState(''),[custom,setCustom]=useState(false),[horizon,setHorizon]=useState(String(prefs.forecastHorizonMonths));
 const n=Number(horizon),valid=/^\d+$/.test(horizon)&&n>=1&&n<=24;
 let projected:ReturnType<typeof portfolioOutlook>=[],err='';try{projected=portfolioOutlook(data,day,prefs.forecastHorizonMonths,prefs.paydaySchedule).map(m=>{const rows=account?m.rows.filter(r=>r.id===account):m.rows;return {...m,rows,available:rows.reduce((n,r)=>n+r.available,0)}})}catch{err='Prévision indisponible.'}
 return <View style={s.card}><Text style={s.cardTitle}>Prévisionnel · disponible estimé</Text>{account&&!data.accounts.some(a=>a.id===account&&!a.excludedFromBudget&&!isSavingsAccount(a))&&<Text style={s.muted}>Ce compte est hors budget mensuel.</Text>}
 <Link label={'Horizon : '+prefs.forecastHorizonMonths+' mois'} disabled={saving} run={()=>{setHorizon(String(prefs.forecastHorizonMonths));setCustom(true)}}/>{custom&&<BottomSheet title="Horizon du prévisionnel" close={()=>setCustom(false)} dismissible={!saving}><View style={s.chips}>{[3,6,12,24].map(x=><Radio key={x} label={x+' m'} selected={x===n} disabled={saving} run={()=>setHorizon(String(x))}/>)}</View>
 <Field label="Nombre de mois (1–24)" numeric value={horizon} set={setHorizon}/><Button label="Appliquer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:n}),'Horizon enregistré.'))setCustom(false)}}/></BottomSheet>}
 {!prefs.hideAmounts&&!!projected.length&&<ForecastChart values={projected.map(m=>m.available)} light={!!prefs.lightTheme}/>}
 {projected.map(m=><View key={m.month} style={s.listItem}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===m.month}} onPress={()=>setOpen(x=>x===m.month?'':m.month)} style={s.txLine}><Text style={{flex:1}}>{budgetMonthLabel(m.month+'-01',null)}</Text><Text style={[s.amount,m.available<0&&{color:'#f87171'}]}>{formatEUR(m.available)}</Text><Text>›</Text></Pressable>{open===m.month&&m.rows.map(r=><View key={r.id} style={s.row}><Text>{r.name}</Text><Text style={s.amount}>{formatEUR(r.available)}{r.extra?' · prév. '+formatEUR(r.extra):''}</Text></View>)}</View>)}
 {!!err&&<Text style={s.warn}>{err}</Text>}
 <Link label="Gérer les revenus et dépenses prévus" run={onPlans}/></View>;
}
function MonthlyAnalysis({data,day,prefs,account}:{data:AlfredData;day:string;prefs:BudgetPrefs;account:string|null}){
 const [offset,setOffset]=useState(0),[by,setBy]=useState<'pockets'|'categories'|'rules'>('pockets');
 const period=budgetPeriod(data,day,prefs.paydaySchedule,offset),month=period.month,a=monthlyAnalysis(data,month,account,day,prefs.pocketRules,prefs.operationRules,period);
 return <View style={s.card}><Text style={s.cardTitle}>Synthèse du cycle</Text><View style={s.row}><Link label="‹" disabled={offset>=120} run={()=>setOffset(x=>x+1)}/><Text style={s.heading}>{budgetMonthLabel(month+'-01',null)}</Text><Link label="›" disabled={offset===0} run={()=>setOffset(x=>Math.max(0,x-1))}/></View><Text style={s.muted}>{frenchDate(period.from)} → {frenchDate(addDays(period.end,-1))} · {period.calendar?'mois civil':period.estimated?'estimé':'confirmé'}</Text>

 <View style={s.row}><Text>Entrées</Text><Text style={[s.amount,{color:'#34d399'}]}>{formatEUR(a.income)}</Text></View><View style={s.row}><Text>Sorties</Text><Text style={s.amount}>{formatEUR(a.expense)}</Text></View>{offset===0&&<View style={s.row}><Text>Dépenses prévues réservées</Text><Text style={s.amount}>{formatEUR(euroPortfolio(data,day,prefs.paydaySchedule).rows.filter(r=>!account||r.account.id===account).reduce((n,r)=>n+r.view.plannedReservedCents,0))}</Text></View>}<View style={s.row}><Text>Flux net</Text><Text style={s.amount}>{formatEUR(a.net)}</Text></View>
 <Text style={s.muted}>{a.count} opérations · hors déplacements internes</Text>
 <View style={s.chips}><Radio label="Pochettes" selected={by==='pockets'} disabled={false} run={()=>setBy('pockets')}/><Radio label="Catégories" selected={by==='categories'} disabled={false} run={()=>setBy('categories')}/><Radio label="Règles" selected={by==='rules'} disabled={false} run={()=>setBy('rules')}/></View>
 {a[by].map(x=><View key={x.label} style={s.entry}><View style={s.row}><Text>{x.label}</Text><Text style={s.amount}>{formatEUR(x.cents)}</Text></View>{!prefs.hideAmounts&&<View style={{height:6,borderRadius:5,backgroundColor:'#292843',overflow:'hidden'}}><View style={{width:((a.expense?Math.min(100,x.cents/a.expense*100):0)+'%') as `${number}%`,height:6,backgroundColor:'#818cf8'}}/></View>}</View>)}
 </View>;
}
function DisplaySettings({profile,save,saving}:{profile:UiProfile;save:Save;saving:boolean}){
 const [edit,setEdit]=useState(false),[draft,setDraft]=useState(profile);
 const set=(patch:Partial<Pick<UiProfile,'theme'|'hideAmounts'|'hideNavLabels'|'recent'>>)=>setDraft(old=>({...old,...patch}));
 return <View style={s.card}><Text style={s.cardTitle}>Affichage</Text><Text style={s.muted}>{profile.theme==="dark"?"Sombre":profile.theme==="light"?"Clair":"Système"} · {profile.recent} transactions récentes</Text><Link label="Modifier l’affichage" run={()=>{setDraft(profile);setEdit(true)}} disabled={saving}/>{edit&&<BottomSheet title="Affichage" close={()=>setEdit(false)} dismissible={!saving}><View style={s.chips}>{([['dark','Sombre'],['light','Clair'],['system','Système']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.theme===x} disabled={saving} run={()=>set({theme:x})}/>)}</View><Toggle label="Masquer les montants" selected={draft.hideAmounts} disabled={saving} run={()=>set({hideAmounts:!draft.hideAmounts})}/><Toggle label="Masquer les libellés de navigation" selected={draft.hideNavLabels} disabled={saving} run={()=>set({hideNavLabels:!draft.hideNavLabels})}/><Text style={s.label}>Nombre de transactions récentes</Text><View style={s.chips}>{Array.from({length:10},(_,i)=>i+1).map(n=><Radio key={n} label={String(n)} selected={draft.recent===n} disabled={saving} run={()=>set({recent:n})}/>)}</View><Button label="Appliquer" disabled={saving} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{uiProfile:draft}),'Affichage enregistré.'))setEdit(false)}}/></BottomSheet>}</View>;
}
async function patchCurrentAccount(r:LiveRepository,id:string,patch:Partial<AlfredData['accounts'][number]>){const fresh=(await r.loadAll()).accounts.find(a=>a.id===id);if(!fresh)throw Error('Compte introuvable.');await r.updateAccount({...fresh,...patch});}
function AccountDisplay({row,data,save,saving,prefs}:Shared&{prefs:BudgetPrefs}){
 const [name,setName]=useState(row.account.name);
 const hidden=(prefs.hiddenAccountIds??[]).includes(row.account.id),other=data.bankBalanceReferences?.[row.account.id]?.balanceType==='OTHR';
 return <>
 {data.salary?.accountId===row.account.id&&<Text style={s.note}>Compte de paie · indépendant du compte principal.</Text>}
 {row.account.type==='checking'&&<Toggle label="Compte principal · navigation" selected={prefs.mainAccountId===row.account.id} disabled={saving||prefs.mainAccountId===row.account.id} run={()=>{void save(r=>saveBudgetPrefs(r,{mainAccountId:row.account.id}),'Compte principal enregistré.')}}/>}
 {row.account.id.startsWith('eb:')&&<View style={s.entry}><Text style={s.muted}>Type de compte</Text><View style={s.chips}>{(['checking','bank_savings'] as const).map(type=><Radio key={type} label={type==='checking'?'Courant':'Épargne'} selected={type==='bank_savings'?isSavingsAccount(row.account):!isSavingsAccount(row.account)} disabled={saving} run={()=>{if((type==='bank_savings')===isSavingsAccount(row.account))return;confirmAction('Changer le type de compte ?',type==='bank_savings'?'Le solde ne financera plus le budget mensuel. Les données restent intactes.':'Le solde sera inclus dans le budget mensuel. À utiliser seulement pour un compte courant.',()=>save(r=>patchCurrentAccount(r,row.account.id,{type}),'Type de compte enregistré.'),false)}}/>)}</View></View>}
 {!row.account.id.startsWith('eb:')&&isSavingsAccount(row.account)&&data.accounts.some(a=>a.id.startsWith('eb:')&&!a.archivedAt&&isSavingsAccount(a))&&<Toggle label="Livret déjà synchronisé · exclure ce doublon du total" selected={(prefs.duplicateSavingsIds??[]).includes(row.account.id)} disabled={saving} run={()=>{const was=(prefs.duplicateSavingsIds??[]).includes(row.account.id);const duplicateSavingsIds=was?(prefs.duplicateSavingsIds??[]).filter(id=>id!==row.account.id):[...(prefs.duplicateSavingsIds??[]),row.account.id];confirmAction(was?'Réintégrer le livret manuel au total ?':'Ce livret manuel représente-t-il le même compte que le livret bancaire connecté ?','Les écritures et le solde d’origine resteront consultables.',()=>save(r=>saveBudgetPrefs(r,{duplicateSavingsIds}),'Total épargne mis à jour.'),false)}}/>}
 <Toggle label="Afficher sur Budget"  selected={!hidden} disabled={saving} run={()=>{const hiddenAccountIds=hidden?(prefs.hiddenAccountIds??[]).filter(id=>id!==row.account.id):[...(prefs.hiddenAccountIds??[]),row.account.id];void save(r=>saveBudgetPrefs(r,{hiddenAccountIds}),'Affichage enregistré.')}}/>
 {!isSavingsAccount(row.account)&&<Toggle label="Inclure dans le budget disponible" selected={!row.account.excludedFromBudget} disabled={saving} run={()=>{const change=()=>save(r=>patchCurrentAccount(r,row.account.id,{excludedFromBudget:!row.account.excludedFromBudget}),'Budget mis à jour.');if(other&&row.account.excludedFromBudget)confirmAction('Ce solde est-il bien de l’argent disponible ?', 'La banque indique un solde OTHR sans nature garantie. Compare-le au solde en espèces de ta banque. N’inclus pas la valeur de titres ou placements.',change,false);else void change()}}/>}
 {other&&<Text style={s.note}>OTHR : solde fourni par la banque, nature non précisée. Vérifie qu’il s’agit de liquidités avant de l’inclure.</Text>}
 <Field label="Nom du compte" value={name} set={setName}/>{name.trim()!==row.account.name&&<Button label="Enregistrer le nom" disabled={saving||!name.trim()||name.length>130} onPress={async()=>{if(await save(r=>patchCurrentAccount(r,row.account.id,{name:name.trim()}),'Compte renommé.'))setName(name.trim())}}/>}</>;
}
function AccountDetails({row:active,data,day,save,saving,prefs,rows,close}:Shared&{prefs:BudgetPrefs;rows:Row[];close:()=>void}){
 const [manualActions,setManualActions]=useState(false);
 return <BottomSheet title={active.account.name} close={close} dismissible={!saving}>{data.bankBalanceReferences?.[active.account.id]?.balanceType==='OTHR'?<><Text style={s.muted}>Solde communiqué par la banque</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text><Text style={s.note}>{active.account.excludedFromBudget||isSavingsAccount(active.account)?'Hors budget et total épargne':'Inclus au budget après confirmation.'}</Text></>:isSavingsAccount(active.account)?<><Text style={s.muted}>Solde d’épargne · hors budget mensuel</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text></>:<Figures real={active.view.real} reserved={active.view.totalReservedCents} planned={active.view.plannedReservedCents} available={active.view.unallocatedCents} bankAvailable={['ITAV','CLAV'].includes(data.bankBalanceReferences?.[active.account.id]?.balanceType??'')}/>}
          {data.bankReferenceGaps?.[active.account.id]&&<Text style={s.note}>Historique incomplet · {data.bankReferenceGaps?.[active.account.id]?.withheld} élément(s) à vérifier dans Opérations. Solde bancaire indépendant. {data.bankReferenceGaps?.[active.account.id]?.observationGap?observationGapLabel(data.bankReferenceGaps[active.account.id]!.observationGap!):''}</Text>}
          {data.bankBalanceReferences?.[active.account.id]&&<Text style={s.note}>Dernière lecture : {new Date(data.bankBalanceReferences[active.account.id]!.observedAt).toLocaleString('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'})} · {data.bankBalanceReferences[active.account.id]!.balanceType==='OTHR'?(data.bankBalanceReferences[active.account.id]!.referenceDateKnown?'nature non précisée.':'date de référence non fournie ; nature non précisée.'):data.bankBalanceReferences[active.account.id]!.balanceType==='XPCD'?'solde instantané fourni, non comptabilisé.':['ITBD','CLBD'].includes(data.bankBalanceReferences[active.account.id]!.balanceType)?'solde comptabilisé communiqué.':'attente bancaire incluse si fournie.'}</Text>}
          {active.view.unallocatedCents<0&&<Text accessibilityRole="alert" style={s.warn}>Le budget disponible est négatif.</Text>}
           
          <Text accessibilityRole="header" style={s.heading}>Réglages</Text><AccountDisplay key={active.account.id} row={active} data={data} day={day} save={save} saving={saving} prefs={prefs}/>
          <Remove key={active.account.id+':remove'} label={'Supprimer le compte '+active.account.name}
            typed detail="Supprime définitivement ce compte dans Alfred, ses opérations, pochettes, prévisions et réglages. Les autres comptes et les données de ta banque ne changent pas. Le compte ne sera plus importé automatiquement." disabled={saving}
            remove={async()=>{const ok=await save(r=>r.deleteAccountCascade(active.account.id,'SUPPRIMER'),'Compte et données locales supprimés.');if(ok)close();return ok;}}/>
          {!data.bankBalanceReferences?.[active.account.id]&&!active.account.id.startsWith('eb:')&&<><Link label="Saisie manuelle" run={()=>setManualActions(!manualActions)}/>{manualActions&&<><Expense key={'expense:'+active.account.id} {...{row:active,data,day,save,saving}}/><ManualCredit key={'credit:'+active.account.id} {...{row:active,data,day,save,saving}}/><Transfers key={'transfers:'+active.account.id} rows={rows} {...{row:active,data,day,save,saving}}/></>}</>}
          {active.account.type==='regulated_savings'&&!active.account.id.startsWith('eb:')&&<SavingsBook key={'book:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>}
 </BottomSheet>;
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
  const data=snapshot?.data??null,storedPrefs=snapshot?.prefs??budgetPrefs(null),profile=stableUi(storedPrefs),systemScheme=useColorScheme(),prefs={...storedPrefs,lightTheme:profile.theme==='system'?systemScheme==='light':profile.theme==='light',hideAmounts:profile.hideAmounts,hideNavLabels:profile.hideNavLabels,transLimit:profile.recent},day=snapshot?.day??today();
  const beginLocal=()=>{pendingLocal.current++;busy.current=true;setSaving(true)};
  const endLocal=()=>{pendingLocal.current--;busy.current=pendingLocal.current>0;setSaving(busy.current)};
  const install=(instance:LiveRepository)=>{repo.current=instance;lifecycle.current=new LocalBudgetLifecycle(instance,today,s=>{lastCalendarDay.current=s.day;setSnapshot(s);refreshNeeded.current=s.day!==today()});};
  const [{loading:pullRefreshing,epoch:pullEpoch},setPullView]=useState({loading:false,epoch:0});
  // One render at the bank decision, never one render per touch sample.
  const settlePull=(loading:boolean)=>setPullView(v=>({loading,epoch:v.epoch+1}));
  const bankRefresh=useRef<BankRefreshHandle>(null),pullInFlight=useRef(false);
  useEffect(()=>{if(Platform.OS==='android')NavigationBar.setStyle(prefs.lightTheme?'dark':'light');},[prefs.lightTheme]);
  const [selected,setSelected] = useState<string|null|undefined>(undefined),[accountSheetId,setAccountSheetId]=useState<string|null>(null),[showHidden,setShowHidden]=useState(false),[bankBrands,setBankBrands]=useState<BankBrands>({});
  const [section,setSection]=useState<NavSection>('home'),[chooseAccount,setChooseAccount]=useState(false),[comfortScope,setComfortScope]=useState<string|null>(null);
  const scroll=useRef<ScrollView>(null);
  const stack=useRef<{section:NavSection;selected:string|null|undefined}[]>([]),started=useRef(false);
  useEffect(()=>{if(snapshot&&!started.current){started.current=true;setSection('home')}},[snapshot]);
  const showRoute=(next:NavSection,scope?:string|null)=>{setSection(next);setSelected(routeScope(profile.scope,selected,scope));setChooseAccount(false);setAccountSheetId(null);scroll.current?.scrollTo({y:0,animated:false});};
  const navigate=(next:NavSection,scope?:string|null)=>{if(next!==section){stack.current.push({section,selected});if(stack.current.length>30)stack.current.shift();}showRoute(next,scope);};
  const tabTo=(next:NavSection)=>{stack.current=[];showRoute(next)};
  const back=()=>{const prev=stack.current.pop();if(prev){showRoute(prev.section,prev.selected);setSelected(prev.selected);}else tabTo('home');};
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(keyboardOpen||section==='home'&&!stack.current.length)return false;back();return true});return ()=>sub.remove();},[section,keyboardOpen,selected,profile.scope]);
  const [error,setError] = useState(''), [notice,setNotice] = useState(''),[lastError,setLastError]=useState(''),[warning,setWarning]=useState('');
  const closeFeedback=()=>{setError('');setNotice('');setWarning('')};
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),toastTimeout('notice')!);return ()=>clearTimeout(t)},[notice]);
  useEffect(()=>{if(!error)return;setLastError(error);const timeout=toastTimeout('error',importantAlert(error));if(timeout===null)return;const t=setTimeout(()=>setError(''),timeout);return ()=>clearTimeout(t)},[error]);
  const lastCalendarDay=useRef<string|null>(null);
  const refresh=async(pull=false)=>{
    if(!lifecycle.current||busy.current||(pull&&pullInFlight.current)){if(pull&&!pullInFlight.current)settlePull(false);else if(!pull)refreshNeeded.current=true;return;}
    if(pull){
      pullInFlight.current=true;closeFeedback();
      // Gesture is bank-only. Defer loader until an eligible bank read is claimed.
      try{const result=await bankRefresh.current?.sync(()=>settlePull(true))??{message:'Aucun compte bancaire à synchroniser.',status:'info'};if(result.status==='error')setError(result.message);else if(result.status==='warning')setWarning(result.message);else setNotice(result.message);}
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
  const total=useMemo(()=>data?euroPortfolio(data,day,prefs.paydaySchedule):null,[data,day,prefs.paydaySchedule]),portfolio=useMemo(()=>data&&total?monthlyBudgetPortfolio(data,day,total):null,[data,day,total]),rows=total?.rows??[],budgetRows=portfolio?.rows??[],checkingRows=rows.filter(r=>!isSavingsAccount(r.account)),savingsRows=portfolio?.savingsRows??[];
  const pendingRecent=useMemo(()=>data?pendingDisplay(data).filter(t=>!t.ignored&&budgetRows.some(r=>r.account.id===t.accountId)):[],[data,portfolio]);
  const duplicateSavings=new Set(savingsRows.some(r=>r.account.id.startsWith('eb:'))?(prefs.duplicateSavingsIds??[]):[]);
  const displayedSavings=savingsRows.filter(r=>!duplicateSavings.has(r.account.id)&&data?.bankBalanceReferences?.[r.account.id]?.balanceType!=='OTHR').reduce((n,r)=>n+r.view.real,0);
  const selectable=section==='estimate'?budgetRows:rows;
  const preferred=prefs.mainAccountId&&checkingRows.some(r=>r.account.id===prefs.mainAccountId&&r.account.type==='checking')?prefs.mainAccountId:checkingRows[0]?.account.id;
  const scope=accountScope(rows.map(r=>r.account.id),preferred,selected);const estimateScope=estimateAccount(budgetRows.map(r=>r.account.id),scope??preferred??null);const scopedRows=scope?rows.filter(r=>r.account.id===scope):rows;
  const active = selectable.find(row => row.account.id === (section==='estimate'?estimateScope:scope)) ?? selectable[0];
  const saveLocal=async(fn:(r:LiveRepository)=>Promise<void>,message:string,bank=false)=>{
    if(!lifecycle.current||(!bank&&busy.current))return false;
    beginLocal();closeFeedback();
    try {
      const result=await lifecycle.current.mutate(fn,bank?undefined:day);
      if(result.refreshError){refreshNeeded.current=true;setError(result.applied?'Enregistrement effectué. Actualisation locale en attente.':'Impossible d’actualiser les données locales.');return result.applied;}
      if(result.dayChanged){setNotice('Nouvelle journée : vérifie puis confirme à nouveau.');return false;}
      if(!result.applied){const e=result.mutationError;setError(e instanceof Error?e.message:'Échec de l’enregistrement.');return false;}
      if(!bank)setNotice(message);return true;
    }finally{endLocal();}
  };
  const save:Save=(fn,message)=>saveLocal(fn,message);
  const pick=(id:string)=>{setSelected(id||null);setChooseAccount(false);closeFeedback();scroll.current?.scrollTo({y:0,animated:false});};

  const shared=active&&data?{row:active,data,day,save,saving}:null;
  const dailyRow=budgetRows.find(x=>x.account.id===data?.salary?.accountId)??budgetRows[0];
  const comfortRow=budgetRows.find(x=>x.account.id===comfortScope)??budgetRows.find(x=>x.account.id===prefs.mainAccountId)??budgetRows[0];
  const homeComfort=section==='home'&&data&&comfortRow&&!prefs.hideAmounts?comfortLevel(accountDailyBudget(data,comfortRow.account.id,day,0,prefs.paydaySchedule,prefs.weatherThresholds).margin,accountComfortThresholds(prefs,comfortRow.account.id)):null;
  const monthLabel=data&&dailyRow?budgetMonthLabel(day,dailyBudget(data,dailyRow.account.id,day,0,prefs.paydaySchedule).payday):budgetMonthLabel(day,null);
  const commonScope=['operations','plans','forecast','analysis','matching','verification','identity','movements'].includes(section),isEstimate=section==='estimate',selectorRows=isEstimate?budgetRows:rows,showSelector=(commonScope||isEstimate)&&selectorRows.length>0;
  const currentTitle=tabs.find(x=>x.id===section)?.label??sections.find(x=>x.id===section)?.label??({estimate:'Estimer',plans:'Prévisions',analysis:'Synthèse',settings:'Paramètres','budget-settings':'Réglages du budget',matching:'Classement automatique','weather-settings':'Rythme et confort',verification:'Règles et vérifications',identity:'Identité bancaire',movements:'Déplacements internes',connections:'Connexions bancaires',} as Record<string,string>)[section]??'Budget';
  const navigation=tabs;
  return <ThemeProvider value={{light:!!prefs.lightTheme,hideAmounts:!!prefs.hideAmounts,accent:profile.accent,density:profile.density,reduceMotion:profile.reduceMotion}}><AlfredSheets><SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:prefs.lightTheme?'#f8fafc':'#0d0d1a'}}><StatusBar style={prefs.lightTheme?'dark':'light'}/>
    {section!=='home'&&<View style={s.header}><View style={{flex:1}}><Text accessibilityRole="header" style={s.title}>{currentTitle}</Text></View><Link label="‹ Retour" run={back}/></View>}
    {showSelector&&<AccountSelector rows={selectorRows} selected={isEstimate?estimateScope:scope} allowAll={!isEstimate} expanded={chooseAccount} onExpand={()=>setChooseAccount(!chooseAccount)} onPick={pick} saving={saving} onLayout={()=>{}}/>}
    <PullSurface style={{flex:1}} collapsable={false} pullTop={insets.top} pullEpoch={pullEpoch} pullEnabled={!saving&&!keyboardOpen&&!pullRefreshing} onAlfredPull={e=>{if(e.nativeEvent.phase==='release'&&e.nativeEvent.armed){if(!saving&&!keyboardOpen)void refresh(true);else settlePull(false);}}}>
    <KeyboardScroll ref={scroll} style={{flex:1}} contentContainerStyle={[s.page,profile.density==='compact'?{padding:10,gap:10}:profile.density==='airy'?{padding:20,gap:22}:{},{paddingBottom:keyboardOpen?24:navHeight+34+insets.bottom}]} keyboardShouldPersistTaps="handled" overScrollMode="never" bounces={false}
      accessibilityActions={[{name:"refresh",label:"Synchroniser les comptes bancaires"}]} onAccessibilityAction={e=>{if(e.nativeEvent.actionName==="refresh"&&!saving)void refresh(true)}}>
      {!data&&(!lastError&&!error?<Text>Ouverture…</Text>:<View style={s.card}><Text accessibilityRole="alert">{error||lastError}</Text><Link label="Réessayer" disabled={saving} run={()=>{void (async()=>{try{if(!repo.current)install(await openLiveRepository());await refresh()}catch(e){setError(e instanceof Error?e.message:'Impossible d’ouvrir le stockage local. Ferme et rouvre Alfred.')}})()}}/></View>)}
      {section==='home'&&data&&portfolio&&profile.blocks.filter(b=>b.visible).map(b=>{
        return <React.Fragment key={b.id}>{b.id==='budget'?<View style={s.budgetCard}>
         <BudgetAtmosphere comfort={homeComfort}/>
         <Text accessibilityRole="header" style={s.budgetMonth}>{monthLabel}</Text>
 <BudgetDonut data={data} day={day} prefs={prefs} save={save} saving={saving} onActive={setComfortScope}/>
         {(budgetRows.length!==1||prefs.hideAmounts)&&<View style={[s.row,s.budgetTotals]}><Text style={s.label}>Budget disponible · Tous les comptes</Text><Text style={[s.amount,!prefs.hideAmounts&&portfolio.available<0&&{color:'#f87171'}]}>{formatEUR(portfolio.available)}</Text></View>}
         <View style={s.row}><Text style={s.heroSub}>Solde{budgetRows.length>1?' total':''} · {formatEUR(portfolio.real)}</Text><Text style={s.heroSub}>Réservé{budgetRows.length>1?' total':''} · {formatEUR(portfolio.reserved)}</Text></View>
 </View>:b.id==='donut'?null:b.id==='accounts'?<View style={{gap:8}}><Text accessibilityRole="header" style={s.homeSectionTitle}>Mes comptes</Text><View style={s.card}>
          {!rows.length&&<Text style={s.note}>Connecte ta banque pour commencer.</Text>}
          {checkingRows.filter(x=>!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)} style={s.txLine}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><View style={{flex:1,minWidth:0}}><Text style={s.label}>{x.account.name}</Text>{pocketSubtitle(x.view.pockets)&&<Text style={s.muted}>{pocketSubtitle(x.view.pockets)}</Text>}{x.account.excludedFromBudget&&<Text style={s.muted}>{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?'Solde bancaire · hors budget':'Hors budget'}</Text>}</View><Text style={s.amount}>{formatEUR(data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?x.view.real:x.view.unallocatedCents)}</Text><Text>›</Text></Pressable>)}
          {!!savingsRows.length&&<><View style={s.row}><Text style={s.cardTitle}>Épargne réelle</Text><Text style={s.amount}>{formatEUR(displayedSavings)}</Text></View>{savingsRows.filter(x=>!duplicateSavings.has(x.account.id)&&!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)} style={s.txLine}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><Text style={{flex:1}}>{x.account.name}{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?' · hors total':''}</Text><Text style={s.amount}>{formatEUR(x.view.real)}</Text><Text>›</Text></Pressable>)}</>}
          {rows.some(x=>(prefs.hiddenAccountIds??[]).includes(x.account.id)||duplicateSavings.has(x.account.id))&&<><Pressable accessibilityRole="button" accessibilityState={{expanded:showHidden}} onPress={()=>setShowHidden(v=>!v)} style={s.txLine}><Text style={{flex:1}}>Comptes masqués ou doublons exclus</Text><Text>{showHidden?'▴':'▾'}</Text></Pressable>{showHidden&&rows.filter(x=>(prefs.hiddenAccountIds??[]).includes(x.account.id)||duplicateSavings.has(x.account.id)).map(x=><Pressable key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)} style={s.txLine}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><Text style={{flex:1}}>{x.account.name}</Text><Text>›</Text></Pressable>)}</>}
          {!rows.length&&<Button label="Connecter une banque" onPress={()=>navigate('connections')} disabled={saving}/>}
        </View></View>:b.id==='savings'?null:b.id==='recent'?<View style={{gap:8}}><Text accessibilityRole="header" style={s.homeSectionTitle}>Transactions récentes</Text><View style={s.card}>
         <OperationRows rows={budgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs} txs={[]} pendingRows={pendingRecent.slice(0,prefs.transLimit??5)}/>
         <OperationRows rows={budgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs} txs={operationList(data.transactions.filter(t=>budgetRows.some(r=>r.account.id===t.accountId)),null,'all','').slice(0,Math.max(0,(prefs.transLimit??5)-pendingRecent.length))}/>
         <Link label="Tout afficher" run={()=>navigate('operations',null)}/>
         {!data.transactions.length&&!pendingRecent.length&&<Text style={s.note}>Aucune transaction.</Text>}
          
        </View></View>:null}</React.Fragment>;
      })}
      {/* Keep the same banking component mounted across navigation, including a consent round-trip. */}
      {data&&repo.current&&<View style={{display:section==='connections'?'flex':'none'}}><LiveBankPanel refreshRef={bankRefresh} onReturn={()=>navigate('connections')} onSyncError={setLastError} onBrands={setBankBrands} visible={section==='connections'} localAccess={fn=>lifecycle.current!.access(fn)} hiddenReferences={(data.bankInternalMovements??[]).map(t=>t.externalId??'')} commit={async statement=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importStatement(statement);},'Relevé bancaire actualisé.',true);return ok?n:null;}} commitHistory={async statement=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importHistorical(statement);},'Historique importé. Solde et budget actuels inchangés.',true);return ok?n:null;}} locked={saving}/></View>}
      {data&&section!=='home'&&!['menu','settings','plans','analysis','budget-settings','weather-settings','connections','verification','identity','movements','matching'].includes(section)&&!active&&<View style={s.card}><Text>Aucun compte pour le moment.</Text><Button label="Connecter une banque" disabled={saving} onPress={()=>navigate('connections')}/></View>}
      {section==='pockets'&&data&&checkingRows.length===0&&<View style={s.card}><Text>Aucun compte courant pour les pochettes.</Text><Link label="Connecter une banque" run={()=>navigate('connections')}/></View>}
      {section==='pockets'&&data&&<AccountCarousel scopes={checkingRows.map(r=>({id:r.account.id,name:r.account.name}))} initialId={checkingRows.some(r=>r.account.id===scope)?scope:preferred} onPick={setSelected} renderPage={id=>{const row=checkingRows.find(r=>r.account.id===id);return row?<PocketList key={'pockets:'+id} row={row} data={data} day={day} save={save} saving={saving} prefs={prefs}/>:null;}}/>}
      {section==='matching'&&data&&<MatchingPage data={data} rows={rows} day={day} prefs={prefs} save={save} saving={saving} scope={scope}/>}
      {section==='verification'&&data&&<View style={s.card}><Link label="Identité bancaire · opérations à vérifier" run={()=>navigate('identity',scope)}/><Link label="Classement automatique · pochettes et catégories" run={()=>navigate('matching',scope)}/><Link label="Déplacements internes · exclusions" run={()=>navigate('movements',scope)}/> </View>}
      {section==='identity'&&data&&<><BankReviews data={data} scope={scope} save={save} saving={saving}/><Text style={s.muted}>Les observations traitées restent consultables selon les états du relevé.</Text></>}
      {section==='movements'&&data&&<>{scopedRows.map(row=><View key={row.account.id} style={s.card}><Text style={s.heading}>{row.account.name}</Text><BankRules row={row} data={data} day={day} save={save} saving={saving}/></View>)}</>}
      {section==='operations'&&data&&hasBankReviewWarning(data.bankReferenceGaps,scope)&&<View style={s.card}><Text accessibilityRole="alert" style={s.warn}>Des observations bancaires sont à vérifier.</Text></View>}
      {section==='operations'&&shared&&<History key={scope??'all'} {...shared} rows={rows} prefs={prefs} scope={scope}/>}
      {section==='estimate'&&data&&budgetRows.length>0&&<ExpenseEstimator data={data} rows={budgetRows} day={day} accountId={estimateScope} saving={saving} goal={prefs.dailyGoalEuros} schedule={prefs.paydaySchedule} unit={estimateScope?accountRhythm(prefs,estimateScope):prefs.budgetRhythm} thresholds={prefs.weatherThresholds} operationRules={prefs.operationRules}/>}
      {section==='menu'&&([['Mon budget',[['operations','Opérations','history'],['verification','Règles et vérifications','sync']]],['Outils',[['estimate','Estimer','wallet']]],['Organisation',[['budget-settings','Réglages du budget','wallet'],['weather-settings','Rythme et confort','calendar'],['connections','Connexions bancaires','bank'],['settings','Paramètres','settings']]]] as [string,[NavSection,string,IconName][]][]).map(([title,items])=><View key={title} style={s.card}><Text style={s.cardTitle}>{title}</Text>{items.map(([id,label,icon])=><Pressable key={id} accessibilityRole="button" onPress={()=>navigate(id)} style={s.txLine}>{id==='estimate'?<NavIcon id="estimate" color={accentColor(profile.accent,!!prefs.lightTheme)}/>:<Icon name={icon}/>}<Text style={[s.label,{flex:1}]}>{label}</Text><Text>›</Text></Pressable>)}</View>)}
      {section==='settings'&&<><DisplaySettings profile={profile} saving={saving} save={save}/><Text style={[s.muted,{textAlign:'center'}]}>Alfred {Constants.nativeAppVersion??Constants.expoConfig?.version??''}</Text></>}
      {section==='plans'&&data&&<><PlannedFlows key={scope??'all'} data={data} rows={scopedRows} day={day} save={save} saving={saving} prefs={prefs}/><LegacyPlans data={data} rows={scopedRows} save={save} saving={saving}/></>}
      {(section==='forecast'||section==='analysis')&&data&&<><MonthlyAnalysis data={data} day={day} prefs={prefs} account={scope}/><Outlook data={data} day={day} save={save} saving={saving} prefs={prefs} account={scope} onPlans={()=>navigate('plans',scope)}/></>}
      {section==='weather-settings'&&<WeatherSettings prefs={prefs} save={save} saving={saving} rows={budgetRows}/>}
       {section==='budget-settings'&&data&&<><SalaryPanel rows={budgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs}/><DailyGoalSettings prefs={prefs} save={save} saving={saving}/></>}
    </KeyboardScroll></PullSurface>
    {!keyboardOpen&&<View onLayout={e=>setNavHeight(e.nativeEvent.layout.height)} style={[s.nav,{bottom:insets.bottom+10,backgroundColor:prefs.lightTheme?"rgba(255,255,255,0.84)":"rgba(36,36,53,0.82)"}]}>{navigation.map(x=>{const selected=section===x.id||(x.id==='menu'&&!tabs.some(t=>t.id===section));return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{selected}} onPress={()=>tabTo(x.id)} style={s.navTab}><NavIcon id={x.id} color={selected?accentColor(profile.accent,!!prefs.lightTheme):prefs.lightTheme?'#64748b':'#aaaabd'}/>{!prefs.hideNavLabels&&<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[s.navLabel,selected&&s.navSelected]}>{x.label}</Text>}</Pressable>})}</View>}
    {!!lastError&&!error&&<View style={[s.errorRecall,{bottom:keyboardOpen?12:navHeight+insets.bottom+25}]}><Pressable accessibilityRole="button" accessibilityLabel="Consulter la dernière erreur" onPress={()=>showAlfredMessage('Dernière erreur',prefs.hideAmounts?maskMoneyText(lastError):lastError,[{text:'Effacer',onPress:()=>setLastError('')},{text:'Fermer',style:'cancel'}])} style={s.recallButton}><Text style={{color:'#ffe1a0',fontWeight:'700'}}>!</Text></Pressable></View>}
    {section==='home'&&data&&accountSheetId&&rows.find(r=>r.account.id===accountSheetId)&&<AccountDetails key={accountSheetId} row={rows.find(r=>r.account.id===accountSheetId)!} data={data} day={day} save={save} saving={saving} prefs={prefs} rows={rows} close={()=>setAccountSheetId(null)}/>}
    <AlfredMessageHost feedback={(error||warning||notice||(saving&&!pullRefreshing))?<AlertPanel kind={error?'error':warning?'warning':notice?'notice':'progress'} message={error||warning||notice||'Actualisation…'} close={closeFeedback}/>:undefined}/>

    <PullLoader loading={pullRefreshing} top={insets.top}/>
  </SafeAreaView></AlfredSheets></ThemeProvider>;

}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
 budgetCard:cardSurface,
 budgetMonth:{fontSize:13,fontWeight:'600',color:'#b0b0c2',textAlign:'center'},
 ringLabel:{fontSize:15,color:'#b0b0c2',fontWeight:'600',textAlign:'center'},
 budgetWeather:{gap:8,borderBottomWidth:1,borderColor:'#3e3d50',paddingBottom:10},
 budgetMetrics:{flexDirection:'row',alignItems:'center',gap:10},
 budgetWeatherMetric:{flex:1,flexDirection:'row',gap:8,alignItems:'center',minHeight:44},
 budgetPayMetric:{flex:1,gap:3,justifyContent:'center',minHeight:44},
 metricDivider:{width:1,alignSelf:'stretch',backgroundColor:'#3e3d50'},
 ruleLegend:{gap:0},ruleLine:{flexDirection:'row',alignItems:'center',gap:10,minHeight:44,paddingVertical:6,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#3e3d50'},legendChevron:{fontSize:20,color:'#b0b0c2'},
 budgetTotals:{borderTopWidth:1,borderColor:'#3e3d50',paddingTop:10},
 homeSectionTitle:{fontSize:19,fontWeight:'700'},
 homeRowIcon:{width:36,height:36,borderRadius:11,backgroundColor:'#222238',alignItems:'center',justifyContent:'center'},
 iconButton:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#222238',borderRadius:10},iconSelected:{borderWidth:2,borderColor:'#818cf8'},swatch:{width:34,height:34,borderRadius:17},progressTrack:{height:5,borderRadius:3,backgroundColor:'#3e3d50',overflow:'hidden',marginTop:8},progressFill:{height:5,borderRadius:3},
 cardTitle:{fontSize:12,fontWeight:'700',letterSpacing:1.2,textTransform:'uppercase',color:'#b0b0c2'},meteo:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:12,marginTop:4},
  entry:{gap:6,borderTopWidth:1,borderColor:'#3e3d50',paddingTop:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  link:{color:'#a5b4fc',fontWeight:'600',textDecorationLine:'underline'},
  choice:{borderWidth:1,borderColor:'#3e3d50',paddingHorizontal:12,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:18,backgroundColor:'#20202f'}, active:{backgroundColor:'#292843',borderColor:'#818cf8'},
  weatherBadge:{fontWeight:'700',backgroundColor:'#222238',paddingHorizontal:10,paddingVertical:5,borderRadius:14},
  header:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingTop:5,paddingBottom:5,backgroundColor:'#0d0d1a'},
  refresh:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#222238'},
  accountBar:{backgroundColor:'#20202f',paddingHorizontal:12,paddingBottom:5}, accountPicker:{flexDirection:'row',gap:10,alignItems:'center',padding:9,minHeight:44,backgroundColor:'#222238',borderRadius:9},
  errorRecall:{position:'absolute',right:16,zIndex:30},recallButton:{minWidth:44,minHeight:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#403222',elevation:5},
  hero:{backgroundColor:'#3730a3',borderRadius:20,padding:16,gap:10},heroAmount:{color:'#ebebf4',fontSize:40,fontWeight:'800',fontVariant:['tabular-nums']},heroSub:{color:'#b0b0c2',fontSize:13},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},shortcut:{flexBasis:'47%',flexGrow:1,backgroundColor:'#222238',borderRadius:10,padding:12,minHeight:60,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  muted:{color:'#b0b0c2',fontSize:12},listItem:{borderBottomWidth:1,borderColor:'#3e3d50'},txLine:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:11,minHeight:48},
  nav:{position:'absolute',left:15,right:15,zIndex:10,flexDirection:'row',borderWidth:1,borderColor:'#3e3d50',borderRadius:50,paddingVertical:5,paddingHorizontal:8,elevation:7},
  navTab:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:5,minHeight:52,borderRadius:10,gap:3},navActive:{backgroundColor:'#292843',borderRadius:20},navIcon:{fontSize:21,color:'#b0b0c2'},navLabel:{fontSize:11,color:'#b0b0c2'},navSelected:{color:'#a5b4fc',fontWeight:'700'},
  page: { padding: 16, gap: 16, paddingBottom:24 }, kicker: { color: '#6366f1', fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#ebebf4', fontSize: 20, fontWeight: '700' }, note: { color: '#b0b0c2', lineHeight: 21 },
  heading: { fontSize: 18, fontWeight: '700', color: '#ebebf4' }, card:cardSurface,
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#64647d', color: '#ebebf4', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700',fontVariant:['tabular-nums'] },
  button: { backgroundColor: '#6366f1', alignItems: 'center', padding: 13, borderRadius: 8 },
  warn: { color: '#ffe1a0', backgroundColor: '#403222', padding: 10, borderRadius: 6 },
});
