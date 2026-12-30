# Décisions et limites — registre court

> **0.14.2** : première étape de la connexion autorisée : partage manuel et agrégé du [connecteur ChatGPT](chatgpt.md), lecture seule. Pas d’accès au Worker, pas de synchronisation automatique ni stockage de données détaillées ; la passerelle authentifiée reste une évolution à étudier.

> **0.13.16** : Manu valide dans un même lot les corrections de cohérence et le retrait des anciens prototypes Android. Conservation des données/migrations, des règles historiques accessibles, du Worker et de GAS. L'archive est le commit de départ (voir [inventaire](audit-01316.md)).


Ce registre est orienté invariants et reprise, non une transcription de conversations. Les fichiers de jalon et notes historiques accessibles depuis les fiches documentent les anciens détails. Les sources Git sont l'autorité sur ce qui est actuellement implémenté.

| Décision durable | Conséquence |
|---|---|
| Alfred Android autonome | Aucun runtime Google Apps Script, Sheets, clé Google, ni dépendance sandbox externe. GAS reste référence de design et migration privée ponctuelle. |
| Local-first | SQLite et calculs sur appareil ; Worker privé pour lecture bancaire uniquement. |
| Pochettes virtuelles | Rien ne bouge à la banque ; distinguer solde réel, épargne réelle, réserve virtuelle et disponible. |
| Budget entre paies | Mois financé, salaire réel associé sans doublon ; renouvellements confirmés, estimation en absence de donnée réelle. |
| Banque agnostique | Multi-banque, types de solde et métadonnées, filtres personnalisés limités au compte et direction. Ne pas supposer que les libellés Revolut sont universels. |
| Préservation des données | Identité stable, aucune déduction arbitraire, historique distinct du solde courant, suppression locale confirmée, opérations ignorées réversibles. |
| UI sobre, originale GAS | Détails au toucher, icônes réutilisées, gestes souples, barre intégrée translucide, pas de texte technique inutile. |
| Synchronisation explicite | Tirer vers le bas synchronise la banque, 5 min par compte ; recalcul calendrier automatique local séparé. |
| Livraison sécurisée | Branche cumulative, CI indépendante, signature par propriétaire, Worker déployé uniquement avec accord version précise. |

