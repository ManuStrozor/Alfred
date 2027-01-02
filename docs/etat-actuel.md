# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.9** (code 95) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.9-76), certificat, intégrité et provenance vérifiés. Installation et validation du parcours complet en attente ; 0.16.8 installée et autorisation confirmée sur le téléphone, association alors manuelle.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. MCP et passerelle privée mis à jour pour le parcours 0.16.8, sans nouveau service. Build Cloudflare réussi, liens Android vérifiés en HTTP 200, publication Site réussie ; correctif du premier bouton déployé, passerelle 0.16.9 publiée avec retour explicite. L’ancienne connexion doit être renouvelée ; validation sur téléphone en attente. Les droits de proposition dépendent du consentement sur le téléphone.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Candidat Android 0.16.10

Code 96 : aperçus et périmètre validés par le propriétaire ; simplification des comptes, du menu, des vérifications et du catalogue bancaire, calendrier net et accès aux prévisions, détail du reste disponible et choix du rythme compte/pochette. Typage et 580 tests Android locaux réussis ; compilation officielle et signature restent à confirmer. Les deux Workers et la passerelle ne changent pas. Aucun essai physique Android effectué.

## Vérifié et à confirmer

- 556 tests Android, 16 MCP/Site, TypeScript et recette Workerd intégrée verts pour la 0.16.9 ; compilation et signature GitHub réussies. Les contrôles bancaires et relais/Java de la compilation sont verts.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. Le MCP a ensuite été mis à jour depuis la source 0.16.8 ; Bank reste sur son code vérifié.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
