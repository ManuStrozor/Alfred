import test from 'node:test';import assert from 'node:assert/strict';
import {selectBankBalance} from '../worker.mjs';
const today='2026-12-26', yesterday='2026-12-25';
const b=(type,amount,date=today,stamp=null,cur='EUR')=>({balance_type:type,balance_amount:{currency:cur,amount},...(date?{reference_date:date}:{}),...(stamp?{last_change_date_time:stamp}:{})});
test('priority available explicit; old client preserves booked; never treats available as booked',()=>{
 const raw=[b('CLBD','100'),b('ITAV','75'),b('XPCD','200')];
 assert.deepEqual(selectBankBalance(raw,today,true),{kind:'available',type:'ITAV',asOf:today,balance:7500});
 assert.deepEqual(selectBankBalance(raw,today,false),{kind:'booked',type:'CLBD',asOf:today,balance:10000});
 assert.throws(()=>selectBankBalance([b('ITAV','75')],today,false),/BALANCE/);
 assert.deepEqual(selectBankBalance([b('InterimAvailable','0')],today,true),{kind:'available',type:'ITAV',asOf:today,balance:0});
 assert.deepEqual(selectBankBalance([b('ITAV','-12.40')],today,true),{kind:'available',type:'ITAV',asOf:today,balance:-1240});
});
test('availability missing: only current booked can be used, no other/future/expected/opening or other currency',()=>{
 assert.equal(selectBankBalance([b('ITBD','10'),b('ITAV','100',today,null,'USD')],today,true).kind,'booked');
 for(const raw of [[b('XPCD','10')],[b('OPBD','10')],[b('ITAV','10',today,null,'GBP')],[b('ITAV','10','2026-12-27')],[b('ITAV','abc')],[]])assert.throws(()=>selectBankBalance(raw,today,true),/BALANCE/);
});
test('duplicates, recent reference dates, timestamps; conflicting data never ordered by array position or silently switched to booked',()=>{
 assert.equal(selectBankBalance([b('CLAV','75'),b('ITAV','75.00')],today,true).balance,7500);
 assert.equal(selectBankBalance([b('ITAV','60',yesterday),b('CLAV','75')],today,true).balance,7500);
 assert.equal(selectBankBalance([b('ITAV','70',today,'2026-12-26T01:00:00Z'),b('ITAV','75',today,'2026-12-26T02:00:00Z')],today,true).balance,7500);
 for(const raw of [[b('ITAV','60'),b('ITAV','70'),b('CLBD','80')],[b('ITAV','60',yesterday),b('ITAV','70',null)],[b('ITAV','60',today,'2026-12-26T01:00:00Z'),b('ITAV','70',today,'2026-12-26T01:00:00Z')]])assert.throws(()=>selectBankBalance(raw,today,true),/BALANCE/);
});

test('new explicit instant capability, general fallback and diagnostics; legacy unchanged',()=>{
 assert.deepEqual(selectBankBalance([b('XPCD','108')],today,true,true),{kind:'instant',type:'XPCD',asOf:today,balance:10800});
 assert.equal(selectBankBalance([b('ITBD','10'),b('XPCD','20')],today,true,true).kind,'booked');
 assert.throws(()=>selectBankBalance([b('INFO','10'),b('OPAV','15')],today,true,true),/BALANCE_TYPES:INFO,OPAV/);
 assert.throws(()=>selectBankBalance([b('XPCD','10'),b('XPCD','20')],today,true,true),/BALANCE/);
 assert.throws(()=>selectBankBalance([b('XPCD','10')],today,true),/BALANCE/);
});
test('OTHR is opt-in provider-defined, no current cash assumption; unique amount and current explicit date or undisclosed reference only',()=>{
 assert.deepEqual(selectBankBalance([b('OTHR','321.00')],today,true,true,true),{kind:'other',type:'OTHR',asOf:today,balance:32100,referenceDateKnown:true});
 assert.deepEqual(selectBankBalance([b('OTHR','321',null)],today,true,true,true),{kind:'other',type:'OTHR',asOf:today,balance:32100,referenceDateKnown:false});
 assert.equal(selectBankBalance([b('OTHR','321'),b('ITAV','42')],today,true,true,true).kind,'available');
 assert.equal(selectBankBalance([b('OTHR','321'),b('CLBD','42')],today,true,true,true).kind,'booked');
 assert.equal(selectBankBalance([b('OTHR','321'),b('XPCD','42')],today,true,true,true).kind,'instant');
 assert.equal(selectBankBalance([b('OTHR','321'),b('OTHR','321',null),b('OTHR','900',today,null,'USD')],today,true,true,true).balance,32100);
 for(const raw of [[b('OTHR','10'),b('OTHR','11')],[b('OTHR','10',yesterday)],[b('OTHR','10','2026-12-27')],[b('OTHR','10',today,null,'USD')],[b('OTHR','abc')],[b('INFO','10')]])assert.throws(()=>selectBankBalance(raw,today,true,true,true),/BALANCE/);
 assert.throws(()=>selectBankBalance([b('OTHR','321')],today,true,true),/BALANCE/);
 assert.throws(()=>selectBankBalance([b('OTHR','321')],today,false,true,true),/BALANCE/);
});
