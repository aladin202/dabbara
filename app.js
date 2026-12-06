const R = window.RECIPES,
  app = document.querySelector("#app"),
  nav = document.querySelector("#nav");
let date = new Date(),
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
const get = (id) => R.find((r) => r.id === id);
const dinners = [
  13, 12, 14, 26, 21, 17, 15, 23, 18, 24, 22, 20, 11, 25, 19, 16,
];
const index = (d) =>
  Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(2026, 11, 23)) /
      86400000,
  );
const mod = (n, m) => ((n % m) + m) % m;
const dinner = (d) =>
  Number(localStorage.getItem("meal:" + key(d))) ||
  dinners[mod(index(d), dinners.length)];
const meals = (d) => [27 + mod(index(d), 11), dinner(add(d, -1)), dinner(d)];
const week = (d) => add(d, -mod(d.getDay() + 1, 7));
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const nutrition = {
  11: [30, 710, 52],
  12: [35, 650, 42],
  13: [30, 650, 43],
  14: [35, 640, 48],
  15: [30, 620, 46],
  16: [30, 600, 40],
  17: [35, 610, 40],
  18: [50, 680, 44],
  19: [30, 590, 36],
  20: [30, 490, 30],
  21: [20, 520, 42],
  22: [20, 620, 40],
  23: [15, 480, 27],
  24: [20, 460, 44],
  25: [25, 580, 33],
  26: [30, 510, 24],
  27: [7, 380, 22],
  28: [10, 420, 35],
  29: [10, 400, 24],
  30: [5, 350, 26],
  31: [10, 430, 24],
  32: [10, 390, 25],
  33: [15, 450, 21],
  34: [5, 360, 15],
  35: [12, 420, 35],
  36: [12, 370, 19],
  37: [5, 290, 11],
};
function metrics(id, metadata = "") {
  const values = nutrition[id];
  if (!values) return "";
  const [minutes, calories, protein] = values;
  const badges = [
    new RegExp(
      "(?<![0-9])" + minutes + "\\s*(?:دقيقة|دقايق|دقائق|min)",
      "i",
    ).test(metadata)
      ? ""
      : icon("time") + minutes + " min",
    /(?:kcal|كالوري)/i.test(metadata) ? "" : "≈ " + calories + " kcal",
    /(?:بروتين|prot[ée]in)/i.test(metadata) ? "" : "≈ " + protein + " g prot.",
  ].filter(Boolean);
  return badges.length
    ? '<div class="metrics" dir="ltr">' +
        badges.map((badge) => "<span>" + badge + "</span>").join("") +
        "</div>"
    : "";
}
function dailySummary(ids) {
  const values = ids.map((id) => nutrition[id]);
  if (!values.every(Boolean)) return "";
  const calories = values.reduce((sum, value) => sum + value[1], 0);
  const protein = values.reduce((sum, value) => sum + value[2], 0);
  return (
    '<section class="summary daily"><div><small>وجبات اليوم • تقديرات</small>' +
    '<strong dir="ltr">' +
    calories +
    ' kcal</strong><span dir="ltr">' +
    protein +
    " g protéines · 3 repas</span></div>" +
    photo(dishPhotos[ids[2]]) +
    "</section>"
  );
}
function shoppingProgress(w) {
  let entries = Object.entries(totals(w)).filter(([k, q]) => need(k, q) > 0),
    done = entries.filter(
      ([k, q]) =>
        localStorage.getItem("buy:" + key(w) + ":" + k) === String(need(k, q)),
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
function budgetValues(w) {
  return {
    target: Math.max(0, Number(localStorage.getItem("budget") ?? 50) || 0),
    spent: Math.max(0, Number(localStorage.getItem("spent:" + key(w))) || 0),
  };
}

function budgetSummary(w) {
  const { target, spent } = budgetValues(w);
  const progress = Math.min(
    100,
    target ? (spent / target) * 100 : spent ? 100 : 0,
  );
  return (
    '<section class="summary budget-summary" aria-label="Bilan de la semaine">' +
    "<small>Budget restant</small><strong>" +
    (target - spent).toFixed(2) +
    " €</strong>" +
    '<div class="progress" aria-hidden="true"><span style="width:' +
    progress +
    '%"></span></div>' +
    '<dl class="budget-figures"><div><dt>Dépenses réelles</dt><dd>' +
    spent.toFixed(2) +
    " €</dd></div><div><dt>Budget cible</dt><dd>" +
    target.toFixed(2) +
    " €</dd></div></dl></section>"
  );
}
let cookingIndex = 0;
let cookTimer = null;
let cookDeadline = 0;
let cookRemaining = 0;
let cookExpired = false;
let cookActions = new Set();
let recipeChecks = new Set();
let recipeOrigin = null;

function refreshCookTimer() {
  if (cookDeadline) {
    cookRemaining = Math.max(0, Math.ceil((cookDeadline - Date.now()) / 1000));
    if (!cookRemaining) {
      clearInterval(cookTimer);
      cookTimer = null;
      cookDeadline = 0;
      cookExpired = true;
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
}

function resetCookTimer() {
  stopCookTimer();
  cookRemaining = 0;
  cookExpired = false;
  refreshCookTimer();
}

function runCookTimer(seconds) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 359999) return;
  resetCookTimer();
  cookDeadline = Date.now() + seconds * 1000;
  cookTimer = setInterval(refreshCookTimer, 250);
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
    photo(dishPhotos[id]) +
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

function startCooking(id) {
  cookingIndex = 0;
  cookActions = new Set();
  resetCookTimer();
  cookingScreen(id);
}

function cookingScreen(id) {
  setView("cook");
  const steps = COOK_STEPS[id];
  const i = cookingIndex;
  const { actions, ingredients } = steps[i];
  const last = i === steps.length - 1;
  app.innerHTML =
    recipeHero(id, "recipe(" + id + ")", "Retour à la recette", true) +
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
    (last ? "recipe(" + id + ")" : "cookingIndex++;cookingScreen(" + id + ")") +
    '">' +
    (last ? "تمّ" : "التالي") +
    "</button></div></section>";
  app.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    runCookTimer(app.querySelector("#cook-minutes").valueAsNumber * 60);
  };
  app.querySelectorAll("[data-action]").forEach((input) => {
    input.onchange = () =>
      updateCheck(cookActions, input.dataset.action, input.checked);
  });
  refreshCookTimer();
  focusScreen();
}

function updateCheck(set, key, checked) {
  if (checked) set.add(key);
  else set.delete(key);
}

function recipeTitle(recipe) {
  return recipe.name.replace(/\p{Extended_Pictographic}/gu, "").trim();
}

function recipeBody(source) {
  let mode = "intro";
  let step = 0;
  let check = 0;
  let tiles = [];
  const parts = [];
  const heading =
    /^(المقادير[^:：]*|طريقة التحضير|التحضير|طريقة الطياب|التوابل|خلطة التوابل|التتبيلة|التغليف الكريسبي|صوص[^:：]*|نصائح[^:：]*|تنبيهات الحلال|ملاحظات الحلال|الحفظ|التقديم|القلي)\s*[:：]\s*(.*)$/;
  const instruction =
    /^(اخلط|حط|سخّن|قص|غطّ|زيد|ذوّب|فوّح|طيّب|اغسل|ادهن|تبّل|اسلق|قلّي|حمّر|اخفق|رشّ|اترك|اقْلِ|جهّز|صبّ|اغلي|قطّع)/;
  function checkbox() {
    const index = String(check++);
    return (
      '<input type="checkbox" data-recipe-check="' +
      index +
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
    for (const text of line.split(/[؛;]|[،,](?!\d)/)) {
      const value = text.trim();
      if (!value) continue;
      tiles.push(
        '<label class="recipe-check ingredient">' +
          photo(ingredientPhoto(value)) +
          "<bdi>" +
          esc(value) +
          "</bdi>" +
          checkbox() +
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
        checkbox() +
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

function closeRecipe() {
  const origin = recipeOrigin;
  recipeOrigin = null;
  render();
  if (origin) {
    window.scrollTo(0, origin.scroll);
    document
      .querySelectorAll("[data-open-recipe]")
      [origin.index]?.focus({ preventScroll: true });
  }
}

function recipe(id) {
  stopCookTimer();
  if (!app.dataset.view) {
    recipeOrigin = {
      scroll: window.scrollY,
      index: [...app.querySelectorAll("[data-open-recipe]")].indexOf(
        document.activeElement,
      ),
    };
    recipeChecks = new Set();
  }
  setView("recipe");
  const r = get(id);
  app.innerHTML =
    recipeHero(id, "closeRecipe()", "Retour") +
    '<section class="recipe-detail"><small>وصفة <bdi>' +
    id +
    " / " +
    R.length +
    "</bdi></small>" +
    '<h1 tabindex="-1"><bdi>' +
    esc(recipeTitle(r)) +
    "</bdi></h1>" +
    metrics(id, r.body.split(/(?:^|\n)(?:المقادير|خلطة التوابل)/, 1)[0]) +
    '<div class="recipe-body">' +
    recipeBody(r.body) +
    "</div></section>" +
    '<div class="cook-dock"><button class="cook-launch" onclick="startCooking(' +
    id +
    ')">' +
    icon("steam") +
    " Start Cooking</button></div>";
  app.querySelectorAll("[data-recipe-check]").forEach((input) => {
    input.onchange = () =>
      updateCheck(recipeChecks, input.dataset.recipeCheck, input.checked);
  });
  focusScreen();
}

const recipeCategories = {
  all: ["الكل", "grid"],
  breakfast: ["فطور", "steam", [27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37]],
  chicken: ["دجاج", "steam", [1, 3, 5, 6, 7, 10, 11, 13, 14, 15, 21, 24]],
  meat: ["لحم", "stock", [2, 12, 16, 17, 18, 22]],
  fish: ["سمك", "fish", [4, 19, 20, 25]],
  other: ["أخرى", "grid", [8, 9, 23, 26]],
};
let recipeFilter = "all";
let recipeQuery = "";

function filterRecipes(category) {
  recipeFilter = category;
  app.querySelectorAll(".recipe-filters button").forEach((button) => {
    const active = button.dataset.cat === category;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const query = recipeQuery.trim().toLowerCase();
  const order = [1, 32, 13, 18];
  const recipes = [
    ...order.map(get),
    ...R.filter((r) => !order.includes(r.id)),
  ];
  app.querySelector("#recipeGrid").innerHTML =
    recipes
      .filter(
        (r) =>
          (category === "all" ||
            recipeCategories[category][2].includes(r.id)) &&
          r.name.toLowerCase().includes(query),
      )
      .map(
        (r) =>
          '<button class="gallery-card" data-open-recipe onclick="recipe(' +
          r.id +
          ')">' +
          photo(dishPhotos[r.id]) +
          '<span class="gallery-title"><bdi>' +
          esc(recipeTitle(r)) +
          "</bdi></span>" +
          metrics(r.id) +
          "</button>",
      )
      .join("") || '<p role="status">ما فماش وصفات</p>';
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
    '</div><div class="recipe-grid" id="recipeGrid"></div>'
  );
}

function totals(w) {
  let t = {};
  for (let i = 0; i < 7; i++) {
    let d = add(w, i);
    for (let [slot, id] of [
      ["breakfast", meals(d)[0]],
      ["dinner", dinner(d)],
    ])
      if (!cooked(d, slot)) for (let [k, q] of ING[id]) t[k] = (t[k] || 0) + q;
  }
  return t;
}
function stock(k) {
  return Math.max(0, Number(localStorage.getItem("stock:" + k)) || 0);
}
function need(k, q) {
  return Math.max(0, q - stock(k));
}
function cost(t) {
  return Object.entries(t).reduce((sum, [k, q]) => {
    let c = CATALOG[k];
    return sum + (need(k, q) * c[3]) / (["g", "ml"].includes(c[1]) ? 1000 : 1);
  }, 0);
}
function fmt(n) {
  return Number(n.toFixed(2));
}
function cookedKey(d, slot) {
  return "cooked:" + key(d) + ":" + slot;
}
function cooked(d, slot) {
  return localStorage.getItem(cookedKey(d, slot)) !== null;
}
function toggleCook(slot, id, on) {
  let k = cookedKey(date, slot),
    old = localStorage.getItem(k);
  if (on && old === null) {
    let used = ING[id].map(([item, q]) => [item, Math.min(stock(item), q)]);
    for (let [item, q] of used)
      localStorage.setItem("stock:" + item, stock(item) - q);
    localStorage.setItem(k, JSON.stringify({ id, used }));
  } else if (!on && old !== null) {
    for (let [item, q] of JSON.parse(old).used)
      localStorage.setItem("stock:" + item, stock(item) + q);
    localStorage.removeItem(k);
  }
  render();
  app
    .querySelector('[data-slot="' + slot + '"]')
    ?.focus({ preventScroll: true });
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

function goTo(next) {
  tab = next;
  render();
  window.scrollTo(0, 0);
  nav.querySelector("[aria-current]")?.focus({ preventScroll: true });
}

function moveWeek(offset) {
  date = add(date, offset);
  render();
  app
    .querySelector('[data-week="' + offset + '"]')
    ?.focus({ preventScroll: true });
}

function weekNav() {
  return (
    '<div class="week-nav"><button data-week="-7" onclick="moveWeek(-7)">الأسبوع السابق</button>' +
    '<button data-week="7" onclick="moveWeek(7)">الأسبوع التالي</button></div>'
  );
}

function mealCard(id, label, slot) {
  const checked =
    slot !== "lunch" &&
    '<label><input type="checkbox" ' +
      (cooked(date, slot) ? "checked" : "") +
      ' data-slot="' +
      slot +
      '" onchange="toggleCook(this.dataset.slot,' +
      id +
      ',this.checked)"> طيّبتها</label>';
  return (
    '<article class="meal">' +
    photo(dishPhotos[id]) +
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
    "</div></article>"
  );
}

function mealCards() {
  return meals(date)
    .map((id, index) => mealCard(id, mealLabels[index], mealSlots[index]))
    .join("");
}

function selectDate(value) {
  if (!value) return;
  date = new Date(value + "T12:00:00");
  render();
  app
    .querySelector("[aria-pressed=true], input[type=date]")
    ?.focus({ preventScroll: true });
}

function changeDinner() {
  if (cooked(date, "dinner")) return;
  localStorage.setItem(
    "meal:" + key(date),
    dinners[mod(dinners.indexOf(dinner(date)) + 1, dinners.length)],
  );
  render();
  app.querySelector(".change-dinner")?.focus({ preventScroll: true });
}

function todayScreen() {
  return (
    '<div class="date-bar"><input type="date" dir="ltr" aria-label="Date du menu" value="' +
    key(date) +
    '" onchange="selectDate(this.value)"></div>' +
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
    weekNav() +
    '<div class="days" dir="ltr">' +
    labels
      .map((label, index) => {
        const day = add(w, index);
        const active = key(day) === key(date);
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

function updateShopping(input) {
  localStorage.setItem(input.dataset.key, input.checked ? input.value : "");
  app.querySelector(".shopping-progress").outerHTML = shoppingProgress(
    week(date),
  );
}

function courses(w) {
  const shopping = totals(w);
  const groups = {};
  for (const [item, quantity] of Object.entries(shopping)) {
    const info = CATALOG[item];
    (groups[info[2]] ??= []).push([item, quantity, info]);
  }
  return (
    '<div dir="ltr" lang="fr"><div class="quicklinks"><button onclick="goTo(5)">Stock</button>' +
    '<button onclick="goTo(6)">Prix</button></div>' +
    shoppingProgress(w) +
    weekNav() +
    "<h1>Courses — " +
    key(w) +
    "</h1><p>Estimation des quantités consommées : " +
    cost(shopping).toFixed(2) +
    " € (hors épices, emballages et boissons). Vérifier les épices du placard.</p>" +
    Object.entries(groups)
      .map(
        ([group, items]) =>
          "<article><h2>" +
          group +
          "</h2>" +
          items
            .map(([item, quantity, [, unit]]) => {
              const required = need(item, quantity);
              const storageKey = "buy:" + key(w) + ":" + item;
              return (
                '<label class="shopping-row"><input type="checkbox" value="' +
                required +
                '" data-key="' +
                storageKey +
                '" onchange="updateShopping(this)" ' +
                (localStorage.getItem(storageKey) === String(required)
                  ? "checked"
                  : "") +
                "><span>" +
                ingredientLabel(item, true) +
                " — " +
                fmt(required) +
                " " +
                unit +
                "<br><small>Besoin : " +
                fmt(quantity) +
                " · Stock : " +
                fmt(stock(item)) +
                "</small></span>" +
                photo(ingredientPhotos[item]) +
                "</label>"
              );
            })
            .join("") +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}

function saveQuantity(input) {
  const value = Math.max(0, input.valueAsNumber || 0);
  localStorage.setItem(input.dataset.key, value);
  input.value = value;
  if (tab === 4)
    app.querySelector(".budget-summary").outerHTML = budgetSummary(week(date));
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
    '<section dir="ltr" lang="fr"><h1>Stock disponible</h1><p>Quantités à la date des courses. À actualiser chaque semaine.</p>' +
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
  const { target, spent } = budgetValues(w);
  return (
    '<section class="budget-screen" dir="ltr" lang="fr"><h1>Budget</h1>' +
    '<div class="budget-period"><small>Semaine du <time datetime="' +
    key(w) +
    '">' +
    key(w) +
    "</time></small>" +
    weekNav() +
    "</div>" +
    budgetSummary(w) +
    '<article class="budget-fields"><label class="budget-row">Budget cible (€)' +
    quantityField("budget", target) +
    '</label><label class="budget-row">Dépenses réelles (€)' +
    quantityField("spent:" + key(w), spent) +
    "</label></article>" +
    '<article class="budget-estimate"><span>Estimation des ingrédients à acheter</span><strong>' +
    cost(totals(w)).toFixed(2) +
    " €</strong><small>Prix indicatifs, hors épices et conditionnements.</small></article></section>"
  );
}

function profile(w) {
  return (
    '<section class="profile-screen" dir="ltr" lang="fr"><h1>Mon espace</h1>' +
    '<small class="profile-period">Semaine du <time datetime="' +
    key(w) +
    '">' +
    key(w) +
    "</time></small>" +
    budgetSummary(w) +
    '<div class="quicklinks profile-actions"><button onclick="goTo(4)">' +
    icon("budget") +
    ' Budget</button><button onclick="goTo(5)">' +
    icon("stock") +
    " Stock</button></div></section>"
  );
}

function render() {
  stopCookTimer();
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
  const w = week(date);
  switch (tab) {
    case 0:
      app.innerHTML = todayScreen();
      break;
    case 1:
      app.innerHTML = planningScreen(w);
      break;
    case 2:
      app.innerHTML = courses(w);
      break;
    case 3:
      app.innerHTML = recipeGallery();
      app.querySelector("#recipeSearch").oninput = (event) => {
        recipeQuery = event.target.value;
        filterRecipes(recipeFilter);
      };
      filterRecipes(recipeFilter);
      break;
    case 4:
      app.innerHTML = budgetScreen(w);
      break;
    case 5:
      app.innerHTML = inventory();
      break;
    case 6:
      pricesPanel();
      break;
    case 7:
      app.innerHTML = profile(w);
      break;
  }
}

render();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("sw.js").catch(() => {});
function pricesPanel() {
  app.innerHTML =
    '<section lang="fr" dir="ltr"><h2>Comparateur de prix</h2><p>Aucune recherche automatique. Sélectionne un ingrédient puis un magasin.</p><div id="authbox"></div><article><select id="ingredient" aria-label="Ingrédient"></select><select id="retailer" aria-label="Magasin"><option value="leclerc">Leclerc</option><option value="auchan">Auchan</option></select><button id="refreshPrices">Actualiser les prix</button><p id="priceStatus" role="status"></p><div id="priceResults"></div></article></section>';
  const sel = document.querySelector("#ingredient");
  for (const [k, q] of Object.entries(totals(week(date)))) {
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
      status.textContent =
        (data.dabbara?.cache_hit ? "Cache — " : "Recherche — ") +
        (data.dabbara?.fetched_at || "Date inconnue");
      for (const raw of products) {
        const p = GroceryCompare.normalize(raw, retailer),
          q = GroceryCompare.quote(
            p,
            need(k, totals(week(date))[k]),
            CATALOG[k][1],
          );
        if (!q) continue;
        const row = document.createElement("p");
        row.textContent =
          q.title +
          " — " +
          q.packs +
          " paquet(s) : " +
          q.total.toFixed(2) +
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
