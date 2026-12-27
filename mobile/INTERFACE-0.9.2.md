# Retours interface 0.9.2

- Sélecteur de compte identique sous le titre d’Estimer, Analyse, Pochettes, Prévisions et Opérations. Pour Estimer seul, pas de choix « Tous » ; un compte éligible unique est sélectionné automatiquement, sinon le propriétaire choisit le compte avant simulation.
- Notifications superposées sous les titres, hors du flux de défilement. Confirmation 3,5 s, erreur 7 s ; activité en cours visible jusqu’au résultat. Après fermeture ou expiration d’une erreur, bouton de consultation de la dernière erreur ; échec d’ouverture reste actionnable par réessai. Les alertes de confirmation destructives restent explicites.
- Opérations : la même zone d’actions est révélée par toucher ou balayage gauche, sans seconde rangée. Crayon, ignorer/réintégrer/supprimer selon état et source, et Paie contextuelle. Actions accessibles aux lecteurs d’écran ; les gestes ne déclenchent jamais une suppression.
- Worker strictement identique à 0.9.1. Tests synthétiques et compilation de l’entrée Android ; ergonomie réelle à valider sur téléphone.
