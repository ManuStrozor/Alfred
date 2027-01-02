import {DateSelector} from './src/design/DateSelector';
import {KeyboardScroll} from './src/design/KeyboardScroll';
import {AlertPanel,AlfredMessageHost,AlfredSheets,BottomSheet,showAlfredMessage} from './src/design/AlertPanel';
import {ChartRing,ForecastChart,Progress,RingLegendTransition} from './src/design/Charts';
import {donutColors} from './src/design/donutPalette';
import {publishDonutWidget,invalidateDonutWidget,readWidgetAccount} from './src/design/WidgetBridge';
import {publishPocketReminders,invalidatePocketReminders,readReminderTarget,configureReminders} from './src/design/ReminderBridge';
import {reminderTargetExists,type ReminderTarget,type ReminderLead} from './src/design/pocketReminders';
import {ReminderSettingsPanel} from './src/design/ReminderSettingsPanel';
import {parseChatGptAppLink,type ChatGptAppLink} from './src/data/chatGptAppLinks';
import {ChatGptConnector,publishChatGptRich,autoShareChatGpt,validateChatGptCommand,validateChatGptBatch,type DirectService} from './src/design/ChatGptConnector';
import {PaginatedCard} from './src/design/PaginatedCard';
import {createCarouselSync,type CarouselSync} from './src/design/carouselSync';
import {AccountCarousel} from './src/design/AccountCarousel';
import {carouselIndex} from './src/design/carouselGeometry';
import {NavigationTabs,SystemNavigationShade,useNavigationVisibility} from './src/design/NavigationTabs';
import {PageTopBar,PAGE_CONTENT_TOP,createPageTitleBackdrop} from './src/design/PageTopBar';
import {PageTransition,usePageReducedMotion,type PageMotion} from './src/design/PageTransition';
import {routeChange,type Route,type RouteAction} from './src/design/routeNavigation';
import {DisplaySettingsPanel} from './src/design/DisplaySettingsPanel';
import {CommitmentSettings} from './src/design/CommitmentEditor';
import {CommitmentCalendar} from './src/design/CommitmentCalendar';
import {type CalendarDue} from './src/design/commitmentCalendar';
import {commitmentRate,nextCommitmentDue,commitmentSettlementReview,explicitRetroactiveDue,isRetroactivePayment} from './src/data/commitments';
import {RhythmSourcePanel} from './src/design/RhythmSourcePanel';
import {displayedRhythmScope,rhythmScope,scopeRhythmRate} from './src/data/rhythmScope';
import {rhythmThresholdEdit,comfortThresholdEdit} from './src/design/thresholdSettings';
import {Selector} from './src/design/Selectors';
import {Card,CardTitle,List,ListRow,EmptyState,Button,Link,Field,Radio,Toggle,IconAction,InlineAmount,SearchField,SearchFilterBar} from './src/design/components';
import {BudgetAtmosphere,RhythmGauge} from './src/design/BudgetIndicators';
import {rhythmLevel,comfortLevel,RHYTHM_LEVELS,COMFORT_LEVELS,DEFAULT_COMFORT_THRESHOLDS} from './src/domain/budgetIndicators';
import {BankLogo} from './src/design/BankLogo';
import {type BankBrands} from './src/design/bankBrands';
import {accountScope,pocketSubtitle,toastTimeout,importantAlert} from './src/design/interaction';
import {Icon,type IconName} from './src/design/PocketIcons';
import {pocketPalette,pocketSymbol,pocketColor,symbols,groupedPocketIcons,validColor,type PocketSymbol} from './src/design/pocketAppearance';
import {budgetMonthLabel} from './src/data/dailyBudget';
import {isBatch,type RichScope,type RichPublicationDetails,type RequestedCommand} from './src/data/chatGptRich';
import {LocalBudgetLifecycle,displayedMonth,parisBudgetDay,type LocalSnapshot} from './src/data/localRefresh';
import {linkedPlanRule} from './src/data/plannedReservations';
import {subscribeBackgroundBudgetChanges} from './src/data/backgroundExecution';
import {budgetDistribution} from './src/data/budgetDistribution';
import {availableBudgetFigures,reservationFigures,type FiguresInput} from './src/design/availableBudgetFigures';
import {createBudgetProjection,pendingDisplay,pendingTransaction,effectivePending,operationData,pendingClassification,type PendingDisplay} from './src/data/bankPending';
import {observationGapLabel,type ReconcileSlot} from './src/data/bankReconcile';
import {bankReviewChoices,bankReviewPresentation} from './src/design/bankReviewPresentation';
import {PullSurface} from './src/design/PullSurface';
import {PullLoader} from './src/design/PullLoader';
import {CentralRefreshLoader} from './src/design/CentralRefreshLoader';
import {extras,saveCashflow,setCashflowBudgetRule,eraseCashflow,stopCashflow,linkedFlow,linkedForecastTransactions,matchingCashflowCredits,linkCashflow,recordManualCredit,eraseManualCredit,editManualOperation,cycleOutlook,monthlyAnalysis} from './src/data/parity';
import {generateOccurrences} from './src/domain/forecast';
import * as NavigationBar from 'expo-navigation-bar';
import {accountDailyBudget,accountRhythm,saveAccountRhythmSource,accountComfortThresholds,saveAccountComfortThresholds,budgetRules,budgetPrefs,saveBudgetPrefs,saveSalaryConfiguration,pocketRulePreferences,confirmLinkedSalary,previewSalaryAssociation,paydayExpenseBoundary,eligibleSalaryCredit,estimatedPayday,rhythmRate,type BudgetRhythm,type BudgetPrefs,type PaydaySchedule,type BudgetRule} from './src/data/dailyBudget';
import {groupedCategories,isMatchable,hasExactOperationRule,mandateEvidence,matcherFrom,matchingCandidates,matcherApplicable,validCategory,type OperationMatcher} from './src/data/operationMatching';
import {DEFAULT_WEATHER_THRESHOLDS,type WeatherThresholds} from './src/domain/budget';
import {estimatePurchase} from './src/data/expenseEstimate';
import {sections,operationList,historyStart, type Section,type OperationMode} from './src/design/operationList';
import {matchesOperationClassification,unclassifiedDebitIds,type OperationClassification} from './src/design/releveClassification';
import {movementFields,validCustomRule,customCandidates,isBankMovementCandidate,type CustomMovementRule} from './src/data/customMovementRules';
import {LiveBankPanel,type BankRefreshHandle} from './LiveBankPanel';
import {LiveRepository,openLiveRepository,recoverLiveRepository,discardLiveRepository} from './src/data/liveBank';
import {databaseFailure,isNativeDatabaseFailure,storageDiagnostic,OPEN_STORAGE_MESSAGE,UNCERTAIN_STORAGE_MESSAGE} from './src/data/databaseBoot';
import { bookOutlook, saveBookRate } from './src/data/savingsBook';
import { isCivilDate } from './src/domain/dates';
import { quinzaineStart } from './src/domain/interest';
import { bookTransfer, eraseTransfer, previewTransfer } from './src/data/bookedTransfers';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Animated, AppState, BackHandler, Keyboard, Platform, ScrollView, StyleSheet,useColorScheme,Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { AlfredData } from './src/data/repositories';
import { planMonthly, legacyAvailable } from './src/data/monthly';
import { protectedFuture, weeklyDates, annualOutlook,nextPay } from './src/data/provisions';
import { euroPortfolio, monthlyBudgetPortfolio, isSavingsAccount, reservationView, readCents } from './src/data/reservation';
import { newId } from './src/data/repositories';
import { charges, matchCharge } from './src/data/reconciliation';
import type { BudgetFrequency, Pocket, Transaction, RecurringForecast, ForecastOccurrence } from './src/domain/types';
import { rhythm, suggestions, envelopeFigures, saveEnvelope, previewEnvelopeImpact, resolveEnvelope, recordMatched, type EnvelopeForm } from './src/data/envelopes';
import type { Choice } from './src/data/envelopes';
import { goalProgress,saveTransferGoal,previewTransferGoalImpact } from './src/data/goals';
import type {PocketImpact} from './src/data/envelopeDraft';
import { inferFundsMonth } from './src/domain/period';
import {cyclePages,budgetHeaderMonth,type CyclePage} from './src/design/cyclePresentation';
import { monthKeyOf, addMonths, monthEnd,addDays,dateInMonth } from './src/domain/dates';
import { annualRule, nextBoundary, frenchDate, ruleLabel, weekNames, validRule } from './src/domain/calendar';
import { formatEUR } from './src/domain/money';

import {stableUi,accentColor,pocketSortChoices,pocketOrderFor,type UiProfile} from './src/design/uiProfile';
import {PocketOrderPanel} from './src/design/PocketOrderPanel';
import {savePocketOrder} from './src/design/pocketOrder';
import {pocketListRow,orderPocketRows} from './src/design/pocketListPresentation';
import {maskMoneyText} from './src/design/privacy';
import {Text,TextInput,View,Pressable,ThemeProvider} from './src/design/nativeTheme';
import {matchingPresentation,homeMetrics,recentPresentation,forecastPresentation,lazyPresentation,accountDistributions,type MatchingPresentation,type BudgetPresentationProjection} from './src/design/presentationProjection';
type NavSection=Section|'estimate'|'menu'|'plans'|'settings'|'budget-settings'|'weather-settings'|'automatic-rules'|'chatgpt-connection';
const tabs=[{id:'home',label:'Budget',icon:'navBudget'},{id:'pockets',label:'Pochettes',icon:'navPockets'},{id:'forecast',label:'Analyse',icon:'navAnalysis'}] as const;
type PrimaryTab=typeof tabs[number]['id'];
const primaryIds:readonly NavSection[]=tabs.map(tab=>tab.id);
function NavIcon({id,color}:{id:PrimaryTab;color:string}){
 const tab=tabs.find(x=>x.id===id)!;
 return <Icon name={tab.icon} color={color} size={23}/>;
}
function today(){return parisBudgetDay();}
type Row = ReturnType<typeof euroPortfolio>['rows'][number];
const accountPages=(rows:Row[])=>rows.map(r=>({id:r.account.id,name:r.account.name}));
function AccountCard({title,rows,selected,sync,onPick,renderPage}:{title?:string;rows:Row[];selected?:string|null;sync?:CarouselSync;onPick?:(id:string)=>void;renderPage:(id:string)=>React.ReactNode}){return <PaginatedCard title={title} scopes={accountPages(rows)} initialId={selected} sync={sync} onPick={onPick} renderPage={renderPage}/>}

