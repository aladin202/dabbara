const RecipeCatalog = (() => {
  const units = new Set(["g", "ml", "pièce", "gousse"]);
  const categories = {
    breakfast: ["فطور", "steam"],
    chicken: ["دجاج", "steam"],
    meat: ["لحم", "stock"],
    fish: ["سمك", "fish"],
    other: ["أخرى", "grid"],
  };
  const positive = (value) => Number.isFinite(value) && value > 0;
  const nonnegative = (value) => Number.isFinite(value) && value >= 0;
  const text = (value) => typeof value === "string" && value.trim().length > 0;

  function assert(condition, detail) {
    if (!condition) throw new Error("Référentiel de recettes invalide : " + detail);
  }

  function validateQuantities(entries, ingredients, detail) {
    assert(Array.isArray(entries) && entries.length > 0, detail);
    const seen = new Set();
    for (const entry of entries) {
      assert(Array.isArray(entry) && entry.length === 2, detail);
      const [id, quantity] = entry;
      assert(Object.hasOwn(ingredients, id) && positive(quantity) && !seen.has(id), detail);
      seen.add(id);
    }
  }

  function validateRange(range, detail) {
    assert(nonnegative(range.min) && nonnegative(range.max) &&
      range.min <= range.max && text(range.basis), detail);
  }

  function create(data) {
    assert(data?.schema === 1, "version");
    assert(data.ingredients && Array.isArray(data.recipes), "collections");
    for (const [id, item] of Object.entries(data.ingredients)) {
      assert(/^[a-z][a-zA-Z0-9]*$/.test(id) && text(item.name) && text(item.translation) &&
        units.has(item.unit) && text(item.group) &&
        (item.price === null || nonnegative(item.price)), "ingrédient " + id);
    }

    const indexed = new Map();
    for (const recipe of data.recipes) {
      const { id, name, body, category, photo, provenance, servings, duration,
        nutrition, cost, ingredients, ingredientRevision, previousIngredients, steps } = recipe;
      const detail = "recette " + id;
      assert(Number.isSafeInteger(id) && id > 0 && !indexed.has(id) && text(name) &&
        text(body) && Object.hasOwn(categories, category) && text(provenance?.text) &&
        text(provenance?.ingredients) && positive(servings?.quantity) &&
        text(servings?.unit) && ["partial", "historical", "complete"].includes(recipe.ingredientCoverage),
        detail);
      assert(photo === null || (typeof photo === "string" && /^[a-z0-9-]+$/.test(photo)), detail);
      assert(Number.isSafeInteger(ingredientRevision) && ingredientRevision > 0, detail);
      validateQuantities(ingredients, data.ingredients, detail);
      for (const [revision, previous] of Object.entries(previousIngredients ?? {})) {
        assert(/^[1-9]\d*$/.test(revision) && Number(revision) < ingredientRevision, detail);
        validateQuantities(previous, data.ingredients, detail + " ancienne révision");
      }
      if (duration !== null) validateRange(duration, detail + " durée");
      if (cost !== null) {
        validateRange(cost, detail + " coût");
        assert(cost.currency === "EUR" && ["portion", "recette"].includes(cost.basis) &&
          typeof cost.estimated === "boolean", detail + " coût");
      }
      if (nutrition !== null)
        assert(nonnegative(nutrition.kcal) && nonnegative(nutrition.proteinG) &&
          ["portion", "recette"].includes(nutrition.basis) &&
          typeof nutrition.estimated === "boolean", detail + " nutrition");
      assert(Array.isArray(steps) && steps.length > 0, detail + " étapes");
      for (const step of steps)
        assert(Array.isArray(step.actions) && step.actions.length > 0 &&
          step.actions.every(text) && Array.isArray(step.ingredients) &&
          step.ingredients.every(text), detail + " étapes");
      indexed.set(id, recipe);
    }

    for (const slot of ["breakfast", "dinner"]) {
      const ids = data.rotations?.[slot];
      assert(Array.isArray(ids) && ids.length && ids.every((id) => indexed.has(id)), "rotation " + slot);
    }
    assert(Array.isArray(data.featured) && data.featured.every((id) => indexed.has(id)), "sélection");
    return { data, categories, get: (id) => indexed.get(id) };
  }

  function sumIngredients(recipes) {
    const totals = {};
    for (const recipe of recipes)
      for (const [id, quantity] of recipe.ingredients)
        totals[id] = (totals[id] ?? 0) + quantity;
    return totals;
  }

  function estimate(totals, ingredients, available) {
    let amount = 0;
    let unpriced = 0;
    for (const [id, quantity] of Object.entries(totals)) {
      const { unit, price } = ingredients[id];
      const required = Math.max(0, quantity - (available[id] ?? 0));
      if (!required) continue;
      if (price === null) unpriced++;
      else amount += required * price / (unit === "g" || unit === "ml" ? 1000 : 1);
    }
    return { amount, unpriced };
  }

  function quantitiesForRevision(recipe, revision) {
    return revision === recipe?.ingredientRevision
      ? recipe.ingredients : recipe?.previousIngredients?.[revision];
  }

  return { create, sumIngredients, estimate, quantitiesForRevision };
})();

const catalog = RecipeCatalog.create(RECIPE_DATA);
const CATALOG = Object.fromEntries(Object.entries(catalog.data.ingredients)
  .map(([id, { name, unit, group, price }]) => [id, [name, unit, group, price]]));
const ingredientTranslations = Object.fromEntries(Object.entries(catalog.data.ingredients)
  .map(([id, { translation }]) => [id, translation]));
