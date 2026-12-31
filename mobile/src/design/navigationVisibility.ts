/** Only the outer vertical list owns this controller. Native drag/momentum
 * events, not touch gestures or horizontal account pages, drive visibility. */
export type VerticalScrollSample={y:number;viewportHeight:number;contentHeight:number};
const TOP=8,HIDE=28,SHOW=18,MOMENTUM_WINDOW=250;
export function createNavigationVisibility(onHidden:(hidden:boolean)=>void){
 let enabled=false,hidden=false,phase:'idle'|'drag'|'momentum'='idle',releaseAt=-Infinity,anchor=0;
 const set=(value:boolean)=>{if(hidden!==value){hidden=value;onHidden(value);}};
 const reset=()=>{phase='idle';releaseAt=-Infinity;anchor=0;set(false);};
 const offset=(s:VerticalScrollSample)=>Number.isFinite(s.y)?Math.max(0,s.y):0;
 const scrollable=(s:VerticalScrollSample)=>Number.isFinite(s.viewportHeight)&&Number.isFinite(s.contentHeight)&&s.viewportHeight>0&&s.contentHeight>s.viewportHeight+1;
 const sample=(s:VerticalScrollSample)=>{
  const y=offset(s);
  if(!enabled||!scrollable(s)||y<=TOP){set(false);anchor=y;return;}
  if(phase==='idle')return;
  if(hidden){anchor=Math.max(anchor,y);if(anchor-y>=SHOW){set(false);anchor=y;}}
  else{anchor=Math.min(anchor,y);if(y-anchor>=HIDE){set(true);anchor=y;}}
 };
 return {
  setEnabled(value:boolean){if(value!==enabled){enabled=value;reset();}},
  reset,
  begin(s:VerticalScrollSample){releaseAt=-Infinity;phase=enabled&&scrollable(s)?'drag':'idle';anchor=offset(s);sample(s);},
  scroll:sample,
  end(s:VerticalScrollSample,now:number){if(phase!=='drag')return;sample(s);phase='idle';releaseAt=now;},
  momentumBegin(s:VerticalScrollSample,now:number){
   if(!enabled||!scrollable(s)||!Number.isFinite(now)||now<releaseAt||now-releaseAt>MOMENTUM_WINDOW)return;
   phase='momentum';releaseAt=-Infinity;sample(s);
  },
  momentumEnd(s:VerticalScrollSample){if(phase!=='momentum')return;sample(s);phase='idle';releaseAt=-Infinity;},
 };
}
