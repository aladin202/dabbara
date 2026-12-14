const R = catalog.data.recipes,
  app = document.querySelector("#app"),
  nav = document.querySelector("#nav");
let date = new Date(),
  planningDate = new Date(date),
  period = new Date(date),
  tab = 0;
const key = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const add = (d, n) => {
  let x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const get = catalog.get;
const { breakfast: breakfasts, dinner: dinners } = catalog.data.rotations;
const index = (d) =>
  Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(2026, 11, 23)) /
      86400000,
  );
const mod = (n, m) => ((n % m) + m) % m;
function plannedRecipe(d, slot, read) {
  if (slot === "lunch") return get(Number(read("lunch:" + key(d))))?.id ?? null;
  const rotation = slot === "breakfast" ? breakfasts : dinners;
  if (slot === "dinner") {
    const selected = get(Number(read("meal:" + key(d))));
    if (selected) return selected.id;
  }
  return rotation[mod(index(d), rotation.length)];
}
const dinner = (d) => plannedRecipe(d, "dinner", Journal.value);
const meals = (d) => [
  plannedRecipe(d, "breakfast", Journal.value),
  plannedRecipe(d, "lunch", Journal.value) ?? Journal.leftover(key(d))?.recipeId ?? dinner(add(d, -1)),
  dinner(d),
];
const week = (d) => add(d, -mod(d.getDay() + 1, 7));
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
function metrics(id, metadata = "") {
  const { duration, nutrition } = get(id);
  const minutes = duration?.max;
  const calories = nutrition?.kcal;
  const protein = nutrition?.proteinG;
  const basis = nutrition?.basis === "recette" ? " / recette" : "";
  const badges = [
    !minutes || /[0-9٠-٩]\s*(?:دقيقة|دقايق|دقائق|min)/i.test(metadata)
      ? ""
      : icon("time") + (duration.basis === "cuisson au four"
        ? duration.min + "–" + minutes + " min au four"
        : minutes + " min"),
    !Number.isFinite(calories) || /(?:kcal|كالوري)/i.test(metadata) ? "" : "≈ " + calories + " kcal" + basis,
    !Number.isFinite(protein) || /(?:بروتين|prot[ée]in)/i.test(metadata) ? "" : "≈ " + protein + " g prot." + basis,
  ].filter(Boolean);
  return badges.length
    ? '<div class="metrics" dir="ltr">' +
        badges.map((badge) => "<span>" + badge + "</span>").join("") +
        "</div>"
    : "";
}
function dailySummary(ids) {
  const values = ids.map((id) => get(id).nutrition);
  if (!values.every((value) => value?.basis === "portion")) return "";
  const calories = values.reduce((sum, value) => sum + value.kcal, 0);
  const protein = values.reduce((sum, value) => sum + value.proteinG, 0);
  return (
    '<section class="summary daily"><div><small>وجبات اليوم • تقديرات</small>' +
    '<strong dir="ltr">' +
    calories +
    ' kcal</strong><span dir="ltr">' +
    protein +
    " g protéines · 3 repas</span></div>" +
    photo(get(ids[2]).photo) +
    "</section>"
  );
}
function shoppingProgress(w) {
  let entries = Object.entries(totals(w)).filter(([k, q]) => need(k, q) > 0),
    done = entries.filter(
      ([k, q]) =>
        Journal.value("buy:" + key(w) + ":" + k) === String(need(k, q)),
    ).length;
  return (
    '<section class="shopping-progress"><b>' +
    done +
    " / " +
    entries.length +
    ' produits cochés</b><div class="progress"><span style="width:' +
    (entries.length ? (100 * done) / entries.length : 100) +
    '%"></span></div></section>'
  );
}
function budgetSummary(w) {
  return Budget.summary(w);
}

let cookingIndex = 0;
let cookTimer = null;
let cookDeadline = 0;
let cookRemaining = 0;
let cookExpired = false;
let cookActions = new Set();
let recipeChecks = new Set();
let activeCookRecipe = null;
const cookSessionKey = (id) => "dabbara:cooking:" + id;

function saveCookSession() {
  if (activeCookRecipe === null) return;
  try {
    sessionStorage.setItem(cookSessionKey(activeCookRecipe), JSON.stringify({
      step: cookingIndex, actions: [...cookActions], deadline: cookDeadline,
      remaining: cookRemaining, expired: cookExpired,
    }));
  } catch (error) {
    // The in-memory session remains usable if browser storage is unavailable.
    console.warn("Cooking session storage unavailable", error);
  }
}

function readCookSession(id) {
  try {
    return JSON.parse(sessionStorage.getItem(cookSessionKey(id)));
  } catch {
    return null;
  }
}

function hasCookProgress(id) {
  if (activeCookRecipe === id)
    return Boolean(cookingIndex || cookActions.size || cookDeadline || cookRemaining || cookExpired);
  const saved = readCookSession(id);
  return Boolean(saved?.step || saved?.actions?.length || saved?.deadline || saved?.remaining || saved?.expired);
}

function loadCookSession(id) {
  if (activeCookRecipe === id) return;
  clearInterval(cookTimer);
  cookTimer = null;
  const saved = readCookSession(id);
  activeCookRecipe = id;
  cookingIndex = Number.isInteger(saved?.step) && saved.step >= 0 &&
    saved.step < get(id).steps.length ? saved.step : 0;
  cookActions = new Set(Array.isArray(saved?.actions) ? saved.actions : []);
  cookDeadline = Number.isFinite(saved?.deadline) ? Math.max(0, saved.deadline) : 0;
  cookRemaining = Number.isFinite(saved?.remaining) ? Math.max(0, saved.remaining) : 0;
  cookExpired = saved?.expired === true;
  if (cookDeadline) cookTimer = setInterval(refreshCookTimer, 250);
}

function finishCooking() {
  if (activeCookRecipe !== null) {
    try {
      sessionStorage.removeItem(cookSessionKey(activeCookRecipe));
    } catch (error) {
      console.warn("Cooking session storage unavailable", error);
    }
  }
  activeCookRecipe = null;
  resetCookTimer();
  goBack();
}

function refreshCookTimer() {
  if (cookDeadline) {
    cookRemaining = Math.max(0, Math.ceil((cookDeadline - Date.now()) / 1000));
    if (!cookRemaining) {
      clearInterval(cookTimer);
      cookTimer = null;
      cookDeadline = 0;
      cookExpired = true;
      saveCookSession();
    }
  }
  const clock = document.querySelector("#cook-clock");
  if (!clock) return;
  clock.textContent =
    Math.floor(cookRemaining / 60) +
    ":" +
    String(cookRemaining % 60).padStart(2, "0");
  const status = document.querySelector("#timer-status");
  const message = cookExpired ? "Temps écoulé" : "";
  if (status.textContent !== message) status.textContent = message;
}

function stopCookTimer() {
  refreshCookTimer();
  clearInterval(cookTimer);
  cookTimer = null;
  cookDeadline = 0;
  saveCookSession();
}

function resetCookTimer() {
  stopCookTimer();
  cookRemaining = 0;
  cookExpired = false;
  saveCookSession();
  refreshCookTimer();
}

function runCookTimer(seconds) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 359999) return;
  resetCookTimer();
  cookDeadline = Date.now() + seconds * 1000;
  cookTimer = setInterval(refreshCookTimer, 250);
  saveCookSession();
  refreshCookTimer();
}

