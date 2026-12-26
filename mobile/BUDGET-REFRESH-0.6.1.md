# Alfred 0.6.1 · donut, actualisation, météo courante

Source de départ : APK signée 0.6.0, aae5b7a125a83bf0d3e7f0295dfdcb94f0e6940f. Entrée réelle `jalon2.js → JalonDeux.tsx`. Aucun changement de schéma, aucun service bancaire modifié.

## Répartition du budget

GAS `getBudgetRules`, `renderDonut`, `RULE_COLORS` : Besoins turquoise #00d4ff, Envies jaune #ffff78, Épargne vert #00ff88, Dette couleur neutre par défaut, Reste en piste. Centre = Reste par défaut ; toucher la légende sélectionne le montant et sa part. Dans Android chaque pochette possède une règle budgétaire locale (ouvrir la pochette → règle).

Le graphique dorénavant répartit **les réserves restantes réelles** en quatre catégories et le disponible hors pochettes dans Reste ; semaines futures et mensualités annuelles protégées incluses exactement une fois. Le budget dépensé n'est pas ajouté une deuxième fois au solde. Une réserve non catégorisée apparaît en « À classer », jamais attribuée silencieusement. Somme signée des secteurs et du reste = solde actuel global. En déficit, Reste reste signé, l'excédent de réserves est signalé, pas de secteur négatif. Le dénominateur est la somme des réserves et du reste positif. Zéro : cinq entrées à zéro et pas d'anneau fictif. Le graphique est masqué si les montants sont masqués.

Test : comptes A=1 000 €, B=400 €, Courses 200 €, Loisirs 100 €, Épargne 100 €, Dette 50 €. Après Courses 80 € : Besoins 120, Envies 100, Épargne 100, Dette 50, Reste 950, total 1 320 €. Les montants sont des réserves actuelles, non une reconstitution du graphique des charges initiales GAS ; les flux sont dans Synthèse.

## Actualisation

GAS `initPullToRefresh` (Script.html), `logoSpinner` (Helpers/Constantes), `alfredGrad` (App.html) : descendre depuis le haut, tracés A/bouclier se dessinent puis boucle 2 s, voile de détachement, réinitialisation en succès/erreur. Repris dans le composant natif RefreshControl sur le ScrollView principal pour toutes sections ; symbole stock transparent, SVG original avec gradient et animation des deux chemins, volet transitoire au-dessus du contenu dans la zone sûre ; progression du tracé pendant les événements de tirage reçus d'Android. Le seuil de déclenchement reste natif (pas de promesse des 150px Web sur chaque appareil). Action non visible supplémentaire pour lecteur d’écran.

Actualisation locale seulement : échéances déjà prévues idempotentes, données SQLite, préférences et copies de test. L'original disposait d'un auto-import optionnel ; cet automode n'existe pas dans l'APK, donc **pas de requête bancaire implicite**, ni confirmation de paie ni provision nouvelle arbitraire. Les boutons explicites « Actualiser les comptes » / « Lire et importer » côté banque restent en place. Erreurs libèrent le loader, aucune navigation forcée. Tester chaque section, défilement/annulation, clavier, succès et retour d'erreur sur téléphone.

## Météo du cycle

Bug identifié : 0.6.0 comparait la marge à l'objectif quotidien et affichait aucun statut positif si objectif=0. GAS `renderMeteo`, `getDayMetrics` utilisent **budget initial / jours de période** comme rythme de référence, et `renderGoal` calcule l'autonomie séparément.

Le nouveau calcul compare la marge réelle (solde disponible hors pochettes / jours restants) au rythme initial estimé du cycle : paie réellement liée si présente dans le cycle, sinon salaire moyen renseigné ; on déduit les budgets du cycle (hebdo comprenant les semaines actives, annuel 1/12, objectifs alimentés, mensuels, ponctuels financés) et ajoute les prévisions signées hors pochettes du cycle. Confirmation locale existante utilise ses montants enregistrés lorsqu'ils existent. Pas de crédit fictif et aucune provision; les autres crédits non qualifiés ne sont pas assimilés silencieusement à une paie. Objectif journalier est uniquement l'autonomie du budget. Les six seuils GAS sont inchangés. Estimation de dépense reprend ce repère et la météo d'aujourd'hui/demain.

Cycle : horizon de paie explicitement confirmé prioritaire, sinon jour habituel et, si indice fort, crédit salaire récent (suggestion ≠ association). Si crédit reçu anticipé près du jour habituel, décale la fin du cycle au mois suivant, sans nouvelle rentrée d'argent. Si aucune date exploitable, mois civil GAS clairement indiqué ; paramétrage du jour en lien. Si revenu initial absent, nul ou déjà dépassé par les budgets, pas de ratio inventé : statut qualitatif sur le signe de la marge, repère non défini. Seule donnée de départ réelle de la marge = disponible actuel, pas salaire prévu.

Tests : crédit synthétique importé le 24, salaire moyen 1 000 €, Courses 200 €, prochaine paie 24 janvier, aucune confirmation de pochettes ; météo visible avec objectif=0. Jour 31 + paie reçue le 24 décembre donne 31 janvier dans cette estimation. Un virement générique n'est pas une suggestion de paie. Modifier l'objectif journalier modifie seulement autonomie, pas statut. Mois court/bissextile, budget négatif, réserves hebdo/annuelles, conservation SQLite et historique/signature testés synthétiquement. Contrôle réel visuel (après installation sur téléphone) encore requis.
