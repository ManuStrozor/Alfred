# Configurer Alfred manuellement (sans Apps Script)

Le Worker est déjà déployé. Cette procédure ne requiert ni l'ancien outil Apps Script, ni jeton Cloudflare, ni fichier PEM sur disque. Elle est réservée au propriétaire qui dispose **déjà de sa clé privée Enable Banking complète**. Reste dans ton propre navigateur/terminal privé : aucune capture d'écran, aucun partage de clé ni de code d'appairage.

## 1. Nettoyer la tentative de migration précédente

N'exécute plus InitialisationPrivee. Supprime uniquement le fichier de script temporaire `InitialisationPrivee.gs` que tu as ajouté dans l'ancien projet, puis enregistre sans cliquer sur Déployer. Ne modifie pas ALFRED_OWNER, EB_APP_ID ou EB_PRIVATE_KEY dans l'ancien projet. Révoque le jeton temporaire Cloudflare qui a été créé pour cette migration ; il n'est plus nécessaire. Le jeton utilisé pour le déploiement GitHub a déjà été supprimé de GitHub et doit aussi être révoqué.

## 2. Préparer les valeurs sur ton téléphone

Si tu as Termux, installe le paquet officiel OpenSSL (une fois) :

```sh
pkg install openssl-tool
```

Dans **ton Termux local**, colle ce bloc en une fois. Il génère deux aléas indépendants de 32 octets et calcule une empreinte SHA-256 du code d’appairage en UTF-8. Aucune valeur n'est transmise à un service.

```sh
PAIR=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\r\n')
STATE=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\r\n')
HASH=$(printf '%s' "$PAIR" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
if [ "${#PAIR}" = 43 ] && [ "${#STATE}" = 43 ] && [ "${#HASH}" = 43 ]; then
  printf 'Code appairage: %s\nSTATE_KEY: %s\nOWNER_TOKEN_HASH: %s\n' "$PAIR" "$STATE" "$HASH"
else
  printf 'Génération incomplète : ne rien renseigner.\n'
fi
```

Conserve le code d'appairage **uniquement dans ton coffre personnel** ; il sera saisi dans l'APK, jamais dans Cloudflare. STATE_KEY et OWNER_TOKEN_HASH doivent être copiées chacune dans la variable du même nom. Ce sont toutes des chaînes de 43 caractères base64url (lettres, chiffres, tiret, underscore), sans espaces ni caractère égal. Ne regénère pas les valeurs après les avoir installées ; sinon l'appairage ne correspondrait plus, et un changement de STATE_KEY rendrait les sessions chiffrées illisibles.

## 3. Ajouter les trois secrets dans Cloudflare

Dans [les variables et secrets du seul Worker alfred](https://dash.cloudflare.com/?to=/:account/workers/services/view/alfred/production/settings#variables), utilise « Ajouter une variable » puis type **Secret**. Ne touche pas à PUBLIC_ORIGIN, à EB_APP_ID (déjà renseigné en texte) ou à la liaison OWNER.

1. `EB_PRIVATE_KEY` : colle le PEM complet PKCS#8 avec ses deux délimiteurs exacts `-----BEGIN PRIVATE KEY-----` et `-----END PRIVATE KEY-----`. Alfred historique produit le format PKCS8PRV. Les véritables retours à la ligne LF ou CRLF et espaces du PEM sont acceptés par le Worker. Si le texte copié est une représentation JSON avec des `\\n` ou `\\r\\n` littéraux (deux caractères, antislash + lettre), remplace ces séquences par de véritables sauts de ligne dans ton éditeur privé et retire les éventuels guillemets d'encadrement. Ne convertis rien dans le chat. Si les délimiteurs disent RSA PRIVATE KEY ou si la clé est incomplète/masquée, arrête-toi : ce format n'est pas celui attendu.
2. `STATE_KEY` : copie la valeur STATE_KEY de ton terminal privé.
3. `OWNER_TOKEN_HASH` : copie la valeur OWNER_TOKEN_HASH, **pas** le code d'appairage. Cette dernière entrée active l'authentification ; la laisser en dernier évite un appairage incomplet.

Enregistre/déploie ces variables selon le bouton Cloudflare. Contrôle les **noms** des trois secrets dans le tableau de bord, pas leurs valeurs. Efface le presse-papiers après utilisation et ferme la session privée du terminal (tu peux saisir `unset PAIR STATE HASH; clear` pour vider les variables ; efface aussi le tampon de défilement/ferme la session). Ne conserve pas de copie en clair des secrets dans Téléchargements.

Si tu n'as pas de PC, le [guide pour signer l'APK sur Android](SIGNER-ANDROID.md) utilise le même Termux. Une fois l'APK signée et installée, ouvre **Ma banque · lecture seule**, saisie de `https://alfred.manustrozor.workers.dev` et de ton code d'appairage. Tu devras ensuite donner ton propre consentement à la banque. Ne communique ni le code, ni les secrets, ni des données bancaires : indique seulement « configuré » ou le message d'erreur masqué.

Références : [OpenSSL rand (CSPRNG)](https://docs.openssl.org/master/man1/openssl-rand/), [Termux openssl-tool](https://github.com/termux/termux-packages/blob/master/packages/openssl/openssl-tool.subpackage.sh), [Secrets Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/). Le format des trois secrets correspond au code Worker déployé ; aucune clé réelle n'a été lue ni vérifiée par nous.
