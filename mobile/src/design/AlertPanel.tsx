import React,{createContext,useContext,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {ActivityIndicator,Animated,Modal,PanResponder,Easing} from 'react-native';
import {createSheetStack} from './sheetStack';
import {KeyboardScroll} from './KeyboardScroll';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Text,View,Pressable,TextInput,usePresentation} from './nativeTheme';

export type AlertKind='notice'|'error'|'progress';
type Choice={text:string;style?:'default'|'cancel'|'destructive';onPress?:()=>void;selected?:boolean};
type Message={title:string;message:string;choices:Choice[];kind?:AlertKind};
let present:((message:Message)=>void)|undefined;
/** Active Android app's single choice/confirmation channel. Closing never
 * invokes a choice. Native permission/OS dialogs are unaffected. */
export function showAlfredMessage(title:string,message:string,choices:Choice[]=[{text:'Fermer',style:'cancel'}]){
 present?.({title,message,choices});
}
type SheetProps={title?:string;editableTitle?:{value:string;set:(v:string)=>void;placeholder:string};children:ReactNode;close:()=>void;dismissible?:boolean};
type SheetEntry=SheetProps&{id:number};
let nextSheetId=0;
const sheetStore=()=>createSheetStack<SheetEntry>();
const SheetContext=createContext<ReturnType<typeof sheetStore>|null>(null);
/** One native modal; prior layers retain their mounted drafts when a message or
 * confirmation covers them. The controller never commits on dismissal. */
