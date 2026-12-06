const Backup = (() => {
  const format = "dabbara-backup";
  const version = 1;
  const invalid = () => new Error("Sauvegarde invalide ou version non prise en charge.");
  const catalogItem = (item) => typeof item === "string" && Object.hasOwn(CATALOG, item);
  const recipeId = (id) => window.RECIPES.some((recipe) => recipe.id === id);
  const quantity = (value) => Number.isFinite(value) && value >= 0;

  function supportedKey(name) {
    const [kind, date, item, excess] = name.split(":");
    if (name === "budget") return true;
    if (kind === "stock") return !item && name === "stock:" + date && catalogItem(date);
    if (!parseDate(date)) return false;
    if (kind === "meal" || kind === "spent") return name === kind + ":" + date;
    if (excess !== undefined) return false;
    return (kind === "buy" && catalogItem(item)) ||
      (kind === "cooked" && ["breakfast", "dinner"].includes(item));
  }

  function validValue(name, value) {
    if (typeof value !== "string") return false;
    if (name.startsWith("meal:")) return recipeId(Number(value)) && Object.hasOwn(ING, value);
    if (!name.startsWith("cooked:")) return quantity(Number(value));
    try {
      const meal = JSON.parse(value);
      return recipeId(meal?.id) && Array.isArray(meal.used) &&
        meal.used.every((entry) => Array.isArray(entry) && entry.length === 2 &&
          catalogItem(entry[0]) && quantity(entry[1]));
    } catch {
      return false;
    }
  }

  function exportData(storage) {
    const entries = Object.fromEntries(Object.keys(storage).filter(supportedKey).sort()
      .map((name) => [name, storage.getItem(name)]));
    return JSON.stringify({ format, version, entries }, null, 2);
  }

  function read(text) {
    const file = JSON.parse(text);
    if (file?.format !== format || file.version !== version ||
        !file.entries || Object.getPrototypeOf(file.entries) !== Object.prototype)
      throw invalid();
    const entries = Object.entries(file.entries);
    if (entries.some(([name, value]) => !supportedKey(name) || !validValue(name, value)))
      throw invalid();
    return entries;
  }

  function preview(storage, entries) {
    const additions = [];
    const conflicts = [];
    let identical = 0;
    for (const [name, value] of entries) {
      const current = storage.getItem(name);
      if (current === null) additions.push([name, value]);
      else if (current === value) identical++;
      else conflicts.push(name);
    }
    return { additions, conflicts, identical };
  }

  function restore(storage, entries, expectedAdditions) {
    const plan = preview(storage, entries);
    if (plan.conflicts.length ||
        JSON.stringify(plan.additions) !== JSON.stringify(expectedAdditions))
      throw new Error("Les données ont changé. Vérifiez à nouveau la prévisualisation.");
    const written = [];
    try {
      for (const [name, value] of plan.additions) {
        storage.setItem(name, value);
        written.push(name);
      }
    } catch {
      for (const name of written) storage.removeItem(name);
      throw new Error("La restauration a échoué. Les données locales existantes ont été conservées.");
    }
    return written.length;
  }

  return { exportData, read, preview, restore };
})();
