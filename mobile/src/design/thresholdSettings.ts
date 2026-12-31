import {validWeatherThresholds,type WeatherThresholds} from '../domain/budget.ts';
import {validComfortThresholds,type ComfortThresholds} from '../domain/budgetIndicators.ts';
/** A single threshold edit; never reorder or change other paliers. */
function replace(values:readonly number[],index:number,value:number|null){
 if(!Number.isInteger(index)||index<0||index>=4||value===null)return null;
 return values.map((x,i)=>i===index?value:x);
}
export function rhythmThresholdEdit(values:WeatherThresholds,index:number,value:number|null):WeatherThresholds|null{
 const next=replace(values,index,value);return validWeatherThresholds(next)?next:null;
}
export function comfortThresholdEdit(values:ComfortThresholds,index:number,value:number|null):ComfortThresholds|null{
 const next=replace(values,index,value);return validComfortThresholds(next)?next:null;
}