export function AlfredSheets({children}:{children:ReactNode}){
 const store=useRef<ReturnType<typeof sheetStore>|null>(null);if(!store.current)store.current=sheetStore();
 return <SheetContext.Provider value={store.current}>{children}<SheetOutlet store={store.current}/></SheetContext.Provider>;
}
export function BottomSheet(props:SheetProps){
 const store=useContext(SheetContext),idRef=useRef<number|null>(null);if(idRef.current===null)idRef.current=++nextSheetId;const id=idRef.current;
 useLayoutEffect(()=>{if(!store)return;store.put({...props,id});});
 useLayoutEffect(()=>()=>{store?.drop(id)},[store,id]);
 return null;
}
function SheetOutlet({store}:{store:ReturnType<typeof sheetStore>}){
 const entries=useSyncExternalStore(store.subscribe,store.snapshot,store.snapshot);
 const top=entries.at(-1),dismiss=useRef<(()=>void)|null>(null);
 if(!top)return null;
 return <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={()=>dismiss.current?.()}>
  <View style={{flex:1}}>{entries.map(e=><SheetLayer key={e.id} {...e} active={e.id===top.id} dismiss={dismiss}/>)}</View>
 </Modal>;
}
function SheetLayer({title,editableTitle,children,close,dismissible=true,active,dismiss}:SheetProps&{active:boolean;dismiss:React.RefObject<(()=>void)|null>}){
 const {reduceMotion}=usePresentation(),insets=useSafeAreaInsets(),offset=useRef(new Animated.Value(400)).current;
 const titleRef=useRef<React.ElementRef<typeof import('react-native').TextInput>>(null);
 const closing=useRef(false),latest=useRef({close,dismissible,reduceMotion});latest.current={close,dismissible,reduceMotion};
 const finish=()=>{if(!latest.current.dismissible||closing.current)return;closing.current=true;
  Animated.timing(offset,{toValue:700,duration:latest.current.reduceMotion?0:170,easing:Easing.in(Easing.quad),useNativeDriver:false}).start(({finished})=>{if(finished)latest.current.close();else closing.current=false});};
 useEffect(()=>{if(!active)return;dismiss.current=finish;closing.current=false;
  Animated.timing(offset,{toValue:0,duration:reduceMotion?0:230,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
  return ()=>{if(dismiss.current===finish)dismiss.current=null;};
 },[active,reduceMotion]);
 const pan=useRef(PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>latest.current.dismissible&&g.dy>8&&Math.abs(g.dy)>Math.abs(g.dx),
  onPanResponderGrant:()=>{offset.stopAnimation();},
  onPanResponderTerminationRequest:()=>false,
  onPanResponderMove:(_,g)=>offset.setValue(Math.max(0,g.dy)),
  onPanResponderRelease:(_,g)=>{if(g.dy>80||g.dy>25&&g.vy>.9)finish();else Animated.spring(offset,{toValue:0,useNativeDriver:true}).start();},
  onPanResponderTerminate:()=>Animated.spring(offset,{toValue:0,useNativeDriver:true}).start(),
 })).current;
 return <View style={{position:'absolute',top:0,left:0,right:0,bottom:0,justifyContent:'flex-end',display:active?'flex':'none'}} accessibilityElementsHidden={!active} importantForAccessibility={active?'auto':'no-hide-descendants'}>
    <Pressable accessibilityRole="button" accessibilityLabel="Fermer le panneau" disabled={!dismissible} onPress={finish} style={{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(0,0,0,0.58)'}}/>
    <Animated.View style={{transform:[{translateY:offset}],maxHeight:'88%'}}>
     <View accessibilityViewIsModal style={{backgroundColor:'#242435',borderTopLeftRadius:28,borderTopRightRadius:28,borderWidth:1,borderColor:'#3e3d50',maxHeight:'100%',paddingHorizontal:20,paddingBottom:Math.max(20,insets.bottom+12),gap:12}}>
      <View {...pan.panHandlers} style={{gap:4}}><View style={{height:24,alignItems:'center',justifyContent:'center'}}><View style={{width:36,height:4,borderRadius:3,backgroundColor:'#64647d'}}/></View><View style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:44}}>{dismissible&&<Pressable accessibilityRole="button" accessibilityLabel="Fermer le panneau" onPress={finish} style={{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#222238'}}><Text style={{fontSize:27}}>×</Text></Pressable>}{editableTitle?<><TextInput ref={titleRef} accessibilityLabel={editableTitle.placeholder} placeholder={editableTitle.placeholder} value={editableTitle.value} onChangeText={editableTitle.set} editable={dismissible} style={{flex:1,fontWeight:'700',fontSize:21,minHeight:44}}/><Pressable accessibilityRole="button" accessibilityLabel="Modifier le nom" onPress={()=>titleRef.current?.focus()} style={{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:20}}>✎</Text></Pressable></>:!!title&&<Text accessibilityRole="header" style={{flex:1,fontWeight:'700',fontSize:21}}>{title}</Text>}</View></View>
      <KeyboardScroll keyboardShouldPersistTaps="handled" style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:4}}>{children}</KeyboardScroll>
     </View>
    </Animated.View>
  </View>;
}
function SheetButton({text,run,destructive=false,selected=false}:{text:string;run:()=>void;destructive?:boolean;selected?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={run} style={{alignSelf:'stretch',alignItems:'center',justifyContent:'center',minHeight:48,borderRadius:24,backgroundColor:selected?'#292843':'#222238',borderColor:selected?'#818cf8':'#3e3d50',borderWidth:1}}><Text style={{color:destructive?'#f87171':'#a5b4fc',fontWeight:'700'}}>{text}</Text></Pressable>;
}
export function AlertPanel({kind,message,close}:{kind:AlertKind;message:string;close:()=>void}){
 const {light}=usePresentation(),error=kind==='error',progress=kind==='progress',color=error?(light?'#b91c1c':'#f87171'):light?'#047857':'#34d399';
 return <BottomSheet close={close} dismissible={!progress}>
 <View accessibilityLiveRegion={error?'assertive':'polite'} style={{alignItems:'center',gap:12}}>
 {progress?<ActivityIndicator color={light?'#4338ca':'#818cf8'} size="small"/>:<Text accessibilityLabel={error?'Alerte':'Confirmation'} style={{color,fontSize:32,fontWeight:'700',lineHeight:42}}>{error?'×':'✓'}</Text>}
 <Text accessibilityRole={error?'alert':undefined} style={{textAlign:'center',fontWeight:'600',lineHeight:21}}>{message}</Text>
 </View>
 {!progress&&<SheetButton text="Fermer le message" run={close}/>}
 </BottomSheet>;
}
/** A single host arbitrates interactive choices over transient feedback. */
export function AlfredMessageHost({feedback}:{feedback?:ReactNode}){
 const [dialog,setDialog]=useState<Message|null>(null),latch=useRef(false);
 useEffect(()=>{present=m=>{latch.current=false;setDialog(m);};return ()=>{present=undefined;};},[]);
 if(!dialog)return <>{feedback}</>;
 const close=()=>{if(latch.current)return;latch.current=true;setDialog(null);};
 return <BottomSheet key={dialog.title} title={dialog.title} close={close}>
  {!!dialog.message&&<Text style={{textAlign:'center',lineHeight:22}}>{dialog.message}</Text>}
  {dialog.choices.filter(choice=>choice.style!=='cancel'||!!choice.onPress).map((choice,i)=><SheetButton key={i} text={choice.text} destructive={choice.style==='destructive'} selected={choice.selected} run={()=>{if(latch.current)return;close();choice.onPress?.();}}/>)}
 </BottomSheet>;
}
