import React,{createContext,useContext,type ReactNode} from 'react';
import {Text as NativeText,TextInput as NativeInput,View as NativeView,Pressable as NativePressable,StyleSheet,type TextProps,type TextInputProps,type ViewProps,type PressableProps} from 'react-native';
import {InputFocusContext} from './KeyboardScroll';
import {maskMoneyText,displayMoneyText,monetaryInputPrivacy} from './privacy';
type ThemeValue={light:boolean;hideAmounts:boolean;reduceMotion?:boolean;cardShadows?:boolean};
const Theme=createContext<ThemeValue>({light:false,hideAmounts:false});
export const usePresentation=()=>useContext(Theme);
function masked(children:ReactNode):ReactNode{
 if(typeof children==='string'||typeof children==='number')return maskMoneyText(String(children));
 if(Array.isArray(children)){const out:ReactNode[]=[];let pending='';const flush=()=>{if(pending){out.push(maskMoneyText(pending));pending='';}};for(const c of children){if(typeof c==='string'||typeof c==='number')pending+=String(c);else{flush();out.push(masked(c));}}flush();return out;}return children;
}
export const ThemeProvider=Theme.Provider;
const light:Record<string,string>={'#0d0d1a':'#f8fafc','#ebebf4':'#0f172a','#b0b0c2':'#64748b','#a3a3b8':'#64748b','#a5b4fc':'#4338ca','#191928':'#eef0f4','#20202f':'#eef0f4','#222238':'#e0e7ff','#242435':'#ffffff','#292843':'#e0e7ff','#2c2c42':'#ffffff','#363655':'#e0e7ff','#3e3d50':'#cbd5e1','#4c4d69':'#94a3b8','#64647d':'#94a3b8','#403222':'#fff1cf','#ffe1a0':'#784000','#34d399':'#047857','#f87171':'#b91c1c','#ff7043':'#b45309','#ffb300':'#92400e','#00d4ff':'#0369a1','#00ff88':'#047857','#e5b13d':'#92400e','#818cf8':'#6366f1','#22d3ee':'#0e7490'};
function styleFor(style:any,mode:ThemeValue){const flat=StyleSheet.flatten(style);if(!flat)return flat;const next={...flat};for(const k of ['backgroundColor','borderColor','borderTopColor','borderBottomColor','color'])if(typeof next[k]==='string'){if(mode.light&&light[next[k]])next[k]=light[next[k]];}return next;}
function accessible<T extends {accessibilityLabel?:string;accessibilityHint?:string;accessibilityValue?:{text?:string}}>(p:T,hide:boolean){
 return {accessibilityLabel:p.accessibilityLabel===undefined?undefined:displayMoneyText(p.accessibilityLabel,hide),accessibilityHint:p.accessibilityHint===undefined?undefined:displayMoneyText(p.accessibilityHint,hide),accessibilityValue:p.accessibilityValue?.text===undefined?p.accessibilityValue:{...p.accessibilityValue,text:displayMoneyText(p.accessibilityValue.text,hide)}};
}
export function Text(p:TextProps){const mode=useContext(Theme);return <NativeText {...p} {...accessible(p,mode.hideAmounts)} style={styleFor([{color:'#ebebf4'},p.style],mode)}>{mode.hideAmounts?masked(p.children):p.children}</NativeText>;}
export function TextInput({monetary=false,...p}:TextInputProps & {ref?:React.Ref<NativeInput>;monetary?:boolean}){const mode=useContext(Theme),reveal=useContext(InputFocusContext),privacy=monetaryInputPrivacy(mode.hideAmounts,monetary,p.secureTextEntry);return <NativeInput placeholderTextColor={mode.light?'#64748b':'#a3a3b8'} {...p} {...accessible(p,mode.hideAmounts)} secureTextEntry={privacy.secureTextEntry} accessibilityValue={privacy.masked?{text:'Montant masqué'}:accessible(p,mode.hideAmounts).accessibilityValue} placeholder={p.placeholder===undefined?undefined:displayMoneyText(p.placeholder,mode.hideAmounts)} onFocus={e=>{p.onFocus?.(e);reveal(e.nativeEvent.target)}} style={styleFor([{color:'#ebebf4'},p.style],mode)}/>;}
export function View(p:ViewProps){const mode=useContext(Theme);return <NativeView {...p} {...accessible(p,mode.hideAmounts)} style={styleFor(p.style,mode)}/>;}
export function Pressable(p:PressableProps){const mode=useContext(Theme);return <NativePressable {...p} {...accessible(p,mode.hideAmounts)} style={typeof p.style==='function'?state=>styleFor((p.style as ((s:typeof state)=>any))(state),mode):styleFor(p.style,mode)}/>;}
