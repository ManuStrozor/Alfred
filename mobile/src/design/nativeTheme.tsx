import React,{createContext,useContext,type ReactNode} from 'react';
import {Text as NativeText,TextInput as NativeInput,View as NativeView,Pressable as NativePressable,StyleSheet,type TextProps,type TextInputProps,type ViewProps,type PressableProps} from 'react-native';
import {InputFocusContext} from './KeyboardScroll';
import {maskMoneyText} from './privacy';
import {accentColor,type UiProfile} from './uiProfile';
type ThemeValue={light:boolean;hideAmounts:boolean;accent?:UiProfile['accent'];density?:UiProfile['density'];reduceMotion?:boolean};
const Theme=createContext<ThemeValue>({light:false,hideAmounts:false});
export const usePresentation=()=>useContext(Theme);
function masked(children:ReactNode):ReactNode{
 if(typeof children==='string'||typeof children==='number')return maskMoneyText(String(children));
 if(Array.isArray(children)){const out:ReactNode[]=[];let pending='';const flush=()=>{if(pending){out.push(maskMoneyText(pending));pending='';}};for(const c of children){if(typeof c==='string'||typeof c==='number')pending+=String(c);else{flush();out.push(masked(c));}}flush();return out;}return children;
}
export const ThemeProvider=Theme.Provider;
const light:Record<string,string>={'#0d0d1a':'#f8fafc','#ebebf4':'#0f172a','#b0b0c2':'#64748b','#a3a3b8':'#64748b','#a5b4fc':'#4338ca','#191928':'#eef0f4','#20202f':'#eef0f4','#222238':'#e0e7ff','#242435':'#ffffff','#292843':'#e0e7ff','#2c2c42':'#ffffff','#363655':'#e0e7ff','#3e3d50':'#cbd5e1','#4c4d69':'#94a3b8','#64647d':'#94a3b8','#403222':'#fff1cf','#ffe1a0':'#784000','#34d399':'#047857','#f87171':'#b91c1c','#ff7043':'#b45309','#ffb300':'#92400e','#00d4ff':'#0369a1','#00ff88':'#047857','#e5b13d':'#92400e','#818cf8':'#6366f1','#22d3ee':'#0e7490'};
function styleFor(style:any,mode:ThemeValue){const flat=StyleSheet.flatten(style);if(!flat)return flat;const next={...flat};for(const k of ['backgroundColor','borderColor','borderTopColor','borderBottomColor','color'])if(typeof next[k]==='string'){if(mode.accent&&mode.accent!=='indigo'&&['#818cf8','#6366f1','#a5b4fc','#4338ca'].includes(next[k]))next[k]=accentColor(mode.accent,mode.light);else if(mode.light&&light[next[k]])next[k]=light[next[k]];}return next;}
export function Text(p:TextProps){const mode=useContext(Theme);return <NativeText {...p} accessibilityLabel={mode.hideAmounts&&p.accessibilityLabel?maskMoneyText(p.accessibilityLabel):p.accessibilityLabel} style={styleFor([{color:'#ebebf4'},p.style],mode)}>{mode.hideAmounts?masked(p.children):p.children}</NativeText>;}
export function TextInput(p:TextInputProps & {ref?:React.Ref<NativeInput>}){const mode=useContext(Theme),reveal=useContext(InputFocusContext);return <NativeInput placeholderTextColor={mode.light?'#64748b':'#a3a3b8'} {...p} onFocus={e=>{p.onFocus?.(e);reveal(e.nativeEvent.target)}} style={styleFor([{color:'#ebebf4'},p.style],mode)}/>;}
export function View(p:ViewProps){const mode=useContext(Theme);return <NativeView {...p} accessibilityLabel={mode.hideAmounts&&p.accessibilityLabel?maskMoneyText(p.accessibilityLabel):p.accessibilityLabel} style={styleFor(p.style,mode)}/>;}
export function Pressable(p:PressableProps){const mode=useContext(Theme);return <NativePressable {...p} accessibilityLabel={mode.hideAmounts&&p.accessibilityLabel?maskMoneyText(p.accessibilityLabel):p.accessibilityLabel} style={typeof p.style==='function'?state=>styleFor((p.style as ((s:typeof state)=>any))(state),mode):styleFor(p.style,mode)}/>;}
