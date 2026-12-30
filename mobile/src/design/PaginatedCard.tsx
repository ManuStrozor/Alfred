import React,{type ReactNode} from 'react';
import {Card,EmptyState} from './components';
import {AccountCarousel} from './AccountCarousel';
import type {CarouselSync} from './carouselSync';
export function PaginatedCard({title,scopes,initialId,sync,onPick,renderPage}:{title?:string;scopes:{id:string;name:string}[];initialId?:string|null;sync?:CarouselSync;onPick?:(id:string)=>void;renderPage:(id:string)=>ReactNode}){
 return <Card title={title}>{scopes.length?<AccountCarousel scopes={scopes} initialId={initialId} sync={sync} onPick={onPick} renderPage={renderPage}/>:<EmptyState>Aucun compte.</EmptyState>}</Card>;
}
