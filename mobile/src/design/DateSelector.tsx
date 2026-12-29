import React,{useState} from 'react';
import {Keyboard} from 'react-native';
import {Text,View,Pressable} from './nativeTheme';
import {addMonths,isCivilDate} from '../domain/dates';
import {months,civilMonthGrid,dateAllowed,canMoveMonth,monthText,dateText,validMonth} from './dateSelectors';
import {parisBudgetDay} from '../data/localRefresh';
type Mode='date'|'month'|'day'|'annual';
type Props={label:string;value:string;set:(value:string)=>void;mode?:Mode;min?:string;max?:string;optional?:boolean;disabled?:boolean};
const button={minHeight:44,borderRadius:12,alignItems:'center' as const,justifyContent:'center' as const,backgroundColor:'#222238',padding:8};
function Option({label,run,selected=false,disabled=false,flex=false}:{label:string;run:()=>void;selected?:boolean;disabled?:boolean;flex?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={run} style={[button,flex&&{flex:1,minWidth:0},selected&&{borderWidth:1,borderColor:'#818cf8',backgroundColor:'#292843'},disabled&&{opacity:.35}]}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{textAlign:'center',fontWeight:selected?'700':'400'}}>{label}</Text></Pressable>;
}
export function DateSelector({label,value,set,mode='date',min,max,optional=false,disabled=false}:Props){
 const annual=mode==='annual',dayOnly=mode==='day',monthOnly=mode==='month',thisMonth=parisBudgetDay().slice(0,7);
 const initial=()=>annual?isCivilDate(value)?value.slice(0,7):'2000-01':(monthOnly?validMonth(value):isCivilDate(value))?value.slice(0,7):thisMonth;
 const [open,setOpen]=useState(false),[month,setMonth]=useState(initial),[page,setPage]=useState<'days'|'months'|'years'>('days'),[yearStart,setYearStart]=useState(0);
 const year=Number(month.slice(0,4));
 const pick=(v:string)=>{set(v);setOpen(false)};
 const start=()=>{Keyboard.dismiss();let k=initial();if(min&&k<min.slice(0,7))k=min.slice(0,7);if(max&&k>max.slice(0,7))k=max.slice(0,7);setMonth(k);setYearStart(Number(k.slice(0,4))-5);setPage(monthOnly||annual?'months':'days');setOpen(true)};
 const monthEnabled=(v:string)=>(!min||v>=min.slice(0,7))&&(!max||v<=max.slice(0,7));
 const yearEnabled=(y:number)=>(!min||y>=Number(min.slice(0,4)))&&(!max||y<=Number(max.slice(0,4)))&&y>=1&&y<=9999;
 const chooseMonth=(m:number)=>{const k=String(year).padStart(4,'0')+'-'+String(m).padStart(2,'0');if(monthOnly)pick(k);else{setMonth(k);setPage('days')}};
 const display=dayOnly?value?'Jour '+Number(value):'Choisir un jour':monthOnly?monthText(value):annual?isCivilDate(value)?Number(value.slice(8))+' '+months[Number(value.slice(5,7))-1]:'Choisir une date':dateText(value);
 return <View style={{gap:6}}><Text style={{fontWeight:'600'}}>{label}</Text>
 <Pressable accessibilityRole="button" accessibilityLabel={label+' : '+display} accessibilityState={{expanded:open,disabled}} disabled={disabled} onPress={()=>open?setOpen(false):start()} style={{...button,flexDirection:'row',justifyContent:'space-between',paddingHorizontal:12,borderWidth:1,borderColor:'#64647d'}}><Text style={{flex:1}}>{display}</Text><Text>▾</Text></Pressable>
 {open&&<View style={{backgroundColor:'#242435',borderRadius:14,borderWidth:1,borderColor:'#3e3d50',padding:8,gap:6}}>
 {dayOnly?<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{Array.from({length:31},(_,i)=><View key={i} style={{width:'13.1%',flexGrow:1}}><Option label={String(i+1)} selected={Number(value)===i+1} run={()=>pick(String(i+1))}/></View>)}</View>:<>
 {!annual&&<View style={{flexDirection:'row',gap:6,alignItems:'center'}}><Option label="‹" disabled={page==='years'?!yearEnabled(yearStart-1):!canMoveMonth(month,page==='days'?-1:-12,min,max)} run={()=>{if(page==='years')setYearStart(y=>y-12);else setMonth(addMonths(month,page==='days'?-1:-12))}}/><Option flex label={page==='days'?monthText(month):page==='years'?yearStart+' – '+(yearStart+11):String(year)} run={()=>{setYearStart(year-5);setPage(page==='days'?'months':page==='months'?'years':'months')}}/><Option label="›" disabled={page==='years'?!yearEnabled(yearStart+12):!canMoveMonth(month,page==='days'?1:12,min,max)} run={()=>{if(page==='years')setYearStart(y=>y+12);else setMonth(addMonths(month,page==='days'?1:12))}}/></View>}
 {annual&&page==='days'&&<Option label={months[Number(month.slice(5))-1]!+' ▾'} run={()=>setPage('months')}/>}
 {page==='years'?<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{Array.from({length:12},(_,i)=>yearStart+i).map(y=><View key={y} style={{width:'31%',flexGrow:1}}><Option label={String(y)} disabled={!yearEnabled(y)} selected={y===year} run={()=>{let k=String(y).padStart(4,'0')+month.slice(4);if(min&&k<min.slice(0,7))k=min.slice(0,7);if(max&&k>max.slice(0,7))k=max.slice(0,7);setMonth(k);setPage('months')}}/></View>)}</View>:page==='months'?<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{months.map((m,i)=><View key={m} style={{width:'31%',flexGrow:1}}><Option label={m} disabled={!monthEnabled(String(year).padStart(4,'0')+'-'+String(i+1).padStart(2,'0'))} selected={Number(month.slice(5))===i+1} run={()=>chooseMonth(i+1)}/></View>)}</View>:<><View style={{flexDirection:'row'}}>{['L','M','M','J','V','S','D'].map((d,i)=><View key={i} style={{flex:1,alignItems:'center'}}><Text style={{color:'#b0b0c2'}}>{d}</Text></View>)}</View>
 {Array.from({length:civilMonthGrid(month).length/7},(_,i)=><View key={i} style={{flexDirection:'row',gap:2}}>{civilMonthGrid(month).slice(i*7,i*7+7).map((d,n)=>d?<Option key={d} flex label={String(Number(d.slice(8)))} selected={value===d} disabled={!dateAllowed(d,min,max)} run={()=>pick(d)}/>:<View key={n} style={{flex:1}}/>)}</View>)}</>}
 </>}
 <View style={{flexDirection:'row',gap:6}}>{optional&&<Option flex label="Effacer" run={()=>pick('')}/>}<Option flex label="Annuler" run={()=>setOpen(false)}/></View>
 </View>}
 </View>;
}
