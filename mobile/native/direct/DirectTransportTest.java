package fr.manu.alfred.banque;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

/** Synthetic JVM harness only: route/slot/code identity, fake relay and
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

 /** No socket or real credentials: exact endpoint routed to a map.
  * An unrelated token is rejected, and failing revoke keeps it. */
 static final class FakeRelay {
  final Map<String,String> tokens=new HashMap<>();
  final Map<String,String> claims=new HashMap<>();
  int posts=0;
  boolean offline=false;
  String claim(DirectTransport target,String code) throws Exception {
   String[] p=verify(target,code);
   URL endpoint=target.endpoint("claim");check(endpoint.getPath().equals("/v1/claim"));
   String token=fixture(32,96);
   claims.put(endpoint.getHost(),p[2]);tokens.put(endpoint.getHost(),token);posts++;
   return token;
  }
  void post(DirectTransport target,String op,String token) throws Exception {
   URL url=target.endpoint(op);if(offline||!token.equals(tokens.get(url.getHost())))throw new IllegalArgumentException("offline or wrong audience");
   posts++;if(op.equals("disconnect"))tokens.remove(url.getHost());
  }
 }
 public static void main(String[] args) throws Exception {
  DirectTransport m=DirectTransport.MCP;
  check(DirectTransport.values().length==1);
  check(DirectTransport.selected(null)==m&&DirectTransport.selected("legacy")==m&&DirectTransport.selected("mcp")==m);
  rejects(()->DirectTransport.selected("https://example.invalid/"));
  m.checkStored("mcp");rejects(()->m.checkStored(null));rejects(()->m.checkStored("legacy"));
  m.checkExpected("mcp");rejects(()->m.checkExpected("legacy"));rejects(()->m.checkExpected(null));
  check(m.slot.equals("sealed_mcp")&&m.alias.equals("AlfredDirectAssociationMcpV1"));
  for(String op:new String[]{"claim","publish","commands","receipt","disconnect"}){
   URL u=m.endpoint(op);check(u.getProtocol().equals("https")&&u.getHost().equals("alfred-mcp-relay.manustrozor.workers.dev")&&u.getPath().equals("/v1/"+op)&&u.getQuery()==null);
  }
  rejects(()->m.endpoint("https://example.invalid/"));rejects(()->m.endpoint("../claim"));rejects(()->m.endpoint("publish?elsewhere=1"));
  for(String op:new String[]{"enroll","authorization/inspect","authorization/approve","authorization/deny","pair"}){
   URL route=m.deviceEndpoint("POST",op);check(route.getProtocol().equals("https")&&route.getHost().equals("alfred-mcp.manustrozor.workers.dev")&&route.getPath().equals("/api/device/"+op)&&route.getQuery()==null);
  }
  check(m.deviceEndpoint("GET","status").getPath().equals("/api/device/status"));
  check(m.deviceEndpoint("DELETE","pair").getPath().equals("/api/device/pair"));
  check(m.deviceEndpoint("DELETE","access").getPath().equals("/api/device/access"));
  rejects(()->m.deviceEndpoint("POST","../status"));rejects(()->m.deviceEndpoint("GET","enroll"));rejects(()->m.deviceEndpoint("POST","access"));rejects(()->m.deviceEndpoint("GET","status?token=leak"));
  String old=code("ALFRED1",fixture(16,3),fixture(32,4),fixture(32,5)),next=code("ALFRED2",fixture(16,6),fixture(32,7),fixture(32,8));
  check(verify(m,next)[0].equals("ALFRED2"));
  rejects(()->verify(m,old));rejects(()->verify(m,old.replace("ALFRED1","ALFRED2")));
  rejects(()->verify(m,code("ALFRED2",fixture(16,6),fixture(32,7),fixture(32,7))));
  FakeRelay f=new FakeRelay();
  rejects(()->f.claim(m,old));check(f.posts==0);
  String newToken=f.claim(m,next);
  check(f.claims.get(m.endpoint("claim").getHost()).equals(verify(m,next)[2]));
  check(!f.claims.containsValue(verify(m,next)[3]));
  f.post(m,"publish",newToken);rejects(()->f.post(m,"receipt",fixture(32,95)));
  f.offline=true;rejects(()->f.post(m,"disconnect",newToken));f.offline=false;
  f.post(m,"commands",newToken);
  f.post(m,"disconnect",newToken);rejects(()->f.post(m,"commands",newToken));
  check(DirectTransport.pending(true,0)&&DirectTransport.pending(false,1)&&!DirectTransport.pending(false,0));
  System.out.println("DirectTransport definitive audience, strict code/slot identity and pending guards OK");
 }
}
