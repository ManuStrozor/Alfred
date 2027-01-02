# Alfred MCP — intégration définitive

Connexion privée vérifiée : **pas de Google, pas de compte tiers et pas d’accès bancaire en écriture**. Le Site Alfred privé est la passerelle propriétaire, `alfred-mcp` le serveur d’autorité intégrant le relais chiffré (transfert de namespace prévu en 0.16.7). Le Worker bancaire `alfred` reste indépendant. Le Site et le relais précédents ainsi que le paquet autonome incompatibles ou redondants sont retirés ; ne pas les recréer. Voir [état vérifié](../docs/etat-actuel.md).

> Candidat 0.16.7 (pas encore déployé) : le DO chiffré est transféré dans `alfred-mcp`, la passerelle change de slug sur son projet existant. Voir [migration](RELAY-MERGE.md). La topologie ci-dessous décrit la production 0.16.5 jusqu’à validation de la bascule.

## Topologie et contrat

```
ChatGPT (plugin Alfred adossé au Site privé)
  -> passerelle Sites propriétaire (grant OAuth chiffré, aucun instantané stocké)
  -> OAuth 2.1 / PKCE S256 (DCR, approbation par Alfred Android)
  -> https://alfred-mcp.manustrozor.workers.dev/mcp
       D1 dédiée : téléphone propriétaire, autorisations, clé AEAD enveloppée
       KV dédiée : autorisations OAuth (bibliothèque Cloudflare)
       binding DO local RELAY : chiffré, watermark, commandes, reçus
Android -> alfred-mcp HTTPS fixe (/api/device + /v1/ ALFRED2)
```

Le [relais](../chatgpt-relay/worker.mjs) conserve sa classe et son namespace DO via le transfert Cloudflare vers `alfred-mcp`, sans accès à Enable Banking. Les routes privilégiées restent internes ; les routes `/v1/` publiques n’acceptent que les commandes Android authentifiées. Le DO stocke toujours les chiffrés, non les clés. Voir [procédure de migration](RELAY-MERGE.md). Le code `chatgpt-relay/site-v5/worker/` reste partagé pour les contrats, schémas, chiffrement et validations ; ce n’est plus un Site à déployer. Le Worker indépendant ne lit et ne fait jamais confiance à `oai-authenticated-user-id`, à un nom d'utilisateur fourni par un outil ou à un jeton bancaire.

Publication v2 uniquement (AES-GCM, AAD ALFRED2, 64 KiB, dernière publication consentie, pas de copie en clair en D1). Avec les noms masqués, les catégories personnalisées sont des alias bornés `Catégorie personnalisée N` (1–512), valables dans la publication ; toute autre catégorie personnalisée est masquée côté lecture. Une proposition visant un alias absent/invalide est refusée .. `ALFRED2.<pair>.<claim>.<key>.<checksum>` est un code de 10 min à usage unique ; checksum = 16 premiers octets SHA256 du code sans checksum, en base64url. Le téléphone le reçoit par une API propriétaire fixe, puis le revendique au relais ; aucune URL libre. `ALFRED1` n'est pas proposé par le client définitif ; ses tests de compatibilité restent isolés. Les pairs expirent à 90 jours, commandes à 15 min maximum ; aucun paiement ni virement. Les outils annoncent leur date/âge indépendamment de la fréquence de publication choisie. Le téléphone peut partager automatiquement après consentement explicite ; le relais refuse **423** la publication automatique v2 tant qu'une proposition active attend une décision, dans la même section sérialisée que la création de proposition. La publication manuelle conserve son comportement antérieur.

Le relais ne possède que le chiffré et les métadonnées ; le MCP déchiffre en mémoire pour répondre, donc ce système **ne protège pas** du serveur MCP ou d'un administrateur Cloudflare compromis. Limiter les droits IAM à chaque service, activer MFA administrateur, maintenir clés distinctes, désactiver logs/observabilité de payloads et sauvegardes inutiles. Le code wrappe la clé AEAD en D1 avec AES-GCM sous une KEK séparée, AAD liée à l'identité et au pair ; une fuite D1 seule ne livre pas la clé. Cet enveloppement n'est pas une garantie d'effacement physique dans les sauvegardes techniques. Les secrets ne figurent ni dans le dépôt, ni le package, ni les réponses d'outil.

