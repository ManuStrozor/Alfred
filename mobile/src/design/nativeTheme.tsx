import React,{createContext,useContext} from 'react';
import {Text as NativeText,TextInput as NativeInput,View as NativeView,Pressable as NativePressable,StyleSheet,type TextProps,type TextInputProps,type ViewProps,type PressableProps} from 'react-native';
const Theme=createContext(false);
export const ThemeProvider=Theme.Provider;
const light:Record<string,string>={'#0d0d1a':'#f8fafc','#ebebf4':'#0f172a','#b0b0c2':'#64748b','#a3a3b8':'#64748b','#a5b4fc':'#4338ca','#20202f':'#eef0f4','#222238':'#e0e7ff','#242435':'#ffffff','#292843':'#e0e7ff','#2c2c42':'#ffffff','#363655':'#e0e7ff','#3e3d50':'#cbd5e1','#4c4d69':'#94a3b8','#64647d':'#94a3b8','#403222':'#fff1cf','#ffe1a0':'#784000','#34d399':'#047857','#f87171':'#b91c1c','#ff7043':'#b45309','#ffb300':'#92400e','#00d4ff':'#0369a1','#00ff88':'#047857','#e5b13d':'#92400e','#818cf8':'#6366f1','#22d3ee':'#0e7490'};
function styleFor(style:any,mode:boolean){if(!mode)return style;const flat=StyleSheet.flatten(style);if(!flat)return flat;const next={...flat};for(const k of ['backgroundColor','borderColor','borderTopColor','borderBottomColor','color'])if(typeof next[k]==='string'&&light[next[k]])next[k]=light[next[k]];return next;}
export function Text(p:TextProps){const mode=useContext(Theme);return <NativeText {...p} style={styleFor([{color:'#ebebf4'},p.style],mode)}/>;}
export function TextInput(p:TextInputProps){const mode=useContext(Theme);return <NativeInput placeholderTextColor={mode?'#64748b':'#a3a3b8'} {...p} style={styleFor([{color:'#ebebf4'},p.style],mode)}/>;}
export function View(p:ViewProps){const mode=useContext(Theme);return <NativeView {...p} style={styleFor(p.style,mode)}/>;}
export function Pressable(p:PressableProps){const mode=useContext(Theme);return <NativePressable {...p} style={typeof p.style==='function'?state=>styleFor((p.style as ((s:typeof state)=>any))(state),mode):styleFor(p.style,mode)}/>;}
