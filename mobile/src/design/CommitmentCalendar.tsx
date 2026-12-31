import React,{useMemo,useState} from 'react';
import {Card,List,ListRow,EmptyState} from './components';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {Icon} from './PocketIcons';
import {pocketColor,pocketSymbol} from './pocketAppearance';
import {PAGINATION_DOT,PAGINATION_STEP} from './carouselGeometry';
import {calendarEntries,calendarGrid,defaultCalendarDate,calendarTotals,duesByDate,validCalendarMonth,type CalendarAccount,type CalendarDue} from './commitmentCalendar';
import type {AlfredData} from '../data/repositories';
import type {BudgetProjection} from '../data/bankPending';
import {monthText,months} from './dateSelectors';
import {addMonths} from '../domain/dates';
import {formatEUR} from '../domain/money';
import {weekNames} from '../domain/calendar';

const weekdays=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const frequencies={weekly:'Hebdomadaire',monthly:'Mensuel',yearly:'Annuel'};
const arrow={width:44,minHeight:44,alignItems:'center' as const,justifyContent:'center' as const};
function humanDate(date:string){return weekNames[new Date(date+'T00:00:00Z').getUTCDay()]+' '+Number(date.slice(8))+' '+months[Number(date.slice(5,7))-1]!.toLowerCase()+' '+date.slice(0,4);}
/** Month pagination is independent of account pagination. Twelve stationary
 * markers identify the month of the displayed year; arrows cross years. */