## Authentification par Alfred

1. **Inscription initiale propriétaire (une seule fois)** : 32 octets aléatoires encodés en base64url (43 caractères, sans padding), générés côté propriétaire. Seul leur SHA-256 hexadécimal (calculé sur le texte ASCII, 64 caractères minuscules) est configuré dans `DEVICE_ENROLLMENT_HASH` et leur échéance UTC dans `DEVICE_ENROLLMENT_EXPIRES_AT` (maximum 60 min dans le futur ; 20 min suggérées). Aucune inscription anonyme avec identité choisie ; administrateur Cloudflare seul peut configurer ce hachage. Le code brut ne doit jamais passer par chat, GitHub, log ou console partagée, ni être stocké en clair par le serveur. Le téléphone contacte `POST /api/device/enroll` par HTTPS ; D1 consomme le hachage une seule fois dans une transaction qui invalide toute ancienne autorisation et association. Le jeton opaque de 32 octets retourné est un credential **téléphone**, non un jeton MCP, à garder seulement dans le stockage natif protégé par Keystore. Il expire après 365 jours. Le serveur ne stocke que son hash.
2. **Connexion ChatGPT** : l'URL OAuth `/authorize` affiche un code aléatoire de 16 octets (22 caractères base64url, 10 min) pour le propriétaire. Ouvrir Alfred Android, saisir ce code, vérifier scopes et adresse de retour, approuver ou refuser explicitement. Dans le navigateur OAuth d'origine, cliquer ensuite « Continuer après approbation ». Le code visible dans le navigateur ne suffit pas pour autoriser un tiers, ne vaut pas inscription, et un navigateur différent ne peut pas terminer. La confirmation est liée à la session de ce navigateur par le cookie de la bibliothèque OAuth, à l'epoch du propriétaire et à la demande exacte, consommée une fois par D1. Le nom du client est une **déclaration DCR**, non une preuve d'identité ; la destination HTTPS exacte est validée séparément.
3. **Association** : seulement après la fin de l'autorisation OAuth, Alfred Android peut créer et revendiquer ALFRED2 ; aucune publication avant autorisation et consentement au partage. Le bouton Déconnecter retire la clé et invalide tous les grants ChatGPT via D1. Le jeton téléphone reste utilisable pour approuver une nouvelle demande. Une demande de révocation échouée côté relais ne doit pas être présentée comme confirmée ; seul l'identifiant opaque du pair retiré (sans clé) est gardé jusqu'à confirmation distante ou expiration, avec reprise au prochain clic ou au cron.
4. **Perte/réinstallation/changement du téléphone** : nouvelle inscription par un **nouveau** code fort et admin Cloudflare. Ancien hash déjà utilisé ne peut jamais être réutilisé. Génération changée atomiquement, ancien jeton téléphone, demandes en attente, ancien accès ChatGPT et clé de pair deviennent invalides. Échec/perte de la réponse d'inscription après consommation : reprovisionner un nouveau hash et une nouvelle échéance, ne jamais réessayer l'ancien code ni activer un mode de récupération public.

## API propriétaire Android (HTTPS fixe)

Aucun CORS, aucune mutation par navigateur ou paramètre d'URL. Requêtes POST JSON exactes ; toutes les routes sauf inscription exigent `Authorization: Bearer <deviceToken>` (pas le jeton du relais ni le jeton OAuth). Le jeton est distinct de la clé et du jeton de publication relayés ; ne pas exposer ces secrets à JavaScript.

| Méthode et route | Corps | Retour |
|---|---|---|
| POST `/api/device/enroll` | `{enrollmentCode}` | 201 `{deviceToken}` |
| POST `/api/device/authorization/inspect` | `{code}` | `{code,expiresAt,scope,clientName,redirectUri}` |
| POST `/api/device/authorization/approve` | `{code,allowProposals:boolean}` | `{approved:true}` |
| POST `/api/device/authorization/deny` | `{code}` | `{denied:true}` |
| GET `/api/device/status` | aucun | `{association,authorized}` |
| POST `/api/device/pair` | `{}` | 201 `{code,expire_le}` ALFRED2 |
| DELETE `/api/device/pair` | aucun | `{supprime:true,relais_revoque:boolean}` |
| DELETE `/api/device/access` | aucun | `{supprime:true,relais_revoque:boolean}` |

