# Widget Donut Android — 0.14.1

Le seul widget Alfred actuel est le Donut redimensionnable de l'écran d'accueil. À l'ajout, choisir explicitement un compte éligible. Le compte principal est indiqué, pas automatiquement validé. Chaque instance conserve son choix indépendamment. Aucun glissement sur le lanceur. La sélection est locale, sans écriture métier.

- Compact (environ 2×2) : nom, anneau et disponible au centre ; date de lecture bancaire (ou calcul local).
- Large (environ 4×2) : anneau à gauche, nom/mois et légende à droite. Les dimensions réelles en dp déclenchent la variante, pas un nombre fixe de cellules.
- Appui : ouvre Budget pour ce compte via un PendingIntent immuable portant uniquement l'identifiant du widget. L'app vérifie à nouveau l'éligibilité au retour.
- Montants masqués par défaut, choix explicite par instance à la configuration ; le masquage d'Alfred est prioritaire. Les graphiques/couleurs restent visibles conformément à 0.13.19. Le mode privé du widget reste indépendant du thème.

## Architecture / limites

[widgetProjection.ts](../mobile/src/data/widgetProjection.ts) utilise budgetDistribution et ringSegments, et [la palette commune](../mobile/src/design/donutPalette.ts). Aucun calcul bancaire natif ou moteur dupliqué. Projection versionnée et bornée (32 comptes, au plus 6 arcs et 6 entrées par compte), exclusivement locale et privée ; montant en texte absent si masquage global, jamais de relevés, d'identifiants d'opération ni d'authentification. Date civile Paris, horodatage de révision, date de lecture connue affichée. [WidgetBridge](../mobile/src/design/WidgetBridge.ts) publie depuis le snapshot local validé, invalide avant une mutation et en cas d'échec de lecture. Le thème système est recalculé quand il change dans Alfred.

[DonutWidgetStore](../mobile/native/widget/DonutWidgetStore.java), [DonutWidgetProvider](../mobile/native/widget/DonutWidgetProvider.java) et [configuration](../mobile/native/widget/DonutWidgetConfigActivity.java) sont intégrés via [plugin Expo](../mobile/plugins/withAlfredWidget.js). RemoteViews utilise une image dynamique bornée, sans sous-calcul financier ; aucun montant non autorisé dans le bitmap ni son libellé d'accessibilité. Android ≥31 utilise les tailles réelles du lanceur, sinon les options de taille classiques. Réactualisation lors du resize, de l'update périodique et une alarme locale inexacte à minuit (aucune permission d'alarme exacte). Si la journée a changé en arrière-plan, le widget affiche un état neutre jusqu'à ce qu'Alfred recalcule le nouveau jour ; ne démarre pas le moteur JS ni de synchronisation bancaire en arrière-plan. Un compte supprimé/masqué/exclu ou un solde bancaire inconnu ne reçoit ni montant nul fictif ni autre compte par défaut. Les paramètres restent privés au processus de l'application ; affichage de montants par opt-in peut exposer des données aux personnes voyant l'écran d'accueil.

Tests : [release-0141](../mobile/tests/release-0141.test.mjs) couvre projection et géométrie communes, 2 comptes, zéro/déficit, PDNG/BOOK, confidentialité et contrats natifs. Compilation dans CI ; installation, configuration, redimensionnement et navigation à valider sur téléphone, selon le lanceur. Aucun changement Worker, GAS, stockage SQLite métier ni banque.

## Consolidation 0.15.1 (candidate)
Le stockage du widget conserve un watermark d'invalidation persistant : une projection antérieure ne peut pas ressusciter un montant après masquage, mutation ou erreur. Les échecs de stockage/rendu sont propagés à Android ; Alfred avertit si le lanceur n'a pas confirmé la mise à jour et recommande de retirer le widget si des montants sensibles restent visibles. Le rendu échoué tente de neutraliser la vue. PendingIntent immuable, fournisseur non exporté, aucun nouveau droit système ni donnée bancaire exportée. La validation sur le lanceur physique reste nécessaire.

## Incident isolé 0.16.3 (01/01/2027)

Une instance d’une pile One UI est restée figée malgré réouverture et redimensionnement, l’autre instance se redimensionnant correctement. Retirer seulement l’instance affectée puis la recréer a résolu le problème. Cause exacte non démontrée ; suspicion de désynchronisation du lanceur. Décision propriétaire : aucun diagnostic supplémentaire ni correctif préventif, réexaminer seulement en cas de récidive.
