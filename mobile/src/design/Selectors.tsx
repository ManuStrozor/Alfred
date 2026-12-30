import React,{useState,type ReactNode} from 'react';
import {View,Text} from './nativeTheme';
import {BottomSheet} from './AlertPanel';
import {List,ListRow,EmptyState,SearchField} from './components';
export type SelectOption<T>={value:T;label:string;group?:string};
export function Selector<T>({label,value,choices,set,disabled=false,placeholder='Choisir'}:{label:string;value:T;choices:SelectOption<T>[];set:(v:T)=>void;disabled?:boolean;placeholder?:string}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const close=()=>{setOpen(false);setQuery('')};
 const visible=choices.filter(x=>(x.label+' '+(x.group??'')).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><ListRow accessibilityLabel={label+' : '+(choices.find(x=>x.value===value)?.label??placeholder)} disabled={disabled} onPress={()=>setOpen(true)}><Text style={{flex:1,fontWeight:'600'}}>{label}</Text><Text style={{flexShrink:1,textAlign:'right'}}>{choices.find(x=>x.value===value)?.label??placeholder} ›</Text></ListRow>{open&&<BottomSheet title={label} close={close} dismissible={!disabled}>{choices.length>8&&<SearchField value={query} set={setQuery}/>}<List>{visible.map((opt,i)=><ListRow key={String(opt.value)+':'+i} accessibilityRole="radio" accessibilityState={{checked:opt.value===value}} disabled={disabled} onPress={()=>{set(opt.value);close()}}><View style={{flex:1}}><Text>{opt.label}</Text>{!!opt.group&&<Text style={{fontSize:12,color:'#b0b0c2'}}>{opt.group}</Text>}</View>{opt.value===value&&<Text>✓</Text>}</ListRow>)}{!visible.length&&<EmptyState>Aucun choix disponible.</EmptyState>}</List></BottomSheet>}</>;
}
