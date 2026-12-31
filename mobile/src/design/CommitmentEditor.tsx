import React,{useState,useRef} from 'react';
import {type Pocket} from '../domain/types';
import {addDays,isCivilDate} from '../domain/dates';
import {frenchDate} from '../domain/calendar';
import {formatEUR} from '../domain/money';
import {readCents} from '../data/reservation';
import {commitmentRate,nextCommitmentDue,validateCommitment} from '../data/commitments';
import {BottomSheet} from './AlertPanel';
import {DateSelector} from './DateSelector';
import {Selector} from './Selectors';
import {Button,ListRow,Field,Link} from './components';
import {Text,View} from './nativeTheme';

type Commitment=NonNullable<Pocket['commitment']>;
type RateDraft={id:number;from:string;amount:string;locked:boolean};
const labels={weekly:'Hebdomadaire',monthly:'Mensuel',yearly:'Annuel'} as const;
const units={weekly:'semaines',monthly:'mois',yearly:'ans'} as const;
const euroInput=(n:number)=>(n/100).toFixed(2).replace('.',',');
const dueText=(due:ReturnType<typeof nextCommitmentDue>)=>due?frenchDate(due.date)+' · '+(due.amountCents===null?'Tarif non défini':formatEUR(due.amountCents)):'Aucune échéance à venir';

/** The nested sheet changes a draft only; the parent pocket save is the single
 * persistence point. Existing effective dates stay immutable. */
export function CommitmentSettings({value,original,budget,frequency,day,saving,set}:{value?:Commitment|null;original?:Commitment;budget:string;frequency:Commitment['frequency'];day:string;saving:boolean;set:(v:Commitment|null)=>void}){
 const [open,setOpen]=useState(false);
 const due=value?nextCommitmentDue(value,day):null;
 return <><ListRow disabled={saving} onPress={()=>setOpen(true)}><View style={{flex:1,gap:3}}><Text style={{fontWeight:'600'}}>Échéances et tarifs</Text><Text style={{color:'#b0b0c2'}}>{value?dueText(due):'Facultatif'}</Text></View><Text>›</Text></ListRow>
 {open&&<CommitmentEditor value={value??original} original={original} budget={budget} frequency={frequency} day={day} saving={saving} close={()=>setOpen(false)} apply={v=>{set(v);setOpen(false)}}/>}</>;
}

