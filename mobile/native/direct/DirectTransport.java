package fr.manu.alfred.banque;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;

/** The only two authorized relay destinations during the migration. Service
 * IDs, encrypted storage slots and code prefixes are deliberately independent
 * of the snapshot-envelope version. Never accept a URL from a pairing code. */
enum DirectTransport {
 LEGACY("legacy","ALFRED1","https://alfred-chatgpt-relay.manustrozor.workers.dev/v1/","sealed","AlfredDirectAssociationV1"),
 MCP("mcp","ALFRED2","https://alfred-mcp-relay.manustrozor.workers.dev/v1/","sealed_mcp","AlfredDirectAssociationMcpV1");
 final String id,prefix,relay,slot,alias;
 DirectTransport(String id,String prefix,String relay,String slot,String alias){this.id=id;this.prefix=prefix;this.relay=relay;this.slot=slot;this.alias=alias;}
 static DirectTransport selected(String raw){
  if(raw==null||"legacy".equals(raw))return LEGACY;
  if("mcp".equals(raw))return MCP;
  throw new IllegalArgumentException("Invalid relay service");
 }
 /** Old encrypted documents did not contain a service. Only the original
  * legacy storage slot may interpret an absent discriminator as legacy. */
 void checkExpected(String expected){if(expected==null||!id.equals(expected))throw new IllegalArgumentException("Unexpected relay service");}
 void checkStored(String raw){
  if(raw==null&&this==LEGACY)return;
  if(raw==null||!id.equals(raw))throw new IllegalArgumentException("Association does not match storage slot");
 }
 URL endpoint(String op) throws Exception {
  switch(op){
  case "claim":case "publish":case "commands":case "receipt":case "disconnect": return new URL(relay+op);
  default:throw new IllegalArgumentException("Invalid relay operation");
  }
 }
 /** Owner authentication is independent of the encrypted relay. Only the
  * fixed MCP origin and explicit method/path combinations are permitted. */
 URL deviceEndpoint(String method,String op) throws Exception {
  if(this!=MCP)throw new IllegalArgumentException("Only MCP supports owner device authentication");
  switch(op){
  case "enroll":case "authorization/inspect":case "authorization/approve":case "authorization/deny":
   if(!"POST".equals(method))throw new IllegalArgumentException();break;
  case "pair":if(!"POST".equals(method)&&!"DELETE".equals(method))throw new IllegalArgumentException();break;
  case "access":if(!"DELETE".equals(method))throw new IllegalArgumentException();break;
  case "status":if(!"GET".equals(method))throw new IllegalArgumentException();break;
  default:throw new IllegalArgumentException("Invalid device operation");
  }
  return new URL("https://alfred-mcp.manustrozor.workers.dev/api/device/"+op);
 }
 private static boolean idOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{22}");}
 private static boolean secretOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{43}");}
 interface Decoder { byte[] decode(String value); }
 String[] verifyPairCode(String code,Decoder decoder) throws Exception {
  String[] parts=code==null?new String[0]:code.trim().split("\\.",-1);
  if(parts.length!=5||!prefix.equals(parts[0])||!idOk(parts[1])||!secretOk(parts[2])||!secretOk(parts[3])||parts[2].equals(parts[3])||!idOk(parts[4]))throw new IllegalArgumentException("Invalid pairing code");
  byte[] checksum=Arrays.copyOf(MessageDigest.getInstance("SHA-256").digest((prefix+"."+parts[1]+"."+parts[2]+"."+parts[3]).getBytes(StandardCharsets.UTF_8)),16);
  if(!MessageDigest.isEqual(checksum,decoder.decode(parts[4])))throw new IllegalArgumentException("Invalid pairing checksum");
  return parts;
 }
 static boolean pending(boolean applying,int receipts){return applying||receipts>0;}
}
