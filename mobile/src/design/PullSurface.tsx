import React from 'react';
import {Platform,requireNativeComponent,View,type ViewProps,type NativeSyntheticEvent} from 'react-native';
type PullEvent={phase:'move'|'release'|'cancel';distance:number;armed:boolean};
type Props=ViewProps&{pullEnabled:boolean;onAlfredPull:(event:NativeSyntheticEvent<PullEvent>)=>void};
const NativeSurface=Platform.OS==='android'?requireNativeComponent<Props>('AlfredPullSurface'):null;
/** The Android view owns only a top-of-list downward pull. All other gestures
 * continue through the ordinary native ScrollView, including row swipes. */
export function PullSurface({pullEnabled,onAlfredPull,...props}:Props){
 return NativeSurface?<NativeSurface {...props} pullEnabled={pullEnabled} onAlfredPull={onAlfredPull}/>:<View {...props}/>;
}