type Save = (fn: (r: LiveRepository) => Promise<void>, message: string) => Promise<boolean>;
function Figures({calculation=false,...input}:FiguresInput&{calculation?:boolean}) {
  return <>{availableBudgetFigures(input,calculation).map(({label,amount,total})=>
    <View key={label} style={[s.row,total&&{marginTop:8}]}><Text style={[calculation&&{flex:1,minWidth:0},total&&s.label]}>{label}</Text><Text style={s.amount}>{formatEUR(amount)}</Text></View>)}</>;
}
const euroInput=(n:number)=>(n/100).toFixed(2).replace('.',',');
type Shared={row:Row;data:AlfredData;day:string;save:Save;saving:boolean;projection?:BudgetPresentationProjection};
function Remove({label,detail,disabled,remove,typed=false}:{label:string;detail:string;disabled:boolean;remove:()=>Promise<boolean>;typed?:boolean}){
  const [confirm,setConfirm]=useState(false),[word,setWord]=useState('');
  return confirm?<BottomSheet title={label} dismissible={!disabled} close={()=>{setConfirm(false);setWord('')}}><Text>{detail}</Text>
    {typed&&<Field label="Saisis SUPPRIMER" value={word} set={setWord}/>}<Button label={'Confirmer : '+label} destructive disabled={disabled||(typed&&word.trim()!=='SUPPRIMER')} onPress={async()=>{if(await remove())setConfirm(false)}}/>
    <Link label="Ne pas supprimer" disabled={disabled} run={()=>{setConfirm(false);setWord('')}}/></BottomSheet>:
    <Button label={label} destructive disabled={disabled} onPress={()=>setConfirm(true)}/>;
}
function PocketBadge({p}:{p:Pocket}){return <View style={[s.iconButton,{borderColor:pocketColor(p),borderWidth:1}]}><Icon name={pocketSymbol(p)} color={pocketColor(p)}/></View>;}
function FormPanel({title,close,saving,children,editableTitle}:{title:string;close:()=>void;saving:boolean;children:React.ReactNode;editableTitle?:{value:string;set:(v:string)=>void;placeholder:string}}){
 return <BottomSheet title={title} close={close} editableTitle={editableTitle} dismissible={!saving}>{children}</BottomSheet>;
}
function CategoryPicker({data,prefs,value,set,saving}:{data:AlfredData;prefs?:BudgetPrefs;value:string;set:(v:string)=>void;saving:boolean}){
 const [expanded,setExpanded]=useState(false),[query,setQuery]=useState('');
 const choices=useMemo(()=>expanded?groupedCategories({...data,transactions:[...data.transactions,...pendingDisplay(data).map(pendingTransaction)]},prefs?.operationCategories,query):[],[expanded,data,prefs?.operationCategories,query]);
 const close=()=>{setExpanded(false);setQuery('')};
 return <><ListRow disabled={saving} onPress={()=>setExpanded(true)}><Text style={{flex:1}}>Catégorie</Text><Text>{value||'Sans catégorie'} ›</Text></ListRow>{expanded&&<BottomSheet title="Catégorie" close={close} dismissible={!saving}><TextInput accessibilityLabel="Catégorie personnalisée" placeholder="Sans catégorie" style={s.input} value={value} onChangeText={set} maxLength={100}/><SearchField label="Chercher une catégorie" value={query} set={setQuery}/>{choices.map(g=><List key={g.name}><Text style={s.muted}>{g.name}</Text>{g.values.map(x=><ListRow key={x} accessibilityRole="radio" accessibilityState={{checked:x===value}} disabled={saving} onPress={()=>{set(x);close()}}><Text style={{flex:1}}>{x}</Text>{x===value&&<Text>✓</Text>}</ListRow>)}</List>)}<Button label="Appliquer" disabled={saving} onPress={close}/>{!!value&&<Link label="Effacer" disabled={saving} run={()=>{set('');close()}}/>}</BottomSheet>}</>;
}
function Appearance({icon,color,setIcon,setColor,saving}:{icon:PocketSymbol;color:string;setIcon:(v:PocketSymbol)=>void;setColor:(v:string)=>void;saving:boolean}){
 const [show,setShow]=useState<'icon'|'color'|null>(null),[query,setQuery]=useState('');
 return <><View style={[s.row,{alignItems:'center'}]}><Text style={s.label}>Apparence</Text><View style={s.chips}><IconAction icon={icon} color={color} label="Choisir une icône" selected={show==='icon'} run={()=>setShow(x=>x==='icon'?null:'icon')}/><Pressable accessibilityRole="button" accessibilityLabel="Choisir une couleur" onPress={()=>setShow(x=>x==='color'?null:'color')} style={[s.iconButton,{backgroundColor:color},show==='color'&&s.iconSelected]}/></View></View>
 {show==='color'&&<View style={s.chips}>{pocketPalette.map(c=><Pressable key={c} accessibilityRole="radio" accessibilityLabel={'Couleur '+c} accessibilityState={{checked:color===c}} disabled={saving} onPress={()=>{setColor(c);setShow(null)}} style={[s.swatch,{backgroundColor:c,borderColor:color===c?'#ebebf4':c,borderWidth:color===c?3:1}]}/>)}</View>}
 {show==='icon'&&<><TextInput accessibilityLabel="Chercher une icône" placeholder="Rechercher une icône" style={s.input} value={query} onChangeText={setQuery}/>{groupedPocketIcons(query).map(g=><View key={g.name} style={{gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.icons.map(k=><IconAction key={k} icon={k} color={color} label={symbols[k]} selected={k===icon} disabled={saving} run={()=>{setIcon(k);setShow(null);setQuery('')}}/>)}</View></View>)}</>}</>;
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
function PocketForm({row,data,day,save,saving,pocket,close,prefs,remove,name,projection}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs;remove?:()=>void;name:string}&Shared){
  const key=useRef(pocket?.id??newId('pocket'));const [budgetRule,setBudgetRule]=useState<BudgetRule|undefined>(pocket?prefs.pocketRules?.[pocket.id]:undefined);
  const previous=pocket?envelopeFigures(data,pocket,day,projection):{funded:0,spent:0,left:0};
  const [budget,setBudget]=useState(pocket?euroInput(previous.funded):'');
  const [icon,setIcon]=useState<PocketSymbol>(pocket?pocketSymbol(pocket):'wallet'),[color,setColor]=useState(pocket?pocketColor(pocket):pocketPalette[0]);
  const [commitment,setCommitment]=useState<Pocket['commitment']|null|undefined>(pocket?.commitment);
  const removingCommitment=commitment===null&&!!pocket?.commitment,contractChanged=JSON.stringify(commitment??null)!==JSON.stringify(pocket?.commitment??null);
  const [frequency,setFrequency]=useState<BudgetFrequency>(pocket?.budgetFrequency??(pocket?'once':'monthly'));
  const [weekly,setWeekly]=useState(pocket?.schedule?.rule.startsWith('W')?pocket.schedule.rule:'');
  const annual=pocket?.schedule?.rule.startsWith('A')?pocket.schedule.rule:'';
  const [annDay,setAnnDay]=useState(annual.slice(4,6)),[annMonth,setAnnMonth]=useState(annual.slice(1,3));
  const dated=!commitment&&!removingCommitment&&(frequency==='weekly'||frequency==='yearly');
  const rule=frequency==='weekly'?weekly:annualRule(annDay,annMonth);
  const ready=!dated||validRule(rule,frequency);
  const [words,setWords]=useState<string|null>(pocket?(pocket.merchantPatterns??[]).join(', '):null);
  const rules=words??suggestions(name).join(', '), amount=commitment?(pocket?.budgetCents??commitment.rates[0]!.amountCents):removingCommitment?(pocket?.budgetCents??previous.funded):readCents(budget);
  const commitmentAmount=commitment?commitmentRate(commitment,day):null;
  const savedCommitmentAnnual=pocket?.commitment?.frequency==='yearly';
  const form=useMemo<EnvelopeForm|null>(()=>amount===null||!name.trim()||!ready?null:{id:key.current,name,budget:amount,frequency:commitment?.frequency??frequency,calendarRule:dated?rule:undefined,words:rules.split(','),icon,color,commitment:contractChanged?commitment:undefined},[amount,name,ready,commitment,frequency,dated,rule,rules,icon,color,contractChanged]);
  const impact=useMemo(()=>previewEnvelopeImpact(data,row.account.id,form,day,!pocket,prefs.paydaySchedule),[data,row.account.id,form,day,!!pocket,prefs.paydaySchedule]);
  return <View style={{gap:12}}>
    <View style={{gap:4}}>{commitment||removingCommitment?<View style={{gap:2,alignItems:'center'}}><Text style={{fontSize:38,fontWeight:'700',textAlign:'center'}}>{pocket?formatEUR(previous.funded):'—'}</Text><Text style={s.muted}>{pocket?(savedCommitmentAnnual||pocket.budgetFrequency==='yearly')?'Objectif annuel':'Réservé':'Réserve à calculer à l’enregistrement'}</Text>{commitment&&<Text>Tarif actuel : {commitmentAmount===null?(commitment.endDate&&commitment.endDate<day?'Terminé':'Non commencé'):formatEUR(commitmentAmount)}</Text>}</View>:<InlineAmount label={frequency==='yearly'?'Objectif annuel':'Réservé'} value={budget} set={setBudget} saving={saving} summary/>}{pocket&&(contractChanged||(!commitment&&!removingCommitment&&(amount!==previous.funded||frequency!==pocket.budgetFrequency||(dated&&rule!==pocket.schedule?.rule))))&&<Text style={[s.muted,{textAlign:'center'}]}>Situation enregistrée</Text>}{pocket?<PocketDetails pocket={pocket} {...{row,data,day,save,saving,prefs,projection}}/>:commitment?null:<><Progress amount={0} total={amount??0}/><PocketSummaryLine label={frequency==='yearly'?'Mis de côté':'Restant'} cents={frequency==='yearly'?0:amount??0}/></>}</View><Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
    <RulePicker value={budgetRule} set={setBudgetRule} saving={saving}/>
    {!commitment&&!removingCommitment&&<><Selector label="Fréquence du budget" value={frequency} set={setFrequency} disabled={saving} choices={(Object.keys(rhythm) as BudgetFrequency[]).filter(k=>k!=='goal'&&k!=='once').map(k=>({value:k,label:rhythm[k]}))} placeholder="Ponctuel (historique)"/>
    {frequency==='once'&&<Text style={s.note}>Ancienne pochette ponctuelle conservée si tu ne changes pas la fréquence.</Text>}
    {frequency==='weekly'&&<><Selector label="Jour de renouvellement" value={weekly} set={setWeekly} disabled={saving} choices={[1,2,3,4,5,6,0].map(n=>({value:'W'+n,label:weekNames[n]!}))}/></>}
    {frequency==='yearly'&&<><Text style={s.label}>Date anniversaire annuelle</Text>
      <DateSelector label="Anniversaire" mode="annual" value={rule?'2000-'+rule.slice(1):''} set={v=>{setAnnMonth(v.slice(5,7));setAnnDay(v.slice(8,10))}} disabled={saving}/>
      {annDay&&annMonth&&!ready?<Text style={s.warn}>Cette date n’existe pas.</Text>:null}
      {rule==='A02-29'&&<Text>Le 29 février devient le 28 février les années non bissextiles.</Text>}</>}
    {dated&&<Text style={s.note}>{ready?'Prochain renouvellement : '+frenchDate(nextBoundary({rule,since:day},day))+'. Le reste ne change pas aujourd’hui si le budget est inchangé.':'Choisis la date pour activer le renouvellement.'}</Text>}
    {frequency==='yearly'&&<Text style={s.note}>Objectif annuel, pas une réserve immédiate : une part sur douze à chaque paie, utilisable à l’échéance.</Text>}</>}
    <CommitmentSettings value={commitment} original={pocket?.commitment} budget={budget} frequency={frequency==='weekly'||frequency==='yearly'?frequency:'monthly'} day={day} saving={saving} set={setCommitment}/>
    {removingCommitment&&<Text style={s.muted}>Le budget précédent sera rétabli à l’enregistrement.</Text>}
    <Field label="Mots à reconnaître (séparés par des virgules)" placeholder="Ex. Free, Freebox" value={rules} set={setWords}/>
    <PocketImpactPreview impact={impact}/>
    <Button label="Enregistrer la pochette" disabled={saving||form===null} onPress={async()=>{
      if(form!==null&&await save(async r=>saveEnvelope(r,row.account.id,form,day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,budgetRule)),'Pochette enregistrée. Aucun débit.'))close();
    }}/>{remove&&<Button label="Supprimer la pochette" destructive disabled={saving} onPress={remove}/>}</View>;
}
function GoalForm({row,data,day,save,saving,pocket,close,prefs,remove,name,projection}:{pocket?:Pocket;close:()=>void;prefs:BudgetPrefs;remove?:()=>void;name:string}&Shared){
 const key=useRef(pocket?.id??newId('goal'));
 const [target,setTarget]=useState(pocket?euroInput(pocket.targetCents!):'');
 const [icon,setIcon]=useState<PocketSymbol>(pocket?pocketSymbol(pocket):'pig'),[color,setColor]=useState(pocket?pocketColor(pocket):pocketPalette[0]);
 const [words,setWords]=useState((pocket?.merchantPatterns??[]).join(', '));
 const t=readCents(target);
 const form=useMemo(()=>!t||!name.trim()?null:{id:key.current,name,target:t,words:words.split(','),icon,color},[t,name,words,icon,color]);
 const impact=useMemo(()=>previewTransferGoalImpact(data,row.account.id,form,day,!pocket,prefs.paydaySchedule),[data,row.account.id,form,day,!!pocket,prefs.paydaySchedule]);
 return <View style={{gap:12}}>
  <View style={{gap:4}}><InlineAmount label="Somme à atteindre" value={target} set={setTarget} saving={saving} summary/>{pocket&&t!==pocket.targetCents&&<Text style={[s.muted,{textAlign:'center'}]}>Situation enregistrée</Text>}{pocket?<PocketDetails pocket={pocket} {...{row,data,day,save,saving,prefs,projection}}/>:<><Progress amount={0} total={t??0}/><PocketSummaryLine label="Restant à constituer" cents={t??0}/></>}</View>
  <Appearance icon={icon} color={color} setIcon={setIcon} setColor={setColor} saving={saving}/>
  <Field label="Mots à reconnaître (facultatif)" placeholder="Ex. Virement épargne" value={words} set={setWords}/>
  <PocketImpactPreview impact={impact}/>
  <Button label="Enregistrer l’objectif" disabled={saving||form===null} onPress={async()=>{
   if(form!==null&&await save(async r=>saveTransferGoal(r,row.account.id,form,day,!pocket,pocketRulePreferences(await r.getPreferencesJson(),key.current,'Épargne')),'Objectif enregistré. Aucun mouvement bancaire.'))close();
  }}/>{remove&&<Button label="Supprimer la pochette" destructive disabled={saving} onPress={remove}/>}
 </View>;
}
function PocketImpactPreview({impact}:{impact:PocketImpact|null}){
 return <View style={{gap:6}}><Text style={s.label}>Reste disponible après enregistrement</Text>{impact===null?<Text style={s.muted}>Indisponible</Text>:<View style={[s.row,{paddingVertical:0,gap:12,flexWrap:'wrap'}]}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Text style={s.muted}>{formatEUR(impact.before)}</Text><Text style={s.muted}>→</Text></View><Text accessibilityRole={impact.after<0?'alert':undefined} style={[s.amount,impact.after<0&&{color:'#f87171'}]}>{formatEUR(impact.after)}</Text></View>}</View>;
}
function RulePicker({value,set,saving}:{value:BudgetRule|undefined;set:(v:BudgetRule|undefined)=>void;saving:boolean}){return <Selector label="Règle budgétaire" value={value} choices={[undefined,...budgetRules].map(rule=>({value:rule,label:rule??'Aucune'}))} set={set} disabled={saving}/>;}
function PocketSummaryLine({label,cents}:{label:string;cents:number}){return <View style={[s.row,{paddingVertical:4,marginVertical:0}]}><Text style={s.label}>{label}</Text><Text style={[s.amount,cents<0&&{color:'#f87171'}]}>{formatEUR(cents)}</Text></View>;}
function PocketDetails({pocket:p,row,data,day,prefs,projection}:{pocket:Pocket;prefs:BudgetPrefs}&Shared){
 const [preview,setPreview]=useState(false);
 const configured=prefs.paydaySchedule?.accountId===row.account.id?prefs.paydaySchedule:undefined,projectedPay=configured?estimatedPayday(data,row.account.id,day,configured)?.date:undefined;
 const f=envelopeFigures(data,p,day,projection),future=protectedFuture(data,p,day,projection),annual=p.budgetFrequency==='yearly'?annualOutlook(data,p,day,p.commitment?0:legacyAvailable(data,p,day),projectedPay,configured?.dayOfMonth,projection):null;
 if(p.commitment){
  const review=commitmentSettlementReview(data,p,day,projection),target=f.funded;
  return <View style={{gap:4}}><Progress amount={annual?annual.reserved:f.spent} total={target}/><PocketSummaryLine label={annual?'Mis de côté':'Restant'} cents={annual?annual.reserved:f.left}/>{!annual&&future>0&&<PocketSummaryLine label="Réserve pour échéances futures" cents={future}/>}
   {!!review.length&&<Text accessibilityRole="alert" style={s.warn}>Plusieurs débits peuvent correspondre : vérifie l’échéance ({review.map(frenchDate).join(', ')}). La réserve est conservée.</Text>}</View>;
 }
 if(p.budgetFrequency==='goal'){
  const g=goalProgress(data,p,day,projectedPay,configured?.dayOfMonth);
  return <View style={{gap:4}}><Progress amount={g.saved} total={g.target}/>
   <PocketSummaryLine label="Restant à constituer" cents={g.remaining}/><PocketSummaryLine label="Mis de côté" cents={g.saved}/>
   <Text>{g.remaining===0?'Objectif atteint.':'Progression par transferts d’épargne confirmés et associés.'}</Text>
   {g.estimate&&<Text style={s.note}>Atteinte estimée le {frenchDate(g.estimate)}, si les prochaines paies suivent le calendrier prévu.</Text>}</View>;
 }
 return <View style={{gap:4}}>
   {p.budgetFrequency!=='yearly'?<><Progress amount={f.spent} total={f.funded}/><PocketSummaryLine label="Restant" cents={f.left}/></>:<><Progress amount={annual?.reserved??legacyAvailable(data,p,day)} total={p.budgetCents??0}/><PocketSummaryLine label="Mis de côté" cents={annual?.reserved??legacyAvailable(data,p,day)}/></>}
   {p.budgetFrequency==='weekly'&&<><Text>Semaines à venir : {formatEUR(future)} ({weeklyDates(data,p,day,projection).length} échéances)</Text><Text>Total mis de côté : {formatEUR(Math.max(0,f.left)+future)}</Text></>}
   {annual&&<><Text>Provision mensuelle : {formatEUR(annual.monthly)} · échéance {frenchDate(annual.due)}</Text>{f.left>0&&legacyAvailable(data,p,day)===0&&<Text>Déjà disponible pour l’échéance passée : {formatEUR(f.left)}</Text>}{annual.saved===0&&<Text style={s.muted}>La première provision suit la confirmation de la paie.</Text>}{annual.shortfall>0&&<Text style={s.warn}>À ce rythme, il manquera {formatEUR(annual.shortfall)} à l’échéance.</Text>}</>}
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
function PocketList(props:Shared&{prefs:BudgetPrefs;allAccounts?:boolean;savePresentation?:Save}){
  const [editor,setEditor]=useState<string|null>(null),[deleting,setDeleting]=useState(false),[reorganizing,setReorganizing]=useState(false);
  const {row,data,day,saving,projection}=props;
  const configured=props.prefs.paydaySchedule?.accountId===row.account.id?props.prefs.paydaySchedule:undefined;
  const projectedPay=configured?estimatedPayday(data,row.account.id,day,configured)?.date:undefined;
  const selected=row.view.pockets.find(p=>p.id===editor),missingEditor=!!editor&&editor!=='new'&&!selected;
  useEffect(()=>{if(missingEditor){setEditor(null);setDeleting(false)}},[missingEditor]);
  const open=(id:string)=>{setEditor(id);setDeleting(false)};
  const close=()=>{setEditor(null);setDeleting(false)};
  const deleteSelected=async()=>{if(selected&&await props.save(r=>r.removeCreated('pocket',row.account.id,selected.id),'Pochette supprimée, opérations conservées.'))close()};
  const ui=stableUi(props.prefs),sort=ui.pocketSort??'completed-last';
  const canonical=orderPocketRows(row.view.pockets.map(p=>pocketListRow(data,p,day,projectedPay,configured?.dayOfMonth,projection)),'original',pocketOrderFor(ui.pocketOrder,row.account.id));
  const entries=orderPocketRows(canonical,sort);
  const renderContent=({p,subtitle,amount,total}:typeof canonical[number])=><><PocketBadge p={p}/><View style={{flex:1,minWidth:0}}><Text style={s.heading}>{p.name}</Text><Text style={s.muted}>{subtitle}</Text><Progress amount={amount} total={total}/></View></>;
  return <List>{props.allAccounts&&<CardTitle>{row.account.name}</CardTitle>}
    {!row.view.pockets.length&&<EmptyState>Aucune pochette.</EmptyState>}
    {row.view.pockets.length>0&&<Selector label="Tri des pochettes" value={sort} choices={pocketSortChoices} disabled={saving} set={value=>{if(value!==sort)void props.save(async r=>{const current=stableUi(budgetPrefs(await r.getPreferencesJson()));await saveBudgetPrefs(r,{uiProfile:{...current,pocketSort:value}})},'Ordre des pochettes enregistré.')}}/>}
    {canonical.length>1&&<Link label="Réorganiser" disabled={saving} run={()=>setReorganizing(true)}/>}
    {entries.map(entry=>{const {p}=entry;return <View key={p.id}>
        <ListRow accessibilityRole="button" accessibilityLabel={'Détails et modification de '+p.name} onPress={()=>open(p.id)} disabled={saving}>{renderContent(entry)}</ListRow>
      </View>})}
    {reorganizing&&<PocketOrderPanel key={row.account.id} accountName={row.account.name} rows={canonical} grouped={sort!=='original'} saving={saving} close={()=>setReorganizing(false)} renderContent={renderContent} persist={(before,next)=>(props.savePresentation??props.save)(r=>savePocketOrder(r,row.account.id,before,next),'')}/>}
    <Button label="＋ Ajouter" disabled={saving} onPress={()=>open('new')}/>
    {editor&&(selected||editor==='new')&&<PocketEditor key={editor} {...props} pocket={selected} close={close} startConfirm={deleting} remove={selected?deleteSelected:undefined}/>}
  </List>;
}
function Expense(props:Shared){
  const {row,day,save,saving}=props;
  const [open,setOpen]=useState(false),[label,setLabel]=useState(''),[value,setValue]=useState(''),[category,setCategory]=useState('');
  const [choice,setChoice]=useState<Choice>('auto'),[adjust,setAdjust]=useState(false);
  const id=useRef(''),amount=readCents(value), result=resolveEnvelope(row.view.pockets,row.account.id,label,category,choice);
  const picked=row.view.pockets.find(p=>p.id===result.id);
  if(!open)return <Button label="Noter une dépense" disabled={saving} onPress={()=>{id.current=newId('expense');setLabel('');setValue('');setCategory('');setChoice('auto');setAdjust(false);setOpen(true)}}/>;
  return <FormPanel title={'Dépense sur '+row.account.name} close={()=>setOpen(false)} saving={saving}><List>
    <Field label="Libellé ou commerçant" value={label} set={setLabel}/><Field label="Montant payé (€)" monetary numeric value={value} set={setValue}/>
    <CategoryPicker data={props.data} value={category} set={setCategory} saving={saving}/>
    {choice==='auto'&&result.matches.length===1?<Text style={s.label}>Pochette : {picked?.name} · mot reconnu : « {result.matches[0]?.term} »</Text>:
      result.ambiguous?<Text style={s.warn}>Plusieurs pochettes correspondent. Laquelle utiliser ?</Text>:
      <Text style={s.label}>{picked?'Pochette : '+picked.name:choice===null?'Sans pochette':'Aucune correspondance : dépense sans pochette.'}</Text>}
    {(adjust||result.ambiguous)?<PocketSelect row={row} choice={choice} set={setChoice} saving={saving} includeAuto/>:
      !!row.view.pockets.length&&<Link label="Changer de pochette" disabled={saving} run={()=>setAdjust(true)}/>}
    {picked&&amount!==null&&amount>Math.max(0,envelopeFigures(props.data,picked,day).left)&&<Text style={s.warn}>Cette dépense dépasse le montant utilisable. Tu peux la noter : le surplus réduit le budget disponible, pas les provisions à venir.</Text>}
    <Button label="Enregistrer la dépense" disabled={saving||!amount||!label.trim()||result.ambiguous} onPress={async()=>{
      if(amount&&await save(r=>recordMatched(r,row.account.id,label,category,amount,day,id.current,choice),'Dépense enregistrée.'))setOpen(false)
    }}/></List></FormPanel>;
}
function ConfirmMovementAction({label,detail,saving,act}:{label:string;detail:string;saving:boolean;act:()=>Promise<boolean>}){
  const [confirm,setConfirm]=useState(false);
  return confirm?<BottomSheet title={label} dismissible={!saving} close={()=>setConfirm(false)}><Text>{detail}</Text>
    <Button label="Confirmer" disabled={saving} onPress={async()=>{if(await act())setConfirm(false)}}/>
    </BottomSheet>:
    <Button label={label} secondary disabled={saving} onPress={()=>setConfirm(true)}/>;
}
function MetadataFilter({tx,data,day,save,saving}: {tx:Transaction}&Shared){
  const [open,setOpen]=useState(false),[field,setField]=useState('libelle'),[value,setValue]=useState(tx.label),[operator,setOperator]=useState<CustomMovementRule['operator']>('exact'),[direction,setDirection]=useState<CustomMovementRule['direction']>(tx.amountCents<0?'out':'in'),[preview,setPreview]=useState(false),[showFields,setShowFields]=useState(false),[fieldQuery,setFieldQuery]=useState(''),[previewLimit,setPreviewLimit]=useState(25);
  const all=operationData(data,day,true),current=operationData(data,day),fields=movementFields(all,tx);
  const rule:CustomMovementRule={id:'preview',accountId:tx.accountId,field,value,operator,direction};
  const candidates=customCandidates(current,rule);
  if(!isBankMovementCandidate(all,tx,true))return null;
  if(!open)return <Link label="Créer un filtre" disabled={saving} run={()=>setOpen(true)}/>;
  return <BottomSheet title="Critère du filtre" close={()=>{setOpen(false);setPreview(false)}} dismissible={!saving}>
    {!all.bankMetadata?.[tx.id]&&<Text style={s.note}>Ancien import ou service non mis à jour. Relis le compte avec métadonnées pour enrichir cette opération.</Text>}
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
     {candidates.some(t=>data.bankMovementIncludedIds?.includes(t.id)||effectivePending(data,day).some(p=>p.id===t.id&&p.edit?.decision==='include'))&&<Text style={s.note}>Les correspondances précédemment réintégrées seront également ignorées par ce nouveau filtre.</Text>}
     {candidates.slice(0,previewLimit).map(t=><Text key={t.id}>{frenchDate(t.date)} · {t.label} · {formatEUR(t.amountCents)}</Text>)}
     {candidates.length>previewLimit&&<Link label={'Voir '+Math.min(25,candidates.length-previewLimit)+' autres correspondances'} run={()=>setPreviewLimit(previewLimit+25)}/>}
     <Button label="Confirmer et ignorer ces correspondances" disabled={saving||!validCustomRule(rule)||candidates.length>previewLimit} onPress={async()=>{if(await save(r=>r.addCustomMovementRule({...rule,id:newId('custom-filter')},candidates.map(t=>t.id),day),'Filtre enregistré. Solde bancaire inchangé.')){setOpen(false);setPreview(false)}}}/></>}
    <Link label="Fermer le filtre" disabled={saving} run={()=>{setOpen(false);setPreview(false)}}/>
  </BottomSheet>;
}
function BankRules({row,data,save,saving,day}:Shared){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[sample,setSample]=useState<string|null>(null),[selected,setSelected]=useState<string|null>(null);
 const rules=(data.bankMovementRules??[]).filter(r=>r.accountId===row.account.id);
 const custom=(data.customMovementRules??[]).filter(r=>r.accountId===row.account.id);
 const all=operationData(data,day,true),candidates=operationList([...all.transactions,...(data.bankInternalMovements??[])].filter(t=>isBankMovementCandidate(all,t,true)),row.account.id,'all',query);
 const tx=candidates.find(t=>t.id===sample);
 return <List>
 {!rules.length&&!custom.length&&<EmptyState>Aucun filtre bancaire.</EmptyState>}
 {rules.map(r=><React.Fragment key={r.id}><ListRow onPress={()=>setSelected(r.id)} disabled={saving}><Text style={{flex:1}}>{r.label} · {r.direction==='out'?'Débits':'Crédits'}</Text><Text>›</Text></ListRow>{selected===r.id&&<BottomSheet title={r.label} close={()=>setSelected(null)} dismissible={!saving}><Text>Restaurer les exclusions automatiques, sans modifier les choix manuels ?</Text><Button label="Désactiver" destructive disabled={saving} onPress={()=>confirmAction('Désactiver ce filtre ?',r.label,async()=>{const ok=await save(x=>x.removePocketMovementRule(r.id),'Règle désactivée.');if(ok)setSelected(null);return ok})}/></BottomSheet>}</React.Fragment>)}
 {custom.map(r=><React.Fragment key={r.id}><ListRow onPress={()=>setSelected(r.id)} disabled={saving}><Text style={{flex:1}}>{r.field==='libelle'?'Libellé':'Critère bancaire'} · {r.operator} · {r.value}</Text><Text>›</Text></ListRow>{selected===r.id&&<BottomSheet title="Critère bancaire" close={()=>setSelected(null)} dismissible={!saving}><Text>{r.operator} · {r.value}</Text><Button label="Désactiver" destructive disabled={saving} onPress={()=>confirmAction('Désactiver ce filtre ?','Restaurer les exclusions automatiques, sans modifier les choix manuels ?',async()=>{const ok=await save(x=>x.removeCustomMovementRule(r.id),'Filtre désactivé.');if(ok)setSelected(null);return ok})}/></BottomSheet>}</React.Fragment>)}
 <Button label="Ajouter un filtre" disabled={saving} onPress={()=>setOpen(true)}/>
 {open&&<BottomSheet title="Filtres bancaires" close={()=>{setOpen(false);setSample(null);setQuery('')}} dismissible={!saving}>
 <SearchField label="Choisir une opération pour créer un filtre" value={query} set={v=>{setQuery(v);setSample(null)}}/>
 {candidates.slice(0,10).map(t=><ListRow key={t.id} style={sample===t.id?s.active:undefined} onPress={()=>setSample(t.id)}><Text style={{flex:1}}>{t.label}</Text><Text>{formatEUR(t.amountCents)}</Text></ListRow>)}
 {tx&&<MetadataFilter key={tx.id} tx={tx} row={row} data={data} save={save} saving={saving} day={day}/>}
 </BottomSheet>}</List>;
}
function HistoryRow({tx,row,day,save,saving,data,done,prefs,pending,ignored=false,projection}:{tx:Transaction;done:()=>void;prefs:BudgetPrefs;pending?:PendingDisplay;ignored?:boolean}&Shared){
 const assignment=tx.pocketAssignments[0];
 const boundary=pending&&!pending.date?null:paydayExpenseBoundary(data,tx,day);
 const [inCurrent,setInCurrent]=useState(boundary?.inCurrent);
 const [which,setWhich]=useState<Choice>(pending&&!row.view.pockets.some(p=>p.id===assignment?.pocketId)?null:assignment?.pocketId??null),[rule,setRule]=useState<BudgetRule|undefined>(pending?pending.budgetRule:prefs.operationRules?.[tx.id]),[category,setCategory]=useState(tx.categoryId??'');
 const historical=tx.date<row.account.openingDate||data.bankHistoryOnlyIds?.includes(tx.id);
 const goalSelected=row.view.pockets.some(p=>p.id===which&&p.budgetFrequency==='goal'),[confirmGoal,setConfirmGoal]=useState(!!assignment?.goalTransfer);
 const mayAssign=!isSavingsAccount(row.account)&&tx.amountCents<0&&(tx.status==='booked'||!!pending)&&!historical&&tx.pocketAssignments.length<=1;
 const selectedPocket=row.view.pockets.find(p=>p.id===which),retroEligible=mayAssign&&selectedPocket&&(!pending||!!pending.date&&!pending.stale&&!pending.uncertain)?explicitRetroactiveDue(data,selectedPocket,tx,day,projection):undefined,retroAttached=mayAssign&&selectedPocket&&assignment&&isRetroactivePayment(data,selectedPocket,tx,assignment,day,projection)?assignment.retroactiveDue:undefined;
 const canEdit=!ignored&&(tx.status==='booked'||!!pending),salaryEligible=!pending&&!ignored&&!!eligibleSalaryCredit(data,tx.accountId,tx.id,day);
 const canIgnore=isBankMovementCandidate(data,tx,!!pending),canRemove=tx.source==='manual'&&!tx.accountId.startsWith('eb:')&&!tx.forecastOccurrenceId&&!tx.payConfirmed;
 const finishAction=async(act:()=>Promise<boolean>)=>{const ok=await act();if(ok)done();return ok;};
 const chooseRemove=canIgnore?()=>confirmAction(ignored?'Réintégrer cette opération ?':'Ignorer cette opération ?',ignored?'Le solde bancaire ne change pas.':'Confirme un mouvement entre tes propres comptes ou pochettes, pas une dépense ou un virement externe. Il sera retiré du budget, pas du solde bancaire.',()=>finishAction(()=>save(r=>pending?r.editPendingOperation(pending,{decision:ignored?'include':'exclude'}):r.markCustomMovement(tx.id,!ignored),ignored?'Opération réintégrée.':'Déplacement ignoré. Solde bancaire inchangé.')),false):canRemove?()=>confirmAction('Supprimer la saisie manuelle ?','Seule l’écriture locale sera retirée ; aucun mouvement bancaire.',()=>finishAction(()=>save(r=>tx.amountCents>0?eraseManualCredit(r,tx.id):r.removeCreated('expense',row.account.id,tx.id),'Saisie supprimée.'))):undefined;
 return <FormPanel title={tx.label||'Sans libellé'} close={done} saving={saving}><Text style={[s.muted,{textAlign:'center'}]}>{pending?(pending.date?frenchDate(pending.date):'—'):frenchDate(tx.date)} · {row.account.name}</Text><Text style={[s.amount,{textAlign:'center',fontSize:24}]}>{formatEUR(tx.amountCents)}</Text>
 {pending&&(pending.stale||pending.uncertain)&&<Text style={s.muted}>À vérifier</Text>}
 {canEdit&&<>{mayAssign&&<><Text style={s.label}>Pochette</Text><PocketSelect row={row} saving={saving} choice={which} set={v=>{setWhich(v);setConfirmGoal(false)}}/>{(retroEligible||retroAttached)&&<Text style={s.muted}>{retroAttached?'Rapprochée rétroactivement de la première échéance du ':'Applique le classement pour rapprocher rétroactivement de la première échéance du '}{frenchDate((retroAttached??retroEligible)!)}.</Text>}{!retroAttached&&!retroEligible&&selectedPocket?.commitment&&tx.date<(selectedPocket.commitment.since??selectedPocket.commitment.rates[0]!.from)&&<Text style={s.muted}>Opération antérieure à la pochette : aucun rapprochement rétroactif disponible dans ce cycle.</Text>}</>}
 {goalSelected? <>{tx.source==='bank'&&(!assignment?.goalTransfer||which!==assignment.pocketId)&&<Toggle label="Confirmer comme transfert d’épargne" selected={confirmGoal} disabled={saving} run={()=>setConfirmGoal(x=>!x)}/>}</>:<><Text style={s.label}>Règle budgétaire</Text>{!rule&&linkedPlanRule(data,tx)&&<Text style={s.muted}>Automatique : {linkedPlanRule(data,tx)} (prévision)</Text>}<View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Automatique'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View></>}
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 {boundary&&<><Text style={s.label}>{(boundary.event.until??'')>day?'Compter dans la période en cours ?':'Compter dans la période ouverte le '+frenchDate(boundary.day)+' ?'}</Text><Text style={s.muted}>Même jour que la paie, heure inconnue.</Text><View style={s.chips}><Radio label="Oui" selected={inCurrent===true} disabled={saving} run={()=>setInCurrent(true)}/><Radio label="Non · période précédente" selected={inCurrent===false} disabled={saving} run={()=>setInCurrent(false)}/></View></>}
 <Button label="Appliquer le classement" disabled={saving||goalSelected&&which!==assignment?.pocketId&&(tx.source!=='bank'||!confirmGoal)||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(await save(async r=>{if(pending){await r.editPendingOperation(pending,{classification:{...(mayAssign&&which!=='auto'?{pocketId:which}:{}),budgetRule:goalSelected?'Épargne':rule??null,category:category.trim()||null,goalTransfer:goalSelected&&(confirmGoal||!!assignment?.goalTransfer),...(boundary&&inCurrent!==undefined?{cycle:{day:boundary.day,month:boundary.event.month,inCurrent}}:{})}});return;}await r.saveOperationClassification(tx.id,tx.accountId,day,mayAssign&&which!=='auto'?which:undefined,goalSelected?'Épargne':rule??null,category.trim()||null,confirmGoal,boundary&&inCurrent!==undefined&&inCurrent!==boundary.inCurrent?{day:boundary.day,month:boundary.event.month,inCurrent}:undefined);},'Classement corrigé, aucun nouveau débit.'))done()}}/>
 {!pending&&tx.source==='manual'&&<ManualEdit key={tx.id} tx={tx} row={row} data={data} day={day} save={save} saving={saving} initialOpen done={done}/>}</>}
 {salaryEligible&&<SalaryCredit tx={tx} row={row} data={data} day={day} save={save} saving={saving} prefs={prefs} done={done}/>}
 {chooseRemove&&<Button label={canIgnore?(ignored?'Réintégrer':'Ignorer'):'Supprimer'} disabled={saving} destructive={!ignored} onPress={chooseRemove}/>}
 </FormPanel>;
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
function LegacyPlanSheet({data,account,id,save,saving,close}:{data:AlfredData;account:string;id:string;save:Save;saving:boolean;close:()=>void}){
 const selected=charges(data,account).find(x=>x.f.id===id),[editing,setEditing]=useState(false),[label,setLabel]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState('');
 if(!selected)return null;
 const {f,paid,choices}=selected;
 return <BottomSheet title={f.label} close={close} dismissible={!saving}>{!paid&&<><Button label="Modifier" disabled={saving} onPress={()=>{setEditing(true);setLabel(f.label);setAmount(euroInput(-f.amountCents));setDate(f.startDate)}}/><Button label="Supprimer" destructive disabled={saving} onPress={()=>confirmAction('Supprimer la prévision ?','Aucun paiement ne sera effacé.',async()=>{const ok=await save(r=>r.removeCreated('plan',account,id),'Prévision supprimée.');if(ok)close();return ok;})}/></>}{editing&&!paid?<BottomSheet title="Modifier la prévision" dismissible={!saving} close={()=>setEditing(false)}><Field label="Libellé" value={label} set={setLabel}/><Field label="Montant (€)" monetary value={amount} numeric set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/><Button label="Enregistrer" disabled={saving||!label.trim()||!readCents(amount)||!isCivilDate(date)} onPress={async()=>{const v=readCents(amount);if(v&&await save(async r=>{const fresh=await r.loadAll(),current=charges(fresh,account).find(x=>x.f.id===id),a=fresh.accounts.find(x=>x.id===account);if(!current||current.paid||!a||date<a.openingDate)throw Error('Échéance déjà rapprochée ou date invalide.');await r.updateRecurring({...current.f,label:label.trim(),amountCents:-v,startDate:date,endDate:date})},'Prévision modifiée.'))setEditing(false)}}/></BottomSheet>:paid?<Link label="Dissocier sans supprimer le paiement" disabled={saving} run={()=>confirmAction('Dissocier cette prévision ?','Le paiement réel est conservé.',()=>save(r=>matchCharge(r,account,id,paid.id,true),'Lien retiré, paiement conservé.'),false)}/>:choices.map(t=><Link key={t.id} disabled={saving} label={'Associer : '+t.label+' · '+t.date} run={()=>confirmAction('Associer cette opération ?',t.label,()=>save(r=>matchCharge(r,account,id,t.id),'Associé, aucun nouveau débit.'),false)}/>)}</BottomSheet>;
}
function LegacyPlans({data,rows,save,saving}:{data:AlfredData;rows:Row[];save:Save;saving:boolean}){
 const old=rows.flatMap(x=>charges(data,x.account.id));const [open,setOpen]=useState(false),[expanded,setExpanded]=useState<{account:string;id:string}|null>(null);
 if(!old.length)return null;
 return <List><Link label="Anciennes prévisions" run={()=>setOpen(!open)}/>{open&&old.map(({f,paid})=><View key={f.id} style={s.entry}>
 <ListRow accessibilityRole="button" accessibilityState={{expanded:expanded?.id===f.id}} onPress={()=>setExpanded(x=>x?.id===f.id?null:{account:f.accountId!,id:f.id})}><Text style={{flex:1}}>{f.label} · {paid?'Payée':'À payer'}</Text><Text>{formatEUR(-f.amountCents)}</Text></ListRow>
 </View>)}{open&&expanded&&<LegacyPlanSheet key={expanded.id} data={data} account={expanded.account} id={expanded.id} save={save} saving={saving} close={()=>setExpanded(null)}/>}</List>;
}
function BankReviewItem({data,accountId,accountName,slot,save,saving}:{data:AlfredData;accountId:string;accountName:string;slot:ReconcileSlot;save:Save;saving:boolean}){
 const o=slot.observation,{matches,distinct}=bankReviewChoices(data,accountId,slot),[selected,setSelected]=useState<string|null>(null);
 const target=matches.length===1?matches[0]!.externalId:matches.find(t=>t.externalId===selected)?.externalId;
 // The decision button itself is the confirmation. The refreshed list advances
 // to the next unresolved item; errors still use the common save feedback.
 const act=(choice:'associate'|'distinct'|'ignore'|'restore',target?:string)=>save(r=>r.resolveBankReview(accountId,slot.id,choice,target),'');
 return <List><View style={s.row}><Text style={[s.heading,{flex:1}]}>{o.label||'Sans libellé'}</Text><Text style={s.amount}>{formatEUR(o.cents)}</Text></View>
 <Text style={s.muted}>{frenchDate(o.date)} · {accountName}</Text>
 {slot.status==='ignored'?<Button label="Réintégrer pour vérification" disabled={saving} onPress={()=>{void act('restore')}}/>:<>
 {!slot.seen&&<Text accessibilityRole="alert" style={s.warn}>Opération absente de la dernière lecture. Synchronise à nouveau ce compte.</Text>}
 {o.dateSource&&o.dateSource!=='booking'&&<Text style={s.note}>Date {o.dateSource==='transaction'?'de transaction':'de valeur'} : la banque n’a pas fourni la date comptable. Confirme seulement si la date affichée correspond à cette opération réelle.</Text>}
 {!!matches.length&&<Text style={s.label}>Déjà enregistrée ?</Text>}
 {matches.length===1?<Card><View style={s.row}><Text style={{flex:1}}>{matches[0]!.label}</Text><Text style={s.amount}>{formatEUR(matches[0]!.amountCents)}</Text></View><Text style={s.muted}>{frenchDate(matches[0]!.date)}</Text></Card>:matches.map(t=><Radio key={t.externalId} label={t.label+' · '+frenchDate(t.date)+' · '+formatEUR(t.amountCents)} selected={selected===t.externalId} disabled={saving||!slot.seen} run={()=>setSelected(t.externalId??null)}/>)}
 {slot.seen&&!matches.length&&<Text style={s.note}>Aucune opération compatible déjà enregistrée.</Text>}
 <Button label="Déjà enregistrée" secondary disabled={saving||!slot.seen||!target} onPress={()=>{if(target)void act('associate',target)}}/>
 <Button label="Nouvelle opération" disabled={saving||!slot.seen||!distinct} onPress={()=>{void act('distinct')}}/>
 {slot.seen&&!distinct&&<Text style={s.note}>Référence déjà liée : aucune nouvelle opération ne peut être créée.</Text>}
 <Link label="Ignorer cette observation" disabled={saving} run={()=>{void act('ignore')}}/>
 </>}</List>;
}
function BankReviews({data,scope,save,saving,close,openAccounts}:{data:AlfredData;scope:string;save:Save;saving:boolean;close:()=>void;openAccounts:()=>void}){
 const {accountName,pending,ignored,gap}=bankReviewPresentation(data,scope);
 const [showIgnored,setShowIgnored]=useState(!pending.length&&!!ignored.length),[picked,setPicked]=useState<string|null>(null);
 const items=showIgnored?ignored:pending,index=Math.max(0,items.findIndex(slot=>slot.id===picked)),slot=items[index];
 return <BottomSheet title={showIgnored?'Observations ignorées':slot?'Opération à vérifier':gap?'Historique bancaire incomplet':'Vérifications bancaires'} close={close} dismissible={!saving}>
 {items.length>1&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6}}><Button label="‹" accessibilityLabel="Observation précédente" secondary disabled={saving||index===0} onPress={()=>setPicked(items[index-1]!.id)}/><Text style={s.muted}>{index+1} sur {items.length}</Text><Button label="›" accessibilityLabel="Observation suivante" secondary disabled={saving||index===items.length-1} onPress={()=>setPicked(items[index+1]!.id)}/></View>}
 {slot?<BankReviewItem key={slot.id} data={data} accountId={scope} accountName={accountName} slot={slot} save={save} saving={saving}/>:<EmptyState>{showIgnored?'Aucune observation ignorée.':'Aucune opération à vérifier manuellement.'}</EmptyState>}
 {!showIgnored&&!!ignored.length&&<Link label={'Observations ignorées ('+ignored.length+')'} disabled={saving} run={()=>{setShowIgnored(true);setPicked(null)}}/>}
 {showIgnored&&<Link label={'Opérations à vérifier ('+pending.length+')'} disabled={saving} run={()=>{setShowIgnored(false);setPicked(null)}}/>}
 {(!showIgnored&&(gap||slot&&!slot.seen))&&<><Text style={s.note}>{gap?.observationGap?observationGapLabel(gap.observationGap)+'. ':''}Relance une synchronisation pour vérifier que l’historique bancaire est complet.</Text><Link label="Connexions bancaires" disabled={saving} run={openAccounts}/></>}
 </BottomSheet>;
}
function BankReviewNotice({data,scope,save,saving,openAccounts}:{data:AlfredData;scope:string;save:Save;saving:boolean;openAccounts:()=>void}){
 const {accountName,pending,ignored,gap}=bankReviewPresentation(data,scope),[open,setOpen]=useState(false);
 const label=pending.length?pending.length+(pending.length===1?' opération à vérifier':' opérations à vérifier'):'Historique bancaire incomplet';
 return <>
 {!!(pending.length||gap)&&<ListRow accessibilityRole="button" accessibilityLabel={label+' · '+accountName} disabled={saving} onPress={()=>setOpen(true)} style={{backgroundColor:'#403222',borderRadius:9,paddingHorizontal:10}}><View style={{flex:1,minWidth:0,gap:3}}><Text style={{color:'#ffe1a0',fontWeight:'700'}}>{label}</Text><Text style={{color:'#ffe1a0',fontSize:12}}>{pending.length?'Évite de compter deux fois une opération.':'Une nouvelle synchronisation est nécessaire.'}</Text></View><Text style={{color:'#ffe1a0',fontSize:20}}>›</Text></ListRow>}
 {!pending.length&&!gap&&!!ignored.length&&<Link label={'Observations ignorées ('+ignored.length+') · '+accountName} disabled={saving} run={()=>setOpen(true)}/>}
 {open&&<BankReviews data={data} scope={scope} save={save} saving={saving} close={()=>setOpen(false)} openAccounts={()=>{setOpen(false);openAccounts()}}/>}
 </>;
}
/** Classification rules are not bank identity reconciliation: they never join or
 * duplicate postings; a matched new debit retains its real bank reference. */
