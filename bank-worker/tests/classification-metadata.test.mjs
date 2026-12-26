import test from 'node:test';
import assert from 'node:assert/strict';
import {classificationMetadata} from '../worker.mjs';
test('classification metadata across banks, including safely named additional classifications, no arbitrary personal identifiers',()=>{
 const raw={bank_transaction_code:{code:'TRANSFER',sub_code:'INTERNAL',description:'Internal movement'},merchant_category_code:'1234',credit_debit_indicator:'DBIT',status:'BOOK',remittance_information:['To EUR','To savings'],creditor:{name:'PRIVATE_NAME',postal_address:{street:'PRIVATE_STREET'}},creditor_account:{iban:'PRIVATE_IBAN'},note:'PRIVATE_NOTE',reference_number:'PRIVATE_REF',session_id:'PRIVATE_SESSION',provider:{category:'internal',custom_type:'deposit',credentials:{type:'PRIVATE_SECRET'},transaction_id:'PRIVATE_ID',token:'PRIVATE_TOKEN'},transaction_amount:{amount:'1000',currency:'EUR'}};
 const m=classificationMetadata(raw);
 assert.equal(m['bank_transaction_code.code'],'TRANSFER');
 assert.equal(m['bank_transaction_code.sub_code'],'INTERNAL');
 assert.equal(m['provider.category'],'internal');
 assert.equal(m['provider.custom_type'],'deposit');
 assert.equal(m['presence.creditor_account'],true);
 assert.equal(m['remittance_information.1'],'To savings');
 assert.equal(m.merchant_category_code,'1234');
 assert.ok(!JSON.stringify(m).includes('PRIVATE_'));
 assert.ok(!JSON.stringify(m).includes('1000'));
});
test('projection bounded, invalid or nested secrets omitted',()=>{
 const raw={bank_transaction_code:{description:'a'.repeat(251)},metadata:{private_key:{description:'PRIVATE_KEY'},access_token:{type:'SECRET'}},...Object.fromEntries(Array.from({length:300},(_,i)=>[`provider${i}_code`,'x'.repeat(100)]))};
 const m=classificationMetadata(raw);assert.ok(Object.keys(m).length<=80);assert.ok(JSON.stringify(m).length<5000);assert.ok(!JSON.stringify(m).includes('SECRET'));assert.ok(!JSON.stringify(m).includes('PRIVATE_KEY'));
});
