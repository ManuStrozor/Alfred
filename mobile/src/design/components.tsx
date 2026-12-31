import React,{useState,type ReactNode} from 'react';
import {StyleSheet,Switch,type PressableProps,type ViewProps,type StyleProp,type ViewStyle} from 'react-native';
import {View,Text,TextInput,Pressable,usePresentation} from './nativeTheme';
import {cardSurface} from './cardSurface';
import {Icon,type IconName} from './PocketIcons';
export const ui=StyleSheet.create({title:{fontSize:18,fontWeight:'700',textAlign:'center'},row:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:9,minHeight:48},list:{gap:6},input:{borderWidth:1,borderColor:'#64647d',borderRadius:9,padding:12},field:{gap:6},label:{fontWeight:'600'},choice:{borderWidth:1,borderColor:'#3e3d50',paddingHorizontal:12,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:18,backgroundColor:'#20202f'},active:{backgroundColor:'#292843',borderColor:'#818cf8'},icon:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#222238',borderRadius:10},selected:{borderWidth:2,borderColor:'#818cf8'}});
export function Card({title,children,style,onLayout,...props}:ViewProps&{title?:string}){
 const {cardShadows}=usePresentation();
 return <View style={[cardSurface,cardShadows&&{elevation:4,shadowColor:'#000'},style]} onLayout={onLayout} {...props}>{!!title&&<CardTitle>{title}</CardTitle>}{children}</View>;
}
export function CardTitle({children}:{children:ReactNode}){return <Text accessibilityRole="header" style={ui.title}>{children}</Text>;}
export function List({children,style}:ViewProps){return <View style={[ui.list,style]}>{children}</View>;}
export function ListRow({children,style,onPress,...props}:Omit<PressableProps,'children'|'style'>&{children?:ReactNode;style?:StyleProp<ViewStyle>}){return onPress?<Pressable accessibilityRole="button" {...props} onPress={onPress} style={[ui.row,style]}>{children}</Pressable>:<View style={[ui.row,typeof style==='function'?undefined:style]}>{children}</View>;}
export function EmptyState({children}:{children:ReactNode}){return <Text style={{color:'#b0b0c2',textAlign:'center',paddingVertical:12}} accessibilityLiveRegion="polite">{children}</Text>;}
export function Button({label,onPress,disabled=false,destructive=false,secondary=false,selected=false,accessibilityLabel}:{label:string;onPress:()=>void;disabled?:boolean;destructive?:boolean;secondary?:boolean;selected?:boolean;accessibilityLabel?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={{alignItems:'center',justifyContent:'center',minHeight:48,paddingHorizontal:12,paddingVertical:10,borderRadius:12,backgroundColor:destructive?'#b91c1c':secondary?'#222238':'#6366f1',opacity:disabled?.45:1,borderWidth:selected?2:0,borderColor:'#818cf8'}}><Text style={{fontWeight:'700',textAlign:'center',color:secondary&&!destructive?'#ebebf4':'white'}}>{label}</Text></Pressable>;
}
export function Link({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{minHeight:44,justifyContent:'center',alignItems:'center',paddingVertical:8,opacity:disabled?.5:1}}><Text style={{color:'#ebebf4',fontWeight:'600',textAlign:'center'}}>{label}</Text></Pressable>;}
export function Field({label,value,set,numeric,monetary,placeholder}:{label:string;value:string;set:(s:string)=>void;numeric?:boolean;monetary?:boolean;placeholder?:string}){return <View style={ui.field}><Text style={ui.label}>{label}</Text><TextInput style={ui.input} accessibilityLabel={label} placeholder={placeholder} monetary={monetary} keyboardType={numeric?'decimal-pad':'default'} value={value} onChangeText={set}/></View>;}
export function SearchField({label='Rechercher',value,set,placeholder='Rechercher'}:{label?:string;value:string;set:(s:string)=>void;placeholder?:string}){return <TextInput accessibilityLabel={label} style={ui.input} value={value} placeholder={placeholder} onChangeText={set}/>;}
export function Radio({label,selected,disabled,run}:{label:string;selected:boolean;disabled:boolean;run:()=>void}){return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected}} disabled={disabled} onPress={run} style={[ui.choice,selected&&ui.active]}><Text style={selected?{color:'#a5b4fc',fontWeight:'700'}:{color:'#b0b0c2'}}>{label}</Text></Pressable>;}
export function Toggle({label,selected,disabled,run}:{label:string;selected:boolean;disabled:boolean;run:()=>void}){return <ListRow><Text style={{flex:1}}>{label}</Text><Switch accessibilityLabel={label} value={selected} disabled={disabled} onValueChange={run} trackColor={{false:'#64647d',true:'#818cf8'}} thumbColor='#ebebf4'/></ListRow>;}
export function IconAction({icon,label,run,selected=false,disabled=false,color='#a5b4fc'}:{icon:IconName;label:string;run:()=>void;selected?:boolean;disabled?:boolean;color?:string}){return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected,disabled}} onPress={run} disabled={disabled} style={[ui.icon,selected&&ui.selected,disabled&&{opacity:.5}]}><Icon name={icon} color={color}/></Pressable>;}
export function InlineAmount({label,value,set,saving,summary=false}:{label:string;value:string;set:(v:string)=>void;saving:boolean;summary?:boolean}){
 const [editing,setEditing]=useState(false);
 const caption=<Text style={{textAlign:'center',color:'#b0b0c2'}}>{label}</Text>;
 return <View style={{gap:summary?0:3}}>{!summary&&caption}<TextInput monetary accessibilityLabel={summary?label+' (€)':label} editable={!saving} placeholder={summary?'0,00 €':label} keyboardType="decimal-pad" style={{fontSize:summary?38:23,fontWeight:'700',textAlign:'center',minHeight:summary?54:44,paddingVertical:0,fontVariant:['tabular-nums']}} value={summary&&!editing&&value?value+' €':value} onFocus={()=>setEditing(true)} onBlur={()=>setEditing(false)} onChangeText={v=>set(summary?v.replace(/\s*€\s*$/,''):v)}/>{summary&&caption}</View>;
}
export function PageHeader({title,inScroll=false}:{title?:string;inScroll?:boolean}){
 if(!title)return null;
 return <Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700',paddingHorizontal:inScroll?0:16,paddingVertical:5,paddingRight:inScroll?56:16}}>{title}</Text>;
}
/** A compact action, independently layered over the scroll surface. Only the
 * circular button's own rectangular touch target participates in hit testing.
 * Absolute coordinates are relative to the window; include the actual safe-area insets. */
export function FloatingMenuButton({run,topInset,rightInset}:{run:()=>void;topInset:number;rightInset:number}){
 return <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir le menu" onPress={run} style={{position:'absolute',top:topInset+6,right:rightInset+16,zIndex:12,width:48,height:48,borderRadius:24,backgroundColor:'#252638',alignItems:'center',justifyContent:'center',elevation:3}}><Icon name="menu" color="#f1f5f9" size={23}/></Pressable>;
}
export function SearchFilterBar({label,searchActive,filterActive,onSearch,onFilter}:{label?:string;searchActive:boolean;filterActive:boolean;onSearch:()=>void;onFilter:()=>void}){return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><Text style={{flex:1,color:'#b0b0c2'}}>{label}</Text><View style={{flexDirection:'row',gap:4}}><IconAction icon="search" label="Rechercher" selected={searchActive} run={onSearch}/><IconAction icon="filter" label="Filtres" selected={filterActive} run={onFilter}/></View></View>;}