Association ∈ absente/active/expirée/à terminer. `authorized` indique une autorisation OAuth complétée dans la génération courante, **pas** la validité instantanée du jeton ChatGPT ou la présence d'un instantané. Une paire existante donne 409 ; une création non revendiquée doit être retirée avant réessai. Après approbation/refus du code, nouvelle décision impossible. Un échec est un statut non-2xx avec message générique sans secret. Limite de débit 429 / Retry-After (D1, fenêtre minute, globale et par ingress IP hachée, purge TTL) sur les routes d'authentification ; le code téléphone et le code d'inscription sont cryptographiquement aléatoires. Ajouter une limite de débit Cloudflare en amont et surveiller les coûts avant déploiement.

## OAuth et séparation des droits

- Flux géré par `@cloudflare/workers-oauth-provider` 1.5.0 (DCR strict, pas CIMD, pas de token statique/compte de service). PKCE S256, URI ChatGPT exacte autorisée (et, sur configuration explicite, l’URI exacte de la [passerelle Sites](sites-bridge/README.md)), `resource` canonique, tokens 15 min et grants 30 jours. En l'absence de resource dans une requête OAuth, la bibliothèque sélectionne son unique resource ; une resource différente est rejetée.
- URL d'autorisation `/authorize`, token `/token`, inscription `/register`, metadata `/.well-known/oauth-authorization-server`, resource metadata `/.well-known/oauth-protected-resource/mcp`. Le serveur ne contacte aucun fournisseur d'identité externe. La page `/` explique la connexion ; aucune session web de gestion, aucune opération ni clé de pair dans le navigateur.
- Scopes `alfred:read` et `alfred:propose`. Le premier ne permet aucune proposition ; le second **ne permet jamais** d'appliquer une modification. Impossible d'approuver une proposition non demandée. Vérification du scope, du propriétaire pseudonymisé D1, de la génération d'autorisation, de l'audience et de l'expiration à chaque appel et échange/rafraîchissement. Cookie de transaction OAuth, origine exacte du POST, CSP anti-framing, no-store. Les props OAuth ne contiennent ni credential téléphone ni donnée personnelle.
- Retrait d'association et révocation : clé retirée et epoch invalidé en D1 avant tentative de révocation distante ; les anciens grants sont inutilisables immédiatement même avant propagation KV, puis nettoyage KV best effort limité aux générations retirées. Les anciennes réponses dans les conversations ne sont pas effacées. Cron purge transitions et compteurs expirés, associations expirées et tombstones après révocation/expiry ; le relais possède son propre alarm/TTL. Une réassociation crée de nouvelles clés, sans relire ni importer le stockage du Site.

