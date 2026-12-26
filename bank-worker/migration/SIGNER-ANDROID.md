# Signer Alfred sur Android, sans ordinateur

L'APK 0.4.2 a été compilée sans la clé de test. L'empreinte SHA-256 de GitHub est `ea2b22f3463fac43d2a931e5874b2e85abf27e9b5afa2e41526cf97c210da379`. Ne signe aucun fichier qui ne corresponde pas à cette empreinte. Les commandes ci-dessous utilisent les paquets officiels [Termux](https://f-droid.org/packages/com.termux/) ; [apksigner](https://github.com/termux/termux-packages/blob/master/packages/apksigner/build.sh) embarque l'outil Android SDK officiel et dépend d'OpenJDK.

**Aucun terminal distant, aucune clé envoyée à GitHub ou à un assistant.** Les commandes doivent être exécutées par toi sur ton téléphone, dans Termux. Si Termux n'est pas déjà installé, préfère F-Droid, et ne mélange pas différentes versions provenant de sources distinctes. Si tu ne veux pas installer ce logiciel supplémentaire, attends ton PC. Il n'y a pas d'urgence ni d'obligation de donner accès à tes données.

## 1. Télécharger l'APK et vérifier son empreinte

Dans Termux, colle ce bloc (tu peux sélectionner « Oui » à l'installation des paquets officiels) :

```sh
pkg update
pkg install apksigner curl
mkdir -p "$HOME/.alfred"
chmod 700 "$HOME/.alfred"
cd "$HOME/.alfred"
curl -fL 'https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-0.4.2-2/Alfred-0.4.2-unsigned.apk' -o Alfred-0.4.2-unsigned.apk
printf '%s\n' 'ea2b22f3463fac43d2a931e5874b2e85abf27e9b5afa2e41526cf97c210da379  Alfred-0.4.2-unsigned.apk' | sha256sum -c -
```

Le dernier résultat doit être **Alfred-0.4.2-unsigned.apk: OK**. S'il ne l'est pas, arrête-toi. Ne désinstalle pas la version de référence d'Alfred.

## 2. Créer une clé Android personnelle une seule fois

Si tu ne disposes pas encore d'une clé de release Android pour cette version, tape :

```sh
cd "$HOME/.alfred"
test ! -e alfred-release.p12 && keytool -genkeypair -keystore alfred-release.p12 -storetype PKCS12 -alias alfred -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Alfred"
```

L'outil demande un mot de passe à saisir directement dans le terminal. Choisis-en un fort et sauvegarde-le dans ton coffre personnel. Ne le mets pas dans une commande ni dans le chat. Si le fichier existe déjà, la commande ne l'écrase pas. Réutilise la même clé pour toutes les futures mises à jour de l'APK privé.

**Sauvegarde indispensable :** ne désinstalle pas Termux, ne vide pas ses données et ne perds pas le téléphone sans avoir conservé le fichier chiffré `alfred-release.p12` et le mot de passe séparément dans un stockage privé sous ton contrôle. Ce fichier est dans le dossier privé de Termux. Si nécessaire, utilise le transfert local de TON gestionnaire de mots de passe/stockage chiffré et retire la copie temporaire de Téléchargements après avoir vérifié la sauvegarde. N'en envoie jamais une copie à l'assistant, par e-mail ou dans un dépôt. Cette clé Android est distincte du PEM Enable Banking.

## 3. Signer et vérifier

Dans Termux :

```sh
cd "$HOME/.alfred"
printf '%s\n' 'ea2b22f3463fac43d2a931e5874b2e85abf27e9b5afa2e41526cf97c210da379  Alfred-0.4.2-unsigned.apk' | sha256sum -c - && apksigner sign --ks alfred-release.p12 --ks-key-alias alfred --out Alfred-0.4.2-signe.apk Alfred-0.4.2-unsigned.apk
apksigner verify --verbose --print-certs Alfred-0.4.2-signe.apk
```

Saisis ton mot de passe seulement quand l'outil le demande. Le résultat doit confirmer que la signature est valide (verifies). L'empreinte du certificat public peut être conservée pour vérifier les futures mises à jour ; elle n'est pas la clé privée. Après vérification, tu peux copier **seulement l'APK signée** dans Téléchargements :

```sh
termux-setup-storage
apksigner verify Alfred-0.4.2-signe.apk && cp Alfred-0.4.2-signe.apk "$HOME/storage/downloads/"
```

Android te demandera l'accès aux fichiers partagés pour cette copie. Ouvre l'APK signée depuis Fichiers → Téléchargements, installe-la si tu le souhaites, puis révoque l'autorisation « Installer des applications inconnues » de l'application de fichiers si tu l'avais activée pour cette opération. Ne copie pas la clé privée dans Téléchargements pour installer l'APK.

## 4. Appairage

Le Worker ne doit être configuré qu'avec le [guide d'initialisation propriétaire](INITIALISATION.md). Dans l'Alfred signé, ouvre Ma banque · lecture seule, renseigne l'URL de ton Worker et le code d'appairage sauvegardé dans ton coffre, puis choisis ta banque. Ton autorisation se fait sur le site bancaire officiel. L'assistant n'a pas besoin de connaître tes valeurs ni de voir ton relevé.

Ce flux est documenté et repose sur des paquets réellement disponibles ; l'installation/signature sur ton appareil n'a pas été effectuée ni vérifiée par nous. [Documentation Android apksigner](https://developer.android.com/tools/apksigner).
