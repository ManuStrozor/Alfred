# Proposition — simplifier et personnaliser Alfred

> **Archive — pas la spécification actuelle.** Audit, propositions et deltas d’anciennes versions. Pour les contrats en vigueur, consulter [composants](../composants.md) et [widget Donut](../widget.md). Les idées et statuts anciens ci-dessous ne valent pas autorisation ni preuve de livraison.


> **0.13.16** : ce document est historique. La personnalisation avancée (profils, ordre des blocs, densité, barre paramétrable) a été abandonnée et retirée du code actif. Seuls cinq réglages d'affichage subsistent ; les widgets Donut natifs ont depuis été livrés ; la personnalisation avancée reste abandonnée. [Audit](../audit-01316.md).


> **Delta 0.13.0** — Feu vert donné le 28/12 ; 0.13.0 implémente les parcours/navigation, le hub, le profil local et masquage décrits dans [interface](../interface.md). P0/P1 : cohérence de compte, séparation bancaire, formulaires pochette/objectif avec règle ; restent à tester sur téléphone. P2 : les presets, ordre/visibilité/repli initial, nav 2–3 entrées plus Menu, écran départ, thème/3 accents/densité, libellés, confidentialité, récentes 1–10, contexte, aperçu de disposition et reset. Non livrés : export/import de profils, duplication nommée, personnalisation de chaque bloc (météo reste avec budget), confirmation de brouillon sur chaque formulaire ancien, sauvegarde générale, modularisation totale de JalonDeux. Ces propositions restent à étudier, pas d’IA ni widgets système.
> La description d’audit ci-dessous demeure un état de référence historique.

**Statut : étude, à valider avant développement.** Aucun écran ci-dessous n'existe encore sauf options identifiées comme actuelles. Conserver l'ensemble des fonctions utiles dans le profil « Alfred actuel ». Le lot prévisions/réserves est distinct et suspendu. Prioriser réversibilité, sécurité, cohérence des montants et texte minimal, sans multiplier les réglages.

## 1. Constats vérifiés dans la source 0.12.4

| ID / priorité | Problème de parcours (preuve) | Proposition et critère de succès |
|---|---|---|
| UX-01 / P0 | Budget global mais météo du compte de paie seul ([BUD-01/04](budget.md)), donut par compte avec cycle portefeuille ; termes « Solde », « Réservé », « Disponible » et « solde bancaire » différents | Afficher discrètement « Météo · compte de paie » quand plusieurs comptes, préciser au détail le périmètre et intervalle ; ne jamais additionner épargne réelle ou OTHR à l'insu de l'utilisateur. Comparaison exacte chaque compte. |
| UX-02 / P0 | « Tout afficher » accueil → portée précédente, donut lien pochettes sans transmettre le compte, retour général fixe, recent BOOK n'a pas de scroll ciblé ([SOC-03](socle.md)) | Action contextualisée (ouvrir compte, catégorie, ID, cycle) et retour provenance fiable ; un filtre « Tous » explicite. Compte principal ≠ compte de paie ≠ compte financé. Pas de modification de données. |
| UX-03 / P0 | Réglages + banque + compte + historique + filtres dans un seul écran Comptes ; déconnecter, oublier appairage, supprimer local séparés mais proches ([BNQ-06](banques.md), [CPT-06](comptes.md)) | Comptes = patrimoine et détail ; « Connexions bancaires » = consentements/sync/diagnostic ; réglages avancés par compte pour historique/anti-doublon. Actions différenciées, aperçu avant cascade et confirmation maintenue. Saisie manuelle uniquement sur comptes locaux. |
| UX-04 / P1 | 4 genres de rapprochement dispersés + mots clés anciens ([OPE-05…07](operations.md), [ANA-04](pochettes-analyse.md)) | Hub « Règles et vérifications » : tâches à vérifier (identité), classement automatique, déplacements internes, prévisions à rapprocher ; liens contextuels, compte commun, pas de fusion des règles ou automatismes. Aucun échec bancaire dissimulé par profil. |
| UX-05 / P1 | Formulaires modaux et inline mélangés, deux boutons dans édition manuelle, règle pochette accessible seulement après création ([OPE-03](operations.md), [POC-01](pochettes-analyse.md), [ANA-03](pochettes-analyse.md)) | Éditeur commun plein écran/feuille avec entête, validation, sauvegarde unique par intention. Champ règle à la création pochette, essentiels visibles, avancés repliés. Demander abandon seulement si brouillon réellement modifié. Conserver validations et confirmations. |
| UX-06 / P1 | Liste/recherche/filtres compte/pochette réutilisés partiellement ; mois civil vs cycle paie ; actions tap/swipe incohérentes, [SOC-03/04](socle.md) et [OPE-01](operations.md). | Composants communs sélecteur, liste, badge, choix catégoriel, formulaire, feuille actions ; filtre période libellé explicite et choix cycle à envisager. Tap détail + menu action visible/accessibilité ; swipe facultatif, jamais exécution destructive. |
| UX-07 / P0 | Masquage partiel et graphiques/Alert potentiellement révélateurs ([SOC-06](socle.md)), pas de sauvegarde générale ([SOC-01](socle.md)). | Audit privacy sur tous les modes, définir « masquer montants » et « confidentialité renforcée » ; ne pas promettre chiffrement ou sauvegarde existante. Projet séparé export/restauration chiffrés et testé avant manipulations destructives. |
| UX-08 / P2 | 4 onglets, 4 cartes accueil ordonnées en dur, seulement quelques préférences dispersées, gros composant racine ([SOC-03/06](socle.md)). | Menu Personnaliser progressif, registre de blocs et routes indépendant du moteur ; aperçu, presets, réordonnancement, reset des seuls réglages de présentation. Par défaut reproduction 0.12.4. |

