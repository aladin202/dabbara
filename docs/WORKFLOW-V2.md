# Dabbara — Coordination V2
Deadline cible : 23/12/2026. Priorité : V2 fiable, pas V2.1.
## Rôles et passage de relais
GitHub est la source de vérité. ChatGPT prépare les règles et revues; Codex implémente et teste; Nimo audite indépendamment. Aucun agent ne présume qu'un autre est déclenché automatiquement. Chaque relais est écrit dans le ticket ou la PR avec SHA, preuves, blocages et prochaine action.
## Git
main = production, release/v2 = staging, develop = intégration. Une branche feature/<issue>-<slug> depuis develop à jour, PR vers develop. Un seul auteur actif par ticket; annoncer la prise en charge en commentaire. Ne pas modifier une branche d'un autre agent. Pas de merge main ni de promotion release/v2 sans accord Aladin. Intégration develop permise après tests verts et revue indépendante sans blocage, sans contourner les protections.
## Autonomie
Corrections conformes aux critères, tests, branches et PR autorisés. Demander arbitrage seulement pour règle métier ambiguë, perte de données, coût, sécurité, changement de périmètre ou production. Si bloqué, documenter et passer à une tâche indépendante. Aucun appel fournisseur réel, secret, migration distante ou déploiement production.
## Séquence
7–8/12 : #3 navigation, #4 sauvegarde/isolation; contrôle initial #15 sur Poco dès disponibilité.
9–12/12 : #5 référentiel; spécifier #6–9 ensemble avant écriture, puis #6 journal.
13–16/12 : #7–9 parcours métier.
17–19/12 : #10–13 UX, #14 seulement si temps et sans appel réel.
20–22/12 : #15 recette, corrections et gel. 23/12 : décision de livraison par Aladin. Si retard, reporter P2 non essentiels et comparateur; ne jamais sacrifier intégrité, migrations, hors ligne. #16–20 hors V2.
## Premier ticket prêt à démarrer : #3
Reproduire navigation et date partagée, définir état distinct date réelle/menu/semaine, historique SPA et retour contextuel, format fr-FR sans changer clés ISO ni samedi–vendredi. Tests arrière/avant, accès direct, racine, scroll/focus, dates ambiguës, frontière année, offline. Préserver minuteur et données. PR avec résultats et limites Android. Ne pas toucher #4 simultanément si fichiers en conflit.
## Définition de terminé
Tests ciblés et régression, aucune requête payante, migration testée si concernée, manifeste PWA cohérent, captures mobile si UI, revue indépendante, aucun P1 ouvert sur le périmètre. Commentaire quotidien bref : terminé / en cours / blocages / prochaine action. Ne pas prétendre à une validation matérielle non réalisée.
