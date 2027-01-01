package fr.manu.alfred.banque;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public final class DirectCipherTest {
 public static void main(String[] args) throws Exception {
  byte[] key=new byte[32],nonce=new byte[12];Arrays.fill(key,(byte)7);Arrays.fill(nonce,(byte)9);
  String richAAD="ALFRED2|AAAAAAAAAAAAAAAAAAAAAA|1798621200000|2026-12-30";
  String cmdAAD="ALFRED-CMD2|AAAAAAAAAAAAAAAAAAAAAA|BBBBBBBBBBBBBBBBBBBBBB|1798621200000|1798621260000";
  byte[] raw="{\"synthetique\":true}".getBytes(StandardCharsets.UTF_8);
  byte[] rich=DirectCipher.transform(key,nonce,raw,richAAD,true);
  byte[] command=java.util.HexFormat.of().parseHex("5ca7f7edd084a904d40bba4d83c899aba6c5068e3491277fb3252925a2d5804a2b869784");
  if(!java.util.HexFormat.of().formatHex(rich).equals("5ca7f7edd084a904d40bba4d83c899aba6c5068e2723017d6c2dae70add930a47c52aac5"))throw new AssertionError("V2 vector incompatible");
  if(Arrays.equals(rich,DirectCipher.transform(key,nonce,raw,richAAD+"!",true)))throw new AssertionError("Generation/AAD not authenticated");
  if(!Arrays.equals(raw,DirectCipher.transform(key,nonce,command,cmdAAD,false)))throw new AssertionError("Command vector incompatible");
  try{DirectCipher.transform(key,nonce,command,cmdAAD+"!",false);throw new AssertionError("Command AAD tamper accepted");}catch(javax.crypto.AEADBadTagException expected){}
  System.out.println("DirectCipher v2/command vectors OK");
 }
}
