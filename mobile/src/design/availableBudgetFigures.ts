import type {reservationView} from '../data/reservation.ts';

// Presentation only: use the already calculated reservation view for both
// account details and the donut breakdown; never calculate a second budget.
export type FiguresInput={real:number;effectiveReal?:number;reserved:number;available:number;planned?:number;bankAvailable?:boolean;bankObserved?:boolean};
export function reservationFigures(view:ReturnType<typeof reservationView>,balanceType?:string):FiguresInput{
 return {real:view.real,effectiveReal:view.effectiveReal,reserved:view.totalReservedCents,planned:view.plannedReservedCents,available:view.unallocatedCents,bankAvailable:balanceType==='ITAV'||balanceType==='CLAV',bankObserved:!!balanceType};
}
export function availableBudgetFigures({real,effectiveReal=real,reserved,available,planned=0,bankAvailable=false,bankObserved=false}:FiguresInput,calculation=false){
 // The subtotal is informational, not another debit or credit. The pending
 // difference is shown only when the observed balance does not include it.
 const pockets=reserved-planned;
 return [
  {label:bankAvailable?'Solde disponible bancaire':calculation&&bankObserved?'Solde communiqué par la banque':'Sur le compte',amount:real},
  ...(effectiveReal!==real?[{label:'Opérations en attente',amount:effectiveReal-real},{label:'Solde après opérations',amount:effectiveReal}]:[]),
  {label:'Réservé en pochettes',amount:calculation&&pockets?-pockets:pockets},
  ...(planned?[{label:'Dépenses prévues réservées',amount:(calculation?-1:1)*planned}]:[]),
  {label:calculation?'Reste disponible':'Budget disponible',amount:available,total:calculation}
 ];
}
