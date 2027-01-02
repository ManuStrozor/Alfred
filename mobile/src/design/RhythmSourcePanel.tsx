import React,{useRef,useState} from 'react';
import {BottomSheet} from './AlertPanel';
import {Radio,Button} from './components';
import {Selector} from './Selectors';
import {Text,View} from './nativeTheme';
import type {BudgetRhythm} from '../data/dailyBudget';
import {scopeRhythmRate,type RhythmScope} from '../data/rhythmScope';
import {formatEUR} from '../domain/money';
type PocketOption={id:string;name:string;remaining:number};
type Props={accountName:string;initialPocketId:string|null;initialUnit:BudgetRhythm;pockets:readonly PocketOption[];scopeFor:(id:string|null)=>RhythmScope;comfort:string|null;saving:boolean;close:()=>void;persist:(id:string|null,unit:BudgetRhythm)=>Promise<boolean>};
/** The normal common panel always closes normally. An explicit source/unit
 * choice saves immediately, as before; an unused pocket chooser never writes. */
export function RhythmSourcePanel(props:Props){
 const [choosingPocket,setChoosingPocket]=useState(false),[working,setWorking]=useState(false),[error,setError]=useState('');
 const inFlight=useRef(false);
 const validPocket=(id:string|null)=>id!==null&&props.pockets.some(p=>p.id===id)?id:null;
 const target=validPocket(props.initialPocketId),mode=target||choosingPocket?'pocket':'account',unit=props.initialUnit;
 const scope=props.scopeFor(target),rate=mode==='pocket'&&!target?null:scopeRhythmRate(scope,unit),account=props.scopeFor(null);
 const locked=props.saving||working;
 const change=async(pocket:string|null,nextUnit:BudgetRhythm)=>{
  if(inFlight.current||props.saving||pocket!==null&&!validPocket(pocket))return;
  if(pocket===target&&nextUnit===unit)return;
  inFlight.current=true;setWorking(true);setError('');
  try{if(await props.persist(pocket,nextUnit)){if(pocket)setChoosingPocket(false);}else setError('Rythme non enregistré. Réessaie.');}
  catch{setError('Rythme non enregistré. Réessaie.');}
  finally{inFlight.current=false;setWorking(false);}
 };
 const chooseAccount=()=>{if(inFlight.current||props.saving)return;setChoosingPocket(false);void change(null,unit);};
 const choosePocket=()=>{if(!inFlight.current&&!props.saving&&props.pockets.length)setChoosingPocket(true);};
 return <BottomSheet title="Rythme budgétaire" close={props.close}>
  <Text style={{textAlign:'center',fontWeight:'700'}}>{props.accountName}</Text>
  <Text style={{fontWeight:'600'}}>Calculer le rythme sur</Text>
  <Radio label={'Reste disponible du compte · '+formatEUR(account.remaining)} selected={mode==='account'} disabled={locked} run={chooseAccount}/>
  <Radio label="Reste d’une pochette" selected={mode==='pocket'} disabled={locked||!props.pockets.length} run={choosePocket}/>
  {mode==='pocket'&&<Selector<string|null> label="Pochette" value={target} choices={props.pockets.map(p=>({value:p.id,label:p.name+' · '+formatEUR(p.remaining)}))} placeholder="Choisir une pochette" set={id=>{if(id)void change(id,unit);}} disabled={locked||!props.pockets.length}/>}
  <Text style={{fontWeight:'700'}}>Rythme : {rate===null?'—':formatEUR(rate)+' / '+(unit==='week'?'semaine':'jour')}</Text>
  {props.comfort&&<Text style={{color:'#b0b0c2'}}>Confort du compte : {props.comfort}</Text>}
  {target&&scope.initialPace===null&&scope.margin!==null&&scope.margin>=0&&<Text style={{color:'#b0b0c2'}}>Sans référence de départ pour cette pochette.</Text>}
  {mode==='account'&&scope.initialPace===null&&scope.margin!==null&&scope.margin>=0&&<Text style={{color:'#b0b0c2'}}>Pas de référence initiale positive pour ce compte.</Text>}
  {account.margin!==null&&account.margin<0&&<Text style={{color:'#f87171'}}>Le déficit réel du compte reste signalé.</Text>}
  <View style={{flexDirection:'row',gap:8}}>{(['day','week'] as const).map(x=><View key={x} style={{flex:1,minWidth:0}}><Button label={x==='day'?'Jour':'Semaine'} selected={unit===x} secondary disabled={locked} onPress={()=>{void change(target,x)}}/></View>)}</View>
  {!!error&&<Text accessibilityRole="alert" style={{color:'#f87171',textAlign:'center'}}>{error}</Text>}
 </BottomSheet>;
}
