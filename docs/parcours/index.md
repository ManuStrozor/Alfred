# Cartographie des parcours Android — audit 0.12.4

> **Archive — pas la spécification actuelle.** Audit, propositions et deltas d’anciennes versions. Pour les contrats en vigueur, consulter [composants](../composants.md) et [état actuel](../etat-actuel.md). Les idées et statuts anciens ci-dessous ne valent pas autorisation ni preuve de livraison.


> 0.14.0 : [Arborescence et composants](../composants.md) ; l'ancienne cartographie reste historique.

> **Delta 0.13.18** : [Budget](budget.md) — décor plein cadre fixe, fondu asservi au geste ; [Pochettes](pochettes-analyse.md) — points de pagination fixes animés comme au Budget. Aucun calcul modifié.

> **Delta 0.13.17** : [Budget](budget.md) et [Pochettes](pochettes-analyse.md) : transition de hauteur stabilisée, image météo solidaire du compte, proportions conservées. [Opérations](operations.md) : appui direct vers panneau nommé, sans rangée d’actions ; titre éditable centré, séparateurs et lien des récentes simplifiés. Calculs et Worker inchangés.

> **Delta 0.13.16** : voir [audit](../audit-01316.md) pour les parcours PDNG/BOOK harmonisés, le panneau solidaire et les chemins historiques retirés de la branche courante.


> **Delta 0.13.0** — La livraison 0.13.0 intègre cet audit et applique les deltas des fiches (SOC, BUD, CPT, BNQ, OPE, POC/ANA). Pour la référence active, voir [interface](../interface.md). La section « Carte effective » et les observations ci-dessous sont celles de la version audité 0.12.4 ; les deltas sont signalés en tête.
> **Delta 0.13.5** — Accueil sans titre, carte unifiée autour du donut par compte et autres titres sans marque ; voir [Budget](budget.md) et [Interface](../interface.md).
> **Delta 0.13.8** — Toutes les éditions/configurations/confirmations s’ouvrent dans le panneau inférieur, pas d’écran d’édition séparé ; Voir les pochettes retiré du donut ; récentes et relevé identiques. Voir [interface](../interface.md).
> **Delta 0.13.10** — Les décors de confort prennent la forme de six ciels illustrés, en deux variantes de thème, fondus dans la carte Budget. Parcours, données et interactions inchangés. Voir [interface](../interface.md).
> **Delta 0.13.11** — Pochettes : un seul point de création et un panneau de détails/édition/suppression ; rythme : neutralisation de l’épargne supplémentaire confirmée hors réserve dans le compteur uniquement. Voir [interface](../interface.md) et [budget](../budget.md).
> La description d’audit ci-dessous demeure un état de référence historique.

