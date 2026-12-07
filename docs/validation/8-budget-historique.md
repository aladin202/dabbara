# Budget et historique V2

## Semaine, cible et prévision

Le budget suit la semaine locale samedi–vendredi. Confirmer la cible l’enregistre pour la semaine affichée. Modifier le défaut change uniquement la suggestion des semaines actuelles ou futures sans cible. Une semaine passée sans cible affiche « Inconnue ». Une prévision historique recalculée porte la mention « Simulation au stock actuel ». Si un prix ou une donnée de prévision manque, le reste après prévision est indéterminé.

## Réel et rapprochement

Les reçus sont rangés selon leur date d’achat. Une ligne sans prix rend le total partiel. Une saisie manuelle et des reçus coexistent comme deux sources distinctes jusqu’au rapprochement. Pour chaque reçu, indiquer la part incluse dans la saisie et le motif. Exemple : 100 € saisis, 30 € de reçus déjà inclus, résiduel 70 € et réel consolidé 100 €. Un reçu ajouté, corrigé ou annulé invalide le rapprochement courant. Après l’annulation du dernier reçu, le réel reste indéterminé jusqu’à confirmation motivée de la saisie seule. À la confirmation, la transaction compare aussi le montant manuel affiché au montant enregistré. Si ce dernier a changé, le rapprochement est refusé et l’écran charge les données courantes. Les décisions précédentes restent dans le journal.

Pour corriger un reçu, ouvrir son détail, modifier quantité ou prix, ou retirer une ligne. Le motif est requis. Retirer toutes les lignes annule le reçu. La transaction conserve le reçu original et la révision, applique la correction de stock selon les règles de recomptage et garde la date métier. Une concurrence avec une autre correction provoque un refus explicite.

## Vérification

```sh
node update-pwa-integrity.cjs --check
CHROMIUM_PATH=/usr/bin/chromium node gourmet-test.cjs
```

La suite vérifie la cible hebdomadaire, le changement de défaut, une semaine passée, la date des reçus, la séparation des sources, le rapprochement, l’historique de correction et la réouverture hors ligne. Pour les mises à jour, utiliser `e1ed3a4` pour `PWA_V7` et `9183c79` pour `JOURNAL_BASELINE`. Les prix sont simulés. La recette matérielle Poco reste suivie dans #15.
