import React from 'react';
import Svg,{Path,Circle} from 'react-native-svg';
import {symbols,type PocketSymbol} from './pocketAppearance';
const paths:Record<PocketSymbol,string>={
wallet:'M3 6h16v13H3z M3 6l12-3v3 M15 10h6v5h-6z',
cart:'M2 3h3l3 13h11l3-10H6 M8 21h.1 M18 21h.1',
home:'M2 11l10-8 10 8 M5 10v11h14V10 M10 21v-7h4v7',
car:'M3 11l3-6h12l3 6v8H3z M3 11h18 M6 15h2 M16 15h2',
wifi:'M3 8a14 14 0 0 1 18 0 M6 12a9 9 0 0 1 12 0 M9 16a4 4 0 0 1 6 0 M12 20h.1',
phone:'M7 2h10v20H7z M10 18h4',
bolt:'M13 2L5 13h6l-1 9 9-12h-6z',
water:'M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13Z',
heart:'M12 21 3 12C-1 6 6 1 12 7c6-6 13-1 9 5z',
shield:'M12 2 3 6v7c0 4 4 8 9 10 5-2 9-6 9-10V6z M8 12l3 3 5-6',
gift:'M3 9h18v12H3z M2 6h20v5H2z M12 6v15 M12 6C5 6 5 0 9 2l3 4c0-4 5-6 6-2 0 2-4 2-6 2Z',
plane:'M2 13l9-3V3l2-1 2 8 7 3v2l-7-1v5l3 2-4 1-3-3v-5l-9 1z',
coffee:'M4 5h13v9a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 6h2a3 3 0 0 1 0 6h-2 M3 22h17',
food:'M6 3v8 M3 3v5a3 3 0 0 0 6 0V3 M6 11v11 M18 3c-4 3-4 8 0 10v9 M18 3v10',
book:'M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-2-1-6-2-10 1v16',
school:'M2 8l10-5 10 5-10 5z M6 10v6c4 4 8 4 12 0v-6 M22 8v9',
game:'M7 7h10c3 0 5 3 5 8s-3 6-6 1H8c-3 5-6 4-6-1s2-8 5-8z M5 11h6 M8 8v6 M17 10h.1 M19 13h.1',
music:'M9 19V5l12-3v15 M9 17c-6-3-9 4-3 4 2 0 3-2 3-4 M21 15c-6-3-9 4-3 4 2 0 3-2 3-4',
film:'M3 4h18v16H3z M8 4v16 M16 4v16 M3 9h5 M3 15h5 M16 9h5 M16 15h5',
shirt:'M8 3l4 4 4-4 6 4-3 5-3-2v11H8V10l-3 2-3-5z',
bag:'M4 8h16l1 13H3z M8 8V5a4 4 0 0 1 8 0v3',
tools:'M13 9l8 8-4 4-8-8 M3 3l6 2 2 5-4 4-4-3 2-3z M15 8l5-5 1 3-5 5 M3 21l6-6',
pet:'M12 11c-2 0-7 5-7 8 0 4 5 1 7 1s7 3 7-1c0-3-5-8-7-8z M5 9c-3 0-3-5 0-5s3 5 0 5 M10 7V3 M14 7V3 M19 9c-3 0-3-5 0-5s3 5 0 5',
train:'M6 3h12v15H6z M6 12h12 M9 18l-3 4 M15 18l3 4 M9 15h.1 M15 15h.1',
fuel:'M3 3h11v18H3z M6 6h5v5H6z M14 10h2v7c0 4 5 4 5 0V8l-3-4',
pig:'M4 10c1-5 8-6 12-3l3-2v6h3v7h-5l-2 3h-3v-2H8v2H5v-4l-3-2v-5z M15 10h.1 M9 7h4',
bank:'M2 8l10-6 10 6z M4 10v9 M9 10v9 M15 10v9 M20 10v9 M2 22h20',
calendar:'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18',
sport:'M4 9v6 M8 5v14 M16 5v14 M20 9v6 M8 12h8',
baby:'M12 8c0-4 5-5 5-1 M12 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M9 14h.1 M15 14h.1 M10 18h4',
star:'M12 2l3 7h7l-6 5 2 8-6-5-6 5 2-8-6-5h7z',
globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',
sun:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 1v3 M12 20v3 M1 12h3 M20 12h3 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2',
clock:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 3',
laptop:'M4 4h16v12H4z M4 16l-3 4h22l-3-4',
bus:'M4 3h16v17H4z M4 5h16 M4 12h16 M7 16h.1 M17 16h.1 M7 20v2 M17 20v2',
bike:'M6 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M18 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M6 17l5-9 7 9 M9 8h5 M16 3h4l-2 14',
flower:'M12 10c-7-10-12 0-5 3-5 7 5 11 5 3 5 7 12-1 5-3 7-6-2-13-5-3z M12 16v7',
key:'M9 14a6 6 0 1 1 4-4l9 9-3 3-3-3-2 2z M5 8h.1',
briefcase:'M3 7h18v14H3z M8 7V3h8v4 M3 13h18 M10 12h4v3h-4z',
};
const actions={search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',filter:'M3 5h18l-7 8v7l-4-2v-5z',edit:'M3 17 17 3l4 4-14 14H3z M14 6l4 4',trash:'M3 6h18 M8 6V3h8v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',close:'M5 5l14 14 M19 5 5 19',plus:'M12 3v18 M3 12h18',sync:'M3 10a9 9 0 0 1 15-6l3 3 M21 2v5h-5 M21 14a9 9 0 0 1-15 6l-3-3 M3 22v-5h5',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',history:'M2 12h20 M8 5l-6 7 6 7 M16 5l6 7-6 7',chart:'M3 3v18h18 M6 16l5-5 4 3 6-8',check:'M4 13l5 5 11-12',hide:'M3 3l18 18 M2 12c4-8 16-8 20 0-4 8-16 8-20 0z',more:'M5 12h.1 M12 12h.1 M19 12h.1',pockets:'M3 4h8v7H3z M13 4h8v7h-8z M3 13h8v7H3z M13 13h8v7h-8z'} as const;
export type IconName=PocketSymbol|keyof typeof actions;
export function Icon({name,color='#a5b4fc',size=22}:{name:IconName;color?:string;size?:number}){
 const d=Object.hasOwn(paths,name)?paths[name as PocketSymbol]:actions[name as keyof typeof actions];
 return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={d} stroke={color} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>;
}