export function CommitmentCalendar({rows,forecastRows,data,projection,day,month,onMonth,onEdit,saving=false}:{rows:readonly CalendarAccount[];forecastRows:readonly CalendarAccount[];data:AlfredData;projection?:BudgetProjection;day:string;month:string;onMonth:(month:string)=>void;onEdit:(due:CalendarDue)=>void;saving?:boolean}){
 const {light}=usePresentation(),dues=useMemo(()=>calendarEntries(rows,forecastRows,data,month,day,projection),[rows,forecastRows,data,month,day,projection]),grid=useMemo(()=>calendarGrid(month),[month]),byDate=useMemo(()=>duesByDate(dues),[dues]);
 const color=(d:CalendarDue)=>d.kind==='pocket'?pocketColor(d.pocket):d.plan.kind==='income'?(light?'#047857':'#34d399'):(light?'#b91c1c':'#f87171');
 const [selection,setSelection]=useState<{month:string;date:string}|null>(null);
 const selected=selection?.month===month?selection.date:defaultCalendarDate(month,day,dues),items=byDate.get(selected)??[],totals=calendarTotals(items);
 const prev=addMonths(month,-1),next=addMonths(month,1),monthIndex=Number(month.slice(5))-1;
 const pickMonth=(nextMonth:string)=>{if(validCalendarMonth(nextMonth)){setSelection(null);onMonth(nextMonth);}};
 return <Card title="Échéances">
  <View style={{gap:4}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
   <Pressable accessibilityRole="button" accessibilityLabel="Mois précédent" disabled={!validCalendarMonth(prev)} accessibilityState={{disabled:!validCalendarMonth(prev)}} style={arrow} onPress={()=>pickMonth(prev)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:validCalendarMonth(prev)?1:.25}}>‹</Text></Pressable>
   <Text accessibilityRole="header" style={{flex:1,textAlign:'center',fontSize:19,fontWeight:'700'}}>{monthText(month)}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Mois suivant" disabled={!validCalendarMonth(next)} accessibilityState={{disabled:!validCalendarMonth(next)}} style={arrow} onPress={()=>pickMonth(next)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:validCalendarMonth(next)?1:.25}}>›</Text></Pressable>
  </View><View accessible={false} importantForAccessibility="no-hide-descendants" style={{flexDirection:'row',gap:PAGINATION_STEP-PAGINATION_DOT,justifyContent:'center'}}>{Array.from({length:12},(_,i)=><View key={i} style={{width:PAGINATION_DOT,height:PAGINATION_DOT,borderRadius:4,backgroundColor:i===monthIndex?'#818cf8':'#64647d'}}/>)}</View></View>
  <View style={{flexDirection:'row',marginTop:4}}>{weekdays.map(w=><Text key={w} style={{flex:1,minWidth:0,textAlign:'center',color:'#b0b0c2',fontSize:12}}>{w}</Text>)}</View>
  <View style={{gap:3}}>{Array.from({length:grid.length/7},(_,week)=><View key={week} style={{flexDirection:'row',alignItems:'stretch',gap:2}}>{grid.slice(week*7,week*7+7).map(cell=>{
   const due=cell.inMonth?byDate.get(cell.date)??[]:[],active=cell.date===selected&&cell.inMonth;
   return <Pressable key={cell.date} accessibilityRole="button" accessibilityLabel={humanDate(cell.date)+(due.length?' · '+due.length+' échéance'+(due.length>1?'s':''):'')+(cell.inMonth?'':' · hors du mois')} accessibilityState={{selected:active,disabled:!cell.inMonth}}
     disabled={!cell.inMonth} onPress={()=>setSelection({month,date:cell.date})}
     style={{flex:1,minWidth:0,minHeight:44,borderRadius:9,borderWidth:active?1.5:1,borderColor:active?'#818cf8':'transparent',backgroundColor:active?'#292843':'transparent',alignItems:'center',justifyContent:'center',paddingVertical:4,gap:3}}>
    <Text style={{fontWeight:active?'700':'500',color:cell.inMonth?'#ebebf4':'#64647d'}}>{Number(cell.date.slice(8))}</Text>
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{minHeight:6,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:2,flexWrap:'wrap',maxWidth:'100%'}}>{due.map(d=><View key={d.id} style={{width:5,height:5,borderRadius:3,backgroundColor:color(d)}}/>)}</View>
   </Pressable>;
  })}</View>)}</View>
  <View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:6,flexWrap:'wrap'}}><Text accessibilityRole="header" style={{flex:1,fontWeight:'700',textTransform:'capitalize'}}>{humanDate(selected)}</Text>
   {totals.hasIncome?<View style={{alignItems:'flex-end'}}><Text style={{fontWeight:'700',color:'#34d399'}}>Entrées : {formatEUR(totals.income)}</Text>{totals.hasExpense&&<Text style={{fontWeight:'700'}}>Sorties : {formatEUR(totals.expense)}</Text>}</View>:<Text style={{fontWeight:'700',fontSize:18,fontVariant:['tabular-nums']}}>{totals.hasForecast?'Sorties : ':''}{formatEUR(totals.expense)}</Text>}
  </View>
  <List>{items.length?items.map(d=>{
   const name=d.kind==='pocket'?d.pocket.name:d.plan.label;
   const descriptor=d.kind==='pocket'?frequencies[d.frequency]:(d.plan.kind==='income'?'Revenu':'Dépense')+' · '+(d.settled?'Rapprochée':d.date<day?'En retard':'Prévue');
   const amount=d.kind==='forecast'&&d.plan.kind==='income'?'+'+formatEUR(d.amountCents):formatEUR(d.amountCents);
   const icon=d.kind==='pocket'?pocketSymbol(d.pocket):d.plan.kind==='income'?'coins':'receipt';
   return <ListRow key={d.id} disabled={saving} accessibilityLabel={(d.kind==='forecast'&&d.settled?'Consulter ':'Modifier ')+name+' · '+d.accountName+' · '+descriptor+' · '+amount} onPress={()=>onEdit(d)}>
    <View accessible={false} style={{width:42,height:42,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#222238',borderColor:color(d),borderWidth:1}}><Icon name={icon} color={color(d)}/></View>
    <View style={{flex:1,minWidth:0}}><Text style={{fontWeight:'700'}}>{name}</Text><Text style={{color:'#b0b0c2',fontSize:12}}>{d.accountName} · {descriptor}</Text></View>
    <Text style={{fontWeight:'700',color:d.kind==='forecast'?color(d):undefined}}>{amount}</Text><Text style={{color:'#b0b0c2'}}>›</Text>
   </ListRow>;
  }):<EmptyState>Aucune échéance ce jour.</EmptyState>}</List>
  <Text style={{fontSize:12,color:'#b0b0c2'}}>Dates et tarifs configurés ; rapprochements indiqués pour les prévisions.</Text>
 </Card>;
}
