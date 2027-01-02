# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.10** (code 96) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.10-77), certificat historique, intégrité et provenance vérifiés. Source `763916320df0c3309b3045bbf4ffae0bb8f57c7c`, empreinte SHA256 `49286b76a2138ab04a473f5f66e5f16e5024b68661011bc517865cf82d678821`. Simplification des comptes, du menu, des vérifications et du catalogue bancaire, calendrier net et accès aux prévisions, détail du reste disponible et choix du rythme compte/pochette. Installation confirmée par le retour sur le catalogue ; saccades du panneau « Ajouter une banque » signalées. Les autres parcours restent à valider ; aucun déploiement des Workers ni de la passerelle dans ce lot.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. MCP et passerelle privée mis à jour pour le parcours 0.16.8, sans nouveau service. Build Cloudflare réussi, liens Android vérifiés en HTTP 200, publication Site réussie ; correctif du premier bouton déployé, passerelle 0.16.9 publiée avec retour explicite. L’ancienne connexion doit être renouvelée ; validation sur téléphone en attente. Les droits de proposition dépendent du consentement sur le téléphone.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Candidat Android 0.16.11

Code 97 : optimisation du catalogue bancaire, même grille et résultats complets, rendu natif virtualisé et recherche isolée. Test synthétique de 1 000 banques : 16 tuiles dans la fenêtre initiale de 4 colonnes ; 582 tests Android et typage réussis. Compilation et signature à confirmer ; aucun service modifié.

## Vérifié et à confirmer

- 580 tests Android, 43 Bank, 16 MCP et 4 activation locaux verts ; typage et contre-vérifications indépendantes réussis. [Compilation #117](https://github.com/ManuStrozor/Alfred/actions/runs/53331490845) et [MCP CI](https://github.com/ManuStrozor/Alfred/actions/runs/53331490887) réussies, [signature #77](https://github.com/ManuStrozor/Alfred/actions/runs/53332185246) et publication vérifiées.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : parcours du lot 0.16.10, finalisation de la connexion ChatGPT introduite en 0.16.9 (0.16.8 avait nécessité l'association manuelle), transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. Le MCP a ensuite été mis à jour depuis la source 0.16.8 ; Bank reste sur son code vérifié.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