Sources primaires : [OAuth OpenAI](https://developers.openai.com/plugins/build/auth), [MCP HTTP Cloudflare](https://developers.cloudflare.com/agents/model-context-protocol/protocol/transport/), [autorisation Cloudflare](https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/).

## Classement groupé (contrat 0.16.2)

`proposer_modifications({publication,items})` crée **une** demande de 2 à 100 classements, où chaque élément contient exactement `{action:"classer_operation",target:"O…",rule,category}`. Même périmètre, génération et règles d'admissibilité que la proposition individuelle ; pas de doublon de référence, de mélange d'actions ni de changement de montant/compte/pochette. La protection des transferts vers un objectif d'épargne reste obligatoire. La proposition nécessite `alfred:propose`, une association et un instantané du jour, et la capacité explicite `capabilities:["batch_classification_v1"]` portée **dans** l'instantané chiffré. Un ancien Android ou un ancien instantané est refusé pour le lot, mais ses propositions individuelles restent valides. Une nouvelle publication compatible suffit ; aucun réappairage requis.

Une seule commande à la fois, expiration 15 min au plus, AAD ALFRED-CMD2 liée à paire/id/génération/expiration. Le lot reste dans le chiffré ; seuls son nombre et les décomptes de résultat sont ajoutés aux métadonnées. Le téléphone compare le nombre annoncé au contenu déchiffré et valide les choix localement. Entrée MCP bornée à 64 Kio, chiffré de lot à 60 000 caractères base64url ; les cas Unicode/échappés trop volumineux sont refusés avant dépôt, donc réduire le lot si nécessaire. Même garde-fou de publication automatique (423) et même preuve locale avant acceptation. Un reçu compté contient `count` et `applied` (1..count pour `applied` ; 0 pour rejet ou conflit ; null pour résultat inconnu, expiration ou supersession). Les reçus ne contiennent ni références ni libellés, uniquement des compteurs. Le rejeu d'un autre décompte est refusé ; un reçu tardif authentifié ne remplace jamais une autre commande.

Historique du déploiement 0.16.2 avant fusion du relais : **relais → MCP → passerelle du Site existant → APK**. Pour 0.16.7, suivre la procédure de migration dédiée. Aucune migration D1/KV/DO, ni changement d'URL, de clé, de secret, de consentement ou de ressource ; servir l'ancien Android pendant le déploiement. La nouvelle APK republie une capacité compatible sous le consentement courant avant utilisation du lot. Ne pas déployer la nouvelle APK contre un MCP ancien. Vérifier la liste d'outils du plugin existant (et actualiser sa liste si nécessaire), le consentement, la lecture et les compteurs ; recette sur données fictives d'abord.

## Recette locale (sans données réelles)

Depuis ce dossier, Node 22.19+ (Node 24 recommandé) :

```sh
npm ci
npm test
# non-régression du Site depuis la racine du dépôt
ALFRED_RELAY_MODULE=file://$PWD/chatgpt-relay/worker.mjs node --test chatgpt-relay/site-v5/worker/*.test.js
node --test chatgpt-relay/*.test.mjs
```

La recette Workerd vérifie aussi la découverte OAuth/MCP réelle et le snapshot produit par `richSnapshot` mobile et la proposition déchiffrée acceptée par `previewChange` sans mutation. Elle utilise un vrai MCP SDK HTTP, OAuthProvider, D1, KV et Durable Object éphémères, aucun appel d'identité externe ni vraie identité. Refus de la falsification d'identité Site, mauvais code/credential, inscription concurrente et rejouée, origine/redirect/resource/PKCE invalides, copie du handle dans un autre navigateur, décision expirée/refusée/rejouée, scope non demandé, rate-limit, réinscription et réveil de l'ancienne session refusés ; contrôle appairage ALFRED2, clé enveloppée, lecture synthétique, proposition seulement, garde-fou automatique 423 + reprise après reçu, reçu contrôlé/idempotent. La recette inclut des lots de 99 et 100 éléments via Sites (catégories UTF-8 dépassant 16 Kio), validation de la capacité, anciens clients, scope, génération, références uniques, taille, sélection, compteurs, reçus tardifs et reprise. Test cœur supplémentaire : snapshot ancien daté, refus proposition ancienne, rejeu, clé inter-propriétaire, KEK incorrecte, suppression locale si relais indisponible, reprise de révocation et purge.

## Exploitation — autorisation séparée

Les trois composants d'intégration (MCP, relais et Site) sont déjà en service. Les migrations D1 0001 et 0002 et la migration additive D1 du Site restent inchangées. Ne pas relancer le provisionnement initial du 31/12 ni les recettes ponctuelles précédentes ; [historique de la mise à niveau](UPGRADE-STAGING.md). La configuration versionnée `wrangler.toml` contient des identifiants de ressources de substitution ; toute évolution exige la recette protégée, les identifiants existants vérifiés sans créer de nouvelle ressource, et un accord explicite séparé. `relay.wrangler.toml` décrit l'ancien relais avant transfert ; ne jamais la déployer après le transfert. Le candidat intégré utilise uniquement `wrangler.toml` du MCP. La commande de recette locale ne déploie rien.

La passerelle est attachée à un projet Sites et un callback OAuth exact ; conserver les deux, l'audience propriétaire, la KEK, toutes les liaisons et les données de session. Voir [recette et conditions](sites-bridge/README.md). Vérifier après chaque évolution la connexion réelle et la lecture autorisée sans mutation, sans confondre autorisation OAuth et existence d'un instantané. Le propriétaire contrôle les propositions et la révocation dans Alfred.