document.addEventListener("visibilitychange", refreshCookTimer);

function setView(view) {
  app.dataset.view = view;
  nav.hidden = document.querySelector("#brand").hidden = Boolean(view);
}

function recipeHero(id, handler, backLabel, compact = false) {
  return (
    '<div class="hero ' +
    (compact ? "tall" : "") +
    '">' +
    photo(get(id).photo) +
    '<button class="back-recipe" aria-label="' +
    backLabel +
    '" onclick="' +
    handler +
    '">' +
    icon("back") +
    "</button></div>"
  );
}

function focusScreen() {
  window.scrollTo(0, 0);
  app.querySelector("h1")?.focus({ preventScroll: true });
}

function restartCooking(id) {
  if (!window.confirm("تعاود من الأول؟ التقدّم والوقت المسجّلين للوصفة هاذي يتفسخوا.")) return;
  loadCookSession(id);
  cookingIndex = 0;
  cookActions = new Set();
  resetCookTimer();
  startCooking(id);
}

function startCooking(id) {
  navigate({ view: "cook", id }, 1);
}

function cookingScreen(id) {
  setView("cook");
  const steps = get(id).steps;
  const i = cookingIndex;
  const { actions, ingredients } = steps[i];
  const last = i === steps.length - 1;
  app.innerHTML =
    recipeHero(id, "goBack()", "Retour à la recette", true) +
    '<section class="cook-stage"><div dir="ltr"><small>Mode Cuisine · Étape ' +
    (i + 1) +
    " / " +
    steps.length +
    '</small><div class="cook-progress" role="progressbar" aria-label="Étapes" aria-valuenow="' +
    (i + 1) +
    '" aria-valuemax="' +
    steps.length +
    '"><span style="width:' +
    (100 * (i + 1)) / steps.length +
    '%"></span></div></div>' +
    '<h1 tabindex="-1"><bdi>' +
    esc(recipeTitle(get(id))) +
    "</bdi></h1>" +
    (ingredients.length
      ? '<section class="cook-ingredients"><h2>المقادير في المرحلة هاذي</h2><ul>' +
        ingredients
          .map((ingredient) => "<li><bdi>" + esc(ingredient) + "</bdi></li>")
          .join("") +
        "</ul></section>"
      : "") +
    actions
      .map((action, j) => {
        const actionKey = i + ":" + j;
        return (
          '<label class="recipe-check"><input data-action="' +
          actionKey +
          '" type="checkbox" ' +
          (cookActions.has(actionKey) ? "checked" : "") +
          "><span><bdi>" +
          esc(action) +
          "</bdi></span></label>"
        );
      })
      .join("") +
    '<form class="cook-timer" dir="ltr"><label for="cook-minutes">Minuteur manuel</label><strong id="cook-clock">0:00</strong>' +
    '<div class="timer-input"><input id="cook-minutes" type="number" min="1" max="5999" value="5" required> min' +
    '<button type="submit" class="gold">Démarrer</button><button type="button" onclick="stopCookTimer()">Arrêter</button>' +
    '<button type="button" onclick="resetCookTimer()">Réinitialiser</button></div>' +
    '<div class="timer-presets">' +
    [1, 3, 5, 10, 15, 20]
      .map(
        (minutes) =>
          '<button type="button" onclick="runCookTimer(' +
          minutes * 60 +
          ')">' +
          minutes +
          " min</button>",
      )
      .join("") +
    '</div><small id="timer-status" role="status"></small></form>' +
    '<div class="quicklinks"><button ' +
    (i === 0 ? "disabled" : "") +
    ' onclick="cookingIndex--;cookingScreen(' +
    id +
    ')">السابق</button><button class="gold" onclick="' +
    (last ? "finishCooking()" : "cookingIndex++;cookingScreen(" + id + ")") +
    '">' +
    (last ? "تمّ" : "التالي") +
    "</button></div></section>";
  app.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    runCookTimer(app.querySelector("#cook-minutes").valueAsNumber * 60);
  };
  app.querySelectorAll("[data-action]").forEach((input) => {
    input.onchange = () => {
      updateCheck(cookActions, input.dataset.action, input.checked);
      saveCookSession();
    };
  });
  refreshCookTimer();
  saveCookSession();
  focusScreen();
}

function updateCheck(set, key, checked) {
  if (checked) set.add(key);
  else set.delete(key);
}

function recipeTitle(recipe) {
  return recipe.name.replace(/\p{Extended_Pictographic}/gu, "").trim();
}

function recipeBody(source, recipeId) {
  let mode = "intro";
  let step = 0;
  let section = "";
  const occurrences = new Map();
  let tiles = [];
  const parts = [];
  const heading =
    /^(المقادير[^:：]*|طريقة التحضير|التحضير|طريقة الطياب|التوابل|خلطة التوابل|التتبيلة|التغليف الكريسبي|صوص[^:：]*|نصائح[^:：]*|تنبيهات الحلال|ملاحظات الحلال|الحفظ|التقديم|القلي)\s*[:：]\s*(.*)$/;
  const instruction =
    /^(اخلط|حط|سخّن|قص|غطّ|زيد|ذوّب|فوّح|طيّب|اغسل|ادهن|تبّل|اسلق|قلّي|حمّر|اخفق|رشّ|اترك|اقْلِ|جهّز|صبّ|اغلي|قطّع)/;
  function checkbox(kind, label) {
    const identity = JSON.stringify([recipeId, section, kind, label]);
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    const index = identity + ":" + occurrence;
    return (
      '<input type="checkbox" data-recipe-check="' +
      esc(index) +
      '" ' +
      (recipeChecks.has(index) ? "checked" : "") +
      ">"
    );
  }
  function flushTiles() {
    if (tiles.length)
      parts.push('<div class="ingredient-grid">' + tiles.join("") + "</div>");
    tiles = [];
  }
  function ingredientLine(line) {
    const separator = recipeId === 15
      ? /[؛;](?![^()]*\))|[،,](?!\d|[^()]*\))/
      : /[؛;]|[،,](?!\d)/;
    for (const text of line.split(separator)) {
      const value = text.trim();
      if (!value) continue;
      tiles.push(
        '<label class="recipe-check ingredient">' +
          photo() +
          "<bdi>" +
          esc(value) +
          "</bdi>" +
          checkbox("ingredient", value) +
          "</label>",
      );
    }
  }
  function instructionLine(line) {
    flushTiles();
    parts.push(
      '<label class="step"><span class="step-number">' +
        ++step +
        "</span><span><bdi>" +
        esc(line) +
        "</bdi></span>" +
        checkbox("step", line) +
        "</label>",
    );
  }
  for (const raw of source.split(/\n+/)) {
    const line = raw.trim();
    if (!line || /^━+$/.test(line)) continue;
    const numbered = line.match(/^(\d+)[.)-]\s*(.+)$/);
    const match = line.match(heading);
    if (numbered) {
      mode = "steps";
      instructionLine(numbered[2]);
    } else if (match || /[:：]$/.test(line)) {
      flushTiles();
      const title = match?.[1] || line.slice(0, -1);
      section = title;
      mode = /^(المقادير|التوابل|خلطة|التتبيلة|التغليف|صوص)/.test(title)
        ? "ingredients"
        : /^(طريقة|التحضير|القلي)/.test(title)
          ? "steps"
          : "notes";
      parts.push("<h3>" + esc(title) + "</h3>");
      if (match?.[2]) {
        if (mode === "ingredients" && !instruction.test(match[2]))
          ingredientLine(match[2]);
        else if (mode === "steps") instructionLine(match[2]);
        else parts.push("<p><bdi>" + esc(match[2]) + "</bdi></p>");
      }
    } else if (mode === "ingredients" && !instruction.test(line)) {
      ingredientLine(line);
    } else if (mode === "steps") {
      instructionLine(line);
    } else {
      flushTiles();
      parts.push("<p><bdi>" + esc(line) + "</bdi></p>");
    }
  }
  flushTiles();
  return parts.join("");
}

