package fr.manu.alfred.banque;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public final class DirectCipherTest {
 public static void main(String[] args) throws Exception {
  byte[] key=new byte[32],nonce=new byte[12];Arrays.fill(key,(byte)7);Arrays.fill(nonce,(byte)9);
  byte[] result=DirectCipher.encrypt(key,nonce,"{\"synthetique\":true}".getBytes(StandardCharsets.UTF_8),"AAAAAAAAAAAAAAAAAAAAAA",1798621200000L,"2026-12-30");
  StringBuilder hex=new StringBuilder();for(byte b:result)hex.append(String.format("%02x",b&255));
  if(!hex.toString().equals("5ca7f7edd084a904d40bba4d83c899aba6c5068e8db74632e1c0d6b482584951ba900a3d"))throw new AssertionError("Incompatible AES-GCM/AAD with WebCrypto");
  byte[] changed=DirectCipher.encrypt(key,nonce,"{\"synthetique\":true}".getBytes(StandardCharsets.UTF_8),"AAAAAAAAAAAAAAAAAAAAAA",1798621200001L,"2026-12-30");
  if(Arrays.equals(result,changed))throw new AssertionError("Generation not bound in AAD");
  System.out.println("DirectCipher vector OK");
 }
}