Priorités proposées : P0 cohérence/sécurité/clarification ; P1 modulariser parcours et composants, unifier navigation et formulaires ; P2 personnalisation avancée après tests de non-régression. Des points ont été constatés en lecture de code ; ils ne sont pas tous des bugs reproduits sur téléphone.

## 2. Menu cible

```text
Menu
 ├ Mon budget : Comptes · Pochettes · Opérations
 ├ Organisation : Prévisions · Règles et vérifications (hub)
 ├ Connexions bancaires : gérer / renouveler / synchroniser / détails
 ├ Réglages du budget : paie · objectif · règles de calcul
 ├ Personnaliser : profil · accueil · navigation · affichage
 └ Paramètres : confidentialité · sécurité · version · aide
```

Personnaliser contient d'abord un choix de profil, un aperçu miniature de l'accueil et 4–5 catégories, pas une liste de dizaines de toggles. Un preset ne doit changer aucune règle financière.

| Preset proposé | Ordre et densité initiale | Reste accessible |
|---|---|---|
| **Alfred actuel** (défaut/migration) | Budget+météo, donut par compte, comptes, récentes (5) | Tout exactement comme 0.12.4, mêmes réglages existants |
| **Essentiel** | Budget+météo, comptes, 3 récentes, donut replié ou désactivé sur accueil | Analyse / répartition accessibles au menu, détails au toucher |
| **Analytique** | Budget, répartition, résumé du cycle, projection courte, comptes, récentes | Toutes actions, couleur et graphiques lisibles |
| **Sur mesure** | Copie du preset sélectionné + modifications choisies | Accès permanent Menu et éléments masqués |

## 3. Personnalisation avancée proposée

| Famille | Options proposées | Limite / garde-fou |
|---|---|---|
| Accueil | ordre et visibilité des blocs : budget, météo, répartition compte, comptes, épargne réelle, récentes, synthèse/prévision (lecture seule), raccourcis ; repli/dépli par défaut ; aperçu temps réel | Garder reste à vivre / état des banques / alertes critiques accessibles ; aucun changement de calcul lorsque bloc masqué. Pas de donut global imposé. |
| Navigation | choisir 3–4 destinations principales parmi Budget, Estimer, Analyse, Pochettes, Opérations, Comptes, Prévisions ; ordre ; libellés ; écran au démarrage | Menu toujours disponible, sections masquées du dock présentes dans Menu, retour cohérent, écran indisponible fallback Budget. Aucune action destructive en raccourci direct. |
| Affichage | clair/sombre/système, accent et palette contraste, tailles normales/aérées/compactes, icônes avec labels, récentes 1–10 à définir, chiffres masqués, animations réduites | Pas de texte inaccessible ni cibles trop petites ; couleur jamais seul signal. Mode discret masque chiffres/détails/graphiques qui révèlent indirectement ; champs en saisie explicites. |
| Comportements | compte par défaut ou Tous pour consultation, conserver contexte/filters par écran, volet détails ouvert/replié, tap + swipe optionnel ; rythme Jour/Semaine, horizon projection | Compte principal et choix du lecteur n'impliquent pas inclusion/paie. Rythme et horizon restent présentation/planification, pas solde ; la règle métier demeure explicite. |
| Gestion | aperçu avant appliquer, enregistrer/annuler, Dupliquer un profil local, Restaurer Alfred actuel (confirmation), éventuellement export/import **de la présentation seule** | Ne pas inclure montants, IDs bancaires, secrets, règles de classement ni paie ; remapper choix de compte ou transmettre seulement types de blocs. Réinitialisation de présentation n'efface rien en SQLite. Pas de partage externe automatique. |

