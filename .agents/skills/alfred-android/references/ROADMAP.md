# Alfred Android | Feuille de route

> **Archive de migration Android.** Voir [l’index actuel](../../../../index.md), [l’état vérifié](../../../../docs/etat-actuel.md) et [les travaux prospectifs](../../../../docs/roadmap.md). Ce jalon historique ne constitue pas un ordre de développement.

**État actuel (26 décembre 2026) :** J0–J5a validés ; J5b interne passé à la demande de Manu. Lecture réelle Revolut constatée par Manu, avec transactions visibles. Copies de test : reconnaissance de la pochette confirmée et test accepté (le débit réel reste volontairement inchangé). Filtres génériques et historique à période personnalisée livrés et testés synthétiquement, pas de validation exhaustive de la couverture ni de la classification réelle. Manu autorise J6 et le regroupement des fonctions cohérentes ; lot J6a en attente de test sur APK.

## Point de départ
Référence documentaire : [dépôt à la révision f6e3204](https://github.com/ManuStrozor/Alfred/tree/f6e320471d9f60a32129acac29557dd1f5abbd73). Sources : README.md, mobile/README.md, mobile/package.json et mobile/tests/pockets-pay.test.ts. La version Android 0.2.0 déclare Expo/React Native et SQLite v3. Les commandes et exemples ci-dessous sont un protocole, pas un compte rendu de tests exécutés aujourd’hui.

| Parcours | Situation connue | Preuve à obtenir |
|---|---|---|
| Comptes et pochettes | Le mobile documente comptes dynamiques et réservations ; des scénarios de test existent pour l’alimentation à la paie. | Sur APK : compte vierge, réserve manuelle, relance en ligne ; confirmer les chiffres et les manipulations. |
| Charges, transactions, paie | GAS gère prévisions et clôture ; Android décrit rapprochement et périodes de paie non destructives. | Rejouer échéance réalisée, changement de période et annulation ; vérifier l’historique. |
| Épargne et prévisions | GAS documente livrets et intérêts ; le mobile annonce taux datés, calcul par quinzaine et transferts typés. | Comparer un petit exercice chiffré aux résultats attendus, documenter toute divergence voulue. |
| Données et autonomie | SQLite et un adaptateur mémoire sont documentés. Les tests mémoire seuls ne prouvent pas la migration des données sur téléphone. | Réinstallation distincte de mise à jour ; ancienne base synthétique → nouvelle version, conservation et restauration contrôlées. |
| Banque | GAS documente Enable Banking/Revolut ; le backend mobile multi-banques est présenté comme une phase ultérieure. | Contrat d’adaptateur puis test sandbox de doublons et de révocation. Aucune couverture universelle garantie. |
| Autres outils GAS | Simulateur, tâches, assistance et parcours secondaires à inventorier ; la présence d’un écran ne vaut pas parité. | Pour chacun choisir explicitement : reproduire, améliorer, reporter ou exclure. |

Le retour de Manu sur l’APK est un écart d’usage réel : des fonctions lui manquent malgré l’effort visuel. Les anciens résultats de tests ne démontrent ni la parité ni une acceptation de cet APK.

## Ordre proposé, une validation à chaque étape
0. **Inventaire et base de comparaison.** Avec des données fictives, reproduire chaque parcours GAS retenu et noter son équivalent Android (fichier, scénario, écart, priorité). Manu choisit les parcours indispensables ; tout écart non reproduit reste ouvert.
1. **Pochette sur un seul compte, en ligne.** Compte A = 1 000 €, réserver 250 € → solde 1 000 €, réservé 250 €, disponible 750 €. Relâcher 50 € → 1 000 / 200 / 800 €. Même résultat après arrêt complet et réouverture en restant connecté à Internet ; aucune transaction bancaire créée. Isoler une vue minimale, garder les écrans existants. Décision de Manu : autoriser une réserve supérieure au disponible avec un avertissement, sans blocage.
2. **Plusieurs comptes.** Ajouter B = 400 €, y réserver 100 €. A reste inchangé ; total même devise : 1 400 € réels, 300 € réservés, 1 100 € disponibles. Une pochette n’est pas un actif supplémentaire. Tester deux pochettes homonymes rattachées à deux comptes distincts.
3. **Transactions, échéances puis paie.** Découper en sous-jalons : saisie réelle, rapprochement, renouvellement de période. Exemple proposé à valider : dépense de 80 € payée sur les 200 € réservés en A → solde 920 €, réserve 120 €, disponible toujours 800 €. Rejouer l’import ne doit rien débiter de plus. Tester paie sans jour imposé, confirmation et annulation sans perte d’historique.
4. **Prévisions et épargne.** Ajouter séparément simulateur, échéanciers, transferts et intérêts selon l’inventaire. Comparer sur trois périodes synthétiques ; un transfert interne ne crée pas de richesse. Valider chaque différence intentionnelle par rapport à GAS.
5. **Connexion bancaire en lecture seule.** Définir comptes/transactions/solde et provenance, identifiants stables, consentement, fraîcheur et erreurs. Adaptateur fictif → bac à sable → première banque prise en charge après accord séparé. Rejouer deux imports identiques, simuler révocation et erreur du service bancaire (en restant connecté à Internet) : pas de doublon, ancien solde daté visible et réserves locales préservées. Ajouter d’autres établissements selon couverture vérifiée ; garder le mode manuel.
6. **Parité validée puis améliorations.** Revoir toute la matrice avec Manu. Planifier ensuite finitions visuelles, accessibilité approfondie et extensions utiles. Maintenir une interface lisible et utilisable dès la première tranche. Une expérimentation ne vaut jamais autorisation de publier. Les éventuels essais hors ligne sont réservés à un contrôle final après les autres jalons.

## Fiche de sortie pour chaque jalon
Indiquer action unique, entrée, résultat attendu et réel, persistance, erreur simulée, référence et version de l’APK. Dans mobile/ : npm test et npm run typecheck ; viser ensuite les tests réellement pertinents de GAS si le périmètre l’exige, sans modifier ce dernier. Tous les tests de jalon sont effectués en ligne, y compris les manipulations sur APK ; aucun mode avion ni essai de fonctionnement hors ligne à ce stade. Un test SQLite réel et une manipulation sur APK complètent l’adaptateur mémoire. La persistance locale et le redémarrage normal restent vérifiés. Distinguer « décrit », « observé dans le code », « testé automatiquement », « reproduit sur APK » et « accepté par Manu ». Si une preuve manque, la nommer au lieu de cocher la case. Aucune banque réelle, aucun changement de production ni envoi de données financières.

## Avancement du 25 décembre 2026
Manu a validé J0, J1, J2, J3a et J3b simplifié. Une pochette est un budget : pas de deuxième fiche de charge. J3b classe une dépense sur un seul compte par libellé ou catégorie, avec choix manuel si ambigu et correction sans nouveau débit.
J3c : à la paie confirmée, les pochettes mensuelles du compte choisi reviennent au montant configuré, sans cumul, sans mouvement bancaire et sans perte d’historique (120 € → 200 €, jamais 320 €). [Scénario téléphone](../../../../mobile/JALON-3c.md). Hebdomadaire et annuel ne sont pas activés. **J3c validé par Manu le 25/12/2026.**

**J4a validé par Manu le 25/12/2026.** Suppression confirmée des éléments saisis, compte de versement et salaire moyen configurés une fois, estimation à 3/6 mois sans débit ni crédit réel. [Scénario téléphone](../../../../mobile/JALON-4a.md). Ne pas ouvrir le jalon suivant avant validation.

**J4b corrigé validé par Manu le 25/12/2026.** Renouvellement hebdomadaire/annuel aux dates choisies et prévision des échéances du compte de paie. [Scénario téléphone](../../../../mobile/JALON-4b.md). Ne pas ouvrir le jalon suivant avant validation.

Le J4b corrigé réserve le montant de toutes les semaines jusqu’à la prochaine paie en ne rendant disponible que la semaine active ; une échéance annuelle de 600 € est provisionnée à raison de 50 € par mois.

**J4c — objectifs d’épargne, validé par Manu le 25/12/2026.** Alimentation manuelle ou cumulative à la paie du seul compte concerné, cible et progression distinctes du solde réel. [Scénario téléphone](../../../../mobile/JALON-4c.md). 

**J4d — virements déjà effectués entre comptes EUR, validé par Manu le 25/12/2026.** Un seul enregistrement pour les deux soldes, ni dépense ni revenu. [Scénario téléphone](../../../../mobile/JALON-4d.md). Après validation uniquement : J4e intérêts, J5 banque en lecture seule, J6 parité puis finitions.

**J4e — Livret à quinzaine :** taux datés saisis, intérêts estimés et versements mensuels hypothétiques, sans créditer les comptes. [Test sur téléphone](../../../../mobile/JALON-4e.md). Attendre la validation de Manu avant J5.

**J4e validé par Manu. J5a :** synchronisation en lecture seule sur adaptateur totalement fictif, isolé du budget manuel. [Scénario de validation](../../../../mobile/JALON-5a.md). Aucun fournisseur réel ni identifiant. Attendre la validation de Manu avant un bac à sable.

**J5b interne** : [expiration entre deux pages et reprise](../../../../mobile/JALON-5b-interne.md), dans la démo existante, sans inscription. Le connecteur serveur reste en place et partage la pagination. Les tests à réponses fictives ne valident pas Enable Banking, un consentement réel, la couverture bancaire ni la production. Le test fournisseur est reporté. Manu a ensuite choisi de passer cet essai sans le valider, et de privilégier une intégration réelle.

**J5 production, sans Google** : [activation et scénario](../../../../bank-worker/README.md). Backend privé Cloudflare déployé, consentement volontaire, lecture réelle Revolut et transactions visibles confirmées par Manu. Pas de garantie pour toute banque. 0.4.4 solde disponible bancaire ; 0.4.5 copies de test ; 0.4.6 exclusion de mouvements ; 0.4.7 métadonnées et filtres personnalisés ; 0.4.8 ergonomie et historique élargi ; 0.4.9 dates libres et historique distinct du solde courant. Les derniers filtres/historiques ont passé leurs tests synthétiques ; leur couverture bancaire réelle n'est pas considérée comme validée. Manu a accepté le test de reconnaissance de copie fictive et autorisé J6.

## J6 — audit de parité et reprise des fonctionnalités utiles
[Audit de parité GAS / APK 0.4.9](../../../../mobile/JALON-6-AUDIT.md). Le point d'entrée de l'APK est jalon2.js → JalonDeux.tsx ; des écrans d'une ancienne tentative existent dans app/ mais ne constituent pas une preuve de parité.

**Lot J6a — outils budgétaires cohérents, 0.5.0** : sur accord de Manu, regrouper l'estimation ponctuelle d'une dépense, horizon de prévision 1–24 mois mémorisé, marge quotidienne et objectif de dépense/jour (météo sur cet objectif explicite) et rapprochement visuel du thème GAS clair. [Scénario téléphone](../../../../mobile/JALON-6a.md). Aucun changement de banque, de schéma, de transaction réelle ni des copies de test. L'objectif et l'horizon sont des préférences locales. Attendre la validation du lot avant le suivant.

**Propositions à confirmer après ce lot** : revenus/dépenses ponctuels projetés (sans créer une seconde charge pour une pochette, rapprochement à définir pour ne pas compter un crédit réel deux fois) ; prévisionnel multi-comptes et trajectoires d'épargne ; analyse des dépenses par pochette/catégorie ; historique consolidé de périodes ; fonctions auxiliaires sélectionnées par Manu. Les outils IA, alertes à un proche et tâches Google ne sont pas repris sans demande, et ne doivent jamais rendre GAS nécessaire. Une proposition n'autorise pas le lot suivant.

**J6 — 0.5.1/0.5.2 :** design original GAS sombre, association explicite du crédit salaire, calcul jour de paie, navigation réellement flottante et icône originale. **0.6.0** : lot de parité opérationnelle sur demande de Manu, [audit actualisé, limites et test](../../../../mobile/PARITE-0.6.0.md). Prévisions hors pochettes et rapprochements, crédit manuel, tableau multi-comptes, synthèse et règles, tâches, affichage compact/paramètres, système edge-to-edge. Vérification téléphone en ligne requise. Sauvegarde chiffrée, plafond/report des livrets, import auto, intégration IA/tiers et fractionnement avancé restent à définir ; ne pas annoncer une parité totale.
