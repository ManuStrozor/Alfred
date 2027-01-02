# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.12** (code 98) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.12-79), certificat historique, intégrité et provenance vérifiés. Source `49465c2320a524c6e7391e96f961b59341a5988e`, SHA256 `4295d63686ae5dde16637a4b7ab000762704da67126c5875525008999092662f`. Correctif des saccades avec logos chargés : miniatures fournisseur proportionnelles et bornées à la densité, rendu commun et décodage natif, grille virtualisée conservée. Installation et fluidité confirmées par le propriétaire (114 banques proposées ; logo iBanFirst absent) ; aucun service modifié.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android. Correction générale des chemins de logos déployée sur la révision `6a430419c3b13798886947ec0cf87bac70a9092a` ; build Cloudflare réussi, association Android publique vérifiée et racine fermée. Aucun changement de connexion.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. MCP et passerelle privée mis à jour pour le parcours 0.16.8, sans nouveau service. Build Cloudflare réussi, liens Android vérifiés en HTTP 200, publication Site réussie ; correctif du premier bouton déployé, passerelle 0.16.9 publiée avec retour explicite. L’ancienne connexion doit être renouvelée ; validation sur téléphone en attente. Les droits de proposition dépendent du consentement sur le téléphone.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Candidat en préparation

- **0.16.13** (code 99), code testé localement : grille sans mini-cartes, noms complets et validation générale des chemins de logos fournisseur, sans modifier le catalogue des établissements français. 586 tests Android, 44 Bank, 16 MCP et 4 activation réussis, typage vert ; 116/116 miniatures et URL du catalogue public validées. [Compilation #120](https://github.com/ManuStrozor/Alfred/actions/runs/53341714530) et [MCP CI #31](https://github.com/ManuStrozor/Alfred/actions/runs/53341714458) réussies ; source `cc7e879bff7b2dc216587e3e01407a6a0eff5ca8`, APK non signée tag `apk-alfred-0.16.13-120`, SHA256 `4da698184f0826ef44db7f0f9b950299f141296a0a7d2ee748fc72c37d9bfaff`. Bank déployé ; signature demandée avec accord du propriétaire, en attente d’approbation protégée.

## Vérifié et à confirmer

- 584 tests Android et typage verts ; [compilation #119](https://github.com/ManuStrozor/Alfred/actions/runs/53338526750), [MCP CI #30](https://github.com/ManuStrozor/Alfred/actions/runs/53338526762) et [signature #79](https://github.com/ManuStrozor/Alfred/actions/runs/53339304155) vérifiées, y compris contrats serveur, Java et intégrité.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Catalogue 0.16.12 : défilement fluide confirmé. 114 banques proposées ; le logo iBanFirst est exclu par la validation du code pays de l’URL. Les logos identiques des banques régionales nécessitent leurs noms : voir la feuille de route.
- Restent à confirmer sur téléphone : autres parcours du lot 0.16.10, finalisation de la connexion ChatGPT introduite en 0.16.9 (0.16.8 avait nécessité l'association manuelle), transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. Le MCP a ensuite été mis à jour depuis la source 0.16.8 ; Bank reste sur son code vérifié.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