// The IDs are authored with each occurrence. Keep them when editing or moving a row.
function recipeDetail(blocks, recipeId) {
  let stepNumber = 0;
  function checkbox(id) {
    const key = recipeId + ":" + id;
    return '<input type="checkbox" data-recipe-check="' + esc(key) + '"' +
      (recipeChecks.has(key) ? " checked" : "") + ">";
  }
  return blocks.map((block) => {
    if (block.ingredients) {
      return '<div class="ingredient-grid">' + block.ingredients.map(({ id, label, visual, kind }) =>
        (kind
          ? '<label class="recipe-check recipe-detail-line" data-detail-kind="' + esc(kind) + '">'
          : '<label class="recipe-check ingredient">' + photo(ingredientPhotos[visual])) +
        "<bdi>" + esc(label) + "</bdi>" + checkbox(id) + "</label>"
      ).join("") + "</div>";
    }
    if (block.step) {
      return '<label class="step"><span class="step-number">' + ++stepNumber +
        "</span><span><bdi>" + esc(block.step.label) + "</bdi></span>" +
        checkbox(block.step.id) + "</label>";
    }
    if (block.heading) return "<h3>" + esc(block.heading) + "</h3>";
    return "<p><bdi>" + esc(block.note) + "</bdi></p>";
  }).join("");
}

function recipe(id) {
  navigate({ view: "recipe", id }, 1);
}

function recipeScreen(id) {
  setView("recipe");
  const r = get(id);
  const resume = hasCookProgress(id);
  app.innerHTML =
    recipeHero(id, "goBack()", "Retour") +
    '<section class="recipe-detail"><small>وصفة <bdi>' +
    id +
    " / " +
    R.length +
    "</bdi></small>" +
    '<h1 tabindex="-1"><bdi>' +
    esc(recipeTitle(r)) +
    "</bdi></h1>" +
    (r.ingredientCoverage === "partial" ? '<p lang="fr" dir="ltr">Courses : quantités partielles. Vérifiez les variantes et les quantités indiquées dans la fiche.</p>' : "") +
    metrics(id, r.body.split(/(?:^|\n)(?:المقادير|خلطة التوابل)/, 1)[0]) +
    recipeAllergenDetails(r) +
    '<div class="recipe-body">' +
    (r.detail ? recipeDetail(r.detail, id) : recipeBody(r.body, id)) +
    "</div></section>" +
    '<div class="cook-dock"><button class="cook-launch" onclick="startCooking(' +
    id +
    ')">' +
    icon("steam") +
    ' <span lang="ar-TN">' + (resume ? "كمّل الطياب" : "ابدأ الطياب") + '</span></button>' +
    (resume ? '<button type="button" lang="ar-TN" onclick="restartCooking(' + id + ')">عاود من الأول</button>' : "") +
    '</div>';
  app.querySelectorAll("[data-recipe-check]").forEach((input) => {
    input.onchange = () =>
      updateCheck(recipeChecks, input.dataset.recipeCheck, input.checked);
  });
  focusScreen();
}

const recipeCategories = {
  all: ["الكل", "grid"],
  ...catalog.categories,
  fish: ["سمك وغلال البحر", "fish"],
  soups: ["شربات", "steam"],
  desserts: ["حلويات", "grid"],
};
const additionalRecipeCategories = {
  soups: [9, 26],
  desserts: [8],
  fish: [4, 19, 20, 25, 28, 30, 35],
};
// Presence verified from structured ingredients and the approved source notes in #11.
const recipeAllergens = {
  milk: ["Lait", ["buttermilk", "butter", "creamPlain", "parmesan", "cream", "herbCheese",
    "yogurt", "greekYogurt", "milk", "freshCheese", "cheddar", "creamLight", "condensedMilk", "cheese", "blanc"]],
  egg: ["Œuf", ["egg"]],
  fish: ["Poisson", ["salmon", "tuna"]],
  crustaceans: ["Crustacés", ["shrimp"]],
  soy: ["Soja", ["soy"]],
  mustard: ["Moutarde", ["mustard"]],
  celery: ["Céleri", []],
  hazelnut: ["Noisette", []],
};
const sourceAllergens = { 1: ["mustard", "celery"], 8: ["hazelnut"] };
const optionalAllergens = { 37: ["egg"] };

function documentedRecipeAllergens(recipe) {
  return Object.keys(recipeAllergens).filter((key) =>
    sourceAllergens[recipe.id]?.includes(key) ||
      recipe.ingredients.some(([id]) => recipeAllergens[key][1].includes(id)));
}

function recipeAllergenDetails(recipe) {
  const present = documentedRecipeAllergens(recipe).map((key) => recipeAllergens[key][0]);
  const optional = (optionalAllergens[recipe.id] ?? []).map((key) => recipeAllergens[key][0]);
  return '<div class="recipe-allergens" lang="fr" dir="ltr"><p>Allergènes documentés : ' +
    (present.join(", ") || "non renseignés") + '.</p>' +
    (optional.length ? '<p>Option documentée : ' + optional.join(", ") + '.</p>' : '') +
    '<p>Composition à vérifier pour les autres allergènes et les produits utilisés.</p></div>';
}

let recipeAllergen = "";
let recipeFilter = "all";
let recipeQuery = "";

