# Alfred Bank

Service Cloudflare personnel `alfred-bank`, indépendant d’Alfred MCP et d’Android. La banque est interrogée **uniquement en lecture (AIS)** via Enable Banking ; les relevés et le budget restent sur le téléphone. Voir le [contrat bancaire actuel](../docs/banques.md), la [sécurité](../docs/securite.md) et l’[état vérifié](../docs/etat-actuel.md).

## Maintenance du service existant

- Déploiement natif GitHub → Cloudflare depuis la branche `alfred-bank`, racine `bank-worker/`, uniquement après l’accord explicite de Manu. Voir [livraison](../docs/livraison.md). La branche `main` sert à intégrer et tester, pas à publier ce Worker.
- Préserver le Worker existant, le Durable Object SQLite `BankOwner`, sa liaison `OWNER`, la migration `v1` et les secrets `OWNER_TOKEN_HASH`, `STATE_KEY`, `EB_PRIVATE_KEY`. Conserver les réglages `PUBLIC_ORIGIN` et `EB_APP_ID` propres au service. Ne pas réinitialiser `STATE_KEY` : les sessions chiffrées et l'identité stable de comptes/opérations en dépendent. Ne jamais afficher, exporter ou journaliser les valeurs de secrets ni les URL de retour de consentement.
- Conserver `fetch_redirect_error` tant que la date de compatibilité est `2026-03-01` : le Worker refuse les redirections fournisseur sans transmettre l’autorisation. Observabilité et URL d’aperçu restent désactivées.
- Vérifier le retour `/app/return`, l’association Android `/.well-known/assetlinks.json`, et le refus HTTP 401 de l’API sans autorisation. La synchronisation réelle reste un contrôle volontaire sur le téléphone du propriétaire. Ne pas utiliser de données réelles dans les tests.

## Première installation seulement

Ne pas relancer cette procédure sur le Worker actif. Le script [activer.py](activer.py) requiert un terminal privé, Wrangler v4 connecté au compte du propriétaire et l’identifiant public de l’application Enable Banking de production AIS. Il refuse si un Worker `alfred` ou `alfred-bank` existe déjà ou si son absence n’est pas confirmée. Il ne déploie qu’après confirmation explicite, puis crée les secrets ; la clé d’appairage privée apparaît uniquement dans le terminal. La conserver hors Git et hors conversation, dans le coffre du propriétaire.

Le mode `FICHIER` utilise un fichier PEM PKCS#8 privé ; le mode `MIGRATION` prépare une première installation sans secret bancaire, à provisionner manuellement depuis une copie privée et autorisée. Aucune connexion bancaire n’est alors possible avant la présence du secret `EB_PRIVATE_KEY`. Ne jamais générer de nouveau secret sur un service actif pour contourner une difficulté de migration.

Dans le [Control Panel Enable Banking](https://enablebanking.com/cp/applications), l’application existante doit autoriser précisément le callback HTTPS du Worker (`https://alfred-bank.TON-SOUS-DOMAINE.workers.dev/callback`). Si les réglages sont verrouillés, ne rien recréer sans décision du propriétaire. Une application restreinte peut nécessiter de lier individuellement les comptes bancaires. Installer uniquement l’APK signée vérifiée en conservant le package et le certificat ; l’appairage puis le consentement AIS s’effectuent dans Alfred et le navigateur officiel de la banque, sans transmettre les identifiants bancaires à Alfred ou à un assistant.

## Récupération et confidentialité

- Téléphone perdu : révoquer les sessions chez les banques, puis remplacer `OWNER_TOKEN_HASH` dans les secrets du Worker et appairer le nouveau téléphone. Ne pas réinitialiser `STATE_KEY` tant que des sessions doivent être révoquées. Oublier l’appairage local n’équivaut pas à révoquer une autorisation bancaire ni à effacer le budget.
- Clé Enable Banking introuvable : vérifier les sauvegardes privées existantes, ne pas tenter d'extraction depuis le Worker et ne jamais transmettre de clé dans un chat. Si aucune copie autorisée ne subsiste, demander au support Enable Banking les possibilités et conséquences d’un remplacement de certificat public avant toute modification. La clé Android de signature est distincte.
- Ancien Alfred : les guides et tests de migration ponctuelle Google Apps Script, la recette du renommage et la sonde de test historique sont [conservés dans Git](https://github.com/ManuStrozor/Alfred/tree/8490b4ace227f2c2f541309854e3405539543b5a/bank-worker). La [recette historique de la sonde de test](https://github.com/ManuStrozor/Alfred/tree/8490b4ace227f2c2f541309854e3405539543b5a/sandbox/enable-banking) n’est pas à rejouer en production. Le résultat du renommage est déjà validé ; ne pas relancer cette migration.

## Régressions locales

Depuis la racine du dépôt :

```sh
python3 bank-worker/tests/activation_test.py
node --test bank-worker/tests/*.test.mjs
(cd bank-worker && npx --yes --package workerd@1.20261223.1 workerd test tests/workerd-compat.capnp)
```

Les tests de l’adaptateur et de la sonde Enable Banking utilisent un fournisseur fictif avec transport injecté et retour HTTP loopback. Aucune banque réelle, aucun jeton de production ni création de ressource distante. La suite Workerd vérifie aussi le refus d'une redirection vers un autre hôte. Aucun déploiement n’est effectué par ces commandes.