## Repères de validation
- 0.4.x : lecture bancaire réelle Revolut et import confirmés par utilisateur ; correction 0 centime ; filtres internes, choix période personnalisée. [METADONNEES-FILTRES](../mobile/METADONNEES-FILTRES.md), [PERIODE-PERSONNALISEE](../mobile/PERIODE-PERSONNALISEE-0.4.9.md).
- 0.5–0.7 : calcul paie/météo, restauration design GAS, ajout analyse/estimation, pochettes, swipe, séparation épargne. [PARITE-0.6.0](../mobile/PARITE-0.6.0.md), [INTERFACE-0.7.0](../mobile/INTERFACE-0.7.0.md), [SWIPE-EPARGNE](../mobile/SWIPE-EPARGNE-0.7.1.md).
- 0.8 : plusieurs banques réelles ont été connectées par utilisateur ; LCL import OK, Trade Republic balance/identité à corriger. Protocole 2 indépendant.
- 0.9–0.9.2 : budget par compte, annualisation, suppression cascade, sélecteur partagé, analyse commune, alertes/actions. [REVIEW-0.9.0](../mobile/REVIEW-0.9.0.md), [BALANCE-OTHR](../mobile/BALANCE-OTHR-0.9.1.md), [INTERFACE-0.9.2](../mobile/INTERFACE-0.9.2.md).
- 0.9.4 : retour App Links, statut OTHR, solde indépendant des références manquantes, cooldown et calendrier automatique. Source [a1c8ec22](https://github.com/ManuStrozor/Alfred/commit/a1c8ec22d0dca9a8482341c2f38e286123ca5cc4), [CI 29](https://github.com/ManuStrozor/Alfred/actions/runs/52109799441) verte (154 tests Android, 28 Worker et 4 activation), [signature 20](https://github.com/ManuStrozor/Alfred/actions/runs/52110495089) verte, APK code 39. Worker 0.9.4 déployé séparément et association App Links publique vérifiée. Échange réel : utilisateur confirme deux comptes actualisés, un lot Trade Republic retenu pour référence manquante/ambiguë. Pas de confirmation du montant réel ni du retour automatique. [INTERFACE-0.9.4](../mobile/INTERFACE-0.9.4.md).
- 0.9.5 : correction du logo au glissement (flèche native visible durant geste 0.9.4), surface native sans `RefreshControl`. Source [157d3e52](https://github.com/ManuStrozor/Alfred/commit/157d3e520f014cc4e9705a0966098f8fef1e9418), [CI 30](https://github.com/ManuStrozor/Alfred/actions/runs/52113959462) verte : automate JVM, tests mobile/Worker, prébuild, compilation native et contrôle APK non signé. Code Android 40 ; [signature 21](https://github.com/ManuStrozor/Alfred/actions/runs/52114632969) en attente à la rédaction ; vérifier état GitHub et essai téléphone distinct. [INTERFACE-0.9.5](../mobile/INTERFACE-0.9.5.md). Worker inchangé.

## Limites / à tester
- Disponibilité exacte d'historique, soldes et comptes dépend de la banque et du consentement. Trade Republic OTHR n'est pas une preuve de liquidités ; lot sans référence durable non importable sans preuve supplémentaire d'identité. Pas de valeur reconstruite ou fictive.
- Retour App Links vérifié côté association/configuration Android, automatisme réel dépend de l'appareil/navigateur ; vérifier sur téléphone après autorisation.
- Mouvements internes et paie exigent règles adaptées au compte ; aucune supposition sur libellés des autres banques. Pour déplacer de l'argent, utiliser la banque, jamais Alfred.
- Complétude par rapport à GAS non garantie. Sauvegarde/restauration générale, extraction livret, split exact opérations, tâches Google, Mammouth/Gemini restent des pistes distinctes ; vérifier état réel avant les promettre. Pas de test sur comptes réels dans CI.
- Rendu visuel (logo, menu, swipe, scroll) requiert validation téléphone. Mise à jour locale n'est pas une synchronisation bancaire de fond.


- **0.9.6 — rapprochement bancaire** : décision utilisateur : automatique si preuve suffisante, vérification locale sinon, générique à toutes les banques. Solde fiable indépendant des opérations, multiplicité conservée, aucun identifiant bancaire fabriqué. Une ambiguïté non résolue ne doit pas faire avancer le watermark.

- **0.9.7 — normalisation** : une ligne sans date comptable ne doit pas bloquer un solde reçu et valide. Date alternative fournie uniquement sur confirmation explicite ; aucun champ inventé, compteurs de motifs sinon. Régression reproduite sur fixture, cause exacte du relevé réel non prouvée avant diagnostic sur téléphone.

### Workflow et choix 0.12.4
- Regrouper les retours et attendre un feu vert explicite de Manu avant de lancer le développement du lot ; valider une idée ne lance pas les travaux. L’approbation de signature APK et l’autorisation du Worker restent séparées.
- Rythme Jour/Semaine : affichage uniquement. Donut détaillé exclusif par compte/règle. Compte principal : préférence de consultation, indépendante de la paie et du budget. Fonction Tâches retirée de l’APK active sans destruction des données historiques. Worker inchangé.


### Alfred 0.13.0 — Feu vert 28/12/2026
Intégrer l’audit des 39 parcours (branche documentaire `docs/audit-parcours-0.12.4`, commit d38c7204), simplifier les entrées/navigation et permettre une personnalisation locale réversible sans altérer les calculs ni le contrat bancaire. Le profil par défaut reproduit les réglages hérités ; profils Essentiel, Analytique, Sur mesure. Aucune intégration IA ni widgets système ; correction de réservation/classification des prévisions explicitement suspendue. Pas de sauvegarde générale ajoutée. Validation téléphone après build/signature protégée. Ne pas confondre avec les anciens écrans.

### 0.13.1
Manu a demandé de revenir sur la personnalisation avancée : privilégier un parcours principal par fonctionnalité et conserver les actions contextualisées. Les réserves prévisionnelles sont hors pochettes et ne sont pas un débit réel ; l’historique des paies ne déclenche jamais une provision rétroactive. IA et widgets restent reportés.

### 0.13.8
Édition, configuration et suppression passent par le panneau inférieur commun ; lecture/consultation restent dans les pages. Pas de raccourci Voir les pochettes dans Budget ni de variante de ligne entre récentes et relevé. Aucun changement de données ou de calcul.