function normalizeRecipeSearch(text) {
  return text.toLowerCase().normalize("NFKD")
    .replace(/\p{M}|ـ/gu, "")
    .replace(/œ/g, "oe")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const recipeSearchAliases = {
  9: "velouté de légumes et champignons شربة بالفطر شوربة بالفطر",
  26: "soupe de lentilles corail",
};

const recipeSearchIndex = new Map(R.map((recipe) => {
  const title = normalizeRecipeSearch(recipe.name);
  const soupAlias = /(?:^| )(?:soupe|veloute|شربة|شوربة)(?: |$)/.test(title) ? "soupe شربة شوربة" : "";
  const ingredients = recipe.ingredients.flatMap(([id]) => {
    const item = catalog.data.ingredients[id];
    return [item.name, item.translation];
  });
  const names = normalizeRecipeSearch([title, soupAlias, recipeSearchAliases[recipe.id]].join(" "));
  const text = normalizeRecipeSearch([names, ...ingredients].join(" "));
  return [recipe.id, { names, text, terms: [...new Set(text.split(" "))] }];
}));

function matchesRecipeTypo(word, term) {
  if (word.length < 5 || term.length < 5 || Math.abs(word.length - term.length) > 1) return false;
  const script = /^(?:[a-z]+|\p{Script=Arabic}+)$/u;
  if (!script.test(word) || !script.test(term) || /^[a-z]+$/.test(word) !== /^[a-z]+$/.test(term)) return false;
  let start = 0;
  while (start < word.length && word[start] === term[start]) start++;
  if (word.length > term.length) return word.slice(start + 1) === term.slice(start);
  if (word.length < term.length) return word.slice(start) === term.slice(start + 1);
  return word.slice(start + 1) === term.slice(start + 1) ||
    (word[start] === term[start + 1] && word[start + 1] === term[start] &&
      word.slice(start + 2) === term.slice(start + 2));
}

function recipeSearchScore(words, { names, text, terms }) {
  let titleMatches = 0;
  let missingWord;
  for (const word of words) {
    if (names.includes(word)) titleMatches++;
    else if (!text.includes(word)) {
      if (missingWord || !terms.some((term) => matchesRecipeTypo(word, term))) return -Infinity;
      missingWord = word;
    }
  }
  if (!missingWord) return titleMatches;
  const titleTypo = names.split(" ").some((term) => matchesRecipeTypo(missingWord, term));
  return titleMatches + Number(titleTypo) - words.length - 1;
}

function filterRecipes(category) {
  recipeFilter = category;
  app.querySelectorAll(".recipe-filters button").forEach((button) => {
    const active = button.dataset.cat === category;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const words = normalizeRecipeSearch(recipeQuery).split(" ").filter(Boolean);
  const order = catalog.data.featured;
  const recipes = [
    ...order.map(get),
    ...R.filter((r) => !order.includes(r.id)),
  ];
  app.querySelector("#recipeGrid").innerHTML =
    recipes
      .filter((recipe) => category === "all" || recipe.category === category ||
        additionalRecipeCategories[category]?.includes(recipe.id))
      .filter((recipe) => !recipeAllergen || documentedRecipeAllergens(recipe).includes(recipeAllergen) ||
        optionalAllergens[recipe.id]?.includes(recipeAllergen))
      .map((recipe) => ({ recipe, score: recipeSearchScore(words, recipeSearchIndex.get(recipe.id)) }))
      .filter(({ score }) => Number.isFinite(score))
      .sort((a, b) => b.score - a.score)
      .map(
        ({ recipe: r }) =>
          '<button class="gallery-card" data-open-recipe onclick="recipe(' +
          r.id +
          ')">' +
          photo(r.photo) +
          '<span class="gallery-title"><bdi>' +
          esc(recipeTitle(r)) +
          "</bdi></span>" +
          metrics(r.id) +
          "</button>",
      )
      .join("") || (recipeAllergen
        ? '<p role="status" lang="fr" dir="ltr">Aucun résultat avec une présence documentée pour ces filtres. Cela ne prouve pas l’absence de l’allergène.</p>'
        : '<p role="status">ما فماش وصفات</p>');
}

function recipeGallery() {
  return (
    '<h1 dir="ltr">Recettes</h1><label class="search-wrap" dir="ltr">' +
    icon("search") +
    '<input id="recipeSearch" type="search" aria-label="Rechercher une recette" placeholder="Rechercher une recette…" value="' +
    esc(recipeQuery) +
    '"></label><div class="recipe-filters">' +
    Object.entries(recipeCategories)
      .map(
        ([key, [label, glyph]]) =>
          '<button data-cat="' +
          key +
          '" onclick="filterRecipes(this.dataset.cat)">' +
          icon(glyph) +
          " " +
          label +
          "</button>",
      )
      .join("") +
    '</div><label dir="ltr">Allergènes documentés (options comprises) ' +
    '<select id="recipeAllergen"><option value="">Tous les résultats</option>' +
    Object.entries(recipeAllergens).map(([id, [label]]) =>
      '<option value="' + id + '"' + (recipeAllergen === id ? ' selected' : '') + '>' + label + '</option>'
    ).join("") + '</select></label>' +
    '<p lang="fr" dir="ltr">Les indications sont partielles. Vérifiez la composition des produits utilisés.</p>' +
    '<button type="button" id="recipeReset">Réinitialiser la recherche et les filtres</button>' +
    '<div class="recipe-grid" id="recipeGrid"></div>'
  );
}

function upcomingRecipes(w) {
  const recipes = [];
  for (let i = 0; i < 7; i++) {
    const day = add(w, i);
    if (!cooked(day, "breakfast")) recipes.push(get(meals(day)[0]));
    const replacement = plannedRecipe(day, "lunch", Journal.value);
    if (replacement && !cooked(day, "lunch")) recipes.push(get(replacement));
    if (!cooked(day, "dinner")) recipes.push(get(dinner(day)));
  }
  return recipes;
}

function totals(w) {
  return RecipeCatalog.sumIngredients(upcomingRecipes(w));
}
function stock(k) {
  return Math.max(0, Number(Journal.value("stock:" + k)) || 0);
}
function need(k, q) {
  return Math.max(0, q - stock(k));
}
function estimateData(w, quantities = totals(w)) {
  const available = Object.fromEntries(Object.keys(quantities).map((id) => [id, stock(id)]));
  const { amount, unpriced } = RecipeCatalog.estimate(quantities, catalog.data.ingredients, available);
  const partial = upcomingRecipes(w).some((recipe) => recipe.ingredientCoverage === "partial");
  return { cents: Math.round(amount * 100), incomplete: Boolean(partial || unpriced) };
}

function estimate(w, quantities = totals(w)) {
  const { cents, incomplete } = estimateData(w, quantities);
  return (cents / 100).toFixed(2) + " €" + (incomplete ? " (estimation partielle)" : "");
}
function fmt(n) {
  return Number(n.toFixed(2));
}
function cookedKey(d, slot) {
  return "cooked:" + key(d) + ":" + slot;
}
function cooked(d, slot) {
  return Journal.value(cookedKey(d, slot)) !== null;
}
function journalMessage(message) {
  const status = document.querySelector("#journal-status");
  status.hidden = !message;
  status.textContent = message;
}

function showJournalError(error) {
  journalMessage(error.message);
}

async function toggleCook(slot, id, on) {
  const day = key(menuDate());
  const reserveLeftover = slot === "dinner" &&
    Boolean(app.querySelector("[data-reserve-leftover]")?.checked);
  try {
    if (on) {
      const recipe = get(id);
      let shortage = Journal.previewShortage(recipe);
      const operation = crypto.randomUUID();
      while (true) {
        if (shortage.length) {
          const details = shortage.map(([item, amount]) =>
            ingredientLabel(item) + " : " + fmt(amount) + " " + CATALOG[item][1]).join("\n");
          if (!window.confirm("Stock insuffisant :\n" + details + "\nConfirmer le repas préparé ?")) return;
        }
        try {
          await Journal.commit("prepare", day, { slot, recipeId: id,
            revision: recipe.ingredientRevision, confirmedShortage: shortage,
            ...(slot === "dinner" ? { reserveLeftover } : {}) }, operation);
          break;
        } catch (error) {
          if (!error.shortage) throw error;
          shortage = error.shortage;
          if (!shortage.length && !window.confirm("Le stock couvre désormais le besoin. Confirmer le repas préparé ?"))
            return;
        }
      }
    } else {
      const name = "cooked:" + day + ":" + slot;
      const legacy = Journal.value(name);
      const preparation = Journal.preparation(day, slot);
      if (legacy !== null)
        await Journal.commit("cancelPreparation", day, {
          slot, expectedPreparation: preparation, expectedLegacy: preparation ? null : legacy,
        });
    }
  } catch (error) {
    if (error.menuChanged) await Journal.refresh().catch(() => {});
    showJournalError(error);
  } finally {
    render();
    app.querySelector('[data-slot="' + slot + '"]')?.focus({ preventScroll: true });
  }
}
const mealLabels = [
  "فطور الصباح",
  "الغداء — من عشاء البارح",
  "العشاء — حضّر حصّتين",
];
const mealSlots = ["breakfast", "lunch", "dinner"];
const tabs = [
  [0, "اليوم", "home"],
  [1, "Planning", "calendar"],
  [3, "Recettes", "steam"],
  [2, "Courses", "check"],
  [7, "Profil", "person"],
];

const routeNames = [
  "aujourdhui",
  "planning",
  "courses",
  "recettes",
  "budget",
  "stock",
  "prix",
  "profil",
];
const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const focusable = "button, input, select, a[href]";
const navigationContext = new Map();
let entry;

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return null;
  const parsed = new Date(value + "T12:00:00");
  return Number.isFinite(+parsed) && key(parsed) === value ? parsed : null;
}

function readRoute() {
  const [path, query] = location.hash.slice(1).split("?");
  const [name, view, rawId] = path.split("/");
  const params = new URLSearchParams(query);
  const selectedWeek = parseDate(params.get("semaine"));
  const id = Number(rawId);
  return {
    tab: Math.max(0, routeNames.indexOf(name)),
    menu: parseDate(params.get("menu")) ? params.get("menu") : null,
    planning: parseDate(params.get("planning")) ? params.get("planning") : null,
    week: selectedWeek ? key(week(selectedWeek)) : null,
    view: ["recipe", "cook"].includes(view) && get(id) ? view : "",
    id,
  };
}

function routeUrl(route) {
  const path = routeNames[route.tab] + (route.view ? "/" + route.view + "/" + route.id : "");
  // An omitted date follows the local calendar; a query value pins a selection.
  const query = new URLSearchParams();
  if (route.menu) query.set("menu", route.menu);
  if (route.planning) query.set("planning", route.planning);
  if (route.week) query.set("semaine", route.week);
  return "#" + path + (query.size ? "?" + query : "");
}

function saveNavigationContext() {
  const controls = [...document.querySelectorAll(focusable)];
  navigationContext.set(entry.key, {
    scroll: window.scrollY,
    focus: controls.indexOf(document.activeElement),
    query: recipeQuery,
    filter: recipeFilter,
    allergen: recipeAllergen,
    checks: recipeChecks,
  });
}

function showEntry(next, focus = true) {
  entry = next;
  const { route } = entry;
  tab = route.tab;
  const today = new Date();
  date = parseDate(route.menu) ?? today;
  planningDate = parseDate(route.planning) ?? today;
  period = parseDate(route.week) ?? week(today);
  const context = navigationContext.get(entry.key);
  recipeQuery = context?.query ?? recipeQuery;
  recipeFilter = context?.filter ?? recipeFilter;
  recipeAllergen = context?.allergen ?? recipeAllergen;
  recipeChecks = context?.checks ?? new Set();
  if (route.view === "cook") {
    loadCookSession(route.id);
    cookingScreen(route.id);
  } else if (route.view === "recipe") {
    recipeScreen(route.id);
  } else {
    render();
  }
  if (context) {
    document.querySelectorAll(focusable)[context.focus]?.focus({ preventScroll: true });
    window.scrollTo(0, context.scroll);
  } else if (!route.view && focus) {
    window.scrollTo(0, 0);
    const heading = app.querySelector("h1");
    if (heading) heading.tabIndex = -1;
    (heading ?? nav.querySelector("[aria-current]"))?.focus({ preventScroll: true });
  }
}

function navigate(change, backSteps = 0, replace = false) {
  const route = { ...entry.route, view: "", ...change };
  if (!replace && routeUrl(route) === routeUrl(entry.route)) return;
  saveNavigationContext();
  const next = { route, backSteps, key: crypto.randomUUID() };
  if (replace) history.replaceState(next, "", routeUrl(route));
  else history.pushState(next, "", routeUrl(route));
  showEntry(next);
}

function goBack() {
  if (entry.backSteps) {
    history.go(-entry.backSteps);
    return;
  }
  if (entry.route.view === "cook") {
    navigate({ view: "recipe", id: entry.route.id }, 0, true);
    return;
  }
  const parent = { 4: 7, 5: 2, 6: 2 }[tab];
  navigate({ tab: entry.route.view ? tab : parent ?? 0 }, 0, true);
}

function goTo(next) {
  navigate({ tab: next }, [4, 5, 6].includes(next) ? 1 : 0);
}

function moveWeek(offset) {
  const field = tab === 1 ? "planning" : "week";
  const selected = tab === 1 ? planningDate : period;
  navigate(
    { [field]: key(add(selected, offset)) },
    entry.backSteps ? entry.backSteps + 1 : 0,
  );
  app.querySelector('[data-week="' + offset + '"]')?.focus({ preventScroll: true });
}

function dateLabel(value) {
  return '<time datetime="' + key(value) + '">' +
    dateFormatter.format(value) + "</time>";
}

function weekNav(w) {
  return (
    '<p class="week-label" lang="fr" dir="ltr">Semaine du ' +
    dateLabel(w) + " au " + dateLabel(add(w, 6)) + "</p>" +
    '<div class="week-nav"><button data-week="-7" onclick="moveWeek(-7)">الأسبوع السابق</button>' +
    '<button data-week="7" onclick="moveWeek(7)">الأسبوع التالي</button></div>'
  );
}

function contextualBack() {
  return '<button type="button" class="context-back" onclick="goBack()">Retour</button>';
}

function mealCard(id, label, slot) {
  const checked =
    (slot !== "lunch" || plannedRecipe(menuDate(), "lunch", Journal.value)) &&
    '<label><input type="checkbox" ' +
      (cooked(menuDate(), slot) ? "checked" : "") +
      ' data-slot="' +
      slot +
      '" onchange="toggleCook(this.dataset.slot,' +
      id +
      ',this.checked)"> طيّبتها</label>';
  return (
    '<article class="meal">' +
    photo(get(id).photo) +
    "<div><small>" +
    label +
    "</small><h2><bdi>" +
    esc(recipeTitle(get(id))) +
    "</bdi></h2>" +
    metrics(id) +
    '</div><div class="meal-actions"><button class="gold" data-open-recipe onclick="recipe(' +
    id +
    ')" aria-label="الوصفة: ' +
    esc(recipeTitle(get(id))) +
    '">الوصفة</button>' +
    (checked || "") +
    (slot === "dinner" && !cooked(menuDate(), slot)
      ? '<label lang="fr"><input type="checkbox" data-reserve-leftover> Réserver une portion pour demain</label>'
      : "") +
    (slot === "lunch" ? lunchControls(menuDate()) : "") +
    "</div></article>"
  );
}

function lunchControls(selected) {
  const day = key(selected);
  const leftover = Journal.leftover(day);
  const replacement = plannedRecipe(selected, "lunch", Journal.value);
  if (leftover?.consumedBy)
    return '<p lang="fr">Reste consommé</p><button data-leftover-undo>Annuler la confirmation</button>';
  if (cooked(selected, "lunch")) return "";
  const status = leftover
    ? '<p lang="fr">Portion réservée au dîner du ' + dateLabel(add(selected, -1)) + '</p>'
    : '<p lang="fr">Reste prévu, portion indisponible</p>';
  const options = dinners.map((id) => '<option value="' + id + '"' +
    (id === replacement ? " selected" : "") + '>' + esc(recipeTitle(get(id))) + '</option>').join("");
  return (replacement ? "" : status) +
    (leftover && !replacement ? '<button data-leftover-use>Confirmer le reste consommé</button>' : "") +
    '<label lang="fr">Déjeuner de remplacement <select data-lunch-plan>' +
    '<option value="">Reste du dîner précédent</option>' + options + '</select></label>';
}

async function updateLunch(control) {
  const day = key(menuDate());
  const leftover = Journal.leftover(day);
  try {
    if (control.matches("[data-leftover-use]") && leftover)
      await Journal.commit("consumeLeftover", day, { preparationId: leftover.preparationId });
    if (control.matches("[data-leftover-undo]") && leftover?.consumedBy)
      await Journal.commit("cancelLeftover", day, { expectedConsumption: leftover.consumedBy });
    if (control.matches("[data-lunch-plan]"))
      await Journal.commit("planLunch", day, { recipeId: Number(control.value) || null,
        expectedRecipe: Journal.value("lunch:" + day) });
  } catch (error) {
    await Journal.refresh().catch(() => {});
    showJournalError(error);
  } finally {
    render();
    app.querySelector("[data-leftover-use], [data-leftover-undo], [data-lunch-plan]")?.focus({ preventScroll: true });
  }
}

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-leftover-use], [data-leftover-undo]");
  if (button) void updateLunch(button);
});
app.addEventListener("change", (event) => {
  if (event.target.matches("[data-lunch-plan]")) void updateLunch(event.target);
});

