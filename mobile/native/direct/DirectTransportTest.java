package fr.manu.alfred.banque;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

/** Synthetic JVM harness only: route/slot/code identity, fake relays and
 * failure paths. The actual AndroidKeyStore and network require device QA. */
public final class DirectTransportTest {
 private static void check(boolean value){if(!value)throw new AssertionError();}
 interface Job{void run() throws Exception;}
 private static void rejects(Job job) throws Exception {try{job.run();throw new AssertionError("Unexpected success");}catch(IllegalArgumentException expected){}}
 static String b64(byte[] bytes){return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);}
 static String code(String prefix,String pair,String claim,String key) throws Exception {
  String body=prefix+"."+pair+"."+claim+"."+key;
  return body+"."+b64(Arrays.copyOf(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8)),16));
 }
 static String fixture(int len,int seed){byte[] data=new byte[len];Arrays.fill(data,(byte)seed);return b64(data);}
 static String[] verify(DirectTransport t,String code) throws Exception{return t.verifyPairCode(code,Base64.getUrlDecoder()::decode);}

 /** No socket or real credentials: exact endpoint routed to two maps.
  * A token from the other relay is rejected, and failing revoke keeps it. */
 static final class FakeRelay {
  final Map<String,String> tokens=new HashMap<>();
  final Map<String,String> claims=new HashMap<>();
  int posts=0;
  boolean offline=false;
  String claim(DirectTransport target,String code) throws Exception {
   String[] p=verify(target,code);
   URL endpoint=target.endpoint("claim");check(endpoint.getPath().equals("/v1/claim"));
   String token=fixture(32,target==DirectTransport.LEGACY?95:96);
   claims.put(endpoint.getHost(),p[2]);tokens.put(endpoint.getHost(),token);posts++;
   return token;
  }
  void post(DirectTransport target,String op,String token) throws Exception {
   URL url=target.endpoint(op);if(offline||!token.equals(tokens.get(url.getHost())))throw new IllegalArgumentException("offline or wrong audience");
   posts++;if(op.equals("disconnect"))tokens.remove(url.getHost());
  }
 }
 public static void main(String[] args) throws Exception {
  DirectTransport l=DirectTransport.LEGACY,m=DirectTransport.MCP;
  check(DirectTransport.selected(null)==l&&DirectTransport.selected("legacy")==l&&DirectTransport.selected("mcp")==m);
  rejects(()->DirectTransport.selected("https://example.invalid/"));
  l.checkStored(null);l.checkStored("legacy");m.checkStored("mcp");
  rejects(()->m.checkStored(null));rejects(()->m.checkStored("legacy"));rejects(()->l.checkStored("mcp"));
  l.checkExpected("legacy");m.checkExpected("mcp");rejects(()->l.checkExpected("mcp"));rejects(()->m.checkExpected(null));
  check(l.slot.equals("sealed")&&l.alias.equals("AlfredDirectAssociationV1"));
  check(!m.slot.equals(l.slot)&&!m.alias.equals(l.alias));
  for(DirectTransport t:DirectTransport.values()){
   for(String op:new String[]{"claim","publish","commands","receipt","disconnect"}){
    URL u=t.endpoint(op);check(u.getProtocol().equals("https")&&u.getHost().equals(t==l?"alfred-chatgpt-relay.manustrozor.workers.dev":"alfred-mcp-relay.manustrozor.workers.dev")&&u.getPath().equals("/v1/"+op)&&u.getQuery()==null);
   }
   rejects(()->t.endpoint("https://example.invalid/"));rejects(()->t.endpoint("../claim"));rejects(()->t.endpoint("publish?elsewhere=1"));
  }
  for(String op:new String[]{"enroll","authorization/inspect","authorization/approve","authorization/deny","pair"}){
   URL route=m.deviceEndpoint("POST",op);check(route.getProtocol().equals("https")&&route.getHost().equals("alfred-mcp.manustrozor.workers.dev")&&route.getPath().equals("/api/device/"+op)&&route.getQuery()==null);
   rejects(()->l.deviceEndpoint("POST",op));
  }
  check(m.deviceEndpoint("GET","status").getPath().equals("/api/device/status"));
  check(m.deviceEndpoint("DELETE","pair").getPath().equals("/api/device/pair"));
  check(m.deviceEndpoint("DELETE","access").getPath().equals("/api/device/access"));
  rejects(()->m.deviceEndpoint("POST","../status"));rejects(()->m.deviceEndpoint("GET","enroll"));rejects(()->m.deviceEndpoint("POST","access"));rejects(()->m.deviceEndpoint("GET","status?token=leak"));
  String old=code("ALFRED1",fixture(16,3),fixture(32,4),fixture(32,5)),next=code("ALFRED2",fixture(16,6),fixture(32,7),fixture(32,8));
  check(verify(l,old)[0].equals("ALFRED1")&&verify(m,next)[0].equals("ALFRED2"));
  rejects(()->verify(m,old));rejects(()->verify(l,next));rejects(()->verify(m,old.replace("ALFRED1","ALFRED2")));
  rejects(()->verify(m,code("ALFRED2",fixture(16,6),fixture(32,7),fixture(32,7))));
  FakeRelay f=new FakeRelay();
  rejects(()->f.claim(m,old));check(f.posts==0);
  String oldToken=f.claim(l,old),newToken=f.claim(m,next);
  check(!oldToken.equals(newToken));check(f.claims.get(l.endpoint("claim").getHost()).equals(verify(l,old)[2]));
  check(f.claims.get(m.endpoint("claim").getHost()).equals(verify(m,next)[2]));
  check(!f.claims.containsValue(verify(l,old)[3])&&!f.claims.containsValue(verify(m,next)[3]));
  f.post(l,"publish",oldToken);f.post(m,"publish",newToken);rejects(()->f.post(m,"receipt",oldToken));
  f.offline=true;rejects(()->f.post(m,"disconnect",newToken));f.offline=false;
  f.post(m,"commands",newToken);f.post(l,"commands",oldToken);
  f.post(m,"disconnect",newToken);rejects(()->f.post(m,"commands",newToken));f.post(l,"receipt",oldToken);
  check(DirectTransport.pending(true,0)&&DirectTransport.pending(false,1)&&!DirectTransport.pending(false,0));
  System.out.println("DirectTransport two fixed audiences, code formats, isolated slots and pending guards OK");
 }
}
