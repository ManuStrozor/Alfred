let initial=0,redirected=0,redirect=false,state='',mode='normal';const kid='12345678-1234-4234-8234-123456789abc';
export default {async fetch(req){const u=new URL(req.url);if(u.hostname==='probe.invalid'){
 if(u.pathname==='/reset'){initial=0;redirected=0;redirect=false;mode='normal';state='';return new Response('OK');}
 if(u.pathname==='/redirect'){redirect=true;return new Response('OK');}if(u.pathname==='/state')return new Response(state);if(['/available-only','/incomplete','/ambiguous','/zero-pending','/zero-booked','/zero-invalid'].includes(u.pathname)){mode=u.pathname.slice(1);return new Response('OK');}return Response.json({initial,redirected});}
 if(u.hostname!=='api.enablebanking.com'){redirected++;return new Response('unexpected',{status:500});}
 initial++;if(!req.headers.get('Authorization')?.startsWith('Bearer '))return new Response('missing auth',{status:401});
 if(redirect)return new Response(null,{status:302,headers:{Location:'https://never-contact.invalid/stolen'}});
 if(u.pathname==='/application')return Response.json({active:true,kid,environment:'PRODUCTION',services:['AIS'],redirect_urls:['https://alfred.test.workers.dev/callback']});
 if(u.pathname==='/aspsps')return Response.json({aspsps:[{name:'Banque fictive',country:'FR'}]});
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
 if(u.pathname==='/auth'){const b=await req.json();state=b.state;return Response.json({url:'https://auth.enablebanking.com/ais/start?factice=1'});}
 if(u.pathname==='/sessions')return Response.json({session_id:'12345678-4321-4321-8321-123456789abc',aspsp:{name:'Banque fictive',country:'FR'},accounts:[{uid:'12345678-4321-4321-8321-123456789def',identification_hash:'factice',currency:'EUR'}],access:{valid_until:new Date(Date.now()+3600000).toISOString()}});
 if(u.pathname.endsWith('/balances')){const b=(type,amount)=>({balance_type:type,balance_amount:{currency:'EUR',amount},reference_date:today});const balances=[b('ITAV','95.00'),...(mode==='available-only'?[]:[b('CLBD','100.00')])];if(mode==='ambiguous')balances.push(b('ITAV','94.00'));return Response.json({balances});}
 if(u.pathname.endsWith('/transactions')){if(mode==='incomplete'&&u.searchParams.get('continuation_key'))return new Response(null,{status:503});const t=(status,ref,amount)=>({status,entry_reference:ref,booking_date:today,transaction_amount:{currency:'EUR',amount},credit_debit_indicator:'DBIT',remittance_information:['FICTIF']});const extra=mode==='zero-pending'?[t('PDNG','test-zero','0.00')]:mode==='zero-booked'?[t('BOOK','test-zero','0.00'),{...t('BOOK','test-credit','0'),credit_debit_indicator:'CRDT',remittance_information:[]}]:mode==='zero-invalid'?[t('BOOK','test-invalid','0.001')]:[];return Response.json({transactions:[t('BOOK','synthetic-booked','5.00'),t('PDNG','synthetic-pending','10.00'),...extra],continuation_key:mode==='incomplete'?'p2':null});}
 return new Response('unexpected',{status:404});}};
