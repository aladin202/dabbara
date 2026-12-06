# Validation Dark Gourmet

La deuxième planche à six écrans a servi de référence visuelle pour la barre de marque, les cartes repas, la grille à deux colonnes, le détail et la navigation dorée. Les captures utilisent les données du dimanche 6 décembre 2026. Les titres, portions, quantités, instructions, critères halal et estimations nutritionnelles proviennent de l’application. Les fichiers `recipes.js` et `ingredients.js` sont identiques à ceux de la révision de départ `7d7831d`.

## Captures avant et après

Les planches regroupent les dix écrans à 390 px. Les captures individuelles à 360, 390 et 430 px sont reproductibles avec la commande ci-dessous.

- [Avant, révision 7d7831d](screenshots/before-390.webp)
- [Après, Dark Gourmet](screenshots/after-390.webp)

Les captures couvrent Aujourd’hui, Planning, Recettes, Détail, Mode Cuisine, Courses, Profil, Budget, Stock et Prix.

## Exécuter les vérifications

Depuis la racine du dépôt, avec Node.js et Chromium disponibles.

```sh
npm install --prefix /tmp/dabbara-tools playwright@1.65.2
mkdir -p /tmp/dabbara-before
git archive 7d7831d | tar -x -C /tmp/dabbara-before
NODE_PATH=/tmp/dabbara-tools/node_modules CHROMIUM_PATH=/usr/bin/chromium \
  SCREENSHOTS=/tmp/dabbara-captures BASELINE=/tmp/dabbara-before node gourmet-test.cjs
```

`BASELINE` active les captures avant et le contrôle de migration du service worker. `SCREENSHOTS` choisit le répertoire des captures. Le scénario de validation utilise Chromium 156 et Playwright 1.65.2.

- Affichage mobile sans débordement horizontal aux trois largeurs et parcours des dix écrans.
- Ouverture des 37 recettes, ingrédients cochables, navigation du Mode Cuisine, conservation des coches au retour et minuteur manuel avec arrêt, expiration et réinitialisation.
- Recherche, filtres, restitution du contexte, focus clavier et directions RTL/LTR.
- Restes du déjeuner, remplacement du dîner, déduction unique et restitution du stock pour les repas cuisinés, navigation hebdomadaire, courses, stock et budget persistants.
- Authentification et recherche de prix simulées. La recherche part uniquement après activation du bouton d’actualisation.
- Manifeste `standalone`, icônes PNG, critères d’installabilité de Chromium, passage du cache v4 au v5 avec conservation de `localStorage`, rechargement hors ligne avec images locales et affichage de secours pour une image indisponible.

## Images et limites

Les images WebP ont été créées pour Dabbara avec ImageGen, puis recadrées depuis quatre planches originales. Les noms dans `gourmet.js` associent les images aux plats et aux ingrédients. Les planches générées couvrent les plats, les ingrédients principaux du stock, puis les produits frais, sauces et légumes. Le fichier `assets/precache.json` liste les WebP livrés. Les illustrations d’ingrédients utilisent un pictogramme lorsqu’un visuel correspondant est indisponible.

Les portions, la nutrition et les durées suivent les informations disponibles dans le code. Les évaluations et le favori de la maquette ne font pas partie des fonctionnalités de la base. Le contrôle PWA a été réalisé dans Chromium, sans installation manuelle sur un téléphone Android ou iOS. Les retours du fournisseur de prix restent simulés pendant les tests.
