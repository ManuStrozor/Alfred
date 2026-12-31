# Architecture de présentation Android — composants actifs

Point d’entrée : `mobile/jalon2.js` → `JalonDeux.tsx`. Le moteur financier, les écritures et les migrations, le Worker et les protocoles bancaires sont indépendants de la présentation. Une carte ne calcule ni ne modifie les données.

## Carte des pages

- **Budget** : cycle et donut (comptes), Mes comptes (liste), Transactions récentes (comptes synchronisés au donut ; Tout afficher ouvre le compte).
- **Pochettes** : liste par compte, panneau de détail/édition/suppression, ajout en fin de liste.
- **Analyse** : Synthèse du cycle (mois de cycle, exclusivement compte de paie, actuel par défaut) + Échéances (calendrier civil des pochettes et prévisions datées, édition contextuelle, mois commun quand il existe) + Prévisionnel (compte admissible, courbe et liste par cycle sans report ; axe indépendant) → Prévisions (revenus et dépenses prévus, données historiques conditionnelles).
- **Menu** (bouton rond flottant en haut à droite de Budget, Pochettes et Analyse ; pas un quatrième onglet) : Mon budget → Opérations, Règles et vérifications → Identité bancaire, Classement automatique (règles, récurrences, éventuels cas à vérifier), Déplacements internes. Outils → Estimer. Organisation → Réglages du budget, Rythme et confort, Connexions bancaires, [Connexion ChatGPT](chatgpt.md), Paramètres.

Les pages secondaires restent accessibles par le retour Android et les trois onglets ; le retour depuis Menu restaure sa provenance. Aucun lien Retour en haut à droite. Les comptes sont modifiables depuis Mes comptes. Les formulaires restent dans le panneau inférieur ; aucune action financière au simple glissement.

## Contrats de composants

- [components.tsx](../mobile/src/design/components.tsx) : Card (titre intérieur centré facultatif, surface commune, ombre optionnelle en paramètres), List et ListRow (espacement et zone tactile, sans séparateurs), EmptyState, Button/Link (action remplie vs consultation centrée non soulignée), Field, InlineAmount, SearchField, Radio, Toggle, IconAction, PageHeader (titre transparent, absent sur Budget), FloatingMenuButton (indépendant du flux).
- [AccountCarousel](../mobile/src/design/AccountCarousel.tsx) et [carouselSync](../mobile/src/design/carouselSync.ts) : pagination native, dimensions indépendantes, coordonnées fractionnelles par identifiant de compte, propriétaire unique du geste ; aucune boucle de rétroaction. Les cartes d’une même page et de même dimension partagent le bus ; le cycle est un axe distinct, sans synchronisation avec les comptes. Les carrousels par compte n’ont pas de page agrégée, les agrégats hors carrousel restent indépendants. Le décor Budget et les points suivent l'offset.
- [AlertPanel](../mobile/src/design/AlertPanel.tsx) : une pile de panneaux, une seule modale, actions et confirmations unifiées, titre éditable compact, clavier et gestes natifs conservés.
- [Charts](../mobile/src/design/Charts.tsx), [ringTransition](../mobile/src/design/ringTransition.ts), [BudgetIndicators](../mobile/src/design/BudgetIndicators.tsx) : anneau, courbe, progression, jauge et décor, indépendants du calcul ; transition déterminée par le niveau du donut et pas ses montants.
- [nativeTheme](../mobile/src/design/nativeTheme.tsx) et [uiProfile](../mobile/src/design/uiProfile.ts) : thèmes, masquage strict des valeurs, mouvements réduits, ombres et masquage de navigation au défilement opt-in. Anciennes préférences lisibles. [DisplaySettingsPanel](../mobile/src/design/DisplaySettingsPanel.tsx) : un panneau par préférence, galerie [LauncherIcon](../mobile/src/design/LauncherIcon.ts) et validation explicite. [thresholdSettings](../mobile/src/design/thresholdSettings.ts) : édition unitaire validée d’un seuil.
- [PaginatedCard](../mobile/src/design/PaginatedCard.tsx) compose Carte et Pagination ; [Selectors](../mobile/src/design/Selectors.tsx) regroupe les choix ; [NavigationTabs](../mobile/src/design/NavigationTabs.tsx) est la barre unique à trois onglets, avec dégradé pleine largeur jusqu’au bas de l’écran qui suit l’opacité de la barre, fond système semi-opaque indépendant et composition opaque sous les boutons système quand la barre est visible ; FloatingMenuButton est superposé aux trois pages principales sans header supplémentaire ; [navigationVisibility](../mobile/src/design/navigationVisibility.ts) est l’automate de masquage optionnel du scroll vertical principal. La modale commune signale son ouverture pour suspendre et rétablir cet automate. Les anciens gestes de révélation d’actions sont retirés de l’APK.
- [DateSelector](../mobile/src/design/DateSelector.tsx), [KeyboardScroll](../mobile/src/design/KeyboardScroll.tsx), [PullSurface](../mobile/src/design/PullSurface.tsx) : dates adaptées, focus et synchronisation bancaire explicite.

Validation CI : tests de coordonnées de pagination, changement de propriétaire, préférences compatibles, points d’entrée et invariants financiers. Les gestes, le rendu des cartes et TalkBack exigent des essais sur appareil Android ; les assertions de code ne sont pas un test de rendu. Voir [état actuel](etat-actuel.md) pour les recettes réellement exécutées.

## Widget (0.14.1)
La palette du donut est partagée avec la projection de widget natif. Voir [Widget Donut](widget.md) pour le contrat de rendu, états, configuration et confidentialité.
