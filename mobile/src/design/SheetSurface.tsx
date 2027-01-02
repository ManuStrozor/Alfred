import React from 'react';
import {Platform,requireNativeComponent,View,type ViewProps,type NativeSyntheticEvent} from 'react-native';
import type {ImeViewport} from './keyboardInset';
type Props=ViewProps&{sheetEnabled:boolean;sheetPreparing?:boolean;sheetHandleHeight?:number;sheetEpoch:number;sheetReduceMotion:boolean;onAlfredSheet:(e:NativeSyntheticEvent<{epoch:number}>)=>void};
const NativeSurface=Platform.OS==='android'?requireNativeComponent<Props>('AlfredSheetSurface'):null;
/** A real Android view wrapper, so touch dispatch does not depend on JS view
 * flattening, PanResponder or the identity of a nested scroll/input. */
export function SheetSurface({sheetEnabled,sheetPreparing,sheetHandleHeight,sheetEpoch,sheetReduceMotion,onAlfredSheet,...props}:Props){
 return NativeSurface?<NativeSurface {...props} sheetEnabled={sheetEnabled} sheetPreparing={sheetPreparing} sheetHandleHeight={sheetHandleHeight} sheetEpoch={sheetEpoch} sheetReduceMotion={sheetReduceMotion} onAlfredSheet={onAlfredSheet}/>:<View {...props}/>;
}
type ImeProps=ViewProps&{onAlfredImeViewport:(e:NativeSyntheticEvent<ImeViewport>)=>void};
const NativeImeViewport=Platform.OS==='android'?requireNativeComponent<ImeProps>('AlfredImeViewport'):null;
/** Keep this root full-height: resize only its sheet children, otherwise the
 * overlap measurement would create a layout feedback loop. */
export function ImeViewportSurface({onAlfredImeViewport,...props}:ImeProps){
 return NativeImeViewport?<NativeImeViewport {...props} onAlfredImeViewport={onAlfredImeViewport}/>:<View {...props}/>;
}