**Périmètre observé :** Android 0.12.4, code 51, source [e48cf4eb](https://github.com/ManuStrozor/Alfred/commit/e48cf4ebe17796c230a65bd1f8b4235546aa488d), 28 décembre 2026. Worker de la génération 0.12.3, contrat protocole 2 ; aucune interrogation de production. Audit statique de 39 parcours et des tests présents. [CI 51](https://github.com/ManuStrozor/Alfred/actions/runs/52341966720) et [signature 32](https://github.com/ManuStrozor/Alfred/actions/runs/52343111710) sont les preuves de livraison de la version de référence, non des essais de ces parcours sur téléphone. Aucun compte réel, nouveau build, changement fonctionnel ou déploiement lors de cet audit.

## Comment lire / mettre à jour
- Point d'entrée vérifié : [package.json](../../mobile/package.json) → [jalon2.js](../../mobile/jalon2.js) → [JalonDeux.tsx](../../mobile/JalonDeux.tsx), avec [LiveBankPanel.tsx](../../mobile/LiveBankPanel.tsx) monté en permanence. Les anciens écrans Expo Router `mobile/app/`, JalonUn, GAS, démo et Tâches ne sont pas des parcours actifs. Voir [architecture](../architecture.md).
- Chaque ID stable de parcours décrit point d'entrée, choix et conditions, écriture/lecture, sortie/annulation/erreur, contrôles et trous. Les variantes d'état sont regroupées ; on n'énumère pas artificiellement toutes les permutations de filtres.
- **S** = confirmé en source ; **T** = cas couvert par les tests versionnés (domaine, mémoire, SQLite, contrats ou assertion statique, pas test écran réel) ; **V** = validation sur téléphone à faire. Les anomalies signalées sont constatées statiquement ou hypothèses à reproduire, non des bugs utilisateurs supposés.
- Les fiches secteur historiques restent canoniques pour les invariants. Ici, on documente le parcours transversal depuis l'interface et ses limites ; lire seulement la fiche utile. Mettre à jour son ID stable lorsque le parcours change.
- Les propositions de refonte et d'IA sont **à valider**, pas des fonctions existantes. La correction séparée des dépenses prévues et de leur règle budgétaire reste suspendue à la demande du propriétaire. Ne pas lancer le développement sans feu vert explicite.

| Parcours | Fiche | Codes |
|---|---|---|
| Installation, données, navigation, gestes, paramètres | [Socle et interface](socle.md) | SOC-01…07 |
| Budget, paie, météo et donut | [Budget](budget.md) | BUD-01…05 |
| Comptes manuels/synchronisés, épargne, virements | [Comptes](comptes.md) | CPT-01…06 |
| Connexions, consentement, lectures, historiques et erreurs | [Banques](banques.md) | BNQ-01…06 |
| Relevé, classement, exclusions, rapprochements | [Opérations](operations.md) | OPE-01…07 |
| Pochettes, estimation, analyse, prévisions | [Pochettes et analyse](pochettes-analyse.md) | POC-01…04, ANA-01…04 |
| Simplifications, priorités et personnalisation | [Proposition UX](personnalisation.md) | UX-01…08 |
| Préparer un connecteur IA | [Proposition IA](connecteur-ia.md) | IA-01…06 |

## Carte de navigation effective
`Budget` (accueil) → météo (détail), donut par compte → détail règle / pochettes, compte → Comptes + détail, transaction → Opérations + action révélée, Gérer mes comptes, Tout afficher.
`Estimer` → choix d'un compte éligible et simulation.
`Analyse` → sélecteur commun, Synthèse du cycle + Prévisionnel, Gérer les revenus et dépenses prévus.
`Menu` → Comptes (banques incluses), Pochettes, Opérations, Rapprochements, Revenus et dépenses prévus, Réglages du budget, Paramètres.

Les formulaires de pochettes/objectif/opération/classement auto et saisie manuelle de crédit/débit sont modaux plein écran. Plusieurs formulaires différents restent repliés/dépliés en ligne. Android retour général : sous-pages du Menu → Menu ; Estimer/onglet Analyse/Menu → Budget ; modal possède son propre retour. Pas de pile d'historique générale, pas de navigation autonome par URL sauf retour d'autorisation bancaire.

## Synthèse de l'audit
- Priorité 0 : clarifier les notions (réel/réservé/disponible/estimé, visibilité ≠ inclusion, quatre genres de rapprochement plus anciens mots-clés), garder diagnostics et avertissements obligatoires dans tous les profils ; ne jamais faire modifier les données par un changement d'apparence.
- Priorité 1 : composants et navigation réutilisables, contexte de compte explicite, actions et formulaires cohérents, distinguer configuration bancaire de gestion budgétaire.
- Priorité 2 : personnalisation progressive par presets et blocs, aperçu et reset non destructif.
- Priorité 3 : couche de lecture/commandes métier structurée et éprouvée, puis connecteur IA en lecture seule. Pas de provider ni partage de données choisi.
- Recette finale : parcours synthétiques et matrice des invariants + essais Android/TalkBack par propriétaire ; les CI actuelles ne sont pas un test end-to-end d'interface.

### Delta 0.13.1
Les profils avancés et raccourcis redondants ne sont plus proposés. Navigation fixe, préférences de confidentialité et de thème conservées. La page Prévisions est accessible via Analyse et le choix de règle budgétaire concerne les dépenses hors pochettes. Depuis le relevé, association d'une ancienne paie sans renouvellement rétroactif. Voir [interface](../interface.md) et [budget](../budget.md).

### Delta 0.13.2
Déconnexion d'une banque dépliée disponible sans réglages techniques ; deux réglages simples de présentation (libellés de navigation et nombre de transactions récentes) restaurés dans Paramètres ; carte d’avertissement d’Opérations conditionnelle. Quatre onglets et parcours principaux fixes, données préservées. [Interface](../interface.md) · [Banques](../banques.md).

### Delta 0.13.3
Un nouveau filtre validé prime sur les réintégrations précédentes de ses seules correspondances ; le classement automatique permet de consulter toutes les suggestions (total/pagination). Budget : récentes modifiables et ignorables au toucher ou glissement via le composant du relevé, « Tout afficher » ouvre tous les comptes ; aucun mode d’opération isolée. Analyse sans Hypothèses, Budget sans bouton Synchroniser, traction grise à distance doublée. Voir [interface](../interface.md) et [opérations](../operations.md).

### Delta 0.13.4
Budget : un seul encart (total global et donut par compte distincts), anneau fin à arcs arrondis et montant central agrandi sans changement de données. Alertes en bas et sélecteurs de dates selon champ, focus automatique au-dessus du clavier. Voir [interface](../interface.md).

0.13.6 : [Budget](budget.md) — météo, paliers et exploration du donut ; [Interface](../interface.md) — panneau inférieur modal commun.


**Delta 0.13.7** — [Comptes](comptes.md) : accès unique depuis Budget, panneau détails/réglages, logos authentiques, pas de création manuelle. [Pochettes](pochettes-analyse.md) : onglet, carrousel commun ; Estimer dans Outils. [Budget](budget.md) : deux niveaux du donut et détail en panneau. Cartes harmonisées. Recette gestes, rendu et logos sur téléphone attendue.


**Delta 0.13.14 :** le bandeau des panneaux inférieurs est plus facile à saisir, sans interception des champs ni du scroll ; les alertes bancaires séparent réussite, avertissement et échec ; les opérations en attente sont modifiables et ignorables dans les récentes et le relevé, sans créer d’écriture comptable, avec report du classement sur une référence stable. Voir [interface](../interface.md), [opérations](../operations.md) et [banques](../banques.md).

### 0.13.15
Panneaux inférieurs sans croix, geste natif Android depuis la poignée ou le contenu au sommet, fermeture également par Retour/extérieure. Relevé et récentes unifiés pour BOOK/PDNG ; impact budgétaire immédiat des PDNG vérifiées sans double comptage. Voir [interface](../interface.md), [opérations](../operations.md), [budget](../budget.md).