Les réglages vraiment métier ne doivent pas être personnalisables via preset : salaire, date, réserve, planification, budget inclusion, type de compte, règles de mouvements/classification, liens paie et prévisions, décisions d'identité, consentements et cooldown. Ne pas exposer un bouton permettant de désactiver les erreurs, le délai de synchronisation ou le contrôle destructif.

## 4. Architecture recommandée après accord

1. Extraire un registre déclaratif de routes (ID stable, titre, icône, conditions d'accès, menu, source de contexte, actions autorisées) et un registre de blocs de tableau de bord (ID stable, composant, props de lecture, dépendances/calcul déjà disponible, visibilité et ordre). Les calculs restent données pures issus de `LocalSnapshot` et commandes du repository. Ne pas multiplier les appels SQL par carte ; mémoïser projections lourdes, lazy render des cartes invisibles. Aucun changement Worker pour la présentation.
2. Préférence séparée et versionnée, par exemple `uiProfileVersion`, `uiProfile`, `homeBlocks: [{id,visible,collapsed}]`, `navItems: id[]`, `startupRoute`, `density`, `themeMode` et préférences affichage existantes. Schéma strict, ordre unique, valeurs autorisées, limites, migration non destructive en lecture ; patch préserve champs métier/inconnus. Pas de changement du format des opérations. Versionner presets, ne pas mélanger ID du compte avec ID d'un composant.
3. Éditer une copie locale du profil, aperçu isolé sur mêmes données (mode masquage si nécessaire), appliquer un seul patch validé via `LocalBudgetLifecycle`. Reset limité aux clés UI explicitement listées. Écran non disponible/ancien widget inconnu repli de présentation, pas perte de données. Ne pas appliquer un preset au lancement sans choix.
4. Regrouper composants FormScreen, AccountSelector, PocketGrid/CategoryPicker, action strip, feedback et états vides. Navigation contextualisée par objet typé (route, accountScope, transactionId, cycle) ; différencier contexte de lecture du compte cible pour une écriture. Tests d'accessibilité sans swipe.
5. Contrats métier et snapshots stables prépareront le [connecteur IA](connecteur-ia.md) sans que le modèle lise du JSX ni contrôle arbitrairement l'application.

## 5. Recette et séquencement

| Lot après feu vert | Validation minimale |
|---|---|
| P0 cohérence identité + contexte + sécurité | budget/météo/donut pour deux comptes et paie, compte masqué/exclu, erreurs toujours accessibles, route vers transaction exacte, aucun double débit |
| P1 components/navigation | tous IDs SOC/BUD/CPT/BNQ/OPE/POC/ANA testables, retour provenance, formulaires/annulation, patrimoine et banque distincts ; vérification écrans réels Android après CI |
| P2 personnalisation | profil 0.12.4 conservé après migration ; 3 presets + sur mesure, ordre/masque/navigation, persistance/restart, preset reset et changement de thème/compte supprimé, limite de cibles tactiles ; données financières avant/après strictement égales, aucun nouvel appel réseau |
| Connecteur IA | couche structurée, preuves et confirmations, aucun secret ; en lecture seule d'abord ([fiche](connecteur-ia.md)) |
| Plus tard — Android système | Propositions, pas de recherche/mise en œuvre maintenant : widgets d'écran d'accueil météo/reste à vivre/pochettes (snapshot local daté, chiffres masqués à la demande), raccourcis launcher Estimer/Budget/Opérations, notifications opt-in pour échéance/consentement, confidentialité sur écran verrouillé. Aucun nouveau polling bancaire implicite. Vérifier compatibilité OS et comportement hors ligne au moment du chantier. |

Le chantier financier des prévisions réservé/règle est **en pause**, non fusionné par défaut à ces lots. Toute nouvelle APK / signature / Worker conserve les gates séparées ; demander au propriétaire la validation fonctionnelle puis le lancement. 
