# Journal transactionnel V2

## Contrat

Le journal local utilise une transaction IndexedDB pour chaque écriture. L’événement, ses mouvements et les projections sont publiés ensemble. Une opération identique avec le même identifiant est idempotente. Un créneau date/repas déjà confirmé, une révision périmée et une correction qui rendrait le stock négatif sont rejetés.

- `purchase` enregistre le reçu et les quantités réellement achetées. `totalCents: null` signifie prix inconnu ; zéro est accepté comme prix connu.
- `prepare` compare le manque confirmé au manque recalculé dans la transaction. Si la comparaison échoue, le résultat contient le nouveau manque et aucune écriture n’est effectuée. La coche existante demande une nouvelle confirmation. Aucun achat ni dépense n’est créé. Les jours préparés sortent du calcul des besoins.
- `recount` remplace le solde de l’ingrédient à cet instant. L’écran Stock vérifie aussi que la valeur affichée n’a pas changé avant d’enregistrer le recomptage.
- `cancelPreparation` et `purchaseCorrection` utilisent les quantités enregistrées et une révision attendue. Un mouvement antérieur au dernier recomptage de l’ingrédient n’affecte plus son solde. Un repas historique importé est compris dans l’ouverture de stock et son annulation n’injecte rien. La date métier des reçus sert au budget ; l’ordre d’enregistrement des mouvements situe les observations physiques.
- `reconcile` conserve le montant d’origine et les identifiants, révisions et montants inclus des reçus. Une inclusion explicite de zéro signale un reçu hors agrégat. Une nouvelle révision de reçu ou un nouveau reçu invalide le rapprochement courant jusqu’à confirmation. Avant rapprochement, le reste consolidé est indéterminé. L’événement ne modifie aucun stock.

Les écrans dédiés au panier, à la saisie des reçus et de leurs corrections, au rapprochement et aux restes restent suivis dans #7–#9. Le #6 raccorde les écrans existants à la source transactionnelle et fournit les opérations métier à ces tickets.

## Bascule et récupération

La première ouverture du journal demande au worker actif de vérifier les fenêtres du périmètre, y compris les fenêtres non contrôlées. Tant qu’une autre fenêtre est ouverte, fermer l’ancienne PWA et recharger. Le worker précédent continue à contrôler ses fenêtres jusqu’à leur fermeture. Une dernière saisie avant leur fermeture fait partie de l’ouverture de stock. Une fois la migration enregistrée, elle ne se répète pas.

Le stockage historique est conservé. Une écriture tardive, par exemple depuis une page non contrôlée, déclenche une alerte persistante et bloque les mutations. Les deux exports restent disponibles dans Profil pour résoudre le conflit sans écraser une source. Le journal version 3 restaure intégralement une sauvegarde dans un profil vide en validant et rejouant ses événements dans l’ordre. Un second import identique est sans effet. Les sauvegardes V1/V2 sont toujours lisibles et peuvent ajouter des clés sans conflit. La recette physique Poco reste suivie dans #15.

## Vérification

```sh
node update-pwa-integrity.cjs --check
CHROMIUM_PATH=/usr/bin/chromium node gourmet-test.cjs
```

Pour les scénarios de mise à jour, utiliser les baselines V4–V6 du dossier de validation et `e1ed3a4` pour V7. Les tests couvrent notamment une fenêtre ancienne ouverte, une saisie avant bascule, une écriture ancienne tardive, deux onglets, l’abandon d’une transaction, le stock insuffisant, le recomptage, le rapprochement et la sauvegarde V3. Les prix sont simulés.
