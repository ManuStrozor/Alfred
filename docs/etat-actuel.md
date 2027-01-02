# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.7** (code 93) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.7-74), installée et validée par le propriétaire. Provenance, certificat et intégrité vérifiés.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. Passerelle privée conservée, autorisation et lecture confirmées après réalignement de la branche ; les droits de proposition dépendent de la décision actuelle sur le téléphone.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Vérifié et à confirmer

- 544 tests Android, 14 MCP, 43 banque et contrôles relais/Workerd/Java verts pour la 0.16.7.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné.

## Candidat en préparation

- **0.16.8** (code 94) : parcours de connexion ChatGPT simplifié, aperçu approuvé. Vérifications locales : 550 tests Android, contrôle TypeScript et prébuild Android, 16 tests MCP/Site dont la recette Workerd intégrée. Non signé, non déployé ; validation physique du retour Android à effectuer après livraison.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. L’APK installée reste la 0.16.7.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
