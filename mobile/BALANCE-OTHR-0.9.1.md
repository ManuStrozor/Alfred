# Solde OTHR, Alfred 0.9.1

Le [contrat Enable Banking](https://enablebanking.com/docs/api/reference/) décrit OTHR comme « Other Balance », sans préciser s’il s’agit de liquidités, de titres ou d’un autre type. Aucun traitement spécifique à une banque.

- Les types standard disponibles/comptabilisés puis instantanés ont priorité. Nouveau consentement applicatif explicite au type OTHR, uniquement si montant EUR sans ambiguïté et référence datée aujourd’hui ou absente (date non garantie). Pas de solde futur/périmé. Aucun libellé libre ni conversion.
- Stockage de l'instantané OTHR et de sa provenance séparé du grand livre ; opérations BOOK importées sans débit en double. Compte nouveau exclu du budget de départ. Le montant est visible mais pas inclus au total épargne automatiquement. Si le propriétaire confirme qu'il s'agit de liquidités, il peut l'inclure explicitement dans les réglages du compte.
- Si un compte déjà synchronisé ne renvoie plus une valeur compatible, les opérations peuvent être lues à titre historique ; ni son dernier solde ni son budget/réserves ne sont modifiés. Une première lecture sans solde compatible ne crée pas de compte fictif. Anciennes versions continuent à refuser OTHR.
- Validation synthétique, sans requête bancaire réelle. Le cas Trade Republic doit être validé par Manu en comparant avec le montant de liquidités dans la banque.
