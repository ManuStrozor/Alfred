# Alfred Android 0.7.0 — revue guidée de Manu

Base 0.6.1, commit c4561a704d97388330d33166371421effe1c3794. Branche Android dédiée, aucun changement de GAS ni du Worker.

- Budget : mois du prochain jour de paie (mois civil si inconnu), héro compact, météo au toucher, objectif quotidien dans Menu > Réglages du budget. Donut avant comptes puis opérations récentes.
- Relevé : loupe et filtres à la demande ; depuis l'accueil la transaction est ouverte. « Ignorer » et « Réintégrer » restent les décisions locales réversibles sur les lignes bancaires. Saisie et anciens rapprochements manuels déplacés dans Comptes/Prévisions.
- Copies de test : aucune commande ni vue dans l'interface ; lignes fictives historiques conservées séparément en SQLite, jamais promues au budget réel. Les métadonnées ne sont plus affichées dans Opérations ; critères avancés et désactivation des filtres restent accessibles dans Comptes > Réglages du compte > Filtres bancaires.
- Pochettes : 40 pictos SVG et 13 couleurs au choix, réutilisation des colonnes icon/color existantes (pas de changement de schéma). Barre d'utilisation avant ouverture, montants au toucher, crayon/corbeille et confirmation. Pas de changement de provisionnement. Objectifs : progression de la somme réservée vers la cible.
- Estimer : sélection des pochettes par icônes ; le nom sélectionné et l'effet sur le reste à vivre sont visibles.
- Prévisionnel : courbe à confronter à l'usage, valeurs mensuelles conservées. Réglages de paie séparés et livret dans Comptes.
- Menu : regroupé ; réglages bancaires/synchronisation ouverts explicitement. Les options de confidentialité masquent également les graphiques/progressions numériques lorsque demandé.

## Tests

`npm ci`, `npm run typecheck`, `npm test` (131 tests, dont SQLite et les trois nouveaux scénarios), `CI=1 npx expo export --platform android` (756 modules) : réussis sur le checkout de réalisation. Tests synthétiques uniquement, aucun appel bancaire réel. Le scénario de mise à jour visuel, le geste tactile sur le vrai appareil, la lisibilité de la courbe et l'intégration bancaire réelle restent à valider sur APK signée.

## Parcours téléphone (en ligne)

1. Installer par-dessus 0.6.1. Vérifier la période, le donut et les comptes conservés. Appuyer sur la météo.
2. Depuis une opération récente bancaire, contrôler le relevé, changer une pochette si approprié et vérifier le reste réel. Sur un déplacement réellement interne, ignorer puis réintégrer via l'icône filtre > Ignorés ; le solde de référence doit rester identique.
3. Modifier une pochette existante : sélectionner icône/couleur, enregistrer, fermer/réouvrir en ligne. Vérifier le budget et les affectations non modifiés. Contrôler Estimer sans enregistrer une opération réelle.
4. Consulter la courbe et ouvrir un mois. Menu > Réglages du budget, vérifier l'objectif journalier réglé auparavant. Comptes > icône synchronisation, vérifier l'accès sans lancer nécessairement une nouvelle lecture.
