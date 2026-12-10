const iconPaths = {
  home: "M3 10l9-7 9 7v11H3z M9 21v-7h6v7",
  calendar:
    "M3 5h18v16H3z M3 10h18 M8 3v5 M16 3v5 M8 14h1 M12 14h1 M16 14h1 M8 18h1 M12 18h1",
  steam:
    "M2 15h20c-1 4-4 6-10 6s-9-2-10-6z M7 12c-3-4 4-4 1-8 M12 12c-3-4 4-4 1-10 M17 12c-3-4 4-4 1-8",
  check: "M4 12l5 5L21 5",
  person: "M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  back: "M19 12H5m6-6-6 6 6 6",
  time: "M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  fish: "M2 12c5-7 10-7 15-1l5-4v10l-5-4C12 19 7 19 2 12z M7 11h1",
  stock: "M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10",
  budget:
    "M3 6a9 3 0 1 0 18 0A9 3 0 1 0 3 6 M3 6v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0",
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`;
}

const ingredientPhotos = {
  butter: "butter",
  freshCheese: "fresh-cheese",
  yogurt: "yogurt",
  cream: "cream",
  carrot: "carrot",
  lemon: "lemon",
  broccoli: "broccoli",
  pepper: "pepper",
  tuna: "tuna",
  corn: "corn",
  oil: "oil",
  mustard: "mustard",
  tomatoCan: "canned-tomato",
  paste: "tomato-paste",
  frozenVeg: "frozen-veg",

  bread: "bread",
  ham: "turkey",
  cheese: "cheese",
  egg: "eggs",
  chicken: "chicken",
  beef: "beef",
  steak: "steak",
  salmon: "raw-salmon",
  pasta: "pasta",
  rice: "rice",
  lentil: "lentils",
  mushroom: "mushroom",
  tomato: "tomato",
  potato: "potato",
  onion: "onion",
  garlic: "garlic",
  cucumber: "cucumber",
  avocado: "avocado",
  lettuce: "lettuce",
  tortilla: "tortilla",
};
function photo(name) {
  return `<span class="photo" aria-hidden="true">${icon("steam")}${name ? `<img src="assets/${name}.webp" alt="" decoding="async" onerror="this.remove()">` : ""}</span>`;
}
// Positions refer to the ingredient tiles in the approved source order.
// Unmapped tiles retain the neutral pictogram. Keep these IDs with the tiles
// when moving recipe content into the bilingual catalog.
const recipeIngredientIds = {
  1: { 1: "garlic", 12: "chicken", 14: "egg", 15: "lemon" },
  2: { 7: "mustard", 0: "bread", 1: "beef", 3: "onion", 4: "cheese", 12: "butter", 13: "garlic", 14: "cream", 19: "cheese", 22: "potato" },
  3: { 0: "chicken", 1: "potato", 3: "cream", 5: "butter", 6: "oil", 7: "garlic" },
  4: { 0: "pasta", 2: "cream", 3: "paste", 4: "garlic", 7: "oil", 8: "cheese", 9: "lemon" },
  5: { 16: "lemon", 30: "oil", 9: "butter", 10: "garlic", 11: "paste" },
  6: { 1: "yogurt", 21: "yogurt", 0: "chicken", 2: "oil", 3: "lemon", 4: "garlic", 12: "onion", 15: "onion", 16: "lemon", 17: "oil", 23: "garlic", 24: "lemon" },
  7: { 0: "chicken", 7: "oil", 8: "butter", 9: "garlic", 12: "pasta", 13: "garlic", 16: "cheese" },
  8: { 6: "egg" },
  9: { 0: "mushroom", 1: "lentil", 2: "carrot", 3: "potato", 5: "onion", 6: "garlic", 8: "cream", 9: "oil" },
  10: { 12: "yogurt", 0: "chicken", 9: "paste", 10: "oil", 11: "lemon", 15: "garlic", 17: "lemon" },
  11: { 0: "pasta", 1: "chicken", 2: "mushroom", 3: "cream", 4: "onion", 5: "garlic", 6: "oil", 7: "butter", 8: "cheese", 12: "garlic" },
  12: { 0: "pasta", 1: "beef", 2: "tomatoCan", 3: "paste", 4: "onion", 5: "garlic", 6: "carrot", 7: "oil", 8: "cheese" },
  13: { 0: "chicken", 1: "rice", 2: "cream", 3: "onion", 4: "garlic", 5: "oil", 6: "butter", 11: "garlic" },
  14: { 0: "chicken", 1: "potato", 2: "cream", 3: "cheese", 4: "oil" },
  15: { 0: "rice", 1: "chicken", 2: "frozenVeg", 3: "egg", 4: "garlic", 5: "oil" },
  16: { 0: "steak", 1: "potato", 2: "cream", 3: "butter", 4: "oil" },
  17: { 0: "beef", 1: "rice", 2: "tomatoCan", 3: "paste", 4: "onion", 5: "garlic", 6: "oil" },
  18: { 0: "potato", 1: "beef", 2: "cream", 3: "cheese", 4: "onion", 5: "garlic", 6: "oil" },
  19: { 0: "salmon", 1: "potato", 3: "oil", 4: "lemon", 5: "garlic" },
  20: { 0: "potato", 1: "tuna", 2: "cheese", 4: "oil" },
  21: { 0: "tortilla", 1: "chicken", 2: "cheese", 3: "lettuce", 4: "tomato", 5: "yogurt", 6: "lemon", 7: "oil" },
  22: { 0: "tortilla", 1: "beef", 2: "cheese", 3: "onion", 4: "pepper", 5: "oil" },
  23: { 0: "egg", 1: "mushroom", 2: "cheese", 3: "onion", 4: "oil", 5: "bread" },
  24: { 0: "chicken", 1: "lettuce", 2: "bread", 3: "cheese", 4: "yogurt", 6: "lemon", 7: "garlic", 8: "oil" },
  25: { 0: "rice", 1: "tuna", 2: "egg", 3: "corn", 4: "cucumber", 5: "tomato", 6: "oil", 7: "lemon" },
  26: { 0: "lentil", 1: "carrot", 2: "potato", 3: "onion", 4: "garlic", 5: "paste", 6: "oil", 11: "bread" },
  27: { 0: "egg", 1: "cheese", 2: "butter", 3: "bread" },
  28: { 0: "egg", 1: "tuna", 2: "oil", 3: "bread" },
  29: { 0: "bread", 1: "egg", 2: "cheese", 3: "oil" },
  30: { 0: "bread", 1: "tuna", 2: "freshCheese", 3: "cucumber", 4: "lemon" },
  31: { 0: "tortilla", 1: "egg", 2: "cheese", 3: "oil" },
  32: { 0: "bread", 1: "ham", 2: "cheese", 3: "freshCheese", 4: "butter" },
  33: { 0: "bread", 1: "avocado", 2: "egg", 3: "lemon" },
  34: { 0: "bread", 1: "cheese", 2: "oil" },
  35: { 0: "egg", 1: "tuna", 2: "bread", 3: "oil" },
  36: { 0: "egg", 1: "tomato", 2: "onion", 3: "oil", 4: "bread" },
  37: { 0: "bread", 1: "freshCheese", 2: "cucumber", 3: "oil" },
};

function ingredientPhoto(recipeId, position) {
  return ingredientPhotos[recipeIngredientIds[recipeId]?.[position]];
}
