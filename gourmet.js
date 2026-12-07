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
// Source tile positions use the approved recipe order. Carry these associations with
// the tiles when editing their order or moving them into the bilingual catalog.
const recipeIngredientIds = {
  4: { 3: "paste" },
  5: { 7: null, 11: "paste", 29: null },
  7: { 17: null },
  10: { 0: "chicken", 9: "paste" },
  12: { 2: "tomatoCan", 3: "paste" },
  17: { 2: "tomatoCan", 3: "paste" },
  19: { 2: null },
  26: { 5: "paste" },
};

function ingredientPhoto(recipeId, position, text) {
  const associations = recipeIngredientIds[recipeId];
  if (associations && Object.hasOwn(associations, position))
    return ingredientPhotos[associations[position]];
  const entry = [
    [/خبز|pain/i, "bread"],
    [/جامبون|jambon/i, "ham"],
    [/جبن طري|fromage frais/i, "freshCheese"],
    [/جبن|شيدار|gruyère|emmental/i, "cheese"],
    [/زبدة|beurre/i, "butter"],
    [/عظم|œuf/i, "egg"],
    [/بطاطا/, "potato"],
    [/بصل/, "onion"],
    [/ثوم/, "garlic"],
    [/طماطم/, "tomato"],
    [/روز/, "rice"],
    [/مقرونة|سباغيتي/, "pasta"],
    [/أفوكادو/, "avocado"],
    [/كروفات|كروفيت/, null],
    [/دجاج/, "chicken"],
    [/لحم مفروم/, "beef"],
    [/خيار.*مخل/, null],
    [/خيار/, "cucumber"],
    [/تن(?:\s|$)|thon/i, "tuna"],
    [/بروكولي|brocoli/i, "broccoli"],
    [/قارص|citron/i, "lemon"],
    [/جزر|carotte/i, "carrot"],
    [/كريمة|crème/i, "cream"],
    [/عدس|lentille/i, "lentil"],
  ].find(([pattern]) => pattern.test(text));
  return ingredientPhotos[entry?.[1]];
}
