# Validation Dark Gourmet

La deuxième planche à six écrans a servi de référence visuelle pour la barre de marque, les cartes repas, la grille à deux colonnes, le détail et la navigation dorée. Les captures utilisent les données du dimanche 6 décembre 2026. Les titres, portions, quantités, instructions, critères halal et estimations nutritionnelles proviennent de l’application. Les fichiers `recipes.js` et `ingredients.js` sont identiques à ceux de la révision de départ `7d7831d`.

## Captures avant et après

Les planches regroupent les dix écrans à 390 px. Les captures individuelles à 360, 390 et 430 px sont reproductibles avec la commande ci-dessous.

- [Avant, révision 7d7831d](screenshots/before-390.webp)
- [Après, Dark Gourmet](screenshots/after-390.webp)

Les captures couvrent Aujourd’hui, Planning, Recettes, Détail, Mode Cuisine, Courses, Profil, Budget, Stock et Prix.

## Exécuter les vérifications

Installer Playwright depuis la racine du dépôt avec `npm install --prefix /tmp/dabbara-tools playwright@1.65.2`. La commande actuelle se trouve dans la section Itération 2. Le scénario de validation utilise Chromium 156 et Playwright 1.65.2.

Résultats de la première itération.

- Affichage mobile sans débordement horizontal aux trois largeurs et parcours des dix écrans.
- Ouverture des 37 recettes, ingrédients cochables, navigation du Mode Cuisine, conservation des coches au retour et minuteur manuel avec arrêt, expiration et réinitialisation.
- Recherche, filtres, restitution du contexte, focus clavier et directions RTL/LTR.
- Restes du déjeuner, remplacement du dîner, déduction unique et restitution du stock pour les repas cuisinés, navigation hebdomadaire, courses, stock et budget persistants.
- Authentification et recherche de prix simulées. La recherche part uniquement après activation du bouton d’actualisation.
- Manifeste `standalone`, icônes PNG, critères d’installabilité de Chromium, passage du cache v4 au v5 avec conservation de `localStorage`, rechargement hors ligne avec images locales et affichage de secours pour une image indisponible.

## Images et limites

Les images WebP ont été créées pour Dabbara avec ImageGen, puis recadrées depuis quatre planches originales. Les noms dans `gourmet.js` associent les images aux plats et aux ingrédients. Les planches générées couvrent les plats, les ingrédients principaux du stock, puis les produits frais, sauces et légumes. Le fichier `assets/precache.json` liste les WebP livrés. Les illustrations d’ingrédients utilisent un pictogramme lorsqu’un visuel correspondant est indisponible.

Les portions, la nutrition et les durées suivent les informations disponibles dans le code. Les évaluations et le favori de la maquette ne font pas partie des fonctionnalités de la base. Le contrôle PWA a été réalisé dans Chromium, sans installation manuelle sur un téléphone Android ou iOS. Les retours du fournisseur de prix restent simulés pendant les tests.

## Itération 2 de la PR #1

- **Mode Cuisine** — 148 étapes pour 37 recettes. Les phases longues suivent la préparation d’origine. Les préparations courtes sont découpées en gestes distincts. Chaque étape affiche ses actions et les ingrédients qu’elle utilise. Les fractions, pincées et indications « si besoin » suivent la source. Les conseils généraux et les accompagnements alternatifs restent dans la fiche.
- **Courses, Stock et Prix** — 38 identifiants sur 38 couverts par le dictionnaire français–arabe tunisien. L’arabe est isolé en écriture RTL pour stabiliser la ponctuation et les unités. Le comparateur transmet toujours le libellé français d’origine.
- **Détail** — les badges répétés sont retirés lorsque l’information figure déjà dans la fiche. Le texte source et les données des recettes restent identiques.
- **Profil, Budget et navigation** — le reste de la semaine devient le premier indicateur, avec le budget cible et les dépenses réelles côte à côte. L’onglet courant est signalé par un trait doré et un fond discret.

[Captures comparatives à 390 px de l’itération 2](screenshots/iteration2-390.webp). Les captures individuelles aux trois largeurs et le résultat de la suite sont réunis dans l’archive de livraison.

Pour reproduire les captures avant/après et simuler la migration du cache v5 vers v6, utiliser le commit `db191d9` de l’itération 1 comme référence.

```sh
mkdir -p /tmp/dabbara-iteration1
git archive db191d9 | tar -x -C /tmp/dabbara-iteration1
NODE_PATH=/tmp/dabbara-tools/node_modules CHROMIUM_PATH=/usr/bin/chromium \
  SCREENSHOTS=/tmp/dabbara-captures-v2 BASELINE=/tmp/dabbara-iteration1 node gourmet-test.cjs
```

La suite vérifie chaque phase du Mode Cuisine, la conservation des coches au retour, la fin de recette, les libellés bilingues et le libellé envoyé au comparateur simulé. L’installation sur téléphone physique reste à vérifier.