function menuDate() {
  return tab === 1 ? planningDate : date;
}

function mealCards() {
  return meals(menuDate())
    .map((id, index) => mealCard(id,
      index === 1 && plannedRecipe(menuDate(), "lunch", Journal.value) ? "الغداء — بديل" : mealLabels[index],
      mealSlots[index]))
    .join("");
}

function selectDate(value) {
  if (!parseDate(value)) return;
  navigate({ [tab === 1 ? "planning" : "menu"]: value });
  app
    .querySelector("[aria-pressed=true], input[type=date]")
    ?.focus({ preventScroll: true });
}

async function changeDinner() {
  const selected = menuDate();
  if (cooked(selected, "dinner")) return;
  try {
    await Journal.commit("preference", key(selected), { name: "meal:" + key(selected),
      value: String(dinners[mod(dinners.indexOf(dinner(selected)) + 1, dinners.length)]) });
    render();
    app.querySelector(".change-dinner")?.focus({ preventScroll: true });
  } catch (error) {
    showJournalError(error);
  }
}

function todayScreen() {
  const today = new Date();
  const realDate = key(date) === key(today) ? "" : " · Aujourd’hui " + dateLabel(today);
  return (
    '<div class="date-bar"><input type="date" dir="ltr" aria-label="Date du menu" value="' +
    key(date) +
    '" onchange="selectDate(this.value)"><span class="menu-dates" lang="fr" dir="ltr">' +
    "Menu du " + dateLabel(date) + realDate +
    "</span></div>" +
    dailySummary(meals(date)) +
    mealCards() +
    '<button class="change-dinner" ' +
    (cooked(date, "dinner") ? "disabled" : "") +
    ' onclick="changeDinner()">بدّل العشاء</button>'
  );
}

