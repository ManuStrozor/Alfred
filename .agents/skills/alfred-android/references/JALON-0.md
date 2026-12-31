# Alfred Android · inventaire du jalon 0

> **Archive de migration Android.** Voir [l’index actuel](../../../../index.md), [l’état vérifié](../../../../docs/etat-actuel.md) et [les travaux prospectifs](../../../../docs/roadmap.md). Ce jalon historique ne constitue pas un ordre de développement.

Base : main f6e320471d9f60a32129acac29557dd1f5abbd73 ; Android 0.2.0. Données fictives uniquement. Le code est conservé. Aucune parité déclarée sur la seule présence d’un écran.

| Parcours | Preuve GAS → mobile | Constat et prochain test d’acceptation |
|---|---|---|
| Comptes et transferts | gas/modals/Comptes.html → mobile/app/comptes ; tests/domain.test.ts | Comptes dynamiques et transferts typés testés au niveau du domaine. Transférer 30 entre A et B et vérifier le total avant/après redémarrage. |
| Pochettes virtuelles | gas/modals/Accounts.html → mobile/app/taches.tsx ; src/domain/pockets.ts | Allocation et retrait manuels câblés ; calcul de réserve existant. La synthèse pocketReserveSummary ne figure pas directement dans les écrans. Vérifier que le parcours présente séparément les trois chiffres ; ne pas réimplémenter le calcul. |
| Pochettes multi-comptes | mobile/src/domain/pockets.ts | Le filtre accepte également les pochettes sans compte : une réserve globale pourrait être incluse dans deux résumés. Cas futur : A et B plus une pochette globale ; le total doit compter chaque euro une fois. |
| Charges et transactions | gas/modals/Charges.html, Transaction.html → mobile/app/charge.tsx, transaction.tsx | Tests de rapprochement et déduplication présents. Sur appareil, réaliser une charge de 80 puis rejouer le même import ; une seule dépense. |
| Paie et périodes | gas/modals/Payday.html → mobile/app/outils/payday.tsx et tests/period.test.ts | Retard/avance, confirmation, affectations testés. Sur appareil, confirmer puis annuler ; aucune ligne historique perdue. |
| Budget et simulation | gas/pages/Budget.html, Evaluate.html → mobile/app/(tabs)/index.tsx, estimer.tsx | Budget et estimation testés ; vérifier une simulation de 100 sans écriture sur les comptes. |
| Prévisionnel et épargne | gas/pages/Prevs.html → src/domain/forecast.ts, interest.ts sous mobile | Plafonds, quinzaines, cumul testés ; comparer trois périodes identiques dans les deux applications. |
| Météo, tâches, assistance | gas/modals/Meteo.html, Taches.html ; __tests__/geminiInsight.test.js → mobile/app/meteo.tsx, taches.tsx | Seuils et tâches dérivées testés ; équivalence de l’assistance non démontrée. Priorité/report à décider séparément. |
| Persistance et préférences | GAS/Sheets → mobile/src/data/schema.ts, sqliteRepository.ts | SQLite v1→v3 contrôlé sur ordinateur ; vraie mise à jour APK, sauvegarde/restauration et paramètres après arrêt restent à reproduire. |
| Import bancaire | gas/modals/Connect.html → mobile/app/comptes/connecter.tsx, parametres/systeme.tsx | Écran informatif, backend futur ; l’interrupteur n’établit pas de connexion. Futur bac à sable : répétition sans doublon et révocation, sans connexion réelle. |

## Vérifications réellement effectuées
- Node 24 : npm test -- --runInBand à la racine : 169/169, 13 suites ; avertissement de sortie forcée Jest. Sous mobile : npm test 39/39, npm run typecheck réussi.
- Calcul via le module de production : solde A 1 000 €, réservation +250 puis −50 ; réservé/disponible = 250/750 puis 200/800.
- Avec SQLite de Node : exécuter le DDL v1 du projet, insérer un compte fictif, appliquer les DDL v2/v3, écrire deux allocations, fermer et rouvrir le fichier. Solde 1 000 €, réserve 200 €, zéro transaction. Ce test SQL ne valide pas le pilote Expo, la mise à jour Android ni les écrans.
- Pas de test sur téléphone, pas de déploiement, aucun APK construit et aucune feuille Google réelle consultée. Les vérifications GAS sont des tests automatisés, pas un parcours interactif sur une instance réelle.

## Décision pour la suite
Choisir comme premier parcours : A=1 000 €, réserver 250 €, libérer 50 €, fermer complètement, rouvrir en restant connecté à Internet et lire 1 000/200/800, sans transaction ni mouvement bancaire. Limiter le jalon 1 à ce seul compte. Décisions de Manu : jalon 0 validé, jalon 1 autorisé ; une réservation supérieure au disponible reste autorisée avec un avertissement, sans blocage. Les tests de persistance locale et de redémarrage restent requis en ligne. Les éventuels essais hors ligne sont reportés à la toute fin du projet. Pas de passage automatique au jalon 1.
