# Banques — API et parcours multi-banque

**Sources :** [worker.mjs](../bank-worker/worker.mjs), [wrangler.toml](../bank-worker/wrangler.toml), [LiveBankPanel.tsx](../mobile/LiveBankPanel.tsx), [privateBank.ts](../mobile/src/data/privateBank.ts), [liveBank.ts](../mobile/src/data/liveBank.ts), [bankReturn.ts](../mobile/src/data/bankReturn.ts).

## Contrat et topologie
Un Worker Cloudflare privé + Durable Object `BankOwner` singleton (`OWNER`). Le Worker sert les RPC HTTPS `POST /api/{action}`, Content-Type JSON, aucune origine navigateur et aucun paramètre URL, appairage Bearer. Le réseau est limité à Enable Banking (service AIS lecture de comptes personnels FR, EUR). Protocole moderne : `protocol:2` ; clients anciens conservent uniquement connexion historique. Max 12 banques, 18 comptes EUR par connexion, un consentement en préparation. Session principale chiffrée dans `session`, autres dans `extra_sessions`; ne pas remplacer/écraser ces clés en migrant.

| Action | Objet attendu / rôle |
|---|---|
| banks | vérifie app de production AIS active et callback, catalogue FR sans sandbox, logos allowlist HTTPS |
| status | `connections` (institution, état, expiration, comptes key/label/type), `pending` |
| begin | bank, appReturn (opt-in) → URL autorisation Enable Banking valide, returnId éventuel |
| finish | institution + returnId si retour lié ; échange code en session, compte pseudonymisé stable |
| cancel | institution (annulation seulement avant code) |
| sync | institution, key, from, balanceMode/metadata/instantBalance/otherBalance/historyIfBalanceUnavailable/referenceGap/reconcileVersion ; solde + opérations ou historique-only |
| history | institution, key, from, to, reconcileVersion ; aucune récupération de solde |
| revoke | institution ; révoque une seule connexion, autres et données locales inchangées |

`BankOwner.serialized` sérialise l'accès au Durable Object, appels API avec délai limité et sans redirection ; la session peut expirer. Consentement demandé au plus pour 24 h, réduction selon plafond annoncé banque ; ne pas promettre durée ancienne GAS. Pour application restreinte, comptes liés individuellement côté Enable Banking, un consentement valide ne garantit pas la liste de tous les comptes. Voir documentation historique [bank-worker/README.md](../bank-worker/README.md) et guide officiel [Linked accounts](https://enablebanking.com/docs/api/linked-accounts/) (à revérifier au besoin).

## Retour navigateur (0.9.4)
`begin` stocke l'état aléatoire sous hash, expiration dix minutes, retour unique. `GET /callback` valide état/code sans échange bancaire et conserve code chiffré. Retour app moderne 303 vers URL propre `/app/return` (aucun code ni identifiant dans URL). `/.well-known/assetlinks.json` publie association certificat/package, manifest Android restreint exactement au domaine et chemin. Sinon page/bouton intent ou retour manuel. `privateBank` conserve le marqueur `returnId` en SecureStore ; `completeBankReturn` et vérification serveur lient le parcours à l'institution/pending exacts ; aucune finalisation par un lien nu ou une autre session. Une fois retour valide, finalisation et synchronisation via le téléphone appairé. Tests [bank-return.test.mjs](../mobile/tests/bank-return.test.mjs).

## Synchronisation
`LiveBankPanel` expose `BankRefreshHandle.sync` ; latch commun pour boutons, geste, retour du consentement. `syncAll` parcourt comptes séquentiellement, `claimBankRead` réserve l'essai avant réseau (même erreur ou 429), cooldown **5 min par compte**, conservé localement, première lecture libre. Pas de polling bancaire automatique ; rafraîchissement local du calendrier séparé. Le `sync` Worker lit de max 90 jours avec chevauchement contrôlé par `since` ; la période historique personnalisée utilise le contrat distinct `history`. Les protocoles opt-in `reconcileVersion:1/2/3` transmet les observations complètes pour rapprochement local (sans référence inventée), conserve les anciennes réponses pour les APK précédentes. Voir [opérations](operations.md) pour vérifications des références manquantes et [comptes](comptes.md) pour sélection de solde.

