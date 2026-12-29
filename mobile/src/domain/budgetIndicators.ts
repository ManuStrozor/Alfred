import {DEFAULT_WEATHER_THRESHOLDS,type WeatherThresholds} from './budget.ts';

/** Relative rhythm keeps the existing thresholds and never invents a baseline.
 * Positions are fixed by band, not fabricated measurements of spending speed. */
export const RHYTHM_LEVELS=[
 {label:'Déficit',color:'#ff566c',lightColor:'#b91c1c',speed:1,warning:true},
 {label:'Très rapide',color:'#ff6f77',lightColor:'#b91c1c',speed:.94,warning:false},
 {label:'Rapide',color:'#ffa25c',lightColor:'#9a3412',speed:.76,warning:false},
 {label:'Soutenu',color:'#f8ca64',lightColor:'#92400e',speed:.57,warning:false},
 {label:'Équilibré',color:'#77d6b1',lightColor:'#047857',speed:.37,warning:false},
 {label:'Économe',color:'#7ce0be',lightColor:'#047857',speed:.16,warning:false},
] as const;
export type RhythmLevel=typeof RHYTHM_LEVELS[number];
export function rhythmLevel(ratio:number|null,margin:number|null,thresholds:WeatherThresholds=DEFAULT_WEATHER_THRESHOLDS):RhythmLevel|null{
 if(margin===null||!Number.isFinite(margin))return null;
 if(margin<0||ratio!==null&&ratio<0)return RHYTHM_LEVELS[0];
 if(ratio===null||!Number.isFinite(ratio))return null;
 const i=thresholds.findIndex(n=>ratio<n/100);
 return RHYTHM_LEVELS[i<0?5:i+1]!;
}

/** Absolute comfort thresholds are daily integer euro cents, independent of
 * the relative rhythm and of display unit. Deficit is always negative. */
export type ComfortThresholds=[number,number,number,number];
export const DEFAULT_COMFORT_THRESHOLDS:ComfortThresholds=[500,1500,2500,4000];
export const COMFORT_LEVELS=['Tempête','Pluie','Nuageux','Éclaircies','Soleil','Grand soleil'] as const;
export type ComfortLevel=typeof COMFORT_LEVELS[number];
export function validComfortThresholds(x:unknown):x is ComfortThresholds{
 return Array.isArray(x)&&x.length===4&&x.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=100000000&&(i===0||n>x[i-1]));
}
export function comfortLevel(margin:number|null,thresholds:ComfortThresholds=DEFAULT_COMFORT_THRESHOLDS):ComfortLevel|null{
 if(margin===null||!Number.isFinite(margin))return null;
 if(margin<0)return COMFORT_LEVELS[0];
 const i=thresholds.findIndex(n=>margin<n);
 return COMFORT_LEVELS[i<0?5:i+1]!;
}

const minAngle=158,maxAngle=382;
export function dialGeometry(speed:number){
 const point=(radius:number,angle:number)=>{const a=angle*Math.PI/180;return [72+radius*Math.cos(a),72+radius*Math.sin(a)] as const;};
 const arc=(end:number)=>{const start=point(60,minAngle),finish=point(60,end);return `M ${start.join(' ')} A 60 60 0 ${end-minAngle>180?1:0} 1 ${finish.join(' ')}`;};
 const angle=minAngle+(maxAngle-minAngle)*Math.min(1,Math.max(0,speed));
 return {track:arc(maxAngle),active:arc(Math.max(minAngle+8,angle)),needle:point(39,angle),ticks:Array.from({length:5},(_,i)=>{const a=minAngle+(maxAngle-minAngle)*i/4;return [point(46,a),point(40,a)] as const;})};
}
