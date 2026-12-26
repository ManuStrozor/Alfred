let initial=0,redirected=0,redirect=false;const kid='12345678-1234-4234-8234-123456789abc';
export default {fetch(req){const u=new URL(req.url);if(u.hostname==='probe.invalid'){
 if(u.pathname==='/reset'){initial=0;redirected=0;redirect=false;return new Response('OK');}
 if(u.pathname==='/redirect'){redirect=true;return new Response('OK');}return Response.json({initial,redirected});}
 if(u.hostname!=='api.enablebanking.com'){redirected++;return new Response('unexpected',{status:500});}
 initial++;if(!req.headers.get('Authorization')?.startsWith('Bearer '))return new Response('missing auth',{status:401});
 if(redirect)return new Response(null,{status:302,headers:{Location:'https://never-contact.invalid/stolen'}});
 if(u.pathname==='/application')return Response.json({active:true,kid,environment:'PRODUCTION',services:['AIS'],redirect_urls:['https://alfred.test.workers.dev/callback']});
 if(u.pathname==='/aspsps')return Response.json({aspsps:[{name:'Banque fictive',country:'FR'}]});return new Response('unexpected',{status:404});}};
