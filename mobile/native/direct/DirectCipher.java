package fr.manu.alfred.banque;

import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Authenticated snapshot/command encryption. The caller supplies a fresh 96-bit nonce. */
final class DirectCipher {
 static byte[] transform(byte[] key,byte[] nonce,byte[] bytes,String aad,boolean encrypt) throws Exception {
  if(key.length!=32||nonce.length!=12)throw new IllegalArgumentException();
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(encrypt?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
  cipher.updateAAD(aad.getBytes(StandardCharsets.UTF_8));return cipher.doFinal(bytes);
 }
}