function planningScreen(w) {
  const labels = ["Sam", "Dim", "Lun", "Mar", "Mer", "Jeu", "Ven"];
  return (
    weekNav(w) +
    '<div class="days" dir="ltr">' +
    labels
      .map((label, index) => {
        const day = add(w, index);
        const active = key(day) === key(planningDate);
        return (
          '<button class="' +
          (active ? "active" : "") +
          '" aria-pressed="' +
          active +
          '" data-date="' +
          key(day) +
          '" onclick="selectDate(this.dataset.date)">' +
          label +
          "<b>" +
          day.getDate() +
          "</b></button>"
        );
      })
      .join("") +
    "</div>" +
    mealCards()
  );
}

async function updateShopping(input) {
  try {
    await Journal.commit("preference", key(week(period)),
      { name: input.dataset.key, value: input.checked ? input.value : "" });
  } catch (error) {
    input.checked = !input.checked;
    showJournalError(error);
  }
  app.querySelector(".shopping-progress")?.replaceWith(
    document.createRange().createContextualFragment(shoppingProgress(week(period))),
  );
}

function courses(w) {
  const shopping = totals(w);
  return '<div dir="ltr" lang="fr"><div class="quicklinks"><button onclick="goTo(5)">Stock</button>' +
    '<button onclick="goTo(6)">Prix</button></div>' +
    '<div id="courses-progress">' + shoppingProgress(w) + '</div>' +
    weekNav(w) + '<h1>Courses</h1><p id="courses-estimate">' + coursesEstimate(w, shopping) + '</p>' +
    Basket.markup(w, shopping) +
    '<div id="courses-needs">' + coursesNeeds(w, shopping) + '</div></div>';
}

function coursesEstimate(w, shopping) {
  return "Manque estimé hors conditionnements : " + estimate(w, shopping) +
    " (hors épices, emballages et boissons). Vérifier les épices du placard.";
}

function coursesNeeds(w, shopping) {
  const groups = Object.create(null);
  const covered = [];
  for (const [item, quantity] of Object.entries(shopping)) {
    if (need(item, quantity) <= 0) covered.push([item, quantity]);
    else (groups[CATALOG[item][2]] ??= []).push([item, quantity]);
  }
  return Object.entries(groups)
    .map(([group, items]) => "<article><h2>" + esc(group) + "</h2>" +
      items.map(([item, quantity]) => shoppingRow(w, item, quantity, false)).join("") + "</article>")
    .join("") +
    (covered.length ? '<details class="shopping-covered"><summary>Déjà couverts par le stock (' +
      covered.length + ')</summary>' +
      covered.map(([item, quantity]) => shoppingRow(w, item, quantity, true)).join("") +
      '</details>' : "");
}

function refreshCoursesNeeds(w) {
  const shopping = totals(w);
  const list = app.querySelector("#courses-needs");
  const coveredOpen = list.querySelector(".shopping-covered")?.open;
  app.querySelector("#courses-progress").innerHTML = shoppingProgress(w);
  app.querySelector("#courses-estimate").innerHTML = coursesEstimate(w, shopping);
  list.innerHTML = coursesNeeds(w, shopping);
  const covered = list.querySelector(".shopping-covered");
  if (covered && coveredOpen) covered.open = true;
}

function shoppingRow(w, item, quantity, covered) {
  const required = need(item, quantity);
  const unit = CATALOG[item][1];
  const storageKey = "buy:" + key(w) + ":" + item;
  return '<div class="shopping-item">' +
    '<label class="shopping-row">' +
    (covered ? "" : '<input type="checkbox" value="' + required +
      '" data-key="' + storageKey + '" onchange="updateShopping(this)" ' +
      (Journal.value(storageKey) === String(required) ? "checked" : "") + ">") +
    "<span>" + ingredientLabel(item, true) +
    "<br><small>Besoin : " + fmt(quantity) + " " + unit +
    " · Stock : " + fmt(stock(item)) + " " + unit +
    " · Manque : " + fmt(required) + " " + unit + "</small></span>" +
    photo(ingredientPhotos[item]) + "</label>" +
    (covered ? "" : '<button type="button" data-basket-add="' + esc(item) +
      '" aria-label="Ajouter au panier : ' + esc(CATALOG[item][0]) + '">Ajouter au panier</button>') +
    "</div>";
}

