import React from 'react';
import {Platform,requireNativeComponent,View,type ViewProps,type NativeSyntheticEvent} from 'react-native';
type Props=ViewProps&{sheetEnabled:boolean;sheetEpoch:number;onAlfredSheet:(e:NativeSyntheticEvent<{epoch:number}>)=>void};
const NativeSurface=Platform.OS==='android'?requireNativeComponent<Props>('AlfredSheetSurface'):null;
/** A real Android view wrapper, so touch dispatch does not depend on JS view
 * flattening, PanResponder or the identity of a nested scroll/input. */
export function SheetSurface({sheetEnabled,sheetEpoch,onAlfredSheet,...props}:Props){
 return NativeSurface?<NativeSurface {...props} sheetEnabled={sheetEnabled} sheetEpoch={sheetEpoch} onAlfredSheet={onAlfredSheet}/>:<View {...props}/>;
}
