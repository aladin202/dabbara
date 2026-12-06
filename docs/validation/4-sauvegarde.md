# Vérification du ticket #4

## Sauvegarde

Dans Profil, exporter le fichier JSON puis le sélectionner dans le navigateur de destination. La prévisualisation indique le nombre d’ajouts, de valeurs identiques et de conflits. L’import ne modifie que les clés Dabbara absentes, après confirmation. Si une valeur diffère, le lot est refusé et les clés en conflit sont affichées. Un profil vide permet d’ouvrir ce fichier sans remplacer les données du profil courant. Un second import du même fichier ne crée aucun ajout.

Le format 1 reprend les clés métier historiques du stockage local. À l’import, les semaines de budget et de courses doivent commencer un samedi. Pour un repas cuisiné, chaque ingrédient consommé doit apparaître une seule fois, appartenir à la recette et respecter sa quantité maximale historique. Le format 1 utilise les quantités communes à V4–V7. Avant de modifier ces quantités, conserver le référentiel de validation du format 1 et versionner le nouveau schéma. La mise à jour de l’application conserve ces clés et ne déclenche aucune réécriture. Les fichiers de sauvegarde contiennent les données locales du foyer. L’application les lit dans le navigateur.

## Prix et version

L’accès au fournisseur est réservé à `https://aladin202.github.io/dabbara/`, l’origine de production attestée par GitHub Pages. Toutes les autres origines utilisent les exemples fictifs intégrés, sans authentification ni requête fournisseur. Le diagnostic historique Open Prices n’interroge aucun service en préproduction.

Profil affiche l’empreinte courte de l’instantané, l’état réseau détecté par le navigateur et la présence d’un contrôleur PWA. « Réseau disponible » correspond au signal du navigateur et ne garantit pas l’accès au serveur.

## Commandes

```sh
node update-pwa-integrity.cjs --check
CHROMIUM_PATH=/usr/bin/chromium node gourmet-test.cjs
```

La suite Chromium peut recevoir `PWA_V4`, `PWA_V5`, `PWA_V6` et `PWA_V7` pointant vers les révisions historiques décrites dans le [dossier de validation](../design/VALIDATION.md). Pour V7, utiliser une copie du commit `9766d25`. Aucun appel à un fournisseur réel n’est nécessaire.

La recette d’installation, de réouverture hors ligne et de transfert d’une sauvegarde sur Poco reste suivie dans [#15](https://github.com/aladin202/dabbara/issues/15). Conserver l’installation de production et utiliser un profil de destination distinct en cas de conflit.
