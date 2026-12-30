package fr.manu.alfred.banque;

import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Protocol v1. The caller supplies a fresh cryptographic 96-bit nonce. */
final class DirectCipher {
 static byte[] encrypt(byte[] key,byte[] nonce,byte[] plaintext,String pair,long generation,String day) throws Exception {
  if(key.length!=32||nonce.length!=12||!pair.matches("[A-Za-z0-9_-]{22}")||!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new IllegalArgumentException();
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
  cipher.updateAAD(("ALFRED1|"+pair+"|"+generation+"|"+day).getBytes(StandardCharsets.UTF_8));
  return cipher.doFinal(plaintext);
 }
 static byte[] transform(byte[] key,byte[] nonce,byte[] bytes,String aad,boolean encrypt) throws Exception {
  if(key.length!=32||nonce.length!=12)throw new IllegalArgumentException();
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(encrypt?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
  cipher.updateAAD(aad.getBytes(StandardCharsets.UTF_8));return cipher.doFinal(bytes);
 }
}