async function saveQuantity(input) {
  const value = Math.max(0, input.valueAsNumber || 0);
  const name = input.dataset.key;
  try {
    if (name.startsWith("stock:")) {
      await Journal.commit("recount", key(new Date()), {
        ingredient: name.slice(6), quantity: value, expectedQuantity: Number(input.defaultValue),
      });
      input.defaultValue = String(value);
    } else {
      await Journal.commit("preference", key(week(period)), { name, value: String(value) });
    }
  } catch (error) {
    await Journal.refresh().catch(() => {});
    showJournalError(error);
  }
  input.defaultValue = Journal.value(name) ?? 0;
  input.value = input.defaultValue;
  if (tab === 4)
    app.querySelector(".budget-summary").outerHTML = budgetSummary(week(period));
}

function quantityField(storageKey, value) {
  return (
    '<input type="number" inputmode="decimal" min="0" step="any" value="' +
    value +
    '" data-key="' +
    storageKey +
    '" onchange="saveQuantity(this)">'
  );
}

function inventory() {
  return (
    '<section dir="ltr" lang="fr">' + contextualBack() + '<h1>Stock disponible</h1><p>Quantités à la date des courses. À actualiser chaque semaine.</p>' +
    Object.entries(CATALOG)
      .map(
        ([item, [, unit]]) =>
          '<label class="stock-row">' +
          photo(ingredientPhotos[item]) +
          "<span>" +
          ingredientLabel(item, true) +
          " (" +
          unit +
          ")</span>" +
          quantityField("stock:" + item, stock(item)) +
          "</label>",
      )
      .join("") +
    "</section>"
  );
}

function budgetScreen(w) {
  return '<section class="budget-screen" dir="ltr" lang="fr">' + contextualBack() +
    '<h1>Budget</h1><div class="budget-period">' + weekNav(w) + '</div>' +
    budgetSummary(w) + Budget.markup(w) + '</section>';
}

function downloadBackup(json, name) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + "-" + key(new Date()) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setupBackup() {
  const file = app.querySelector("#backup-file");
  const status = app.querySelector("#backup-status");
  const confirm = app.querySelector("#confirm-backup");
  const conflicts = app.querySelector("#backup-conflicts");
  let generation = 0;

  app.querySelector("#export-backup").onclick = () =>
    downloadBackup(Journal.exportData(), "dabbara-journal");
  app.querySelector("#export-legacy").onclick = () =>
    downloadBackup(Backup.exportData(localStorage), "dabbara-ancienne-version");

  file.onchange = async () => {
    const selection = ++generation;
    confirm.hidden = true;
    confirm.onclick = null;
    conflicts.replaceChildren();
    status.textContent = "";
    const chosen = file.files[0];
    if (!chosen) return;
    try {
      const archive = Journal.readArchive(await chosen.text());
      if (selection !== generation) return;
      if (archive.candidate) {
        const identical = Journal.matches(archive.candidate);
        const canRestore = !identical && Journal.isEmpty();
        status.textContent = identical ? "Ce journal est déjà restauré." :
          canRestore ? archive.candidate.events.length + " opération(s) à restaurer." :
            "Ce journal diffère du journal local. Utilisez un profil de navigateur vide.";
        confirm.hidden = !canRestore;
        confirm.onclick = async () => {
          confirm.hidden = true;
          try {
            await Journal.restoreArchive(archive.candidate);
            render();
            app.querySelector("#backup-status").textContent = "Journal restauré.";
          } catch (error) {
            status.textContent = error.message;
          }
        };
        return;
      }
      const entries = archive.legacy;
      const plan = Backup.preview(Journal.storageView, entries);
      status.textContent = plan.additions.length + " ajout(s) · " +
        plan.identical + " identique(s) · " + plan.conflicts.length + " conflit(s)";
      for (const name of plan.conflicts) {
        const item = document.createElement("li");
        item.textContent = name;
        conflicts.append(item);
      }
      if (plan.conflicts.length) {
        status.textContent += ". Aucune donnée restaurée : utilisez un profil de navigateur vide pour ouvrir cette sauvegarde.";
        return;
      }
      confirm.hidden = !plan.additions.length;
      confirm.onclick = async () => {
        confirm.hidden = true;
        try {
          await Journal.commit("importLegacy", key(new Date()),
            { entries: Object.fromEntries(entries), additions: plan.additions });
          const count = plan.additions.length;
          render();
          const result = app.querySelector("#backup-status");
          result.textContent = count + " entrée(s) restaurée(s).";
          result.focus();
        } catch (error) {
          status.textContent = error.message;
          file.value = "";
        }
      };
    } catch (error) {
      if (selection === generation)
        status.textContent = error instanceof SyntaxError
          ? "Le fichier ne contient pas de JSON valide."
          : "Impossible de lire cette sauvegarde ou sa version.";
    }
  };
}

function profile(w) {
  return (
    '<section class="profile-screen" dir="ltr" lang="fr"><h1>Mon espace</h1>' +
    '<p><a href="assets/credits-visuels-10-b.txt" target="_blank" rel="noopener">Crédits des visuels</a></p>' +
    '<small class="profile-period">Semaine du <time datetime="' +
    key(w) +
    '">' +
    dateFormatter.format(w) +
    "</time></small>" +
    budgetSummary(w) +
    '<div class="quicklinks profile-actions"><button onclick="goTo(4)">' +
    icon("budget") +
    ' Budget</button><button onclick="goTo(5)">' +
    icon("stock") +
    " Stock</button></div>" +
    '<article class="backup-panel"><h2>Sauvegarde locale</h2>' +
    '<p id="device-status" role="status"></p>' +
    '<button id="export-backup">Exporter la sauvegarde</button>' +
    '<button id="export-legacy">Exporter les données de l’ancienne version</button>' +
    '<label for="backup-file">Choisir une sauvegarde à restaurer</label>' +
    '<input id="backup-file" type="file" accept=".json,application/json">' +
    '<p id="backup-status" tabindex="-1" role="status"></p><ul id="backup-conflicts"></ul>' +
    '<button id="confirm-backup" hidden>Restaurer les ajouts</button></article></section>'
  );
}

function render() {
  setView("");
  app.dataset.tab = tab;
  nav.innerHTML = tabs
    .map(([id, label, glyph]) => {
      const active =
        tab === id ||
        (id === 2 && [5, 6].includes(tab)) ||
        (id === 7 && tab === 4);
      return (
        "<button " +
        (active ? 'class="active" aria-current="page" ' : "") +
        'onclick="goTo(' +
        id +
        ')">' +
        icon(glyph) +
        label +
        "</button>"
      );
    })
    .join("");
  const w = week(period);
  switch (tab) {
    case 0:
      app.innerHTML = todayScreen();
      break;
    case 1:
      app.innerHTML = planningScreen(week(planningDate));
      break;
    case 2:
      app.innerHTML = courses(w);
      Basket.setup(w);
      break;
    case 3:
      app.innerHTML = recipeGallery();
      app.querySelector("#recipeSearch").oninput = (event) => {
        recipeQuery = event.target.value;
        filterRecipes(recipeFilter);
      };
      const allergen = app.querySelector("#recipeAllergen");
      allergen.onchange = () => {
        recipeAllergen = allergen.value;
        filterRecipes(recipeFilter);
      };
      app.querySelector("#recipeReset").onclick = () => {
        recipeQuery = "";
        recipeAllergen = "";
        allergen.value = "";
        const search = app.querySelector("#recipeSearch");
        search.value = "";
        filterRecipes("all");
        search.focus();
      };
      filterRecipes(recipeFilter);
      break;
    case 4:
      app.innerHTML = budgetScreen(w);
      Budget.setup(w);
      break;
    case 5:
      app.innerHTML = inventory();
      break;
    case 6:
      pricesPanel();
      break;
    case 7:
      app.innerHTML = profile(w);
      setupBackup();
      DeviceStatus.show();
      break;
  }
}

