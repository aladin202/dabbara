# Référentiel V2

Le fichier `recipe-data.js` contient les 37 recettes validées. C’est un fichier de données chargé au démarrage, mis en cache avec la version PWA. Le moteur construit l’index par identifiant, les filtres et les calculs à partir de ces données. Un futur ajout validé consiste à ajouter une entrée dans ce fichier et, si nécessaire, des ingrédients et un visuel dans les données. Ajouter les nouveaux fichiers image à `assets/precache.json` et régénérer les empreintes avant publication. Aucun changement du moteur n’est nécessaire. Les rotations sont des listes d’identifiants séparées dans le catalogue. Ajouter une fiche n’altère donc pas le menu existant sans décision éditoriale. La V2 ne comprend ni éditeur de recettes, ni ajout non validé, ni Mode Ramadan.

## Structure et provenance

Chaque fiche conserve son identifiant, son titre et son texte validés. Elle contient catégorie, photo, provenance, portions, durée et base de mesure, nutrition et coût avec leurs bases quand documentés, quantités par identifiant d’ingrédient, et phases guidées avec les indications propres à chaque étape. Le dossier de validation Dark Gourmet documente la provenance des images existantes. Les durées affichées historiquement pour les IDs 11–37 demeurent des estimations. Les variantes de préparation et formulations halal restent dans les textes et étapes d’origine.

Les 27 recettes déjà planifiables conservent exactement leurs quantités historiques et le menu garde ses rotations. Les 10 fiches complétées transcrivent les quantités déterminées de la source. Une fourchette, un ingrédient facultatif, une quantité « selon goût » ou une conversion sans équivalence démontrée reste dans la fiche. Les ingrédients distincts par unité ou spécification, par exemple huile d’olive pesée et mesurée, gardent des identifiants distincts. Les recettes 1–10 signalent une couverture partielle. Les nouveaux ingrédients n’ont pas de tarif fournisseur inventé. Le total reste partiel si le menu contient une recette à couverture partielle ou si un ingrédient à acheter n’a pas de tarif.

## Sauvegardes

`backup-v1-limits.js` fige les quantités effectivement utilisées par les versions V4–V7. L’import d’un fichier format 1 consulte ce fichier, y compris lorsque le catalogue courant évolue. Les nouvelles sauvegardes utilisent le format 2. Un repas déjà cuisiné sans révision continue de suivre les limites historiques. Les nouveaux repas enregistrent la révision de leurs ingrédients. Si une fiche est corrigée, archiver ses quantités précédentes dans `previousIngredients` et augmenter `ingredientRevision` avant de changer ses quantités actives. Les anciens identifiants d’ingrédients doivent rester résolubles pour les sauvegardes et le stock.

## Vérifications

```sh
node update-pwa-integrity.cjs --check
CHROMIUM_PATH=/usr/bin/chromium node gourmet-test.cjs
```

Configurer `PWA_V4` à `PWA_V7` comme pour la sauvegarde, avec `761cd15` comme référence V7 de cette PR. La suite couvre validation des données, ajout d’une recette synthétique limitée au test, calculs, insertion d’une des 10 fiches dans un planning de test, déduction et restitution du stock, et restauration des anciennes données. Le parcours prix utilise uniquement des simulations. La validation sur Poco reste suivie dans #15.
