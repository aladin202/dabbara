# Courses et panier V2

Courses affiche le besoin brut, le stock actuel et le manque net. Les produits couverts sont regroupés à part. Le montant « manque estimé hors conditionnements » reste indicatif. Une coche de liste sert au suivi et n’écrit aucun achat dans le journal.

Le panier est enregistré pour la semaine de courses consultée. La date d’achat est modifiable et détermine la semaine du reçu, même si elle diffère de la semaine de la liste. Un article peut venir de la liste ou être choisi dans le catalogue. En l’absence de manque calculé, aucune quantité n’est proposée. Saisir la quantité effectivement achetée dans l’unité de l’ingrédient et le prix total de la ligne si connu. Une case prix vide est enregistrée comme inconnue ; un zéro explicite est un prix réel nul.

Pour un format choisi, saisir la quantité du paquet et, si connu, son prix estimé. Le panier affiche le nombre de paquets, le surplus sur la quantité saisie et l’estimation de caisse. Le vrac et les formats inconnus restent saisissables avec la quantité réelle, sans arrondi de conditionnement. Les tarifs indicatifs du catalogue ne servent pas de prix réels.

La validation utilise l’identifiant durable du brouillon et sa révision. Le journal écrit le reçu et le stock dans la même transaction et retire le brouillon. Une reprise identique ne recrée aucun achat. Si un autre onglet a changé le brouillon, le journal refuse la révision périmée ; la saisie en cours reste affichée pour vérification. L’historique détaillé et son rapprochement sont suivis dans #8.

## Vérifications

```sh
node update-pwa-integrity.cjs --check
CHROMIUM_PATH=/usr/bin/chromium node gourmet-test.cjs
```

Le scénario Chromium part de huit œufs nécessaires, saisit un paquet de douze et vérifie l’estimation, un produit hors liste, le prix inconnu, le prix zéro, la date d’achat et l’achat partiel. Il valide le même brouillon dans deux onglets et vérifie un seul reçu et une seule augmentation du stock. La suite couvre également les baselines V4–V7 et la réouverture hors ligne. Utiliser `e1ed3a4` pour `PWA_V7` (stock historique local) et `8db1804` pour `JOURNAL_BASELINE` (journal déjà initialisé). Le second scénario vérifie la conservation d’un reçu et du stock IndexedDB après mise à jour. Aucun fournisseur réel n’est utilisé. La recette Poco reste suivie dans #15.
