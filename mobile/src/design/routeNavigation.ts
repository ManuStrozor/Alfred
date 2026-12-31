import {routeScope} from './uiProfile.ts';
export type Route<T extends string>={section:T;selected:string|null|undefined};
export type RouteAction<T extends string>= {kind:'push'|'tab';section:T;scope?:string|null}|{kind:'back'}|{kind:'widget';section:T;scope:string|null|undefined};
export type RouteChange<T extends string>={current:Route<T>;stack:Route<T>[];direction:-1|0|1};
/** A single route history. Returning to Menu from a descendant unwinds to the
 * existing Menu frame instead of creating a recursive Menu/section loop. */
export function routeChange<T extends string>(current:Route<T>,stack:readonly Route<T>[],action:RouteAction<T>,primary:readonly T[],home:T,menu:T):RouteChange<T>{
 const step=(next:Route<T>,history:Route<T>[],direction:-1|0|1):RouteChange<T>=>({current:next,stack:history,direction:next.section===current.section?0:direction});
 if(action.kind==='back'){
  const previous=stack.at(-1);
  return previous?step(previous,stack.slice(0,-1),-1):step({...current,section:home},[],-1);
 }
 const next={section:action.section,selected:action.kind==='widget'?action.scope:routeScope(current.selected,action.scope)};
 if(action.kind==='tab'||action.kind==='widget'){
  const from=primary.indexOf(current.section),to=primary.indexOf(next.section);
  return step(next,[],from>=0&&to>=0&&to>from?1:-1);
 }
 if(next.section===current.section)return step(next,[...stack],0);
 if(next.section===menu){
  const existing=stack.findLastIndex(frame=>frame.section===menu);
  if(existing>=0)return step(stack[existing]!,stack.slice(0,existing),-1);
 }
 // Preserve the primary origin even in unusually deep nested navigation.
 const history=[...stack,current];
 if(history.length>30)history.splice(1,history.length-30);
 return step(next,history,1);
}