export function CommitmentEditor({value,original,budget,frequency,day,saving,close,apply}:{value?:Commitment;original?:Commitment;budget:string;frequency:Commitment['frequency'];day:string;saving:boolean;close:()=>void;apply:(v:Commitment|null)=>void}){
 const [firstDue,setFirstDue]=useState(value?.firstDue??day),[cadence,setCadence]=useState(value?.frequency??frequency),[interval,setInterval]=useState(String(value?.interval??1)),[endDate,setEndDate]=useState(value?.endDate??'');
 const id=useRef(value?.rates.length??1);
 const [rates,setRates]=useState<RateDraft[]>(()=>value?value.rates.map((r,i)=>({id:i,from:r.from,amount:euroInput(r.amountCents),locked:!!original?.rates.some(old=>old.from===r.from&&old.from<=day)})):[{id:0,from:day,amount:budget,locked:false}]);
 const cadenceLocked=!!original&&original.firstDue<=day, endLocked=!!original?.endDate&&original.endDate<day;
 const update=(key:number,patch:Partial<RateDraft>)=>setRates(old=>old.map(r=>r.id===key&&!r.locked?{...r,...patch}:r));
 const parsed=rates.map(r=>({from:r.from,amountCents:readCents(r.amount)}));
 let validated:Commitment|null=null,error='';
 try{
  if(parsed.some(r=>r.amountCents===null))throw Error('Renseigne tous les montants de tarif.');
  if(!/^\d+$/.test(interval))throw Error('La fréquence doit être un nombre entier.');
  const proposal:Commitment={...value,kind:value?.kind??'other',firstDue,frequency:cadence,interval:Number(interval),endDate:endDate||undefined,rates:parsed.map(r=>({from:r.from,amountCents:r.amountCents!})).sort((a,b)=>a.from.localeCompare(b.from))};
  validateCommitment(proposal);validated=proposal;
 }catch(e){error=e instanceof Error?e.message:'Échéances invalides.';}
 const current=validated?commitmentRate(validated,day):null;
 const due=validated?nextCommitmentDue(validated,day):null;
 const nextRate=validated?.rates.find(r=>r.from>day&&(!validated.endDate||r.from<=validated.endDate));
 const addRate=()=>{const last=rates.reduce((d,r)=>r.from>d&&isCivilDate(r.from)?r.from:d,day);if(last>='2199-12-31')return;setRates(old=>[...old,{id:id.current++,from:addDays(last,1),amount:old.at(-1)?.amount??budget,locked:false}]);};
 return <BottomSheet title="Échéances et tarifs" close={close} dismissible={!saving}>
 <Text style={{color:'#b0b0c2'}}>Alfred anticipe les prélèvements et ajuste les réserves. Aucun débit n’est créé.</Text>
 {cadenceLocked?<><ListRow><Text style={{flex:1}}>Première échéance</Text><Text>{frenchDate(firstDue)}</Text></ListRow><ListRow><Text style={{flex:1}}>Fréquence</Text><Text>{labels[cadence]} · tous les {interval} {units[cadence]}</Text></ListRow></>:<>
 <DateSelector label="Première échéance" value={firstDue} set={setFirstDue} min={day} max="2199-12-31" disabled={saving}/>
 <Selector label="Fréquence des prélèvements" value={cadence} choices={Object.entries(labels).map(([v,label])=>({value:v as Commitment['frequency'],label}))} set={setCadence} disabled={saving}/>
 <Field label={'Intervalle (en '+units[cadence]+')'} value={interval} set={setInterval} numeric/>
 </>}
 {endLocked?<ListRow><Text style={{flex:1}}>Dernière échéance autorisée</Text><Text>{frenchDate(endDate)}</Text></ListRow>:<DateSelector label="Date de fin (facultative, incluse)" value={endDate} set={setEndDate} min={day} max="2199-12-31" optional disabled={saving}/>}
 <Text style={{fontWeight:'700'}}>Tarifs successifs</Text>
 {rates.map((r,index)=><View key={r.id} style={{gap:6}}>
 {r.locked?<ListRow><View style={{flex:1}}><Text>{frenchDate(r.from)}</Text><Text style={{color:'#b0b0c2'}}>Tarif déjà effectif</Text></View><Text>{formatEUR(readCents(r.amount)!)}</Text></ListRow>:<>
 <DateSelector label="Date d’effet" value={r.from} set={from=>update(r.id,{from})} min={original&&original.firstDue<=day?addDays(day,1):day} max="2199-12-31" disabled={saving}/>
 <Field label="Tarif par prélèvement (€)" value={r.amount} set={amount=>update(r.id,{amount})} numeric monetary/>
 {rates.length>1&&<Link label={'Retirer ce tarif'+(index===0?' initial':'')} disabled={saving} run={()=>setRates(old=>old.filter(x=>x.id!==r.id))}/>}
 </>}
 </View>)}
 <Button label="＋ Ajouter un tarif futur" secondary disabled={saving} onPress={addRate}/>
 {!!validated&&<View style={{gap:4}}><Text>Tarif actuel : {current===null?(validated.endDate&&validated.endDate<day?'Terminé':'Non commencé'):formatEUR(current)}</Text><Text>Prochaine échéance : {dueText(due)}</Text>{nextRate&&<Text>Prochain tarif : {formatEUR(nextRate.amountCents)} le {frenchDate(nextRate.from)}</Text>}</View>}
 {!!error&&<Text accessibilityRole="alert" style={{color:'#f87171'}}>{error}</Text>}
 <Button label="Appliquer aux paramètres de la pochette" disabled={saving||!validated} onPress={()=>{if(validated)apply(validated)}}/>
 {value&&(!original||original.firstDue>day)&&<Button label="Retirer les échéances et tarifs" destructive disabled={saving} onPress={()=>apply(null)}/>}
 </BottomSheet>;
}