## Renouvellement d'une session expirée (Worker 0.9.9 ; APK 0.9.8 inchangée)
Le bouton Renouveler révoque la session ciblée, puis démarre un nouveau consentement. Régression constatée : DELETE /sessions retourne HTTP 401 avec `EXPIRED_SESSION` quand le consentement est dépassé. La révocation est désormais idempotente uniquement si la réponse confirme explicitement `EXPIRED_SESSION` ou `CLOSED_SESSION` sur ce DELETE (ou 404, déjà traité). Le corps est lu dans une limite de 8192 octets, aucune donnée fournisseur ni détail n'est propagé. Un 401 générique ou autre code reste une erreur et la session locale est conservée. Le nouveau consentement conserve l'identité de compte via identification_hash ; autres connexions et données locales inchangées. Aucun renouvellement automatique. [FAQ officielle](https://enablebanking.com/docs/faq/#how-should-re-authorisation-be-performed-and-how-to-match-accounts-across-sessions).

0.10.0 Android : les écritures d’import et accès SQLite locaux (watermark, cooldown, tombstone) partagent la file locale ; aucune nouvelle requête bancaire n’est déclenchée par un changement de donnée locale. Un relevé valide arrivé après minuit conserve sa date bancaire et ne perd pas son commit à cause d’une mutation UI en cours. [Matrice](actualisation-locale.md).

## Diagnostic (sans données réelles)
- 401 : appairage / jeton, origine ou configuration. Ne jamais demander token en chat. 
- 422 `UNAVAILABLE` : erreur fournisseur ou format rejeté ; vérifier configuration via noms/présence des secrets et logs synthétiques, pas afficher valeurs ni traces.
- `BALANCE`/ `balanceTypes` : vérifier les familles de solde et l'ambiguïté ; ne pas choisir premier ou zéro. 
- `observationGap` (v2) : compteurs de lignes inexploitées par motif (date/montant/devise/sens/statut), jamais de contenu brut. Une date alternative admissible est à vérifier dans Opérations, solde indépendant et fenêtre préservés. En cas d'erreur v2, phase autorisée balances/transactions et code HTTP bornés, pas de chemin de compte ni de corps fournisseur.
- `reconcileVersion:3` (0.9.8) : les montants explicitement EUR en chaîne décimale sont acceptés si et seulement si représentables en centimes exacts ; zéros décimaux supplémentaires, débit signé négatif cohérent, crédit signé positif et zéro pris en charge. Montant numérique JSON non conforme, devise absente/non-EUR, format hors contrat, véritable fraction de centime ou signe contradictoire retenus avec compteurs bornés. Aucun montant ni devise brute dans ce diagnostic. Aucun taux de conversion utilisé : le champ instructed_amount décrit le montant original et ne prouve pas un règlement EUR. [Contrat officiel](https://enablebanking.com/docs/api/reference/#amounttype). Solde et anciennes versions inchangés.
- `REFERENCE`/ `referenceGap` : identité manquante/ambiguë ; pas de doublon créé, conserver l'état.
- `NO_SESSION` : renouvellement individuel après confirmation ; `ACCOUNT_NOT_LINKED` : vérifier côté portail (utilisateur).
- Distinguer déconnexion bancaire et oubli clé locale et suppression locale (voir [Sécurité](securite.md)).


## Opérations en attente (0.11.0)
Le client demande `pendingVersion:1` avec le sync courant (pas l'historique personnalisé). Après le relevé BOOK, le Worker lit séparément `transaction_status=PDNG`, sans imposer de date comptable ni de période historique ; l'API applique sa portée par défaut. Pagination bornée identique (35 pages, 3000 lignes, curseurs distincts), consentement et cooldown communs, aucune interrogation de fond. Les anciens clients ne déclenchent pas cette lecture. `pendingRead` retourne soit un instantané complet daté, soit un état indisponible/incomplet sans corps fournisseur. Une erreur PDNG ne bloque pas BOOK ni le solde. Les banques qui n'exposent pas de PDNG ne garantissent pas la visibilité de leurs autorisations. Réf. officielle [transactions](https://enablebanking.com/docs/api/reference/#get-account-transactions) et [FAQ](https://enablebanking.com/docs/faq/#are-there-unique-identifiers-for-transactions).

## Tests
[worker.test.mjs](../bank-worker/tests/worker.test.mjs), [balance-selection.test.mjs](../bank-worker/tests/balance-selection.test.mjs), [classification-metadata.test.mjs](../bank-worker/tests/classification-metadata.test.mjs), [workerd-compat-test.mjs](../bank-worker/tests/workerd-compat-test.mjs), [live-bank.test.mjs](../mobile/tests/live-bank.test.mjs), [bank-return.test.mjs](../mobile/tests/bank-return.test.mjs). Les banques et comptes de test sont fictifs. L'autorisation bancaire réelle, ouverture automatique Android et valeur remontée ne sont validées que sur téléphone par le propriétaire.