function MatcherEditor({example,existing,row,data,day,prefs,save,saving,close,extra}:{example?:Transaction;existing?:OperationMatcher;prefs:BudgetPrefs;close:()=>void;extra?:React.ReactNode}&Shared){
 const ruleId=useRef(existing?.id??newId('matcher')),current=operationData(data,day);
 const [pocket,setPocket]=useState<Choice>(existing?existing.pocketId:example?.pocketAssignments[0]?.pocketId??null);
 const [rule,setRule]=useState<BudgetRule|undefined>(existing?.budgetRule??(example?(pendingDisplay(data).find(p=>p.id===example.id)?.budgetRule??prefs.operationRules?.[example.id]):undefined));
 const [category,setCategory]=useState(existing?.category??example?.categoryId??''),[showMatches,setShowMatches]=useState(false),[matchLimit,setMatchLimit]=useState(15),[apply,setApply]=useState(!existing&&!!example&&isMatchable(current,example));
 const goalSelected=row.view.pockets.some(p=>p.id===pocket&&p.budgetFrequency==='goal'),effectiveRule=goalSelected?'Épargne':rule;
 let draft:OperationMatcher|undefined;
 try{if(pocket!=='auto')draft=existing?{...existing,pocketId:pocket,budgetRule:effectiveRule,category:category.trim()||undefined}:example?matcherFrom(current,example,ruleId.current,day,pocket,effectiveRule,category.trim()||undefined):undefined;}catch{}
 const criterion=existing?.criterion??(example&&mandateEvidence(current,example)?'mandate':'label');
 const matching=draft?current.transactions.filter(t=>matchingCandidates(current,t,[{...draft!,enabled:true}],true).length):[];
 return <FormPanel title={existing?'Modifier la règle automatique':'Nouvelle règle automatique'} close={close} saving={saving}><List>
 <View style={{gap:4}}><Text style={s.heading}>{existing?.label??example?.label}</Text><View style={s.row}><Text style={[s.muted,{flex:1}]}>{row.account.name}{example?' · '+frenchDate(example.date):''}</Text>{example&&<Text style={s.amount}>{formatEUR(example.amountCents)}</Text>}</View></View>
 <View style={{gap:4}}><Text style={s.label}>Reconnaître</Text><Text>{criterion==='mandate'?'Même mandat SEPA · même compte':'Même libellé · même compte'}</Text><Text style={s.muted}>Le montant peut varier. Les conflits restent à vérifier.</Text>{criterion==='mandate'&&<Text style={s.muted}>Même libellé sans mandat confirmé : à vérifier.</Text>}</View>
 <Selector<Choice> label="Pochette" value={pocket} choices={[{value:null,label:'Sans pochette'},...row.view.pockets.map(p=>({value:p.id,label:p.name}))]} set={setPocket} disabled={saving}/>
 {!goalSelected&&<><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}>{[undefined,...budgetRules].map(r=><Radio key={r??'none'} label={r??'Auto'} selected={r===rule} disabled={saving} run={()=>setRule(r)}/>)}</View></>}
 <CategoryPicker data={data} prefs={prefs} value={category} set={setCategory} saving={saving}/>
 {example&&!existing&&isMatchable(current,example)&&<Toggle label="Classer aussi cette opération" selected={apply} disabled={saving} run={()=>setApply(!apply)}/>}
 <Link label={showMatches?'Masquer les opérations correspondantes':draft?(matching.length===1?'Voir l’opération correspondante':'Voir les '+matching.length+' opérations correspondantes'):'Voir les opérations correspondantes'} disabled={saving||!draft} run={()=>{setShowMatches(!showMatches);setMatchLimit(15)}}/>
 {showMatches&&draft&&<><Text style={s.muted}>Aperçu uniquement : l’historique n’est pas reclassé.</Text>{!matching.length&&<EmptyState>Aucune opération correspondante.</EmptyState>}{matching.slice(0,matchLimit).map(t=><View key={t.id} style={s.row}><View style={{flex:1,minWidth:0,gap:2}}><Text>{t.label}</Text><Text style={s.muted}>{frenchDate(t.date)}{criterion==='mandate'&&!mandateEvidence(current,t)?' · Mandat à vérifier':''}</Text></View><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></View>)}{matching.length>matchLimit&&<Link label="Afficher plus" run={()=>setMatchLimit(n=>n+15)}/>}</>}
 {!draft&&<Text style={s.muted}>Le critère ou le classement n’est pas valide.</Text>}
 <Button label="Enregistrer la règle" disabled={saving||!draft||!!category.trim()&&!validCategory(category.trim())} onPress={async()=>{if(draft&&await save(r=>r.saveOperationMatcher(draft!,day,apply),'Règle automatique enregistrée.'))close()}}/>
 </List>{extra}</FormPanel>;
}
function MatchingPage({data,rows,day,prefs,save,saving,scope,part,presentation,projection,extra}:{data:AlfredData;rows:Row[];day:string;prefs:BudgetPrefs;save:Save;saving:boolean;scope:string|null;part:'rules'|'suggestions'|'review';presentation:MatchingPresentation;projection:BudgetPresentationProjection;extra?:React.ReactNode}){
 const rules=prefs.operationMatchers??[],[query,setQuery]=useState(''),[choose,setChoose]=useState(false),[example,setExample]=useState<Transaction|null>(null),[editing,setEditing]=useState<OperationMatcher|null>(null),[limit,setLimit]=useState(30),[suggestionLimit,setSuggestionLimit]=useState(12),[review,setReview]=useState<string|null>(null);
 const allowed=useMemo(()=>new Set(rows.filter(r=>!scope||r.account.id===scope).map(r=>r.account.id)),[rows,scope]);
 const {current,reviewIds}=presentation;
 const suggestions=useMemo(()=>part==='suggestions'?presentation.suggestions.filter(x=>allowed.has(x.example.accountId)):[],[part,presentation,allowed]);
 useEffect(()=>{setSuggestionLimit(12)},[scope]);
 const debits=useMemo(()=>choose&&!example&&!editing?operationList(current.transactions.filter(t=>allowed.has(t.accountId)&&isMatchable(current,t,true)&&!hasExactOperationRule(current,t,rules)),null,'all',query).filter(t=>t.amountCents<0):[],[choose,example,editing,current,allowed,query,rules]);
 const currentRow=rows.find(r=>r.account.id===(editing?.accountId??example?.accountId));
 const close=()=>{setExample(null);setEditing(null);setChoose(false)};
 const persist=async(next:OperationMatcher[])=>save(r=>saveBudgetPrefs(r,{operationMatchers:next}),'Règles automatiques actualisées.');
 return <>
 {part==='rules'&&<List>
 {!rules.some(r=>allowed.has(r.accountId))&&<EmptyState>Aucune règle automatique.</EmptyState>}
 {rules.filter(r=>allowed.has(r.accountId)).map(r=><ListRow key={r.id} onPress={()=>setEditing(r)} disabled={saving}><View style={{flex:1}}><Text style={s.label}>{r.label}</Text><Text style={s.muted}>{data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette'}{r.budgetRule?' · '+r.budgetRule:''}{r.category?' · '+r.category:''} · {r.enabled?'Actif':'Inactif'}</Text></View><Text>›</Text></ListRow>)}
 {extra}
 <Button label="Créer une règle automatique" disabled={saving} onPress={()=>{setChoose(true);setQuery('');setLimit(30)}}/>
 </List>}
 {part==='suggestions'&&<List><Text style={s.muted}>{suggestions.length} récurrence(s)</Text>{!suggestions.length&&<EmptyState>Aucune récurrence repérée.</EmptyState>}{suggestions.slice(0,suggestionLimit).map(({example:t,count})=><ListRow key={t.id} accessibilityRole="button" onPress={()=>setExample(t)}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{rows.find(x=>x.account.id===t.accountId)?.account.name} · {count} opérations</Text></View><Icon name="plus"/></ListRow>)}{suggestions.length>suggestionLimit&&<Link label="Afficher plus" run={()=>setSuggestionLimit(n=>n+12)}/>}</List>}
 {part==='review'&&reviewIds.some(id=>current.transactions.some(t=>t.id===id&&allowed.has(t.accountId)))&&<List>{reviewIds.map(id=>{const t=current.transactions.find(x=>x.id===id&&allowed.has(x.accountId));if(!t)return null;return <View key={id}><ListRow onPress={()=>setReview(id)} disabled={saving}><Text style={{flex:1}}>{t.label}</Text><Text>{formatEUR(t.amountCents)} ›</Text></ListRow>{review===id&&<BottomSheet title={t.label} close={()=>setReview(null)} dismissible={!saving}>{data.pockets.filter(p=>p.accountId===t.accountId&&p.budgetFrequency==='goal'&&!p.archivedAt&&isMatchable(current,t)).map(p=><Button key={'goal:'+p.id} label={'Associer le transfert à '+p.name} disabled={saving} onPress={()=>confirmAction('Confirmer le transfert d’épargne ?',t.label,()=>save(repo=>{const pending=effectivePending(data,day,projection).find(x=>x.id===id);return pending?repo.editPendingOperation(pending,{classification:pendingClassification(pending,{...t,pocketAssignments:[{pocketId:p.id,amountCents:-t.amountCents,goalTransfer:true}]},'Épargne')}):repo.saveOperationClassification(id,t.accountId,day,p.id,'Épargne',undefined);},'Transfert associé.'),false)}/>)}{matchingCandidates(current,t,rules).filter(r=>matcherApplicable(current,t,r)).map(r=><Button key={r.id} label={'Appliquer : '+(data.pockets.find(p=>p.id===r.pocketId)?.name??'Sans pochette')+(r.budgetRule?' · '+r.budgetRule:'')+(r.category?' · '+r.category:'')} disabled={saving} onPress={()=>confirmAction('Confirmer le classement ?',r.label,()=>save(repo=>repo.resolveOperationMatching(id,r.id,day),'Classement confirmé.'),false)}/>)}<Link label="Conserver le classement actuel" disabled={saving} run={()=>confirmAction('Conserver le classement actuel ?',t.label,()=>save(repo=>repo.resolveOperationMatching(id,null,day),'Vérification terminée.'),false)}/></BottomSheet>}</View>})}</List>}
 {choose&&!example&&!editing&&<FormPanel title="Choisir une opération" close={close} saving={saving}><List><SearchField label="Rechercher un débit" placeholder="Netflix, abonnement…" value={query} set={v=>{setQuery(v);setLimit(30)}}/>{debits.slice(0,limit).map(t=><ListRow key={t.id} accessibilityRole="button" onPress={()=>setExample(t)}><View style={{flex:1}}><Text style={s.label}>{t.label}</Text><Text style={s.muted}>{frenchDate(t.date)} · {rows.find(x=>x.account.id===t.accountId)?.account.name}</Text></View><Text style={s.amount}>{formatEUR(t.amountCents)}</Text></ListRow>)}{!debits.length&&<Text>Aucun débit correspondant.</Text>}{debits.length>limit&&<Link label="Afficher plus" run={()=>setLimit(limit+30)}/>}</List></FormPanel>}
 {currentRow&&(example||editing)&&<MatcherEditor key={editing?.id??example!.id} example={example??undefined} existing={editing??undefined} row={currentRow} data={data} day={day} prefs={prefs} save={save} saving={saving} close={close} extra={editing?<><Button label={editing.enabled?'Désactiver':'Activer'} secondary disabled={saving} onPress={()=>confirmAction(editing.enabled?'Désactiver cette règle automatique ?':'Activer cette règle automatique ?',editing.label,async()=>{const ok=await persist(rules.map(x=>x.id===editing.id?{...x,enabled:!x.enabled}:x));if(ok)close();return ok},false)}/><Button label="Supprimer" destructive disabled={saving} onPress={()=>confirmAction('Supprimer cette règle automatique ?','Les opérations déjà classées restent inchangées.',async()=>{const ok=await persist(rules.filter(x=>x.id!==editing.id));if(ok)close();return ok})}/></>:undefined}/>}
 </>;
}
/** One per-account section; the two existing subordinate flows open directly
 * in common sheets instead of separate Menu routes or competing carousels. */
function AutomaticMatching(props:Omit<React.ComponentProps<typeof MatchingPage>,'part'|'extra'>){
 const {scope,presentation,saving}=props,[panel,setPanel]=useState<'suggestions'|'review'|null>(null);
 const suggestions=presentation.suggestions.filter(x=>x.example.accountId===scope).length;
 const reviews=presentation.reviewIds.filter(id=>presentation.current.transactions.some(t=>t.id===id&&t.accountId===scope)).length;
 return <><MatchingPage {...props} part="rules" extra={<><Link label={'Récurrences repérées ('+suggestions+') ›'} disabled={saving} run={()=>setPanel('suggestions')}/>{reviews>0&&<Link label={'À vérifier ('+reviews+') ›'} disabled={saving} run={()=>setPanel('review')}/>}</>}/>
 {panel&&<BottomSheet title={panel==='suggestions'?'Récurrences repérées':'Classements à vérifier'} close={()=>setPanel(null)} dismissible={!saving}>
 {panel==='review'&&!reviews?<EmptyState>Aucun classement à vérifier.</EmptyState>:<MatchingPage {...props} part={panel}/>}
 </BottomSheet>}
 </>;
}
/** Identical action strip and editor for the full statement and Budget's recent rows. */
function OperationRows(props:{txs:Transaction[];rows:Row[];data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs;ignored?:boolean;pendingRows?:PendingDisplay[]}){
 const {txs,rows,saving,pendingRows=[]}=props;
 const lookup=useMemo(()=>new Map(rows.map(x=>[x.account.id,x])),[rows]);
 const pendingById=useMemo(()=>new Map(pendingRows.map(x=>[x.id,x])),[pendingRows]);
 const [editing,setEditing]=useState<string|null>(null);
 useEffect(()=>{if(editing&&!txs.some(t=>t.id===editing))setEditing(null);},[editing,txs]);
 return <List>{txs.map(t=>{const pending=pendingById.get(t.id),account=lookup.get(t.accountId);if(!account)return null;
  const pocket=account.view.pockets.find(p=>p.id===t.pocketAssignments[0]?.pocketId);
  return <View key={t.id} style={s.listItem}>
  <ListRow accessibilityRole="button" accessibilityState={{expanded:editing===t.id}} onPress={()=>setEditing(t.id)} disabled={saving}><View style={s.homeRowIcon} accessibilityLabel={pocket?'Pochette '+pocket.name:undefined}><Icon name={pocket?pocketSymbol(pocket):'wallet'} color={pocket?pocketColor(pocket):undefined}/></View><View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={1} style={s.label}>{t.label||'Sans libellé'}</Text><Text style={s.muted}>{(pending?pending.date:t.date)?(pending?.date??t.date).slice(8)+'/'+(pending?.date??t.date).slice(5,7):'—'}{pending&&(pending.stale||pending.uncertain)?' · À vérifier':''} · {account.account.name}</Text></View><Text style={[s.amount,t.amountCents>0&&{color:'#34d399'}]}>{formatEUR(t.amountCents)}</Text></ListRow>
  {editing===t.id&&<HistoryRow key={t.id} {...props} row={account} tx={t} pending={pending} done={()=>setEditing(null)}/>}</View>})}</List>;
}
function History(props:Shared&{rows:Row[];prefs:BudgetPrefs;scope:string|null;projection:BudgetPresentationProjection}){
 const {data,save,saving,rows}=props;
 const [mode,setMode]=useState<OperationMode>('all'),[classification,setClassification]=useState<OperationClassification>('all'),[query,setQuery]=useState(''),[actionsEpoch,setActionsEpoch]=useState(0),[limit,setLimit]=useState(25);
 const scope=props.scope;const [period,setPeriod]=useState<'all'|30|60|90|'month'>('all'),[explicitMonth,setMonth]=useState<string|null>(null),[group,setGroup]=useState(''),[filters,setFilters]=useState(false),[search,setSearch]=useState(false);
 const month=displayedMonth(props.day,explicitMonth),included=useMemo(()=>rows.filter(x=>!scope||x.account.id===scope),[rows,scope]),allowed=useMemo(()=>new Set(included.map(x=>x.account.id)),[included]);
 const owned=useMemo(()=>(mode==='ignored'?data.bankInternalMovements??[]:props.projection.booked).filter(t=>allowed.has(t.accountId)),[mode,data,props.projection,allowed]);
 const names=useMemo(()=>Object.fromEntries(included.flatMap(x=>x.view.pockets.map(p=>[p.id,p.name]))),[included]);
 const provisional=props.projection.pending;
 const pendingInScope=useMemo(()=>provisional.filter(t=>allowed.has(t.accountId)&&(mode==='ignored'?t.ignored:!t.ignored)),[provisional,allowed,mode]),groupTransactions=useMemo(()=>[...owned,...pendingInScope.map(pendingTransaction)],[owned,pendingInScope]);
 const validGroup=!group||(group.startsWith('p:')?Object.hasOwn(names,group.slice(2)):groupTransactions.some(t=>t.categoryId===group.slice(2)));
 useEffect(()=>{if(!validGroup)setGroup('')},[validGroup]);
 const unclassifiedIds=useMemo(()=>classification==='unclassified'?unclassifiedDebitIds(data,props.projection,props.prefs):new Set<string>(),[classification,data,props.projection,props.prefs]);
 const txs=useMemo(()=>operationList(groupTransactions,scope,mode,query,names,typeof period==='number'?historyStart(props.day,period):undefined).filter(t=>(mode==='ignored'||matchesOperationClassification(t,classification,unclassifiedIds))&&(period!=='month'||t.date.startsWith(month+'-'))&&(!group||!validGroup||(group.startsWith('p:')?t.pocketAssignments.some(x=>x.pocketId===group.slice(2)):t.categoryId===group.slice(2)))),[groupTransactions,scope,mode,query,names,period,props.day,month,group,validGroup,classification,unclassifiedIds]);
 const pendingUnavailable=included.filter(x=>data.bankPending?.[x.account.id]?.status==='unavailable');
 const reset=()=>{setActionsEpoch(n=>n+1);setLimit(25);};
 const modes:[OperationMode,string][]=[['all','Tout'],['debits','Débits'],['credits','Crédits'],['ignored','Ignorés']];
 return <List><SearchFilterBar label={mode==='ignored'?'Opérations ignorées':''} searchActive={search||!!query} filterActive={filters||mode!=='all'||classification!=='all'||period!=='all'||!!group} onSearch={()=>{setSearch(!search);if(search){setQuery('');reset();}}} onFilter={()=>setFilters(!filters)}/>
 {search&&<SearchField label="Rechercher une opération" value={query} set={v=>{setQuery(v);reset()}}/>}
 {filters&&<BottomSheet title="Filtres du relevé" close={()=>setFilters(false)} dismissible={!saving}>
 <Text style={s.muted}>Type</Text><View style={s.chips}>{modes.map(([id,label])=><Radio key={id} label={label} selected={mode===id} disabled={saving} run={()=>{setMode(id);if(id==='ignored')setClassification('all');setGroup('');reset()}}/>)}</View>
 {mode!=='ignored'&&<><Text style={s.muted}>Classement</Text><View style={s.chips}>{([['all','Tout'],['unclassified','À classer'],['no-category','Sans catégorie']] as [OperationClassification,string][]).map(([id,label])=><Radio key={id} label={label} selected={classification===id} disabled={saving} run={()=>{setClassification(id);reset()}}/>)}</View>{classification==='unclassified'&&<Text style={s.muted}>Dépenses auxquelles il manque une règle budgétaire.</Text>}{classification==='no-category'&&<Text style={s.muted}>Opérations sans catégorie.</Text>}</>}
 <Text style={s.muted}>Période</Text><View style={s.chips}>{(['all',30,60,90,'month'] as const).map(p=><Radio key={p} label={p==='all'?'Tout':p==='month'?'Mois':p+' j'} selected={period===p} disabled={saving} run={()=>{setPeriod(p);reset()}}/>)}</View>
 {period==='month'&&<DateSelector label="Mois des opérations" mode="month" value={month} max={props.day} set={m=>{setMonth(m===monthKeyOf(props.day)?null:m);reset()}} disabled={saving}/>}
 {mode!=='ignored'&&<><Text style={s.muted}>Pochette / catégorie</Text><View style={s.chips}><PocketGrid pockets={included.flatMap(r=>r.view.pockets)} choice={group.startsWith('p:')?group.slice(2):null} set={v=>{setGroup(v?'p:'+v:'');reset()}} saving={saving} emptyLabel="Toutes les pochettes"/>{groupedCategories({...data,transactions:groupTransactions}).map(g=>({name:g.name,values:g.values.filter(c=>groupTransactions.some(t=>t.categoryId===c))})).filter(g=>g.values.length>0).map(g=><View key={g.name} style={{width:'100%',gap:4}}><Text style={s.muted}>{g.name}</Text><View style={s.chips}>{g.values.map(c=><Radio key={c} label={c} selected={group==='c:'+c} disabled={saving} run={()=>{setGroup('c:'+c);reset()}}/>)}</View></View>)}</View></>}
 <Link label="Réinitialiser" run={()=>{setMode('all');setClassification('all');setPeriod('all');setMonth(null);setGroup('');setQuery('');reset()}}/><Link label="Fermer" run={()=>setFilters(false)}/></BottomSheet>}
 {pendingUnavailable.length>0&&<Text style={s.muted}>En attente non vérifiées : {pendingUnavailable.map(x=>x.account.name).join(', ')}.</Text>}
 {!txs.length&&<Text style={s.muted}>Aucune opération.</Text>}
 <OperationRows key={actionsEpoch} {...props} txs={txs.slice(0,limit)} pendingRows={pendingInScope} ignored={mode==='ignored'}/>
 {(txs.length>limit)&&<Link label="Afficher plus" run={()=>setLimit(limit+25)}/>}</List>;
}
function PayPeriod({row,data,day,save,saving,prefs,projection}:Shared&{prefs:BudgetPrefs}) {
  const accountId=row.account.id, current=monthKeyOf(day), next=addMonths(current,1);
  const monthly=row.view.pockets.filter(p=>!p.commitment&&p.budgetFrequency==='monthly'),commitments=row.view.pockets.filter(p=>!!p.commitment);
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
  if(!monthly.length&&!dated.length&&!goals.length&&!commitments.length&&!latest)return null;
  const lines=monthly.map(p=>({p,...envelopeFigures(data,p,day,projection)}));
  const upgrade=latest&&!latest.until&&latest.month===month;
  const blocked=!upgrade&&!!latest&&(latest.month>=month||latest.day>=day);
  let linkedPreview:ReturnType<typeof previewSalaryAssociation>|undefined,linkedError='';
  const linkedId=prefs.paydaySchedule?.accountId===accountId?prefs.paydaySchedule.linkedCreditId:undefined;
  const linkedCredit=linkedId?eligibleSalaryCredit(data,accountId,linkedId,day):undefined;
  if(linkedCredit&&configured){try{linkedPreview=previewSalaryAssociation(data,linkedCredit.id,accountId,day,configured);}catch(e){linkedError=(e as Error).message;}}
  let after=data,err='';
  if(mode==='preview'&&!blocked&&!linkedPreview)try{const e=planMonthly(data,accountId,day,month,until);if(e)after={...data,renewals:[...(data.renewals??[]).filter(x=>x.month!==e.month||x.accountId!==accountId),e]};}catch(e){err=(e as Error).message;}
  const afterProjection=after===data?projection:createBudgetProjection(after,day,{schedule:prefs.paydaySchedule,excludeUnavailable:true});
  const newAvailable=reservationView(after,accountId,day,prefs.paydaySchedule,afterProjection).unallocatedCents;
  return <List><CardTitle>De paie à paie · {row.account.name}</CardTitle>
    {latest&&<Text>Période confirmée : {monthLabel(latest.month)}.</Text>}
    {mode==='closed'?<>
      {!!(monthly.length+dated.length+goals.length+commitments.length)&&<Button label={linkedPreview?.kind==='repair'?'Corriger la date de paie':'Ma paie est arrivée'} disabled={saving||linkedPreview?.kind==='already'||(!linkedPreview&&!!latest?.until&&latest.day===day)} onPress={()=>{choose(inferFundsMonth(day));changeUntil(defaultUntil);setMode('preview')}}/>}
      {latest&&!latest.until&&!!(dated.length+commitments.length)&&<Link label="Provisionner la paie déjà confirmée" run={()=>{choose(latest.month);changeUntil(defaultUntil);setMode('preview')}}/>}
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
      {!err&&!blocked&&dated.map(p=>{const dates=weeklyDates(after,p,day,afterProjection),f=envelopeFigures(after,p,day,afterProjection),n=protectedFuture(after,p,day,afterProjection);
        return <Text key={p.id}>{p.name} : {p.budgetFrequency==='weekly'?formatEUR(Math.max(0,f.left))+' utilisables cette semaine + '+dates.length+' semaines à venir ('+formatEUR(n)+') = '+formatEUR(Math.max(0,f.left)+n)+' réservés. '+dates.map(frenchDate).join(', '):formatEUR(n-protectedFuture(data,p,day,projection))+' mis de côté à cette paie ; '+formatEUR(n)+' prévus pour le '+frenchDate(nextBoundary(p.schedule!,day))+'.'}</Text>})}
      {!err&&!blocked&&commitments.map(p=>{const f=envelopeFigures(after,p,day,afterProjection),due=nextCommitmentDue(p.commitment!,day),reserved=Math.max(0,f.left)+protectedFuture(after,p,day,afterProjection);return <Text key={p.id}>{p.name} : {formatEUR(reserved)} réservés{due?' · prochaine échéance '+frenchDate(due.date):' · aucune échéance à venir'}</Text>})}
      {!upgrade&&!err&&!blocked&&goals.map(p=>{const before=goalProgress(data,p,day),end=goalProgress(after,p,day);return <Text key={p.id}>{p.name} : {formatEUR(end.saved-before.saved)} ajoutés, total {formatEUR(end.saved)} / {formatEUR(end.target)}.</Text>})}
      {upgrade&&<Text>La paie est déjà confirmée : tes pochettes mensuelles restent intactes.</Text>}
      {!upgrade&&lines.map(x=><Text key={x.p.id}>{x.p.name} : {formatEUR(x.left)} → {formatEUR(x.funded)}</Text>)}
      <Text style={s.label}>Budget disponible après confirmation : {formatEUR(newAvailable)}</Text>
      {newAvailable<0&&<Text accessibilityRole="alert" style={s.warn}>Le disponible sera négatif. Tu peux confirmer quand même.</Text>}
      {blocked&&<Text>Cette période ou une plus récente a déjà été confirmée.</Text>}
      <Button label="Confirmer le renouvellement" disabled={saving||blocked||!!err||!(lines.length+dated.length+goals.length+commitments.length)} onPress={async()=>{
        if(await save(r=>r.confirmSalaryPeriod(accountId,day,month,until),'Paie confirmée, provisions mises à jour. Solde bancaire inchangé.'))setMode('closed');
      }}/>
    </>:latest?<>
      <Text>Annuler le renouvellement de {monthLabel(latest.month)} ? Les dépenses restent dans ton historique.</Text>
      <Button label="Oui, annuler le renouvellement" disabled={saving} onPress={async()=>{
        if(await save(r=>r.cancelMonthly(accountId,latest.month),'Renouvellement annulé, dépenses conservées.'))setMode('closed');
      }}/><Link label="Conserver la période" disabled={saving} run={()=>setMode('closed')}/>
    </>:null}</BottomSheet>}</List>;
}

function ExpenseEstimator({data,rows,day,accountId,saving,goal,schedule,unit,thresholds,operationRules,projection}:{data:AlfredData;rows:Row[];day:string;accountId:string|null;saving:boolean;goal:number;schedule?:PaydaySchedule;unit?:BudgetRhythm;thresholds?:WeatherThresholds;operationRules?:Record<string,BudgetRule>;projection?:BudgetPresentationProjection}){
  const [pocketId,choosePocket]=useState<string|null>(null),[amount,setAmount]=useState('');
  useEffect(()=>choosePocket(null),[accountId]);
  const target=rows.find(x=>x.account.id===accountId);
  const selected=target?.view.pockets.find(p=>p.id===pocketId);
  const value=readCents(amount);
  let result:ReturnType<typeof estimatePurchase>|null=null,error='';
  if(target&&value!==null&&value>0)try{result=estimatePurchase(data,target.account.id,selected?.id??null,value,day,schedule,thresholds,operationRules,projection)}catch(e){error=e instanceof Error?e.message:'Estimation indisponible.'}
  if(!target)return <List><Text>Choisis le compte utilisé pour cette estimation.</Text></List>;
  return <List>

    <Field label="Montant envisagé (€)" monetary numeric value={amount} set={setAmount}/>
    <Text style={s.label}>Financement</Text>
    <PocketGrid pockets={target.view.pockets} choice={selected?.id??null} set={choosePocket} saving={saving} emptyLabel="Hors pochettes"/>
    {!!amount&&value===null&&<Text style={s.warn}>Indique un montant en euros valide.</Text>}
    {!!error&&<Text style={s.warn}>{error}</Text>}
    {result&&<View style={s.entry}><Text style={s.muted}>Reste à vivre après la dépense</Text><Text style={[s.heroAmount,result.after.available<0&&{color:'#f87171'}]}>{formatEUR(result.after.available)}</Text><Text style={s.muted}>Avant : {formatEUR(result.before.available)} · Variation : {formatEUR(result.after.available-result.before.available)}</Text>
      {result.pocket&&<><Text style={s.label}>{result.pocket.name} : {formatEUR(result.pocket.after)} restants</Text>{result.pocket.overflow>0&&<Text style={s.warn}>Dépassement : {formatEUR(result.pocket.overflow)}.</Text>}</>}
      {result.after.real<0&&<Text style={s.warn}>Le solde simulé devient négatif.</Text>}
      {result.after.available<0&&<Text style={s.warn}>Le disponible devient négatif.</Text>}
      {result.daily&&<View style={s.row}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><RhythmGauge level={rhythmLevel(result.afterWeather?.ratio??null,result.daily.after,thresholds)}/><Text>{rhythmLevel(result.afterWeather?.ratio??null,result.daily.after,thresholds)?.label??'Sans référence'}</Text></View><Text style={s.amount}>{formatEUR(rhythmRate(unit==='week'?result.after.available/result.daily.days:result.daily.after,unit))} / {unit==='week'?'sem.':'j'}</Text></View>}
      <Text style={s.muted}>Simulation uniquement</Text><Link label="Effacer" run={()=>setAmount('')}/>
    </View>}
  </List>;
}
type DrillNode={id:string;label:string;amount:number;color:string;caption:string;cyclePercent?:number;children:DrillNode[]};
function BudgetDonutPage({prefs,weather,v,row,balanceType}:{prefs:BudgetPrefs;weather?:React.ReactNode;v:ReturnType<typeof budgetDistribution>;row:Row;balanceType?:string}){
 const [rule,setRule]=useState<string|null>(null),[detail,setDetail]=useState<string|null>(null);
 const colors=donutColors(!!prefs.lightTheme),track=prefs.lightTheme?'#cbd5e1':'#343447';
 const children:DrillNode[]=v.slices.map(x=>{
  const used=new Set<string>();
  return {id:x.label,label:x.label,amount:x.amount,color:colors[x.label],cyclePercent:v.total>0&&x.percent!==null&&budgetRules.some(r=>r===x.label)?x.percent:undefined,caption:x.label==='Reste'?'Reste de ce compte':'Réserve '+formatEUR(x.reserved)+' · Dépensé '+formatEUR(x.spent),children:(v.ruleDetails[x.label]??[]).map((d,i)=>{
   const color=validColor(d.color)&&!used.has(d.color)?d.color:pocketPalette.find(c=>!used.has(c))??pocketPalette[i%pocketPalette.length]!;used.add(color);
   return {id:d.id,label:d.label,amount:d.amount,color,caption:d.kind==='pocket'?'Pochette':d.kind==='plan'?'Dépense prévue':'Catégorie · hors pochettes',children:d.parts.map((part,j)=>({id:part.id,label:part.label,amount:part.amount,color:part.kind==='reserve'?colors.Reste:pocketPalette[j%pocketPalette.length]!,caption:part.kind==='reserve'?'Provision restante':'Dépense comptabilisée',children:[]}))};
  })};
 });
 const level=children.find(x=>x.id===rule),visible=level?.children??children,selectedDetail=(level?visible:children).find(x=>x.id===detail&&x.id!=='Reste');
 const pick=(id:string)=>{const entry=visible.find(x=>x.id===id);if(!entry)return;if(!level&&entry.children.length){setDetail(null);setRule(id);}else setDetail(id);};
 const back=level?()=>{setDetail(null);setRule(null);}:undefined;
 const segments=visible.filter(x=>x.amount>0);
 const total=level?Math.max(0,level.amount):v.total,transitionKey=level?'rule:'+level.id:'root',reduceMotion=stableUi(prefs).reduceMotion;
 return <View style={{gap:8}}>
 {weather}
 <ChartRing slices={segments} transitionKey={transitionKey} reduceMotion={reduceMotion} total={total} amount={level?.amount??v.remaining} label={level?.label??"Reste disponible"} caption={level?.cyclePercent!==undefined?level.cyclePercent+' % du cycle':level?.caption??(v.remaining<0?'Sur ce compte · déficit':v.total>0?'Sur ce compte · '+(v.slices.find(x=>x.label==='Reste')?.percent??0)+' %':'Données indisponibles')} background={track} onSlice={pick} onBack={back} onCenter={level?undefined:()=>setDetail('Reste')}/>
 {level?.cyclePercent!==undefined&&<Text style={[s.muted,{textAlign:'center'}]}>{level.caption}</Text>}
 {!!level&&<View style={s.row}><Text style={s.muted}>Reste de ce compte</Text><Text style={s.amount}>{formatEUR(v.remaining)}</Text></View>}
 <RingLegendTransition transitionKey={transitionKey} reduceMotion={reduceMotion}><View style={s.ruleLegend}>{visible.map(x=><ListRow key={x.id} accessibilityRole="button" accessibilityLabel={x.label+' · '+formatEUR(x.amount)} accessibilityHint={!level&&x.cyclePercent!==undefined?x.cyclePercent+' % du cycle':undefined} onPress={()=>pick(x.id)}><View style={{width:12,height:12,borderRadius:6,backgroundColor:x.color}}/><View style={{flex:1,minWidth:0}}><Text style={{fontWeight:x.label==='Reste'?'700':'400'}}>{x.label}{!level&&x.cyclePercent!==undefined?' · '+x.cyclePercent+' %':''}</Text>{!!level&&<Text style={s.muted}>{x.caption}</Text>}</View><Text style={[s.amount,x.amount<0&&{color:'#f87171'}]}>{formatEUR(x.amount)}</Text><Text style={s.legendChevron}>›</Text></ListRow>)}</View></RingLegendTransition>
 {!level&&detail==='Reste'&&<BottomSheet title="Reste disponible" close={()=>setDetail(null)}><Text style={[s.label,{textAlign:'center'}]}>{row.account.name}</Text><Figures {...reservationFigures(row.view,balanceType)} calculation/></BottomSheet>}
 {selectedDetail&&<BottomSheet title={selectedDetail.label} close={()=>setDetail(null)}><Text style={s.note}>{selectedDetail.caption}</Text><Text style={[s.heroAmount,{textAlign:'center'}]}>{formatEUR(selectedDetail.amount)}</Text>{selectedDetail.children.map(p=><ListRow key={p.id}><View style={{flex:1}}><Text>{p.label}</Text><Text style={s.muted}>{p.caption}</Text></View><Text style={s.amount}>{formatEUR(p.amount)}</Text></ListRow>)}{!selectedDetail.children.length&&<Text style={s.note}>Aucune opération ou réserve sur cette période.</Text>}</BottomSheet>}
 {v.remaining<0&&<Text style={s.warn}>Réserves supérieures au solde. Le déficit est exclu du cercle.</Text>}
 {!!v.uncategorized&&<Text style={s.muted}>Des montants restent à classer.</Text>}
 <Text style={s.muted}>Depuis le {frenchDate(v.from)} : dépenses réalisées + réserves restantes + reste.</Text>
 </View>;
}
function BudgetDonut(props:{data:AlfredData;day:string;prefs:BudgetPrefs;save:Save;saving:boolean;portfolio:ReturnType<typeof monthlyBudgetPortfolio>;visibleRows:Row[];projection:BudgetPresentationProjection;metrics:Map<string,ReturnType<typeof accountDailyBudget>>;distribution:(id:string)=>ReturnType<typeof budgetDistribution>;complete:boolean;selected?:string|null;sync?:CarouselSync;onPick?:(id:string)=>void}){
 const {data,day,prefs,portfolio}=props,budgetRows=portfolio.rows;
 const scopes=props.visibleRows.map(r=>({id:r.account.id,name:r.account.name})),ids=scopes.map(s=>s.id);
 const offset=useRef(new Animated.Value(0)).current,[pageWidth,setPageWidth]=useState(0),[cardWidth,setCardWidth]=useState(0),[active,setActive]=useState<string|undefined>(undefined);
 const activeIndex=carouselIndex(ids,active??props.selected??prefs.mainAccountId);
 const levels=ids.map(id=>comfortLevel(props.metrics.get(id)?.margin??null,accountComfortThresholds(prefs,id)));
 return <Card onLayout={e=>setCardWidth(e.nativeEvent.layout.width)}>
  <BudgetAtmosphere levels={levels} offset={offset} pageWidth={pageWidth} cardWidth={cardWidth} activeIndex={activeIndex}/>
  {scopes.length?<AccountCarousel scopes={scopes} initialId={props.selected??props.prefs.mainAccountId} sync={props.sync} onPick={props.onPick} motionOffset={offset} onViewport={setPageWidth} onActive={setActive} renderPage={id=>{const row=budgetRows.find(r=>r.account.id===id),v=props.metrics.get(id);return row&&v?<BudgetDonutPage prefs={prefs} v={props.distribution(id)} row={row} balanceType={data.bankBalanceReferences?.[id]?.balanceType} weather={<DailyBudgetCard row={row} {...props} v={v}/>}/>:null;}}/>:<EmptyState>Aucun compte affiché sur Budget.</EmptyState>}
         {props.complete&&(budgetRows.length!==1)&&<View style={[s.row,s.budgetTotals]}><Text style={s.label}>Budget disponible · Tous les comptes</Text><Text style={[s.amount,portfolio.available<0&&{color:'#f87171'}]}>{formatEUR(portfolio.available)}</Text></View>}
         {props.complete&&<View style={s.row}><Text style={s.heroSub}>{portfolio.effectiveReal!==portfolio.real?'Solde après opérations':'Solde'+(budgetRows.length>1?' total':'')} · {formatEUR(portfolio.effectiveReal)}</Text><Text style={s.heroSub}>Réservé{budgetRows.length>1?' total':''} · {formatEUR(portfolio.reserved)}</Text></View>}
  </Card>;
}
function DailyBudgetCard({row,data,day,prefs,save,saving,v,projection}:Shared&{prefs:BudgetPrefs;v:ReturnType<typeof accountDailyBudget>}){
 const id=row.account.id,isPay=data.salary?.accountId===id;
 const {scope,unit}=displayedRhythmScope(data,id,row.view,day,v,prefs,projection);
 const [open,setOpen]=useState(false),pace=rhythmLevel(scope.ratio,scope.margin,prefs.weatherThresholds),comfort=comfortLevel(v.margin,accountComfortThresholds(prefs,id));
 const weatherName=pace?.label??(scope.margin===null?'Indisponible':'Sans référence'),rate=scopeRhythmRate(scope,unit);
 return <><View style={s.budgetMetrics}><Pressable accessibilityRole="button" accessibilityLabel={'Choisir le rythme de '+row.account.name+(scope.name?' · Pochette : '+scope.name:'')+(scope.initialPace===null?' · référence absente':'')+(comfort?' · Confort : '+comfort:'')} disabled={saving} onPress={()=>setOpen(true)} style={s.budgetWeatherMetric}>
 <RhythmGauge level={pace}/><View style={{flex:1,minWidth:0,gap:3}}><Text style={s.label}>{weatherName}</Text><Text style={[s.muted,scope.margin!==null&&scope.margin<0&&{color:'#f87171'}]}>{rate===null?'—':formatEUR(rate)+' / '+(unit==='week'?'sem.':'j')}</Text>{scope.name&&<Text numberOfLines={1} style={s.muted}>Pochette · {scope.name}</Text>}</View></Pressable>
 {isPay&&<><View style={s.metricDivider}/><View style={s.budgetPayMetric}><Text accessibilityLabel={v.estimated?'Paie estimée':'Prochaine paie'} style={s.label}>{v.payday?frenchDate(v.payday):'Paie à définir'}</Text>{v.days!==null&&<Text style={s.muted}>{v.days} j restant{v.days>1?'s':''}{v.estimated&&v.payday?' · estimé':''}</Text>}</View></>}
 </View>{open&&<RhythmSourcePanel accountName={row.account.name} initialPocketId={scope.pocketId} initialUnit={unit} pockets={row.view.pockets.map(p=>({id:p.id,name:p.name,remaining:row.view.balances.find(b=>b.pocketId===p.id)!.balanceCents}))} scopeFor={pocket=>rhythmScope(data,row.view,day,v,pocket,projection)} comfort={comfort} saving={saving} close={()=>setOpen(false)} persist={(pocket,unit)=>save(r=>saveAccountRhythmSource(r,id,pocket,unit),'')}/>}</>;
}
type WeatherEditor={kind:'rhythm';index:number}|{kind:'comfort';accountId:string;index:number}|{kind:'rhythmReset'}|{kind:'comfortReset';accountId:string};
function WeatherSettings({prefs,save,saving,rows,selected,onPick,sync}:{prefs:BudgetPrefs;save:Save;saving:boolean;rows:Row[];selected?:string|null;onPick?:(id:string|null)=>void;sync?:CarouselSync}){
 const [edit,setEdit]=useState<WeatherEditor|null>(null),[value,setValue]=useState(''),[applying,setApplying]=useState(false),inFlight=useRef(false);
 const locked=saving||applying;
 const thresholds=prefs.weatherThresholds??DEFAULT_WEATHER_THRESHOLDS;
 const comfortRow=edit&&'accountId' in edit?rows.find(r=>r.account.id===edit.accountId):undefined,comfortUnit=comfortRow?accountRhythm(prefs,comfortRow.account.id):'day';
 const currentComfort=comfortRow?accountComfortThresholds(prefs,comfortRow.account.id):DEFAULT_COMFORT_THRESHOLDS;
 const parsed=edit?.kind==='rhythm'?(value.trim()?Number(value.replace(',','.')):NaN):readCents(value);
 const rhythmNext=edit?.kind==='rhythm'?rhythmThresholdEdit(thresholds,edit.index,parsed):null;
 const comfortNext=edit?.kind==='comfort'&&comfortRow?comfortThresholdEdit(currentComfort,edit.index,parsed):null;
 const reset=edit?.kind==='rhythmReset'||edit?.kind==='comfortReset';
 const valid=edit?.kind==='rhythmReset'||edit?.kind==='comfortReset'&&!!comfortRow||!!rhythmNext||!!comfortNext;
 const title=edit?.kind==='rhythm'?RHYTHM_LEVELS[edit.index+2]!.label:edit?.kind==='comfort'?COMFORT_LEVELS[edit.index+2]:edit?.kind==='rhythmReset'?'Rétablir les paliers de rythme':'Rétablir les paliers de confort';
 const comfortRange=(values:readonly number[],unit:BudgetRhythm,i:number)=>i===0?'Moins de 0 €':i===1?'À partir de 0 €':'À partir de '+formatEUR(rhythmRate(values[i-2]!,unit))+' / '+(unit==='week'?'sem.':'j');
 const open=(target:WeatherEditor,draft='')=>{if(locked||inFlight.current)return;setValue(draft);setEdit(target);};
 const close=()=>{if(!locked&&!inFlight.current)setEdit(null);};
 const apply=async()=>{
  if(!edit||!valid||locked||inFlight.current)return;
  const target=edit,v=parsed;inFlight.current=true;setApplying(true);
  try{
   const ok=await save(async r=>{
    const fresh=budgetPrefs(await r.getPreferencesJson());
    if(target.kind==='rhythmReset')await saveBudgetPrefs(r,{weatherThresholds:DEFAULT_WEATHER_THRESHOLDS});
    else if(target.kind==='comfortReset')await saveAccountComfortThresholds(r,target.accountId,DEFAULT_COMFORT_THRESHOLDS);
    else if(target.kind==='rhythm'){
     const next=rhythmThresholdEdit(fresh.weatherThresholds??DEFAULT_WEATHER_THRESHOLDS,target.index,v);
     if(!next)throw Error('Le seuil doit rester strictement entre les paliers voisins, dans la limite de 1000 %.');
     await saveBudgetPrefs(r,{weatherThresholds:next});
    }else{
     const next=comfortThresholdEdit(accountComfortThresholds(fresh,target.accountId),target.index,v);
     if(!next)throw Error('Le seuil doit rester strictement entre les paliers voisins, en centimes positifs.');
     await saveAccountComfortThresholds(r,target.accountId,next);
    }
   },target.kind==='rhythm'||target.kind==='rhythmReset'?'Paliers de rythme enregistrés.':'Paliers de confort enregistrés.');
   if(ok)setEdit(null);
  }finally{inFlight.current=false;setApplying(false);}
 };
 return <><Card><CardTitle>Rythme budgétaire</CardTitle>
 <Text style={s.note}>Compare la marge au rythme de départ.</Text>
 {RHYTHM_LEVELS.map((w,i)=><ListRow key={w.label} disabled={locked||i<2} onPress={i<2?undefined:()=>open({kind:'rhythm',index:i-2},String(thresholds[i-2]!))}><RhythmGauge level={w}/><Text style={{flex:1}}>{w.label}</Text><Text style={s.muted}>{i===0?'Moins de 0 %':i===1?'À partir de 0 %':'À partir de '+thresholds[i-2]+' %'}{i>=2?' ›':''}</Text></ListRow>)}
 <Link label="Rétablir les paliers de rythme par défaut" disabled={locked} run={()=>open({kind:'rhythmReset'})}/>
 </Card><AccountCard title="Confort budgétaire" rows={rows} selected={selected} sync={sync} onPick={onPick} renderPage={id=>{const row=rows.find(r=>r.account.id===id);if(!row)return null;const unit=accountRhythm(prefs,row.account.id),limits=accountComfortThresholds(prefs,row.account.id);return <List><Text style={s.note}>Indique la marge disponible du compte par jour.</Text>{COMFORT_LEVELS.map((w,i)=><ListRow key={w} disabled={locked||i<2} onPress={i<2?undefined:()=>open({kind:'comfort',accountId:row.account.id,index:i-2},euroInput(limits[i-2]!))}><Text style={{flex:1}}>{w}</Text><Text>{comfortRange(limits,unit,i)}{i>=2?' ›':''}</Text></ListRow>)}<Link label="Rétablir les paliers de confort par défaut" disabled={locked} run={()=>open({kind:'comfortReset',accountId:row.account.id})}/></List>;}}/>
 {edit&&<BottomSheet title={title} close={close} dismissible={!locked}>
 {comfortRow&&<Text style={s.label}>{comfortRow.account.name}</Text>}
 {edit.kind==='rhythm'&&<><View style={{alignItems:'center'}}><RhythmGauge level={RHYTHM_LEVELS[edit.index+2]!}/></View><Field label="À partir de (%)" value={value} set={setValue} numeric/>{!rhythmNext&&<Text style={s.warn}>Le seuil doit être strictement compris entre les paliers voisins, supérieur à 0 et au plus 1000 %.</Text>}</>}
 {edit.kind==='comfort'&&<><Field label="À partir de (€/jour)" monetary value={value} set={setValue} numeric/>{comfortUnit==='week'&&comfortNext&&<Text style={s.muted}>{formatEUR(rhythmRate(comfortNext[edit.index]!,'week'))} / sem.</Text>}{!comfortNext&&<Text style={s.warn}>Le seuil doit être strictement compris entre les paliers voisins, positif (deux décimales au plus, maximum 1 000 000 € par jour).</Text>}</>}
 {reset&&<Text>Rétablir les quatre seuils configurables aux valeurs par défaut ? Aucun montant budgétaire ne sera modifié.</Text>}
 <Button label={reset?'Rétablir les paliers':'Enregistrer le palier'} disabled={locked||!valid} onPress={()=>{void apply();}}/>
 </BottomSheet>}
 </>;
}
function DailyGoalSettings({prefs,save,saving}:{prefs:BudgetPrefs;save:Save;saving:boolean}){
 const [edit,setEdit]=useState(false),[goal,setGoal]=useState(String(prefs.dailyGoalEuros));
 const value=Number(goal),valid=/^\d+$/.test(goal.trim())&&Number.isSafeInteger(value)&&value>=0&&Number.isSafeInteger(value*100);
 return <Card><CardTitle>Objectif quotidien</CardTitle><ListRow disabled={saving} onPress={()=>{setGoal(String(prefs.dailyGoalEuros));setEdit(true)}}><Text style={s.amount}>{prefs.dailyGoalEuros?prefs.dailyGoalEuros+' €/j':'Non défini'}</Text><Text>›</Text></ListRow>{edit?<BottomSheet title="Objectif quotidien" close={()=>setEdit(false)} dismissible={!saving}><Field label="Montant en euros (0 = désactivé)" monetary numeric value={goal} set={setGoal}/><Button label="Enregistrer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{dailyGoalEuros:value}),'Objectif enregistré.'))setEdit(false)}}/></BottomSheet>:null}</Card>;
}
function SalaryPanel({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
  const salary=data.salary,[edit,setEdit]=useState(false),[id,setId]=useState(''),[amount,setAmount]=useState(''),[payDay,setPayDay]=useState('');
  const receiver=rows.find(x=>x.account.id===salary?.accountId),v=readCents(amount),nDay=Number(payDay),dayValid=/^\d{1,2}$/.test(payDay)&&nDay>=1&&nDay<=31;
  return <Card><CardTitle>Ma paie</CardTitle>
    <ListRow disabled={saving} onPress={()=>{setId(receiver?.account.id??(rows.length===1?rows[0]!.account.id:''));setAmount(salary?euroInput(salary.monthlyCents):'');setPayDay(prefs.paydaySchedule&&prefs.paydaySchedule.accountId===salary?.accountId?String(prefs.paydaySchedule.dayOfMonth):'');setEdit(true)}}><Text style={{flex:1}}>{receiver&&salary?receiver.account.name+' · '+formatEUR(salary.monthlyCents)+' nets en moyenne par mois.'+(prefs.paydaySchedule?.accountId===salary.accountId?' · le '+prefs.paydaySchedule.dayOfMonth:' · jour de paie à définir.'):'Choisis une fois le compte qui reçoit ta paie.'}</Text><Text>›</Text></ListRow>
    {edit?<BottomSheet title="Configurer ma paie" close={()=>setEdit(false)} dismissible={!saving}><Selector label="Compte de paie" value={id} set={id=>{setId(id);setPayDay(prefs.paydaySchedule?.accountId===id?String(prefs.paydaySchedule.dayOfMonth):'')}} disabled={saving} choices={rows.map(x=>({value:x.account.id,label:x.account.name}))}/>
      <Field label="Salaire net mensuel moyen (€)" monetary value={amount} numeric set={setAmount}/><DateSelector label="Jour habituel de paie (1–31)" mode="day" value={payDay} set={setPayDay} disabled={saving}/><Text style={s.note}>31 = dernier jour du mois. Associe la paie réelle dans Opérations.</Text>
      <Text style={s.note}>Estimation uniquement.</Text>
      <Button label="Enregistrer ma paie" disabled={saving||v===null||!rows.some(r=>r.account.id===id)||!dayValid} onPress={async()=>{if(v!==null&&await save(async r=>{const current=budgetPrefs(await r.getPreferencesJson()).paydaySchedule;await saveSalaryConfiguration(r,{accountId:id,monthlyCents:v},{accountId:id,dayOfMonth:nDay,...(current?.accountId===id&&current.linkedCreditId?{linkedCreditId:current.linkedCreditId}:{})})},'Réglages de paie enregistrés.'))setEdit(false)}}/>
      </BottomSheet>:
      null}
    {receiver&&salary&&!edit&&<>
      <PayPeriod key={receiver.account.id} row={receiver} data={data} day={day} save={save} saving={saving} prefs={prefs}/>
    </>}
  </Card>;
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
  return <List><CardTitle>Virements entre mes comptes</CardTitle>
    {form?<BottomSheet title="Virement" close={()=>setForm(false)} dismissible={!saving}><Text style={s.label}>Depuis : {source.name}</Text><Text>Vers quel compte ?</Text>
      {options.map(x=><Radio key={x.account.id} label={x.account.name} selected={dest===x.account.id} disabled={saving} run={()=>setDest(x.account.id)}/>)}
      <Field label="Montant du virement (€)" monetary numeric value={amount} set={setAmount}/>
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
    </List>;
}

function SavingsBook({row,data,day,save,saving}:Shared){
 const a=row.account,[amount,setAmount]=useState('0'), [edit,setEdit]=useState(false),[rate,setRate]=useState(''),[from,setFrom]=useState('');
 const monthly=readCents(amount),bps=readCents(rate);
 let projection:ReturnType<typeof bookOutlook>|null=null;
 try{if(monthly!==null&&a.savingsRules.length)projection=bookOutlook(data,a,day,monthly)}catch{}
 const dateOK=isCivilDate(from)&&['01','16'].includes(from.slice(-2))&&from>=quinzaineStart(a.openingDate);
 return <List><CardTitle>Mon livret · intérêts estimés</CardTitle>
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
     <Field label="Versement mensuel simulé (€)" monetary numeric value={amount} set={setAmount}/>
     {projection?<><Text>Intérêts estimés au 31/12/{projection.year} : {formatEUR(projection.annualInterest)}.</Text>
       <Text style={s.note}>À partir des opérations notées, sans autre mouvement cette année. En cas de début de suivi en cours d’année, le solde de départ produit des intérêts à partir de la quinzaine suivante. Les quinzaines sans taux valent zéro.</Text>
       <Text style={s.label}>Scénario au 31/12/{projection.next}</Text>
       <Text>Capital de départ : {formatEUR(projection.real)}. Versements simulés : {formatEUR(projection.paid)}.</Text>
       <Text>Intérêts bruts simulés : {formatEUR(projection.interest)}</Text><Text style={s.amount}>Solde simulé : {formatEUR(projection.projected)}</Text>
       <Text style={s.note}>Hypothèses : ton solde actuel est déjà sur le livret au 1er janvier ; versements le 1er de chaque mois, rémunérés dès le 16. Les taux saisis s’appliquent jusqu’au suivant. Hors fiscalité et plafonds, sans ajouter les intérêts estimés de cette année. Aucun versement enregistré.</Text></>:<Text style={s.warn}>Indique un montant valide pour cette simulation.</Text>}</>}
 </List>;
}
function ManualCredit({row,day,save,saving}:Shared){
 const [open,setOpen]=useState(false),[name,setName]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState(day),id=useRef(''),v=readCents(amount);
 return open?<FormPanel title="Revenu reçu" close={()=>setOpen(false)} saving={saving}><List><Field label="Libellé" value={name} set={setName}/><Field label="Montant (€)" monetary numeric value={amount} set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/>
 <Button label="Enregistrer" disabled={saving||!v||!name.trim()||!isCivilDate(date)||date<row.account.openingDate||date>day} onPress={async()=>{if(v&&await save(r=>recordManualCredit(r,row.account.id,name,v,date,day,id.current),'Revenu enregistré.'))setOpen(false)}}/></List></FormPanel>:
 <Button label="Noter un revenu" disabled={saving} onPress={()=>{id.current=newId('credit');setName('');setAmount('');setDate(day);setOpen(true)}}/>;
}
function ManualEdit({tx,day,save,saving,initialOpen=false,done}:Shared&{tx:Transaction;initialOpen?:boolean;done?:()=>void}){
 const [open,setOpen]=useState(initialOpen),[name,setName]=useState(tx.label),[category,setCategory]=useState(tx.categoryId??''),[amount,setAmount]=useState(euroInput(Math.abs(tx.amountCents))),[date,setDate]=useState(tx.date);
 if(tx.source!=='manual'||tx.accountId.startsWith('eb:'))return null;
 const locked=!!(tx.forecastOccurrenceId||tx.pocketAssignments.length||tx.payConfirmed),v=signedInputCents(amount,tx.amountCents);
 return open?<View style={s.entry}><Field label="Libellé" value={name} set={setName}/>
 {!locked&&<><Field label="Montant (€)" monetary numeric value={amount} set={setAmount}/><DateSelector label="Date" value={date} set={setDate} disabled={saving}/></>}
 {locked&&<Text style={s.note}>Dissocie la pochette/prévision pour modifier date ou montant.</Text>}
 <Button label="Enregistrer" disabled={saving||v===null||!v||!name.trim()||!isCivilDate(date)||date>day} onPress={async()=>{if(v!==null&&await save(r=>editManualOperation(r,tx.id,name,category,v,date,day),'Opération modifiée.')){setOpen(false);done?.()}}}/>
 </View>:initialOpen?null:<Link label="Modifier l’opération" run={()=>{setName(tx.label);setCategory(tx.categoryId??'');setAmount(euroInput(Math.abs(tx.amountCents)));setDate(tx.date);setOpen(true)}}/>;
}
const signedInputCents=(x:string,sign:number)=>{const a=readCents(x);return a===null?null:a*Math.sign(sign)};
function FlowEditor({data,rows,day,save,saving,existing,selectedOccurrence,close}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;existing?:RecurringForecast;selectedOccurrence?:ForecastOccurrence;close:()=>void}){
 const id=useRef(existing?.id??newId('flow')),[account,setAccount]=useState(existing?.accountId??(rows.length===1?rows[0]!.account.id:'')),[kind,setKind]=useState<'income'|'expense'>(existing?.kind==='expense'?'expense':'income'),[name,setName]=useState(existing?.label??''),[value,setValue]=useState(existing?euroInput(Math.abs(existing.amountCents)):''),[start,setStart]=useState(existing?.startDate??day),[repeat,setRepeat]=useState(!!existing&&existing.startDate!==existing.endDate),[end,setEnd]=useState(existing?.endDate===existing?.startDate?'':existing?.endDate??''),[months,setMonths]=useState<number[]>(existing?.activeMonths??[]);
 const [rule,setRule]=useState<BudgetRule|undefined>(existing?.budgetRule);
 const v=readCents(value),ok=!!account&&!!v&&!!name.trim()&&isCivilDate(start)&&(!repeat||!end||isCivilDate(end)&&end>=start);
 const f:RecurringForecast={...existing,id:id.current,accountId:account,kind,label:name.trim(),amountCents:(v??0)*(kind==='expense'?-1:1),startDate:start,endDate:repeat?end||undefined:start,intervalMonths:repeat?existing?.intervalMonths??1:1,dayOfMonth:repeat&&start===existing?.startDate?existing?.dayOfMonth:undefined,annualIndexationBps:repeat?existing?.annualIndexationBps:undefined,activeMonths:repeat&&months.length?months:undefined,budgetRule:kind==='expense'?rule:undefined};
 return <BottomSheet title={existing?'Modifier la prévision':'Nouvelle prévision'} editableTitle={{value:name,set:setName,placeholder:'Nom de la prévision'}} close={close} dismissible={!saving}>
 {selectedOccurrence&&<Text style={s.note}>Échéance sélectionnée : {frenchDate(selectedOccurrence.date)} · {formatEUR(selectedOccurrence.amountCents)}. La modification concerne la prévision entière.</Text>}
 {repeat&&f.intervalMonths>1&&<Text style={s.muted}>Récurrence : tous les {f.intervalMonths} mois.</Text>}
 <View style={s.chips}>{(['income','expense'] as const).map(x=><Radio key={x} label={x==='income'?'Revenu':'Dépense'} selected={kind===x} disabled={saving} run={()=>setKind(x)}/>)}</View>
 {kind==='expense'&&<><Text style={s.note}>Hors pochettes : réserve jusqu’à la prochaine paie, libérée au rapprochement. Une attente bancaire non confirmée ne suffit pas à rapprocher.</Text><Text style={s.label}>Règle budgétaire</Text><View style={s.chips}><Radio label="À classer" selected={!rule} disabled={saving} run={()=>setRule(undefined)}/>{budgetRules.map(x=><Radio key={x} label={x} selected={rule===x} disabled={saving} run={()=>setRule(x)}/>)}</View></>}
 <Selector label="Compte" value={account} set={setAccount} choices={rows.map(r=>({value:r.account.id,label:r.account.name}))} disabled={saving}/>
 <InlineAmount label="Montant (€)" value={value} set={setValue} saving={saving}/><DateSelector label="Date" value={start} set={setStart} disabled={saving}/>
 <View style={s.chips}><Radio label="Ponctuel" selected={!repeat} disabled={saving} run={()=>setRepeat(false)}/><Radio label="Mensuel / mois choisis" selected={repeat} disabled={saving} run={()=>setRepeat(true)}/></View>
 {repeat&&<><DateSelector label="Fin (facultative)" value={end} set={setEnd} min={isCivilDate(start)?start:undefined} optional disabled={saving}/><Text style={s.muted}>Mois actifs · aucun choix = tous</Text><View style={s.chips}>{['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'].map((m,i)=><Radio key={m} label={m} selected={months.includes(i+1)} disabled={saving} run={()=>setMonths(x=>x.includes(i+1)?x.filter(n=>n!==i+1):[...x,i+1])}/>)}</View></>}
 <Button label="Enregistrer" disabled={saving||!ok} onPress={async()=>{if(ok&&await save(r=>saveCashflow(r,f,!!existing),'Prévision enregistrée.'))close()}}/></BottomSheet>;
}
function FlowOccurrence({o,data,day,save,saving,prefs}:{o:ForecastOccurrence;data:AlfredData;day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(''),linked=linkedFlow(data,o,day),choices=matchingCashflowCredits(data,o,day,prefs.paydaySchedule?.linkedCreditId);
 return <View style={s.entry}><View style={s.row}><Text>{frenchDate(o.date)} · {linked?'Rapprochée':o.date<day?'En retard':'Prévue'}</Text><Text style={s.amount}>{formatEUR(o.amountCents)}</Text></View>
 {linked?<><Text style={s.muted}>{linked.label} · {frenchDate(linked.date)}</Text><ConfirmMovementAction label="Dissocier" detail="Conserver l’opération réelle, rétablir la prévision ?" saving={saving} act={()=>save(r=>linkCashflow(r,o.id,linked.id,day,prefs.paydaySchedule?.linkedCreditId,true),'Rapprochement retiré.')}/></>:
 choices.length?<>{open?<BottomSheet title="Rapprocher la prévision" close={()=>setOpen(false)} dismissible={!saving}><Text style={s.muted}>Même montant et compte, sans pochette. Choisis l’opération réelle.</Text>{choices.map(t=><Radio key={t.id} label={t.label+' · '+frenchDate(t.date)} selected={selected===t.id} disabled={saving} run={()=>setSelected(t.id)}/>)}<Button label="Confirmer le rapprochement" disabled={saving||!selected} onPress={async()=>{if(await save(r=>linkCashflow(r,o.id,selected,day,prefs.paydaySchedule?.linkedCreditId),'Rapprochée, aucun mouvement ajouté.'))setOpen(false)}}/></BottomSheet>:<Link label="Rapprocher" run={()=>setOpen(true)}/>}</>:null}
 </View>;
}
function PlannedFlows({data,rows,day,save,saving,prefs}:{data:AlfredData;rows:Row[];day:string;save:Save;saving:boolean;prefs:BudgetPrefs}){
 const [edit,setEdit]=useState<RecurringForecast|'new'|null>(null),[expanded,setExpanded]=useState(''),[all,setAll]=useState(false);
 const plans=extras(data).filter(f=>rows.some(r=>r.account.id===f.accountId)),horizon=monthEnd(addMonths(monthKeyOf(day),prefs.forecastHorizonMonths));
 return <List><Text style={s.muted}>Hors pochettes · réserves virtuelles, aucun mouvement réel</Text>
 {edit&&<FlowEditor data={data} rows={rows} day={day} save={save} saving={saving} existing={edit==='new'?undefined:edit} close={()=>setEdit(null)}/>}
 {!plans.length&&<Text style={s.note}>Aucune prévision.</Text>}
 {plans.map(f=>{const occurrences=generateOccurrences(f,f.startDate,horizon>f.startDate?horizon:f.startDate);
 const linked=linkedForecastTransactions(data,f.id).length>0;
 const near=occurrences.filter(o=>o.date>=addDays(day,-90));
 const displayed=all?occurrences:(near.length?near.slice(0,8):occurrences.slice(-3));
 return <View key={f.id}><ListRow accessibilityRole="button" accessibilityState={{expanded:expanded===f.id}} onPress={()=>{setExpanded(f.id);setAll(false)}}><View style={{flex:1,minWidth:0}}><Text style={s.label}>{f.label}</Text><Text style={s.muted}>{rows.find(r=>r.account.id===f.accountId)?.account.name} · {f.startDate===f.endDate?frenchDate(f.startDate):'Récurrent'}</Text></View>{f.budgetRule&&<Text style={s.muted}>{f.budgetRule}</Text>}<Text style={s.amount}>{formatEUR(f.amountCents)}</Text><Text>›</Text></ListRow>
 {expanded===f.id&&<BottomSheet title={f.label} close={()=>setExpanded('')} dismissible={!saving}>{!linked&&<><Button label="Modifier" disabled={saving} onPress={()=>{setExpanded('');setEdit(f)}}/><Button label="Supprimer" destructive disabled={saving} onPress={()=>confirmAction('Supprimer la prévision ?','Aucune opération réelle ne sera effacée.',async()=>{const ok=await save(r=>eraseCashflow(r,f.id),'Prévision supprimée.');if(ok)setExpanded('');return ok})}/></>}{displayed.map(o=><FlowOccurrence key={o.id} o={o} data={data} day={day} save={save} saving={saving} prefs={prefs}/>)}{occurrences.length>displayed.length&&<Link label={all?'Voir moins':'Toutes les échéances'} run={()=>setAll(!all)}/>}

 {f.startDate!==f.endDate&&f.startDate<=day&&(!f.endDate||f.endDate>day)&&<ConfirmMovementAction label="Arrêter la récurrence" detail="Conserver l’historique rapproché, arrêter les échéances futures ?" saving={saving} act={()=>save(r=>stopCashflow(r,f.id,day),"Récurrence arrêtée.")}/>}
 {linked&&<><Text style={s.note}>Historique rapproché conservé.</Text>{f.kind==='expense'&&<><Link label={'Règle budgétaire : '+(f.budgetRule??'À classer')} disabled={saving} run={()=>showAlfredMessage('Règle budgétaire',f.label,[undefined,...budgetRules].map(rule=>({text:rule??'À classer',selected:f.budgetRule===rule,onPress:()=>{void save(r=>setCashflowBudgetRule(r,f.id,rule),'Règle actualisée.')}})))}/></>}</>}</BottomSheet>}
 </View>})}<Button label="Ajouter" disabled={saving||!rows.length} onPress={()=>setEdit('new')}/></List>;
}
function Outlook({data,save,saving,prefs,account,forecast}:{data:AlfredData;save:Save;saving:boolean;prefs:BudgetPrefs;account:string|null;forecast:{projected:ReturnType<typeof cycleOutlook>;error:string}}){
 const [open,setOpen]=useState(''),[custom,setCustom]=useState(false),[horizon,setHorizon]=useState(String(prefs.forecastHorizonMonths));
 const n=Number(horizon),valid=/^\d+$/.test(horizon)&&n>=1&&n<=24;
 const projected=useMemo(()=>forecast.projected.map(m=>{const rows=account?m.rows.filter(r=>r.id===account):m.rows;return {...m,rows,available:rows.reduce((n,r)=>n+r.available,0)}}),[forecast.projected,account]),err=forecast.error,missing=[...new Set(projected.flatMap(m=>m.rows.flatMap(r=>r.missingDates)))];
 return <List>{account&&!data.accounts.some(a=>a.id===account&&!a.excludedFromBudget&&!isSavingsAccount(a))&&<Text style={s.muted}>Ce compte est hors budget mensuel.</Text>}
 <Link label={'Horizon : '+prefs.forecastHorizonMonths+' cycles'} disabled={saving} run={()=>{setHorizon(String(prefs.forecastHorizonMonths));setCustom(true)}}/>{custom&&<BottomSheet title="Horizon du prévisionnel" close={()=>setCustom(false)} dismissible={!saving}><View style={s.chips}>{[3,6,12,24].map(x=><Radio key={x} label={x+' c'} selected={x===n} disabled={saving} run={()=>setHorizon(String(x))}/>)}</View>
 <Field label="Nombre de cycles (1–24)" numeric value={horizon} set={setHorizon}/><Button label="Appliquer" disabled={saving||!valid} onPress={async()=>{if(await save(r=>saveBudgetPrefs(r,{forecastHorizonMonths:n}),'Horizon enregistré.'))setCustom(false)}}/></BottomSheet>}
 <Text style={s.note}>Cycle en cours : disponible réel. Suivants : revenus prévus moins budgets, provisions et dépenses du cycle, sans report. Sans revenu prévu, seules les charges connues sont comptées.</Text>
 {!!missing.length&&<Text accessibilityRole="alert" style={s.warn}>Dates manquantes : {missing.join(', ')}. Leur coût futur n’est pas estimé.</Text>}
 {!!projected.length&&<ForecastChart values={projected.map(m=>m.available)} light={!!prefs.lightTheme}/>}
 {projected.map(m=><View key={m.month} style={s.listItem}><ListRow accessibilityRole="button" accessibilityState={{expanded:open===m.month}} onPress={()=>setOpen(x=>x===m.month?'':m.month)}><View style={{flex:1,minWidth:0}}><Text>{budgetMonthLabel(m.month+'-01',null)}</Text>{m.current&&<Text style={s.muted}>Cycle en cours</Text>}</View><Text style={[s.amount,m.available<0&&{color:'#f87171'}]}>{formatEUR(m.available)}</Text><Text>›</Text></ListRow>{open===m.month&&<View style={{gap:6}}><Text style={s.muted}>{frenchDate(m.from)} → {frenchDate(m.day)}{m.estimated?' · estimé':''}</Text>{m.rows.map(r=><View key={r.id} style={{gap:4}}>{!account&&<Text>{r.name}</Text>}{r.income!==null&&<View style={s.row}><Text>Revenus prévus</Text><Text style={s.amount}>{formatEUR(r.income)}</Text></View>}{r.planned!==null&&<View style={s.row}><Text>Budgets et charges prévus</Text><Text style={s.amount}>{formatEUR(r.planned)}</Text></View>}{r.income===null&&<Text style={s.muted}>Disponible actuel après réserves</Text>}</View>)}</View>}</View>)}
 {!!err&&<Text style={s.warn}>{err}</Text>}
 </List>;
}
function AnalysisCycles({data,day,prefs,projection,portfolio,rows,save,saving,onPlans}:{data:AlfredData;day:string;prefs:BudgetPrefs;projection:BudgetPresentationProjection;portfolio:ReturnType<typeof euroPortfolio>;rows:Row[];save:Save;saving:boolean;onPlans:()=>void}){
 const cycles=useMemo(()=>cyclePages(data,day,prefs.paydaySchedule,projection),[data,day,prefs.paydaySchedule,projection]);
 const initial=cycles.currentId??monthKeyOf(day),[monthChoice,setMonth]=useState<string|null>(null),[cycleId,setCycleId]=useState<string|null>(null),[editor,setEditor]=useState<{accountId:string;pocketId:string}|null>(null),[forecastEditor,setForecastEditor]=useState<{accountId:string;forecastId:string;date:string;legacy:boolean}|null>(null);
 const month=monthChoice??initial,chosenCycle=cycles.pages.some(p=>p.id===month)?month:cycles.pages.some(p=>p.id===cycleId)?cycleId:cycles.currentId;
 const pickMonth=(value:string)=>{setMonth(value);setCycleId(cycles.pages.some(p=>p.id===value)?value:chosenCycle);};
 const pickCycle=(value:string)=>{setCycleId(value);setMonth(value);};
 const row=rows.find(r=>r.account.id===editor?.accountId),pocket=row?.view.pockets.find(p=>p.id===editor?.pocketId);
 const close=()=>setEditor(null);
 useEffect(()=>{if(editor&&(!row||!pocket))close();},[editor,row,pocket]);
 const flow=forecastEditor&&data.recurring.find(f=>f.id===forecastEditor.forecastId&&f.accountId===forecastEditor.accountId&&!f.pocketId);
 const occurrence=flow&&forecastEditor&&generateOccurrences(flow,forecastEditor.date,forecastEditor.date)[0];
 const closeForecast=()=>setForecastEditor(null);
 const flowLocked=flow&&!forecastEditor?.legacy&&linkedForecastTransactions(data,flow.id).length>0;
 useEffect(()=>{if(forecastEditor&&(!flow||!occurrence))closeForecast();},[forecastEditor,flow,occurrence]);
 const open=(due:CalendarDue)=>{if(due.kind==='pocket'){closeForecast();setEditor({accountId:due.accountId,pocketId:due.pocket.id});}else{close();setForecastEditor({accountId:due.accountId,forecastId:due.plan.id,date:due.date,legacy:due.legacy});}};
 return <>
  <CycleSummary data={data} day={day} prefs={prefs} projection={projection} portfolio={portfolio} cycles={cycles} selected={chosenCycle} onPick={pickCycle}/>
  <CommitmentCalendar rows={rows} forecastRows={portfolio.rows} data={data} projection={projection} day={day} month={month} onMonth={pickMonth} onEdit={open} onPlans={onPlans} saving={saving}/>
  {forecastEditor&&flow&&occurrence&&(forecastEditor.legacy?<LegacyPlanSheet key={flow.id} data={data} account={forecastEditor.accountId} id={flow.id} save={save} saving={saving} close={closeForecast}/>:flowLocked?<BottomSheet title={flow.label} close={closeForecast} dismissible={!saving}><Text style={s.note}>Historique rapproché conservé ; cette prévision ne peut pas être modifiée directement.</Text><FlowOccurrence o={occurrence} data={data} day={day} save={save} saving={saving} prefs={prefs}/></BottomSheet>:<FlowEditor key={occurrence.id} data={data} rows={portfolio.rows} day={day} save={save} saving={saving} existing={flow} selectedOccurrence={occurrence} close={closeForecast}/>)}
  {row&&pocket&&editor&&<PocketEditor key={row.account.id+':'+pocket.id} row={row} data={data} day={day} save={save} saving={saving} prefs={prefs} projection={projection} pocket={pocket} close={close} remove={async()=>{if(await save(r=>r.removeCreated('pocket',row.account.id,pocket.id),'Pochette supprimée, opérations conservées.'))close();}}/>}
 </>;
}
function CycleSummary({data,day,prefs,projection,portfolio,cycles,selected,onPick}:{data:AlfredData;day:string;prefs:BudgetPrefs;projection:BudgetPresentationProjection;portfolio:ReturnType<typeof euroPortfolio>;cycles:ReturnType<typeof cyclePages>;selected:string|null;onPick:(id:string)=>void}){
 const account=cycles.accountId,scopes=cycles.pages.map(p=>({id:p.id,name:budgetMonthLabel(p.period.month+'-01',null)}));
 if(!account||!cycles.pages.length)return <Card title="Synthèse du cycle"><EmptyState>{cycles.message}</EmptyState></Card>;
 return <PaginatedCard title="Synthèse du cycle" scopes={scopes} initialId={selected??cycles.currentId} onPick={onPick} pageNoun="Cycle" renderPage={id=>{const cycle=cycles.pages.find(p=>p.id===id);return cycle?<MonthlyAnalysis data={data} day={day} prefs={prefs} account={account} cycle={cycle} projection={projection} portfolio={portfolio}/>:null;}}/>;
}
function MonthlyAnalysis({data,day,prefs,account,cycle,projection,portfolio}:{data:AlfredData;day:string;prefs:BudgetPrefs;account:string;cycle:CyclePage;projection:BudgetPresentationProjection;portfolio:ReturnType<typeof euroPortfolio>}){
 const [by,setBy]=useState<'pockets'|'categories'|'rules'>('pockets');
 const {period,current,note}=cycle,month=period.month,a=useMemo(()=>monthlyAnalysis(data,month,account,day,prefs.pocketRules,prefs.operationRules,period,projection),[data,month,account,day,prefs.pocketRules,prefs.operationRules,period,projection]);
 return <List><Text style={s.muted}>{frenchDate(period.from)} → {frenchDate(addDays(period.end,-1))} · {period.estimated?'estimé':'confirmé'}{current?' · cycle en cours':''}</Text>{!!note&&<Text style={s.note}>{note}</Text>}
 {!a.count&&!current?<EmptyState>Aucune opération enregistrée sur ce cycle.</EmptyState>:<>
 <View style={s.row}><Text>Entrées</Text><Text style={[s.amount,{color:'#34d399'}]}>{formatEUR(a.income)}</Text></View><View style={s.row}><Text>Sorties</Text><Text style={s.amount}>{formatEUR(a.expense)}</Text></View>{current&&<View style={s.row}><Text>Dépenses prévues réservées</Text><Text style={s.amount}>{formatEUR(portfolio.rows.find(r=>r.account.id===account)?.view.plannedReservedCents??0)}</Text></View>}<View style={s.row}><Text>Flux net</Text><Text style={s.amount}>{formatEUR(a.net)}</Text></View>
 <Text style={s.muted}>{a.count} opérations · hors déplacements internes</Text>
 <View style={s.chips}><Radio label="Pochettes" selected={by==='pockets'} disabled={false} run={()=>setBy('pockets')}/><Radio label="Catégories" selected={by==='categories'} disabled={false} run={()=>setBy('categories')}/><Radio label="Règles" selected={by==='rules'} disabled={false} run={()=>setBy('rules')}/></View>
 {a[by].map(x=><View key={x.label} style={s.entry}><View style={s.row}><Text>{x.label}</Text><Text style={s.amount}>{formatEUR(x.cents)}</Text></View><Progress amount={x.cents} total={a.expense} color="#818cf8"/></View>)}</>}
 </List>;
}
function DisplaySettings(props:{profile:UiProfile;save:Save;saving:boolean}){return <DisplaySettingsPanel {...props}/>;}
async function patchCurrentAccount(r:LiveRepository,id:string,patch:Partial<AlfredData['accounts'][number]>){const fresh=(await r.loadAll()).accounts.find(a=>a.id===id);if(!fresh)throw Error('Compte introuvable.');await r.updateAccount({...fresh,...patch});}
function AccountDisplay({row,data,save,saving,prefs}:Shared&{prefs:BudgetPrefs}){
 const hidden=(prefs.hiddenAccountIds??[]).includes(row.account.id),other=data.bankBalanceReferences?.[row.account.id]?.balanceType==='OTHR';
 return <>
 {data.salary?.accountId===row.account.id&&<Text style={s.note}>Compte de paie · indépendant du compte principal.</Text>}
 {row.account.type==='checking'&&<Toggle label="Compte principal · navigation" selected={prefs.mainAccountId===row.account.id} disabled={saving||prefs.mainAccountId===row.account.id} run={()=>{void save(r=>saveBudgetPrefs(r,{mainAccountId:row.account.id}),'Compte principal enregistré.')}}/>}
 {row.account.id.startsWith('eb:')&&<View style={s.entry}><Text style={s.muted}>Type de compte</Text><View style={s.chips}>{(['checking','bank_savings'] as const).map(type=><Radio key={type} label={type==='checking'?'Courant':'Épargne'} selected={type==='bank_savings'?isSavingsAccount(row.account):!isSavingsAccount(row.account)} disabled={saving} run={()=>{if((type==='bank_savings')===isSavingsAccount(row.account))return;confirmAction('Changer le type de compte ?',type==='bank_savings'?'Le solde ne financera plus le budget mensuel. Les données restent intactes.':'Le solde sera inclus dans le budget mensuel. À utiliser seulement pour un compte courant.',()=>save(r=>patchCurrentAccount(r,row.account.id,{type}),'Type de compte enregistré.'),false)}}/>)}</View></View>}
 {!row.account.id.startsWith('eb:')&&isSavingsAccount(row.account)&&data.accounts.some(a=>a.id.startsWith('eb:')&&!a.archivedAt&&isSavingsAccount(a))&&<Toggle label="Livret déjà synchronisé · exclure ce doublon du total" selected={(prefs.duplicateSavingsIds??[]).includes(row.account.id)} disabled={saving} run={()=>{const was=(prefs.duplicateSavingsIds??[]).includes(row.account.id);const duplicateSavingsIds=was?(prefs.duplicateSavingsIds??[]).filter(id=>id!==row.account.id):[...(prefs.duplicateSavingsIds??[]),row.account.id];confirmAction(was?'Réintégrer le livret manuel au total ?':'Ce livret manuel représente-t-il le même compte que le livret bancaire connecté ?','Les écritures et le solde d’origine resteront consultables.',()=>save(r=>saveBudgetPrefs(r,{duplicateSavingsIds}),'Total épargne mis à jour.'),false)}}/>}
 <Toggle label="Afficher sur Budget"  selected={!hidden} disabled={saving} run={()=>{const hiddenAccountIds=hidden?(prefs.hiddenAccountIds??[]).filter(id=>id!==row.account.id):[...(prefs.hiddenAccountIds??[]),row.account.id];void save(r=>saveBudgetPrefs(r,{hiddenAccountIds}),'Affichage enregistré.')}}/>
 {!isSavingsAccount(row.account)&&<Toggle label="Inclure dans le budget disponible" selected={!row.account.excludedFromBudget} disabled={saving} run={()=>{const change=()=>save(r=>patchCurrentAccount(r,row.account.id,{excludedFromBudget:!row.account.excludedFromBudget}),'Budget mis à jour.');if(other&&row.account.excludedFromBudget)confirmAction('Ce solde est-il bien de l’argent disponible ?', 'La banque indique un solde OTHR sans nature garantie. Compare-le au solde en espèces de ta banque. N’inclus pas la valeur de titres ou placements.',change,false);else void change()}}/>}
 {other&&<Text style={s.note}>OTHR : solde fourni par la banque, nature non précisée. Vérifie qu’il s’agit de liquidités avant de l’inclure.</Text>}
 </>;
}
function AccountDetails({row:active,data,day,save,saving,prefs,rows,close}:Shared&{prefs:BudgetPrefs;rows:Row[];close:()=>void}){
 const [manualActions,setManualActions]=useState(false),[name,setName]=useState(active.account.name);
 return <BottomSheet title={active.account.name} editableTitle={{value:name,set:setName,placeholder:'Nom du compte'}} close={close} dismissible={!saving}>{data.bankBalanceReferences?.[active.account.id]?.balanceType==='OTHR'?<><Text style={s.muted}>Solde communiqué par la banque</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text><Text style={s.note}>{active.account.excludedFromBudget||isSavingsAccount(active.account)?'Hors budget et total épargne':'Inclus au budget après confirmation.'}</Text></>:isSavingsAccount(active.account)?<><Text style={s.muted}>Solde d’épargne · hors budget mensuel</Text><Text style={s.heroAmount}>{formatEUR(active.view.real)}</Text></>:<Figures real={active.view.real} effectiveReal={active.view.effectiveReal} reserved={active.view.totalReservedCents} planned={active.view.plannedReservedCents} available={active.view.unallocatedCents} bankAvailable={['ITAV','CLAV'].includes(data.bankBalanceReferences?.[active.account.id]?.balanceType??'')}/>}
          <BankReviewNotice data={data} scope={active.account.id} save={save} saving={saving} openAccounts={close}/>
          {data.bankReferenceGaps?.[active.account.id]&&<Text style={s.note}>Solde bancaire indépendant de l’historique incomplet.</Text>}
          {data.bankBalanceReferences?.[active.account.id]&&<Text style={s.note}>Dernière lecture : {new Date(data.bankBalanceReferences[active.account.id]!.observedAt).toLocaleString('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'})} · {data.bankBalanceReferences[active.account.id]!.balanceType==='OTHR'?(data.bankBalanceReferences[active.account.id]!.referenceDateKnown?'nature non précisée.':'date de référence non fournie ; nature non précisée.'):data.bankBalanceReferences[active.account.id]!.balanceType==='XPCD'?'solde instantané fourni, non comptabilisé.':['ITBD','CLBD'].includes(data.bankBalanceReferences[active.account.id]!.balanceType)?'solde comptabilisé communiqué.':'attente bancaire incluse si fournie.'}</Text>}
          {active.view.unallocatedCents<0&&<Text accessibilityRole="alert" style={s.warn}>Le budget disponible est négatif.</Text>}
           
          <Text accessibilityRole="header" style={s.heading}>Réglages</Text><AccountDisplay key={active.account.id} row={active} data={data} day={day} save={save} saving={saving} prefs={prefs}/>{name.trim()!==active.account.name&&<Button label="Enregistrer le nom" disabled={saving||!name.trim()||name.length>130} onPress={async()=>{if(await save(r=>patchCurrentAccount(r,active.account.id,{name:name.trim()}),'Compte renommé.'))setName(name.trim())}}/>}
          <Remove key={active.account.id+':remove'} label={'Supprimer le compte '+active.account.name}
            typed detail="Supprime définitivement ce compte dans Alfred, ses opérations, pochettes, prévisions et réglages. Les autres comptes et les données de ta banque ne changent pas. Le compte ne sera plus importé automatiquement." disabled={saving}
            remove={async()=>{const ok=await save(r=>r.deleteAccountCascade(active.account.id,'SUPPRIMER'),'Compte et données locales supprimés.');if(ok)close();return ok;}}/>
          {!data.bankBalanceReferences?.[active.account.id]&&!active.account.id.startsWith('eb:')&&<><Link label="Saisie manuelle" run={()=>setManualActions(!manualActions)}/>{manualActions&&<><Expense key={'expense:'+active.account.id} {...{row:active,data,day,save,saving}}/><ManualCredit key={'credit:'+active.account.id} {...{row:active,data,day,save,saving}}/><Transfers key={'transfers:'+active.account.id} rows={rows} {...{row:active,data,day,save,saving}}/></>}</>}
          {active.account.type==='regulated_savings'&&!active.account.id.startsWith('eb:')&&<SavingsBook key={'book:'+active.account.id} row={active} data={data} day={day} save={save} saving={saving}/>}
 </BottomSheet>;
}
const DEFAULT_BUDGET_PREFS=budgetPrefs(null);
const EMPTY_ROWS:Row[]=[];
function Screen() {
  const insets=useSafeAreaInsets(),[navHeight,setNavHeight]=useState(64),[keyboardOpen,setKeyboardOpen]=useState(false);
  useEffect(()=>{const shown=Keyboard.addListener("keyboardDidShow",()=>setKeyboardOpen(true)),hidden=Keyboard.addListener("keyboardDidHide",()=>setKeyboardOpen(false));return ()=>{shown.remove();hidden.remove();};},[]);
  const repo = useRef<LiveRepository | null>(null), busy = useRef(false);
  const [snapshot,setSnapshot]=useState<LocalSnapshot|null>(null),[saving,setSaving]=useState(false),[bootError,setBootError]=useState('');
  const mountedScreen=useRef(false),bootFlight=useRef<Promise<void>|null>(null);
  const lifecycle=useRef<LocalBudgetLifecycle<LiveRepository>|null>(null),pendingLocal=useRef(0),refreshNeeded=useRef(false);
  const latestShareSnapshot=useRef<LocalSnapshot|null>(null),shareCandidate=useRef<LocalSnapshot|null>(null),autoFlight=useRef(false),handledShareEvent=useRef(0);
  const [shareEvent,setShareEvent]=useState(0),[shareRevision,setShareRevision]=useState(0),[autoSharing,setAutoSharing]=useState(false),[bankWorking,setBankWorking]=useState(false);
  const triggerShare=()=>{if(mountedScreen.current&&!refreshNeeded.current&&latestShareSnapshot.current){shareCandidate.current=latestShareSnapshot.current;setShareEvent(e=>e+1);}};
  const data=snapshot?.data??null,storedPrefs=snapshot?.prefs??DEFAULT_BUDGET_PREFS,profile=useMemo(()=>stableUi(storedPrefs),[storedPrefs]),systemScheme=useColorScheme(),prefs=useMemo(()=>({...storedPrefs,lightTheme:profile.theme==='system'?systemScheme==='light':profile.theme==='light',hideAmounts:profile.hideAmounts,hideNavLabels:profile.hideNavLabels,transLimit:profile.recent}),[storedPrefs,profile,systemScheme]),day=snapshot?.day??today();
  const themeValue=useMemo(()=>({light:!!prefs.lightTheme,hideAmounts:!!prefs.hideAmounts,reduceMotion:profile.reduceMotion,cardShadows:profile.cardShadows}),[prefs.lightTheme,prefs.hideAmounts,profile.reduceMotion,profile.cardShadows]);
  const [widgetWarning,setWidgetWarning]=useState(false),widgetEpoch=useRef(0);
  const trackWidget=async(request:Promise<boolean>)=>{const epoch=++widgetEpoch.current;let ok=false;try{ok=await request}catch{}if(mountedScreen.current&&epoch===widgetEpoch.current)setWidgetWarning(!ok);return ok;};
  const [reminderWarning,setReminderWarning]=useState(false),reminderEpoch=useRef(0);
  const trackReminders=async(request:Promise<boolean>)=>{const epoch=++reminderEpoch.current;let ok=false;try{ok=await request}catch{}if(mountedScreen.current&&epoch===reminderEpoch.current)setReminderWarning(!ok);};
  const beginLocal=()=>{pendingLocal.current++;busy.current=true;setSaving(true)};
  const endLocal=()=>{pendingLocal.current=Math.max(0,pendingLocal.current-1);busy.current=pendingLocal.current>0;if(mountedScreen.current)setSaving(busy.current)};
  const install=(instance:LiveRepository)=>{repo.current=instance;lifecycle.current=new LocalBudgetLifecycle(instance,today,s=>{if(!mountedScreen.current||repo.current!==instance)return;lastCalendarDay.current=s.day;latestShareSnapshot.current=s;setSnapshot(s);refreshNeeded.current=s.day!==today();void trackWidget(publishDonutWidget(s));void trackReminders(publishPocketReminders(s));});};
  useEffect(()=>{if(snapshot)void trackWidget(publishDonutWidget(snapshot));},[systemScheme]);
  const [{loading:pullRefreshing,epoch:pullEpoch},setPullView]=useState({loading:false,epoch:0});
  // One render at the bank decision, never one render per touch sample.
  const settlePull=(loading:boolean)=>setPullView(v=>({loading,epoch:v.epoch+1}));
  // A coalesced, foreground-only share event, not a recurrent timer. A
  // completed bank import emits only at the end of the successful batch.
  // Never publish as a side effect of previewing a command or reviewing a
  // manual publication, or from the callback of an unsuccessful read.
  useEffect(()=>{
   if(shareEvent===handledShareEvent.current||saving||pullRefreshing||bankWorking||autoFlight.current||busy.current||AppState.currentState!=='active')return;
   const fresh=shareCandidate.current,lane=lifecycle.current;
   handledShareEvent.current=shareEvent;
   if(!fresh||!lane||fresh!==latestShareSnapshot.current||fresh.day!==today())return;
   autoFlight.current=true;setAutoSharing(true);
   // Keep the approved read in the same serialized local lane: a successful
   // hide-amounts edit cannot overtake the outgoing snapshot. If an earlier
   // write changed the snapshot before this lane starts, skip the stale event.
   void lane.access(async()=>{
    if(!mountedScreen.current||lifecycle.current!==lane||fresh!==latestShareSnapshot.current||AppState.currentState!=='active'||fresh.day!==today())return false;
    return autoShareChatGpt(fresh);
   }).catch(()=>{}).finally(()=>{
    autoFlight.current=false;
    if(mountedScreen.current){setAutoSharing(false);setShareRevision(x=>x+1);}
   });
  },[shareEvent,saving,pullRefreshing,bankWorking,shareRevision]);
  const bankRefresh=useRef<BankRefreshHandle>(null),pullInFlight=useRef(false);
  useEffect(()=>{if(Platform.OS==='android')NavigationBar.setStyle(prefs.lightTheme?'dark':'light');},[prefs.lightTheme]);
  const [selected,setSelected] = useState<string|null|undefined>(undefined),[accountSheetId,setAccountSheetId]=useState<string|null>(null),[showHidden,setShowHidden]=useState(false),[bankBrands,setBankBrands]=useState<BankBrands>({});
  const [section,setSection]=useState<NavSection>('home'),[sheetOpen,setSheetOpen]=useState(false);
  const isPrimary=primaryIds.includes(section),reduceNavigationMotion=usePageReducedMotion(profile.reduceMotion);
  const navigationVisibility=useNavigationVisibility(isPrimary&&!!profile.hideNavOnScroll,keyboardOpen||sheetOpen||pullRefreshing||saving||!data,section);
  const [widgetRoute,setWidgetRoute]=useState<{account:string|null}|null>(null);
  useEffect(()=>{let mounted=true;const open=(url:string|null)=>{if(!url||!/^alfred-prive:\/\/widget\/budget\/[1-9]\d{0,9}$/.test(url))return;void readWidgetAccount(url).then(account=>{if(mounted)setWidgetRoute({account});});};const link=Linking.addEventListener('url',e=>open(e.url));void Linking.getInitialURL().then(open).catch(()=>{});return()=>{mounted=false;link.remove();};},[]);
  const [reminderRoute,setReminderRoute]=useState<ReminderTarget|null>(null),[reminderEditor,setReminderEditor]=useState<ReminderTarget|null>(null);
  useEffect(()=>{let mounted=true;const open=(url:string|null)=>{void readReminderTarget(url).then(target=>{if(mounted&&target)setReminderRoute(target);});};const link=Linking.addEventListener('url',e=>open(e.url));void Linking.getInitialURL().then(open).catch(()=>{});return()=>{mounted=false;link.remove();};},[]);
  const [chatGptLink,setChatGptLink]=useState<{link:ChatGptAppLink;received:number}|null>(null);
  useEffect(()=>{
    let mounted=true,last:{link:ChatGptAppLink;received:number}|null=null;
    const open=(url:string|null)=>{
      const link=parseChatGptAppLink(url),received=Date.now();
      if(!mounted||!link||last&&received-last.received<2000&&JSON.stringify(last.link)===JSON.stringify(link))return;
      last={link,received};setChatGptLink(previous=>previous&&JSON.stringify(previous.link)===JSON.stringify(link)?previous:{link,received});
      // Clear transient deduplication data shortly after delivery.
      const current=last;setTimeout(()=>{if(last===current)last=null;},2000);
    };
    const sub=Linking.addEventListener('url',e=>open(e.url));void Linking.getInitialURL().then(open).catch(()=>{});
    return()=>{mounted=false;sub.remove();};
  },[]);
  const pageSync=useMemo(()=>createCarouselSync(),[section]),titleBackdrop=useMemo(createPageTitleBackdrop,[]);
  
  const scroll=useRef<ScrollView>(null);
  const stack=useRef<Route<NavSection>[]>([]),started=useRef(false),route=useRef<Route<NavSection>>({section,selected});
  route.current={section,selected};
  const [pageMotion,setPageMotion]=useState<PageMotion>({epoch:0,direction:0});
  // Reset the persistent scroller after the destination is committed, not
  // while the outgoing page is still visible. Epoch also advances on an
  // explicit same-section route reset (direction zero, no animation).
  useLayoutEffect(()=>{if(pageMotion.epoch>0)scroll.current?.scrollTo({y:0,animated:false});},[pageMotion.epoch]);
  useEffect(()=>{if(snapshot&&!started.current){started.current=true;setSection('home')}},[snapshot]);
  const showRoute=(action:RouteAction<NavSection>)=>{
    const change=routeChange(route.current,stack.current,action,primaryIds,'home','menu');
    stack.current=change.stack;route.current=change.current;
    titleBackdrop.reset();navigationVisibility.reveal();setSection(change.current.section);setSelected(change.current.selected);setAccountSheetId(null);setReminderEditor(null);
    setPageMotion(previous=>({epoch:previous.epoch+1,direction:change.direction}));
  };
  const navigate=(next:NavSection,scope?:string|null)=>showRoute({kind:'push',section:next,scope});
  const tabTo=(next:NavSection)=>showRoute({kind:'tab',section:next});
  const back=()=>showRoute({kind:'back'});
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(keyboardOpen||route.current.section==='home'&&!stack.current.length)return false;back();return true});return ()=>sub.remove();},[section,keyboardOpen,selected]);
  useEffect(()=>{if(!chatGptLink||!snapshot||saving||pullRefreshing||bankWorking||autoSharing)return;if(Date.now()-chatGptLink.received>10*60_000){setChatGptLink(null);return;}if(route.current.section!=='chatgpt-connection')navigate('chatgpt-connection');},[chatGptLink,snapshot,saving,pullRefreshing,bankWorking,autoSharing]);
  const [error,setError] = useState(''), [notice,setNotice] = useState(''),[lastError,setLastError]=useState(''),[warning,setWarning]=useState('');
  const closeFeedback=()=>{setError('');setNotice('');setWarning('')};
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),toastTimeout('notice')!);return ()=>clearTimeout(t)},[notice]);
  useEffect(()=>{if(!error)return;setLastError(error);const timeout=toastTimeout('error',importantAlert(error));if(timeout===null)return;const t=setTimeout(()=>setError(''),timeout);return ()=>clearTimeout(t)},[error]);
  const lastCalendarDay=useRef<string|null>(null);
  const lastStorageIssue=(e:unknown,phase:'refresh'|'mutation',uncertain=false)=>{
    storageDiagnostic({phase,kind:databaseFailure(e)});
    if(isNativeDatabaseFailure(e)&&repo.current)discardLiveRepository(repo.current);
    repo.current=null;lifecycle.current=null;latestShareSnapshot.current=null;shareCandidate.current=null;refreshNeeded.current=false;
    void trackWidget(invalidateDonutWidget());void invalidatePocketReminders();
    if(mountedScreen.current){setSnapshot(null);setBootError(uncertain?UNCERTAIN_STORAGE_MESSAGE:OPEN_STORAGE_MESSAGE);setError('');}
  };
  const initialize=()=>{
    if(bootFlight.current)return bootFlight.current;
    beginLocal();setBootError('');closeFeedback();
    const run=(async()=>{
      try{
        let instance=await openLiveRepository();
        if(!mountedScreen.current)return;
        install(instance);
        try{await lifecycle.current!.refresh();}
        catch(e){
          // First calendar refresh is idempotent and only local. Recovery is
          // allowed here once; never replay a user edit or bank import.
          if(!isNativeDatabaseFailure(e))throw e;
          storageDiagnostic({phase:'retry',kind:'native-handle'});
          instance=await recoverLiveRepository(instance);
          if(!mountedScreen.current)return;
          install(instance);await lifecycle.current!.refresh();
        }
        if(mountedScreen.current){setBootError('');setError('');triggerShare();}
      }catch(e){if(mountedScreen.current)lastStorageIssue(e,'refresh');}
      finally{endLocal();}
    })();
    bootFlight.current=run;
    void run.then(()=>{if(bootFlight.current===run)bootFlight.current=null;},()=>{if(bootFlight.current===run)bootFlight.current=null;});
    return run;
  };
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
    try{await lifecycle.current.refresh();setError('');triggerShare();}
    catch(e){if(isNativeDatabaseFailure(e)){lastStorageIssue(e,'refresh');}else{refreshNeeded.current=true;void trackWidget(invalidateDonutWidget());void invalidatePocketReminders();storageDiagnostic({phase:'refresh',kind:databaseFailure(e)});setError('Impossible d’actualiser le stockage local. Réessaie dans un instant.');}}
    finally{endLocal();}
  };
  useEffect(()=>{
    mountedScreen.current=true;void initialize();
    const sub=AppState.addEventListener('change',state=>{if(state==='active'){if(lifecycle.current)void refresh();else if(!busy.current)void initialize();}});
    const unsubscribe=subscribeBackgroundBudgetChanges(()=>{shareCandidate.current=null;latestShareSnapshot.current=null;refreshNeeded.current=true;if(mountedScreen.current&&AppState.currentState==='active'&&!busy.current&&lifecycle.current)void refresh();});
    // A session left open across midnight is updated, even without background/foreground.
    // No endless retry timer against an invalid handle or failed cold open.
    const timer=setInterval(()=>{if(lifecycle.current&&AppState.currentState==='active'&&(refreshNeeded.current||lastCalendarDay.current!==today())&&!busy.current)void refresh();},15000);
    return ()=>{mountedScreen.current=false;sub.remove();unsubscribe();clearInterval(timer);};
  },[]);
  const projection=useMemo(()=>data?createBudgetProjection(data,day,{excludeUnavailable:true,schedule:prefs.paydaySchedule}):null,[data,day,prefs.paydaySchedule]);
  const complete=!projection?.unavailableAccountIds.size;
  const total=useMemo(()=>data&&projection?euroPortfolio(data,day,prefs.paydaySchedule,projection):null,[data,day,prefs.paydaySchedule,projection]),portfolio=useMemo(()=>data&&total?monthlyBudgetPortfolio(data,day,total):null,[data,day,total]),rows=total?.rows??EMPTY_ROWS,budgetRows=portfolio?.rows??EMPTY_ROWS,checkingRows=useMemo(()=>rows.filter(r=>!isSavingsAccount(r.account)),[rows]),savingsRows=portfolio?.savingsRows??EMPTY_ROWS;
  const visibleBudgetRows=useMemo(()=>budgetRows.filter(r=>!(prefs.hiddenAccountIds??[]).includes(r.account.id)),[budgetRows,prefs.hiddenAccountIds]);
  const budgetIds=useMemo(()=>new Set(visibleBudgetRows.map(r=>r.account.id)),[visibleBudgetRows]);
  const matchingView=useMemo(()=>data&&projection?lazyPresentation(()=>matchingPresentation(data,day,prefs.operationMatchers??[],prefs.matchingReviewIds??[],projection)):null,[data,day,prefs.operationMatchers,prefs.matchingReviewIds,projection]);
  const matching=section==='automatic-rules'?matchingView?.()??null:null;
  const forecastView=useMemo(()=>data&&projection&&complete?lazyPresentation(()=>forecastPresentation(data,day,prefs.forecastHorizonMonths,prefs.paydaySchedule,projection)):null,[data,day,prefs.forecastHorizonMonths,prefs.paydaySchedule,projection,complete]);
  const forecast=section==='forecast'?forecastView?.()??{projected:[],error:''}:{projected:[],error:''};
  const metricsView=useMemo(()=>data&&projection?lazyPresentation(()=>homeMetrics(data,day,budgetIds,prefs,projection)):null,[data,day,budgetIds,prefs.dailyGoalEuros,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules,projection]);
  const metrics=section==='home'?metricsView?.()??new Map<string,ReturnType<typeof accountDailyBudget>>():new Map<string,ReturnType<typeof accountDailyBudget>>();
  const distribution=useMemo(()=>data&&projection?accountDistributions(data,day,prefs,projection):null,[data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,projection]);
  useEffect(()=>{if(!widgetRoute||!snapshot)return;const account=widgetRoute.account,allowed=budgetRows.some(r=>r.account.id===account&&!(prefs.hiddenAccountIds??[]).includes(r.account.id)&&(!r.account.id.startsWith('eb:')||Number.isFinite(Date.parse(snapshot.data.bankBalanceReferences?.[r.account.id]?.observedAt??''))));showRoute({kind:'widget',section:'home',scope:allowed?account:undefined});setWidgetRoute(null);},[snapshot,widgetRoute]);
  useEffect(()=>{if(!reminderRoute||!snapshot||saving)return;const eligible=reminderTargetExists(snapshot,reminderRoute)&&checkingRows.some(r=>r.account.id===reminderRoute.accountId&&r.view.pockets.some(p=>p.id===reminderRoute.pocketId));if(eligible){showRoute({kind:'widget',section:'pockets',scope:reminderRoute.accountId});setReminderEditor(reminderRoute);}setReminderRoute(null);},[snapshot,reminderRoute,saving,checkingRows]);
  const recentView=useMemo(()=>projection?lazyPresentation(()=>recentPresentation(projection,budgetIds)):null,[projection,budgetIds]);
  const recent=section==='home'?recentView?.()??{pending:[],byAccount:new Map<string,Transaction[]>()}:{pending:[],byAccount:new Map<string,Transaction[]>()};
  const {pending:pendingRecent,byAccount:recentByAccount}=recent;
  const duplicateSavings=new Set(savingsRows.some(r=>r.account.id.startsWith('eb:'))?(prefs.duplicateSavingsIds??[]):[]);
  const displayedSavings=savingsRows.filter(r=>!duplicateSavings.has(r.account.id)&&data?.bankBalanceReferences?.[r.account.id]?.balanceType!=='OTHR').reduce((n,r)=>n+r.view.real,0);
  const selectable=section==='estimate'?budgetRows:rows;
  const preferred=prefs.mainAccountId&&checkingRows.some(r=>r.account.id===prefs.mainAccountId&&r.account.type==='checking')?prefs.mainAccountId:checkingRows[0]?.account.id;
  const scope=accountScope(rows.map(r=>r.account.id),preferred,selected);const estimateScope=accountScope(budgetRows.map(r=>r.account.id),preferred,scope);
  const active = selectable.find(row => row.account.id === (section==='estimate'?estimateScope:scope)) ?? selectable[0];
  const saveLocal=async(fn:(r:LiveRepository)=>Promise<void>,message:string,bank=false,share=true)=>{
    const lane=lifecycle.current;if(!lane||(!bank&&busy.current))return false;
    beginLocal();closeFeedback();
    try {
      // Do not leave an old launcher snapshot visible across a committed
      // mutation whose local re-read might fail (notably hideAmounts).
      await trackWidget(invalidateDonutWidget());
      const result=await lane.mutate(async r=>{
        if(lifecycle.current!==lane)throw Error('Stockage local à réactualiser.');
        // Suspend within the mutation lane: a preceding action's publication
        // must not re-enable a stale alarm during this queued mutation.
        const suspended=await invalidatePocketReminders(false);
        if(!suspended&&mountedScreen.current)setReminderWarning(true);
        await fn(r);
      },bank?undefined:day);
      if(isNativeDatabaseFailure(result.mutationError)||isNativeDatabaseFailure(result.refreshError)){lastStorageIssue(result.mutationError??result.refreshError,'mutation',true);return result.applied;}
      if(result.refreshError){refreshNeeded.current=true;void invalidatePocketReminders();storageDiagnostic({phase:'refresh',kind:databaseFailure(result.refreshError)});setError(result.applied?'Enregistrement effectué. Actualisation locale en attente.':'Impossible d’actualiser les données locales.');return result.applied;}
      if(result.dayChanged){setNotice('Nouvelle journée : vérifie puis confirme à nouveau.');return false;}
      if(!result.applied){const e=result.mutationError;const raw=e instanceof Error?e.message:'';if(/NativeDatabase|NativeStatement|SQLiteErrorException|SQLITE_|database is locked/i.test(raw)){storageDiagnostic({phase:'mutation',kind:databaseFailure(e)});setError(UNCERTAIN_STORAGE_MESSAGE);}else setError(raw||'Échec de l’enregistrement.');return false;}
      if(!bank){setNotice(message);if(share)triggerShare();}return true;
    }finally{endLocal();}
  };
  const save:Save=(fn,message)=>saveLocal(fn,message);
  const publishRichAccount=async(scope:RichScope,service:DirectService,accounts:string,automatic:boolean,background:boolean)=>{
   const lane=lifecycle.current;if(!lane||busy.current||pullInFlight.current||autoFlight.current||bankWorking)throw Error('Actualisation en cours.');
   beginLocal();closeFeedback();try{return await lane.refreshAndAccess(async fresh=>{if(lifecycle.current!==lane||fresh.day!==today())throw Error('Nouvelle journée : actualise Alfred puis réessaie.');return publishChatGptRich(fresh,scope,service,accounts,automatic,background);});}catch(e){if(isNativeDatabaseFailure(e)){lastStorageIssue(e,'refresh');throw Error(OPEN_STORAGE_MESSAGE);}throw e;}finally{endLocal();}
  };
  const applyRichChange=async(scope:RichScope,cmd:RequestedCommand,service:DirectService,batchCapable:boolean,selection:readonly string[]=[],publication?:RichPublicationDetails)=>saveLocal(async r=>{
   const fresh={data:await r.loadAll(),prefs:budgetPrefs(await r.getPreferencesJson()),day:parisBudgetDay()};
   if(isBatch(cmd)){if(!batchCapable)throw Error('Lot incompatible.');const action=await validateChatGptBatch(fresh,scope,cmd,true,service,selection,publication);await action.run(r,selection);}
   else{const action=await validateChatGptCommand(fresh,scope,cmd,true,service,batchCapable,publication);await action.run(r);}
  },'Modification ChatGPT enregistrée. Aucun mouvement bancaire.',false,false);
  const shared=active&&data&&projection?{row:active,data,day,save,saving,projection}:null;
  const reminderRow=checkingRows.find(r=>r.account.id===reminderEditor?.accountId),reminderPocket=reminderRow?.view.pockets.find(p=>p.id===reminderEditor?.pocketId);
  const configureReminderSettings=async(enabled:boolean,lead:ReminderLead)=>{const lane=lifecycle.current;if(!enabled){const result=await configureReminders(false,lead,null);if(!result.enabled) {reminderEpoch.current++;setReminderWarning(false);triggerShare();}return result;}if(!lane)throw Error('Attends la fin de l’actualisation, puis réessaie.');return lane.access(async()=>{if(lifecycle.current!==lane||busy.current||refreshNeeded.current||!latestShareSnapshot.current)throw Error('Actualise Alfred avant d’activer les rappels.');const result=await configureReminders(true,lead,latestShareSnapshot.current);if(result.healthy){reminderEpoch.current++;setReminderWarning(false);}triggerShare();return result;});};
  const monthLabel=useMemo(()=>data&&projection?budgetHeaderMonth(data,day,prefs.paydaySchedule,projection):budgetMonthLabel(day,null),[data,day,prefs.paydaySchedule,projection]);
  const chooseScope=(id:string|null)=>{if(route.current.section!==section)return;route.current={...route.current,selected:id};setSelected(id);setReminderEditor(current=>current?.accountId===id?current:null);closeFeedback();};
  const homeScope=accountScope(visibleBudgetRows.map(r=>r.account.id),preferred,scope);
  const accountProps={rows,selected:scope,sync:pageSync,onPick:chooseScope};
  const currentTitle=tabs.find(x=>x.id===section)?.label??sections.find(x=>x.id===section)?.label??({menu:'Menu',estimate:'Estimer',plans:'Prévisions',settings:'Paramètres','budget-settings':'Réglages du budget','automatic-rules':'Règles automatiques','weather-settings':'Rythme et confort','chatgpt-connection':'Connexion ChatGPT',} as Record<string,string>)[section]??'Budget';
  const navigation=tabs;
  return <ThemeProvider value={themeValue}><AlfredSheets onVisibilityChange={setSheetOpen}><SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:prefs.lightTheme?'#f8fafc':'#0d0d1a'}}><StatusBar style={prefs.lightTheme?'dark':'light'}/>
    <PageTransition motion={pageMotion} reduceMotion={reduceNavigationMotion||keyboardOpen}><PullSurface style={{flex:1}} collapsable={false} pullTop={insets.top} pullEpoch={pullEpoch} pullEnabled={!!data&&!saving&&!keyboardOpen&&!pullRefreshing} onAlfredPull={e=>{if(e.nativeEvent.phase==='release'&&e.nativeEvent.armed){if(!saving&&!keyboardOpen)void refresh(true);else settlePull(false);}}}>
    <KeyboardScroll ref={scroll} style={{flex:1}} contentContainerStyle={[s.page,{paddingTop:PAGE_CONTENT_TOP,paddingBottom:keyboardOpen?24:(isPrimary?navHeight+34:24)+insets.bottom}]} keyboardShouldPersistTaps="handled" overScrollMode="never" bounces={false} {...navigationVisibility.handlers} onScroll={e=>{if(route.current.section!==section)return;titleBackdrop.scroll(e.nativeEvent.contentOffset.y);navigationVisibility.handlers.onScroll?.(e)}}
      accessibilityActions={[{name:"refresh",label:"Synchroniser les comptes bancaires"},...(isPrimary&&profile.hideNavOnScroll?[{name:"showNavigation",label:"Afficher la barre de navigation"}]:[])]} onAccessibilityAction={e=>{if(e.nativeEvent.actionName==="refresh"&&!saving)void refresh(true);else if(e.nativeEvent.actionName==="showNavigation")navigationVisibility.reveal();}}>
      {!data&&(bootError?<Card title="Stockage indisponible"><Text accessibilityRole="alert">{bootError}</Text><Button label="Réessayer" disabled={saving} onPress={()=>{void initialize()}}/></Card>:<Text>Ouverture…</Text>)}
      {!!data&&!complete&&<Card><Text style={s.warn} accessibilityRole="alert">Certains comptes ne peuvent pas être évalués à la date actuelle du téléphone. Les totaux et prévisions globaux sont masqués. Vérifie la date et l’heure de l’appareil ; aucune donnée bancaire n’est supprimée.</Text>{data.accounts.filter(a=>projection?.unavailableAccountIds.has(a.id)&&!(prefs.hiddenAccountIds??[]).includes(a.id)).map(a=><Text key={a.id}>{a.name} · indisponible</Text>)}</Card>}
      {reminderWarning&&<Card><Text accessibilityRole="alert" style={s.warn}>Les rappels d’échéance n’ont pas pu être actualisés. Vérifie Menu → Paramètres → Notifications.</Text></Card>}
      {widgetWarning&&<Card><Text accessibilityRole="alert" style={s.warn}>Le widget Android n’a pas confirmé sa mise à jour. Vérifie son affichage sur le lanceur ; retire-le si des montants sensibles restent visibles.</Text></Card>}
      {section==='home'&&data&&portfolio&&projection&&distribution&&<>{complete&&!rows.length?<Card><EmptyState>Connecte ta banque pour commencer.</EmptyState><Button label="Connecter une banque" disabled={saving} onPress={()=>navigate('accounts')}/></Card>:<><BudgetDonut data={data} day={day} prefs={prefs} save={save} saving={saving} portfolio={portfolio} visibleRows={visibleBudgetRows} projection={projection} metrics={metrics} distribution={distribution} complete={complete} selected={homeScope} sync={pageSync} onPick={chooseScope}/><AccountCard title="Transactions récentes" rows={visibleBudgetRows} selected={homeScope} sync={pageSync} onPick={chooseScope} renderPage={id=>{const txs=id?recentByAccount.get(id)??[]:[];return <List><OperationRows rows={visibleBudgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs} txs={txs.slice(0,prefs.transLimit??5)} pendingRows={pendingRecent}/>{!txs.length&&<EmptyState>Aucune transaction.</EmptyState>}<Link label="Tout afficher" run={()=>navigate('operations',id)}/></List>;}}/></>}</>}
      {section==='accounts'&&data&&<Card title="Mes comptes">
          {complete&&!rows.length&&<Text style={s.note}>Connecte ta banque ci-dessous pour commencer.</Text>}
          {checkingRows.filter(x=>!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><ListRow key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><View style={{flex:1,minWidth:0}}><Text style={s.label}>{x.account.name}</Text>{pocketSubtitle(x.view.pockets)&&<Text style={s.muted}>{pocketSubtitle(x.view.pockets)}</Text>}{x.account.excludedFromBudget&&<Text style={s.muted}>{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?'Solde bancaire · hors budget':'Hors budget'}</Text>}</View><Text style={s.amount}>{formatEUR(data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?x.view.real:x.view.unallocatedCents)}</Text><Text>›</Text></ListRow>)}
          {!!savingsRows.length&&<><View style={s.row}><CardTitle>Épargne réelle</CardTitle>{complete&&<Text style={s.amount}>{formatEUR(displayedSavings)}</Text>}</View>{savingsRows.filter(x=>!duplicateSavings.has(x.account.id)&&!(prefs.hiddenAccountIds??[]).includes(x.account.id)).map(x=><ListRow key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><Text style={{flex:1}}>{x.account.name}{data.bankBalanceReferences?.[x.account.id]?.balanceType==='OTHR'?' · hors total':''}</Text><Text style={s.amount}>{formatEUR(x.view.real)}</Text><Text>›</Text></ListRow>)}</>}
          {rows.some(x=>(prefs.hiddenAccountIds??[]).includes(x.account.id)||duplicateSavings.has(x.account.id))&&<><ListRow accessibilityRole="button" accessibilityState={{expanded:showHidden}} onPress={()=>setShowHidden(v=>!v)}><Text style={{flex:1}}>Comptes masqués ou doublons exclus</Text><Text>{showHidden?'▴':'▾'}</Text></ListRow>{showHidden&&rows.filter(x=>(prefs.hiddenAccountIds??[]).includes(x.account.id)||duplicateSavings.has(x.account.id)).map(x=><ListRow key={x.account.id} accessibilityRole="button" onPress={()=>setAccountSheetId(x.account.id)}><BankLogo institution={x.account.id.startsWith('eb:')?x.account.institution:undefined} brands={bankBrands}/><Text style={{flex:1}}>{x.account.name}</Text><Text>›</Text></ListRow>)}</>}
        </Card>}
      {/* Keep the same banking component mounted across navigation, including a consent round-trip. */}
      {data&&repo.current&&<View style={{display:section==='accounts'?'flex':'none'}}><LiveBankPanel onSuccessfulImport={triggerShare} onBankActivity={setBankWorking} refreshRef={bankRefresh} onReturn={()=>navigate('accounts')} onSyncError={setLastError} onBrands={setBankBrands} visible={section==='accounts'} localAccess={async fn=>{const lane=lifecycle.current;if(!lane)throw Error(OPEN_STORAGE_MESSAGE);try{return await lane.access(fn);}catch(e){if(isNativeDatabaseFailure(e)){lastStorageIssue(e,"refresh");throw Error(OPEN_STORAGE_MESSAGE);}throw e;}}} commit={async statement=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importStatement(statement);},'Relevé bancaire actualisé.',true);return ok?n:null;}} commitHistory={async (statement,mode)=>{let n=0;const ok=await saveLocal(async r=>{n=await r.importHistorical(statement,mode);},mode==='custom'?'Historique importé. Solde et budget actuels inchangés.':'Lecture partielle importée. Dernier solde conservé.',true);return ok?n:null;}} locked={saving}/></View>}
      {data&&section!=='home'&&!['menu','settings','plans','budget-settings','weather-settings','accounts','automatic-rules','chatgpt-connection'].includes(section)&&!active&&<Card><Text>Aucun compte pour le moment.</Text><Button label="Connecter une banque" disabled={saving} onPress={()=>navigate('accounts')}/></Card>}
      {section==='pockets'&&data&&checkingRows.length===0&&<Card><Text>Aucun compte courant pour les pochettes.</Text><Link label="Connecter une banque" run={()=>navigate('accounts')}/></Card>}
      {section==='pockets'&&data&&projection&&checkingRows.length>0&&<AccountCard rows={checkingRows} selected={checkingRows.some(r=>r.account.id===scope)?scope:preferred} sync={pageSync} onPick={chooseScope} renderPage={id=>{const row=checkingRows.find(r=>r.account.id===id);return row?<PocketList key={'pockets:'+id} row={row} data={data} day={day} save={save} savePresentation={(fn,message)=>saveLocal(fn,message,false,false)} saving={saving} prefs={prefs} projection={projection}/>:null;}}/>}
      {section==='automatic-rules'&&data&&projection&&matching&&<><AccountCard title="Classement automatique" {...accountProps} renderPage={id=><AutomaticMatching key={id} data={data} rows={rows} day={day} prefs={prefs} save={save} saving={saving} scope={id} presentation={matching} projection={projection}/>}/><AccountCard title="Déplacements internes" {...accountProps} renderPage={id=><List>{rows.filter(r=>r.account.id===id).map(row=><BankRules key={row.account.id} row={row} data={data} day={day} save={save} saving={saving}/>)}</List>}/></>}
      {section==='operations'&&shared&&<AccountCard title="Relevé" {...accountProps} renderPage={id=><List key={id}><BankReviewNotice data={shared.data} scope={id} save={save} saving={saving} openAccounts={()=>navigate('accounts',id)}/><History key={id} {...shared} rows={rows} prefs={prefs} scope={id}/></List>}/>}
      {section==='estimate'&&data&&budgetRows.length>0&&<AccountCard title="Estimer une dépense" rows={budgetRows} selected={estimateScope} sync={pageSync} onPick={chooseScope} renderPage={id=><ExpenseEstimator data={data} rows={budgetRows} day={day} accountId={id} saving={saving} goal={prefs.dailyGoalEuros} schedule={prefs.paydaySchedule} unit={id?accountRhythm(prefs,id):prefs.budgetRhythm} thresholds={prefs.weatherThresholds} operationRules={prefs.operationRules} projection={projection??undefined}/>}/>}
      {section==='menu'&&([['Mon budget',[['operations','Opérations','statement'],['automatic-rules','Règles automatiques','sync']]],['Outils',[['estimate','Estimer','abacus']]],['Organisation',[['budget-settings','Réglages du budget','budgetPie'],['weather-settings','Rythme et confort','navBudget'],['accounts','Comptes','bank'],['chatgpt-connection','Connexion ChatGPT','chatGpt'],['settings','Paramètres','settings']]]] as [string,[NavSection,string,IconName][]][]).map(([title,items])=><Card key={title}><CardTitle>{title}</CardTitle>{items.map(([id,label,icon])=><ListRow key={id} accessibilityRole="button" onPress={()=>navigate(id)}><Icon name={icon}/><Text style={[s.label,{flex:1}]}>{label}</Text><Text>›</Text></ListRow>)}</Card>)}
      {section==='chatgpt-connection'&&snapshot&&<ChatGptConnector snapshot={snapshot} saving={saving||pullRefreshing||bankWorking||autoSharing} shareRevision={shareRevision} publishRich={publishRichAccount} applyChange={applyRichChange} afterReceipt={triggerShare} appLink={chatGptLink?.link} consumeAppLink={link=>setChatGptLink(p=>p?.link===link?null:p)}/>}
      {section==='settings'&&<><DisplaySettings profile={profile} saving={saving} save={save}/><ReminderSettingsPanel snapshot={snapshot} saving={saving} configure={configureReminderSettings}/><Text style={[s.muted,{textAlign:'center'}]}>Alfred {Constants.nativeAppVersion??Constants.expoConfig?.version??''}</Text></>}
      {section==='plans'&&data&&<AccountCard title="Revenus et dépenses prévus" {...accountProps} renderPage={id=>{const filtered=rows.filter(r=>r.account.id===id);return <List><PlannedFlows key={id} data={data} rows={filtered} day={day} save={save} saving={saving} prefs={prefs}/><LegacyPlans data={data} rows={filtered} save={save} saving={saving}/></List>;}}/>}
      {section==='forecast'&&data&&projection&&total&&<AnalysisCycles data={data} day={day} prefs={prefs} projection={projection} portfolio={total} rows={checkingRows} save={save} saving={saving} onPlans={()=>navigate('plans',estimateScope)}/>}
      {section==='forecast'&&data&&projection&&total&&complete&&<AccountCard title="Prévisionnel · disponible par cycle" rows={budgetRows} selected={estimateScope} sync={pageSync} onPick={chooseScope} renderPage={id=><Outlook data={data} save={save} saving={saving} prefs={prefs} account={id} forecast={forecast}/>}/>}
      {section==='weather-settings'&&<WeatherSettings prefs={prefs} save={save} saving={saving} rows={budgetRows} selected={estimateScope} onPick={chooseScope} sync={pageSync}/>}
       {section==='budget-settings'&&data&&<><SalaryPanel rows={budgetRows} data={data} day={day} save={save} saving={saving} prefs={prefs}/><DailyGoalSettings prefs={prefs} save={save} saving={saving}/></>}
    </KeyboardScroll></PullSurface></PageTransition>
    <PageTopBar title={section==='home'?monthLabel:currentTitle} topInset={insets.top} leftInset={insets.left} rightInset={insets.right} backdrop={titleBackdrop} reduceMotion={reduceNavigationMotion} onBack={isPrimary?undefined:back} onMenu={section==='menu'?undefined:()=>navigate('menu')} blocked={keyboardOpen||sheetOpen||pullRefreshing} hidden={keyboardOpen}/>
    {Platform.OS==='android'&&!keyboardOpen&&!sheetOpen&&<SystemNavigationShade bottomInset={insets.bottom} light={!!prefs.lightTheme}/>}
    {isPrimary&&!keyboardOpen&&<NavigationTabs tabs={navigation} active={section} hidden={navigationVisibility.hidden} height={navHeight} reduceMotion={reduceNavigationMotion} hideLabels={!!prefs.hideNavLabels} bottomInset={insets.bottom} light={!!prefs.lightTheme} renderIcon={(id,selected)=><NavIcon id={id} color={selected?accentColor(!!prefs.lightTheme):prefs.lightTheme?'#64748b':'#aaaabd'}/>} onPick={tabTo} onHeight={setNavHeight}/>}
    {!!lastError&&!error&&<View style={[s.errorRecall,{bottom:keyboardOpen?12:(isPrimary?navHeight+25:12)+insets.bottom}]}><Pressable accessibilityRole="button" accessibilityLabel="Consulter la dernière erreur" onPress={()=>showAlfredMessage('Dernière erreur',prefs.hideAmounts?maskMoneyText(lastError):lastError,[{text:'Effacer',onPress:()=>setLastError('')},{text:'Fermer',style:'cancel'}])} style={s.recallButton}><Text style={{color:'#ffe1a0',fontWeight:'700'}}>!</Text></Pressable></View>}
    {section==='accounts'&&data&&accountSheetId&&rows.find(r=>r.account.id===accountSheetId)&&<AccountDetails key={accountSheetId} row={rows.find(r=>r.account.id===accountSheetId)!} data={data} day={day} save={save} saving={saving} prefs={prefs} rows={rows} close={()=>setAccountSheetId(null)}/>}
    {section==='pockets'&&data&&projection&&reminderRow&&reminderPocket&&<PocketEditor key={'reminder:'+reminderRow.account.id+':'+reminderPocket.id} row={reminderRow} data={data} day={day} save={save} saving={saving} prefs={prefs} projection={projection} pocket={reminderPocket} close={()=>setReminderEditor(null)} remove={async()=>{if(await save(r=>r.removeCreated('pocket',reminderRow.account.id,reminderPocket.id),'Pochette supprimée, opérations conservées.'))setReminderEditor(null);}}/>}
    <AlfredMessageHost feedback={(error||warning||notice)?<AlertPanel kind={error?'error':warning?'warning':'notice'} message={error||warning||notice} close={closeFeedback}/>:<CentralRefreshLoader loading={saving&&!pullRefreshing&&!sheetOpen} reduceMotion={reduceNavigationMotion}/>}/>

    <PullLoader loading={pullRefreshing} top={insets.top}/>
  </SafeAreaView></AlfredSheets></ThemeProvider>;

}
export default function App() { return <SafeAreaProvider><Screen /></SafeAreaProvider>; }
const s = StyleSheet.create({
 
 
 
 
 budgetMetrics:{flexDirection:'row',alignItems:'center',gap:10},
 budgetWeatherMetric:{flex:1,flexDirection:'row',gap:8,alignItems:'center',minHeight:44},
 budgetPayMetric:{flex:1,gap:3,justifyContent:'center',minHeight:44},
 metricDivider:{width:1,alignSelf:'stretch',backgroundColor:'#3e3d50'},
 ruleLegend:{gap:0},legendChevron:{fontSize:20,color:'#b0b0c2'},
 budgetTotals:{paddingTop:10},
 
 homeRowIcon:{width:36,height:36,borderRadius:11,backgroundColor:'#222238',alignItems:'center',justifyContent:'center'},
 iconButton:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#222238',borderRadius:10},iconSelected:{borderWidth:2,borderColor:'#818cf8'},swatch:{width:34,height:34,borderRadius:17},
 
  entry:{gap:6,paddingTop:6},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  
   active:{backgroundColor:'#292843',borderColor:'#818cf8'},
  
  
  
   
  errorRecall:{position:'absolute',right:16,zIndex:30},recallButton:{minWidth:44,minHeight:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#403222',elevation:5},
  heroAmount:{color:'#ebebf4',fontSize:40,fontWeight:'800',fontVariant:['tabular-nums']},heroSub:{color:'#b0b0c2',fontSize:13},
  
  muted:{color:'#b0b0c2',fontSize:12},listItem:{gap:6},
  
  
  page: { padding: 16, gap: 16, paddingBottom:24 }, 
   note: { color: '#b0b0c2', lineHeight: 21 },
  heading: { fontSize: 18, fontWeight: '700', color: '#ebebf4' }, 
  field: { gap: 6 }, label: { fontWeight: '600' }, input: { borderWidth: 1, borderColor: '#64647d', color: '#ebebf4', padding: 12, borderRadius: 7 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }, amount: { fontWeight: '700',fontVariant:['tabular-nums'] },
  
  warn: { color: '#ffe1a0', backgroundColor: '#403222', padding: 10, borderRadius: 6 },
});