let lastCalendarDay = key(new Date());
let midnightTimer;

function refreshCalendar() {
  clearTimeout(midnightTimer);
  const now = new Date();
  const today = key(now);
  if (today !== lastCalendarDay) {
    const previous = parseDate(lastCalendarDay);
    lastCalendarDay = today;
    const { route } = entry;
    const weekChanged = !route.week && key(week(now)) !== key(week(previous));
    const needsRefresh = tab === 0 ||
      (tab === 1 && !route.planning) ||
      (weekChanged && [2, 4, 6, 7].includes(tab));
    if (!route.view && needsRefresh) {
      saveNavigationContext();
      showEntry(entry);
    }
  }
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  midnightTimer = setTimeout(refreshCalendar, midnight - now);
}

const initialRoute = readRoute();
entry = history.state?.route
  ? { ...history.state, route: initialRoute }
  : { route: initialRoute, key: crypto.randomUUID(), backSteps: 0 };
history.replaceState(entry, "");
history.scrollRestoration = "manual";
let journalReady = false;
window.addEventListener("popstate", (event) => {
  if (!journalReady) return;
  saveNavigationContext();
  const next = event.state?.route
    ? { ...event.state, route: readRoute() }
    : { route: readRoute(), key: crypto.randomUUID(), backSteps: 0 };
  if (!event.state?.route) history.replaceState(next, "");
  showEntry(next);
});
async function startApp() {
  try {
    let worker;
    if ("serviceWorker" in navigator) {
      const container = navigator.serviceWorker;
      container.addEventListener("controllerchange", DeviceStatus.inspect);
      // A registration update can stall after a frozen tab resumes offline.
      // Keep checking for updates, but reuse the worker serving this release.
      const controller = container.controller;
      const pending = container.register("sw.js").catch(() => null);
      if (controller?.scriptURL === new URL("sw.js", document.baseURI).href) {
        worker = controller;
      } else {
        const registration = await pending;
        if (registration) {
          worker = registration.active ?? await new Promise((resolve) => {
            const timeout = setTimeout(() => resolve(null), 5000);
            container.ready.then((ready) => {
              clearTimeout(timeout);
              resolve(ready.active);
            });
          });
        }
      }
    }
    await Journal.start(worker);
    journalReady = true;
    entry = { ...entry, route: readRoute() };
    Journal.onChange(() => journalMessage(Journal.status()));
    Journal.onRemoteChange(() => {
      if (entry.route.view) return;
      if (tab <= 1) render();
      if (tab === 2) refreshCoursesNeeds(week(period));
    });
    journalMessage(Journal.status());
    showEntry(entry, false);
    refreshCalendar();
    DeviceStatus.inspect();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        Journal.refresh().catch(showJournalError);
        refreshCalendar();
      }
    });
    window.addEventListener("pageshow", refreshCalendar);
  } catch (error) {
    showJournalError(error);
    app.innerHTML = '<button id="retry-journal">Recharger Dabbara</button>' +
      '<button id="recovery-export">Exporter les données locales historiques</button>';
    app.querySelector("#retry-journal").onclick = () => location.reload();
    app.querySelector("#recovery-export").onclick = () =>
      downloadBackup(Backup.exportData(localStorage), "dabbara-ancienne-version");
  }
}
startApp();
function pricesPanel() {
  app.innerHTML =
    '<section lang="fr" dir="ltr">' + contextualBack() + '<h1>Comparateur de prix</h1><p>Aucune recherche automatique. Sélectionne un ingrédient puis un magasin.</p><div id="authbox"></div><article><select id="ingredient" aria-label="Ingrédient"></select><select id="retailer" aria-label="Magasin"><option value="leclerc">Leclerc</option><option value="auchan">Auchan</option></select><button id="refreshPrices">Actualiser les prix</button><p id="priceStatus" role="status"></p><div id="priceResults"></div></article></section>';
  const sel = document.querySelector("#ingredient");
  for (const [k, q] of Object.entries(totals(week(period)))) {
    if (need(k, q) > 0)
      sel.add(
        new Option(
          ingredientLabel(k) + " — " + fmt(need(k, q)) + " " + CATALOG[k][1],
          k,
        ),
      );
  }
  const auth = document.querySelector("#authbox");
  const status = document.querySelector("#priceStatus");
  function authUI() {
    if (GroceryAPI.simulated) {
      auth.textContent = "Prix simulés · données fictives, sans connexion.";
      return;
    }
    auth.innerHTML = GroceryAPI.connected()
      ? '<button id="logoutPrice">Déconnexion</button>'
      : '<form id="priceLogin"><input name="email" type="email" placeholder="Email" required autocomplete="username"><input name="password" type="password" placeholder="Mot de passe" required autocomplete="current-password"><button>Connexion</button></form>';
    if (GroceryAPI.connected())
      auth.querySelector("button").onclick = () => {
        GroceryAPI.logout();
        authUI();
      };
    else
      auth.querySelector("form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          await GroceryAPI.login(e.target.email.value, e.target.password.value);
          authUI();
        } catch (err) {
          GroceryAPI.logout();
          status.textContent = err.message;
        }
      };
  }
  authUI();
  document.querySelector("#refreshPrices").onclick = async function () {
    const status = document.querySelector("#priceStatus"),
      out = document.querySelector("#priceResults"),
      k = sel.value,
      retailer = document.querySelector("#retailer").value;
    if (!k) return;
    this.disabled = true;
    out.replaceChildren();
    status.textContent = "Recherche…";
    try {
      const data = await GroceryAPI.search(retailer, CATALOG[k][0]);
      const products = data.data?.products;
      if (!Array.isArray(products))
        throw Error("Format de réponse non reconnu");
      status.textContent = GroceryAPI.simulated ? "Résultats simulés" :
        (data.dabbara?.cache_hit ? "Cache — " : "Recherche — ") +
        (data.dabbara?.fetched_at || "Date inconnue");
      for (const raw of products) {
        const p = GroceryCompare.normalize(raw, retailer),
          q = GroceryCompare.quote(
            p,
            need(k, totals(week(period))[k]),
            CATALOG[k][1],
          );
        if (!q) continue;
        const row = document.createElement("p");
        row.textContent =
          q.title +
          " — " +
          q.packs +
          " paquet(s) : " +
          GroceryCompare.formatCents(q.totalCents) +
          " € — vérifier le produit et le halal";
        out.append(row);
      }
      if (!out.children.length)
        out.textContent = "Aucun conditionnement compatible trouvé.";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      this.disabled = false;
    }
  };
}
