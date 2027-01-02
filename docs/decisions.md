# Décisions durables — registre de reprise

Ce registre contient les préférences et invariants durables ; pas les détails de livraison, données financières individuelles, transcriptions, hypothèses de travail ni statuts de versions. Pour les preuves courantes voir [état actuel](etat-actuel.md) ; les décisions anciennes et remplacées sont [archivées](historique.md).

| Décision durable | Référence détaillée |
|---|---|
| Application Android autonome et local-first ; moteur et données sur appareil ; aucune dépendance à la génération Web historique. | [Architecture](architecture.md), [Données](donnees.md) |
| Comptes bancaires réels accessibles uniquement en lecture AIS ; aucune initiation de paiement/virement. Multi-banque, consentement et réconciliation génériques ; jamais inventer un montant ni une identité. | [Banques](banques.md), [Opérations](operations.md) |
| Pochettes virtuelles, réserves ≠ dépenses ≠ solde réel. Cycle paie-à-paie, renouvellement confirmé, pas de provision rétroactive sur paie historique. Crédit, débit, réserve et prévision restent distincts. | [Budget](budget.md), [Comptes](comptes.md) |
| Préserver registre bancaire et identité de compte ; PDNG vérifiée projetée sans double débit, rapprochement sûr, écriture BOOK seule confirme la paie ; exclusion locale réversible. | [Données](donnees.md), [Opérations](operations.md) |
| Interface sobre, un chemin principal par fonctionnalité, composants communs ; préférences d'affichage simples, personnalisation avancée retirée. Tout changement métier via panneau commun, pas d'action destructive au geste. | [Composants](composants.md), [Interface](interface.md) |
| Calcul local automatiquement cohérent après mutation, banque et publication ChatGPT distinctes. Connecteur minimisé, localement contrôlé ; automatisation explicitement autorisée et supervisée, sans élargissement de portée. | [Actualisation](actualisation-locale.md), [ChatGPT](chatgpt.md), [Sécurité](securite.md), [Roadmap](roadmap.md) |
| Pour l’unique liaison ChatGPT Alfred : identité validée depuis Alfred Android, sans Google ; révocation depuis le téléphone ; passerelle privée Sites, stockage chiffré intégré au MCP ; Alfred Bank indépendant. Aucun service temporaire ni recréation de l’ancien relais. | [ChatGPT](chatgpt.md), [MCP](../chatgpt-mcp/README.md) |
| Alfred vise à devenir un comptable personnel supervisé, avec widget de supervision et autonomie progressive bornée ; consolider avant nouveaux développements. | [Roadmap](roadmap.md) |
| Regrouper les retours, attendre le Go explicite de Manu avant programmation, autorisation distincte pour service et signature ; ne pas multiplier les builds intermédiaires. | [Livraison](livraison.md) |
| Mémoire projet et conversationnelle tenue à jour : consignes durables compactes, une source documentaire par domaine, état et historique séparés, contexte pertinent transmis aux agents. La maintenance documentaire fait partie de chaque lot. | [Index](../index.md), [Livraison](livraison.md#critères-avant-livraison) |

Une décision nouvelle remplace ou précise la ligne pertinente, avec lien vers la fiche métier. Préserver la version antérieure dans Git. Ne pas ajouter des faits temporaires qui ne servent qu'à une exécution.
