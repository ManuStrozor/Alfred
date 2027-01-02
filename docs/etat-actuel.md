# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.11** (code 97) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.11-78), certificat historique, intégrité et provenance vérifiés. Source `d2c721e869f8f281299430a4cb77f1e46050789c`, SHA256 `80f889c5cae48048b2f173f6ce0bdeb47685a5da6ef657bd77ba1e06753980ad`. Correctif ciblé des saccades du catalogue bancaire constatées en 0.16.10 ; grille complète, rendu virtualisé et recherche isolée. Test synthétique de 1 000 institutions, 16 tuiles initiales en quatre colonnes. Installation confirmée : saccades du panneau toujours signalées malgré la virtualisation. Le retour utilisateur situe les saccades sur les logos chargés ; origine surdimensionnée et miniature officielle vérifiées. Aucun service modifié.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. MCP et passerelle privée mis à jour pour le parcours 0.16.8, sans nouveau service. Build Cloudflare réussi, liens Android vérifiés en HTTP 200, publication Site réussie ; correctif du premier bouton déployé, passerelle 0.16.9 publiée avec retour explicite. L’ancienne connexion doit être renouvelée ; validation sur téléphone en attente. Les droits de proposition dépendent du consentement sur le téléphone.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Candidat Android 0.16.12

Code 98 : taille des logos adaptée à la densité via miniatures fournisseur, rendu commun et décodage natif, sans changement de grille ni nouveau service. 584 tests Android et typage verts ; mesures publiques confirmées, compilation/signature et fluidité physique à confirmer.

## Vérifié et à confirmer

- 582 tests Android et typage verts ; [compilation #118](https://github.com/ManuStrozor/Alfred/actions/runs/53334977920), [MCP CI #29](https://github.com/ManuStrozor/Alfred/actions/runs/53334977921) et [signature #78](https://github.com/ManuStrozor/Alfred/actions/runs/53335870020) vérifiées, y compris contrats serveur, Java et intégrité.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : ouverture, défilement et recherche du catalogue 0.16.11 ; autres parcours du lot 0.16.10, finalisation de la connexion ChatGPT introduite en 0.16.9 (0.16.8 avait nécessité l'association manuelle), transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. Le MCP a ensuite été mis à jour depuis la source 0.16.8 ; Bank reste sur son code vérifié.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
