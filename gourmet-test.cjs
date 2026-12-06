// Run with Chromium and Playwright installed. Set CHROMIUM_PATH for a system browser.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require("playwright");

const screenshots = process.env.SCREENSHOTS;
const baseline = process.env.BASELINE;
const widths = [360, 390, 430];
const stamp = new Date("2026-12-06T12:00:00Z");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

async function startServer(root) {
  const server = http.createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.join(root, pathname === "/" ? "index.html" : pathname);
    try {
      const data = await fs.readFile(file);
      response.writeHead(200, {
        "Content-Type": types[path.extname(file)],
        "Cache-Control": "no-store",
      });
      response.end(data);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => server.close(),
    setRoot: (next) => {
      root = next;
    },
  };
}

async function capture(page, kind, width, screen) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((image) => image.decode().catch(() => {})),
    ),
  );
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    screen + " overflows at " + width,
  );
  if (!screenshots) return;
  const dir = path.join(screenshots, kind, String(width));
  await fs.mkdir(dir, { recursive: true });
  await page.screenshot({
    path: path.join(dir, screen + ".png"),
    animations: "disabled",
  });
}

async function go(page, name) {
  await page.locator("nav").getByRole("button", { name, exact: true }).click();
}

async function makeContext(browser, width) {
  return browser.newContext({
    viewport: { width, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    timezoneId: "UTC",
  });
}

async function snapshots(browser, url, width, isBaseline) {
  const context = await makeContext(browser, width);
  const page = await context.newPage();
  await page.clock.setFixedTime(stamp);
  await page.goto(url);
  const format = isBaseline ? "before" : "after";
  const save = (name) => capture(page, format, width, name);
  const visit = async (name) => {
    if (isBaseline)
      await page.locator("nav").getByRole("button", { name }).click();
    else await go(page, name);
  };
  await page.locator('input[type="date"]').blur();
  await save("01-today");
  await visit("Planning");
  await save("02-planning");
  await visit("Recettes");
  await save("03-recipes");
  await page.evaluate(() => recipe(32));
  await save("04-recipe");
  await page.locator(".cook-launch").click();
  await save("05-cooking");
  if (!isBaseline) {
    await page.getByRole("button", { name: "التالي" }).click();
    await save("11-cooking-step-2");
  }
  if (await page.locator("nav").isHidden()) {
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    await page.getByRole("button", { name: "Retour", exact: true }).click();
  }
  await visit("Courses");
  await save("06-shopping");
  await page.getByRole("button", { name: "Prix", exact: true }).click();
  await save("10-prices");
  await visit("Profil");
  await save("07-profile");
  await page.getByRole("button", { name: "Budget", exact: true }).click();
  await save("08-budget");
  await visit("Profil");
  await page.getByRole("button", { name: "Stock", exact: true }).click();
  await save("09-stock");
  await context.close();
}

async function verifyUpdate(browser, server) {
  if (!baseline) return;
  const context = await makeContext(browser, 390);
  const page = await context.newPage();
  try {
    server.setRoot(path.resolve(baseline));
    await page.goto(server.url);
    await page.waitForFunction(
      async () =>
        Boolean(navigator.serviceWorker.controller) &&
        (await caches.keys()).includes("dabbara-v5"),
    );
    await page.evaluate(() => localStorage.setItem("budget", "77"));
    server.setRoot(__dirname);
    await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration()).update(),
    );
    await page.waitForFunction(async () => {
      const keys = await caches.keys();
      return keys.includes("dabbara-v6") && !keys.includes("dabbara-v5");
    });
    await page.reload();
    assert.equal(await page.locator("#brand").count(), 1);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("budget")),
      "77",
    );
    console.log("PWA update v5 → v6 passed; localStorage retained");
  } finally {
    server.setRoot(__dirname);
    await context.close();
  }
}

async function verify(url, profile) {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    timezoneId: "UTC",
  });
  try {
    const page = await context.newPage();
    const errors = [];
    const external = [];
    const priceQueries = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, async (route) => {
      const request = route.request();
      external.push(request.url());
      if (request.url().includes("grocery-prices"))
        priceQueries.push(request.postDataJSON().query);
      const payload = request.url().includes("/auth/")
        ? { access_token: "test-token" }
        : { data: { products: [] } };
      await route.fulfill({
        json: payload,
        headers: { "access-control-allow-origin": "*" },
      });
    });
    await page.clock.install({ time: stamp });
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() =>
      Boolean(navigator.serviceWorker.controller),
    );
    assert.equal(await page.locator(".meal").count(), 3);
    await page.keyboard.press("Tab");
    assert(
      await page.evaluate(() =>
        document.activeElement.matches(":focus-visible"),
      ),
    );
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    assert.equal(
      await page.locator(".metrics").first().getAttribute("dir"),
      "ltr",
    );
    assert.equal(await page.locator("input[data-slot]").count(), 2);
    assert(await page.evaluate(() => meals(date)[1] === dinner(add(date, -1))));
    const dateKey = await page.locator('input[type="date"]').inputValue();
    const item = await page.evaluate(() => {
      const [item, used] = ING[meals(date)[0]][0];
      localStorage.setItem("stock:" + item, "999");
      return { item, used };
    });
    const read = (key) =>
      page.evaluate((key) => localStorage.getItem(key), key);
    await page.locator('[data-slot="breakfast"]').check();
    assert.equal(await read("stock:" + item.item), String(999 - item.used));
    await page.locator('[data-slot="breakfast"]').check();
    assert.equal(await read("stock:" + item.item), String(999 - item.used));
    assert(await read("cooked:" + dateKey + ":breakfast"));
    await page.locator('[data-slot="breakfast"]').uncheck();
    assert.equal(await read("stock:" + item.item), "999");
    const lunch = await page.locator(".meal h2").nth(1).textContent();
    const oldDinner = await page.locator(".meal h2").nth(2).textContent();
    await page.locator(".change-dinner").click();
    assert.equal(await page.locator(".meal h2").nth(1).textContent(), lunch);
    assert.notEqual(
      await page.locator(".meal h2").nth(2).textContent(),
      oldDinner,
    );
    const dinnerIngredient = await page.evaluate(() => {
      const [item, used] = ING[meals(date)[2]][0];
      localStorage.setItem("stock:" + item, "999");
      return { item, used };
    });
    await page.locator('[data-slot="dinner"]').check();
    assert.equal(
      await read("stock:" + dinnerIngredient.item),
      String(999 - dinnerIngredient.used),
    );
    assert(await page.locator(".change-dinner").isDisabled());
    await page.reload();
    assert(await page.locator('[data-slot="dinner"]').isChecked());
    assert.equal(
      await read("stock:" + dinnerIngredient.item),
      String(999 - dinnerIngredient.used),
    );
    await page.locator('[data-slot="dinner"]').uncheck();
    assert.equal(await read("stock:" + dinnerIngredient.item), "999");

    await go(page, "Planning");
    await page.locator('[data-week="-7"]').click();
    assert.notEqual(
      await page.locator(".days [aria-pressed=true]").getAttribute("data-date"),
      dateKey,
    );
    await page.locator('[data-week="7"]').click();
    assert.equal(
      await page.locator(".days [aria-pressed=true]").getAttribute("data-date"),
      dateKey,
    );

    await go(page, "Recettes");
    assert.equal(await page.locator(".gallery-card").count(), 37);
    await page.locator('[data-cat="breakfast"]').click();
    assert.equal(await page.locator(".gallery-card").count(), 11);
    await page.locator("#recipeSearch").fill("Croque");
    await page.locator(".gallery-card").click();
    assert(
      await page
        .locator(".cook-launch")
        .evaluate(
          (button) => button.getBoundingClientRect().bottom <= innerHeight,
        ),
    );
    const recipeText = await page.locator(".recipe-detail").innerText();
    assert.equal([...recipeText.matchAll(/390 kcal/g)].length, 1);
    assert.equal([...recipeText.matchAll(/25غ بروتين/g)].length, 1);
    const originalIngredients = await page
      .locator(".ingredient bdi")
      .allTextContents();
    assert(originalIngredients.some((text) => text.includes("50غ jambon")));
    assert(originalIngredients.some((text) => text.includes("35غ جبن")));
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    assert.equal(await page.locator("#recipeSearch").inputValue(), "Croque");
    assert.equal(await page.locator(".gallery-card").count(), 1);
    assert.equal(
      await page.evaluate(() => document.activeElement.className),
      "gallery-card",
    );
    await page.locator("#recipeSearch").fill("");
    await page.locator('[data-cat="all"]').click();

    const stepsByRecipe = await page.evaluate(() => COOK_STEPS);
    let checkedSteps = 0;
    for (let id = 1; id <= 37; id++) {
      await page.locator('.gallery-card[onclick="recipe(' + id + ')"]').click();
      const ingredient = page.locator(".ingredient input").first();
      assert(await ingredient.count(), "no ingredients in recipe " + id);
      await ingredient.check();
      await page.locator(".cook-launch").click();
      const actions = page.locator("[data-action]");
      const next = page.getByRole("button", { name: "التالي" });
      const steps = stepsByRecipe[id];
      assert(steps.length > 1, "recipe " + id + " needs successive steps");

      for (const [index, step] of steps.entries()) {
        assert.equal(
          await page.locator(".cook-progress").getAttribute("aria-valuenow"),
          String(index + 1),
        );
        assert.deepEqual(
          await actions.locator("..").locator("bdi").allTextContents(),
          step.actions,
        );
        assert.deepEqual(
          await page.locator(".cook-ingredients li").allTextContents(),
          step.ingredients,
        );
        assert(!(await actions.first().isChecked()));
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        checkedSteps++;
        if (index === 0) {
          await actions.first().check();
          await next.click();
          await page.getByRole("button", { name: "السابق" }).click();
          assert(await actions.first().isChecked());
        }
        if (index + 1 < steps.length) await next.click();
      }
      await page.getByRole("button", { name: "تمّ", exact: true }).click();
      assert(await ingredient.isChecked());
      await page.getByRole("button", { name: "Retour", exact: true }).click();
    }
    console.log("All 37 recipes and " + checkedSteps + " guided steps passed");

    await page.locator('.gallery-card[onclick="recipe(32)"]').click();
    await page.locator(".cook-launch").click();
    await page.locator("#cook-minutes").fill("1");
    await page.getByRole("button", { name: "Démarrer" }).click();
    await page.clock.fastForward(61_000);
    assert.equal(
      await page.locator("#timer-status").textContent(),
      "Temps écoulé",
    );
    await page.getByRole("button", { name: "Démarrer" }).click();
    await page.getByRole("button", { name: "Arrêter" }).click();
    const stopped = await page.locator("#cook-clock").textContent();
    await page.clock.fastForward(10_000);
    assert.equal(await page.locator("#cook-clock").textContent(), stopped);
    await page.getByRole("button", { name: "Réinitialiser" }).click();
    assert.equal(await page.locator("#cook-clock").textContent(), "0:00");
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    await page.getByRole("button", { name: "Retour", exact: true }).click();

    await go(page, "Courses");
    const coverage = await page.evaluate(() => ({
      catalog: Object.keys(CATALOG).sort(),
      translations: Object.keys(ingredientTranslations).sort(),
      allTunisian: Object.values(ingredientTranslations).every((value) =>
        /\p{Script=Arabic}/u.test(value),
      ),
    }));
    assert.deepEqual(coverage.catalog, coverage.translations);
    assert(coverage.allTunisian);
    assert.equal(
      await page.locator(".shopping-row bdi[dir=rtl]").count(),
      await page.locator(".shopping-row").count(),
    );
    console.log(
      "Translation coverage: " +
        coverage.translations.length +
        "/" +
        coverage.catalog.length +
        " catalog IDs",
    );
    const shopping = page.locator(".shopping-row input").first();
    const shoppingKey = await shopping.getAttribute("data-key");
    await shopping.check();
    assert(
      (await page.locator(".shopping-progress").innerText()).startsWith("1 /"),
    );
    await go(page, "Profil");
    await page.getByRole("button", { name: "Stock", exact: true }).click();
    assert.equal(
      await page.locator(".stock-row bdi[dir=rtl]").count(),
      coverage.catalog.length,
    );
    await page.locator('[data-key="stock:steak"]').fill("123");
    await page.locator('[data-key="stock:steak"]').press("Tab");
    await go(page, "Profil");
    await page.getByRole("button", { name: "Budget", exact: true }).click();
    await page.getByLabel("Budget cible (€)").fill("77");
    await page.getByLabel("Budget cible (€)").press("Tab");
    await page.getByLabel("Dépenses réelles (€)").fill("12");
    await page.getByLabel("Dépenses réelles (€)").press("Tab");
    assert.equal(
      await page.locator(".budget-summary strong").textContent(),
      "65.00 €",
    );
    await page.reload();
    assert(await read(shoppingKey));
    assert.equal(await read("stock:steak"), "123");
    assert.equal(await read("budget"), "77");

    await go(page, "Courses");
    await page.getByRole("button", { name: "Prix", exact: true }).click();
    assert.equal(external.length, 0);
    const options = await page.locator("#ingredient option").allTextContents();
    assert(
      options.length &&
        options.every((option) => /\(.*\p{Script=Arabic}.*\)/u.test(option)),
    );
    const firstId = await page.locator("#ingredient").inputValue();
    const expectedQuery = await page.evaluate((id) => CATALOG[id][0], firstId);
    await page.locator('[name="email"]').fill("fixture@example.test");
    await page.locator('[name="password"]').fill("fixture-password");
    await page.getByRole("button", { name: "Connexion", exact: true }).click();
    await page.getByRole("button", { name: "Déconnexion" }).waitFor();
    assert.equal(
      external.filter((url) => url.includes("grocery-prices")).length,
      0,
    );
    await page.getByRole("button", { name: "Actualiser les prix" }).click();
    await page.getByText("Aucun conditionnement compatible trouvé.").waitFor();
    assert.equal(
      external.filter((url) => url.includes("grocery-prices")).length,
      1,
    );

    assert.deepEqual(priceQueries, [expectedQuery]);

    const manifest = await page.evaluate(async () =>
      (await fetch("manifest.json")).json(),
    );
    assert.equal(manifest.display, "standalone");
    assert.deepEqual(
      manifest.icons.map((icon) => icon.sizes),
      ["192x192", "512x512"],
    );
    const cdp = await context.newCDPSession(page);
    const installability = await cdp.send("Page.getInstallabilityErrors");
    assert.deepEqual(installability.installabilityErrors, []);
    await context.setOffline(true);
    await page.reload();
    await go(page, "Recettes");
    await page.locator('.gallery-card[onclick="recipe(32)"]').click();
    const image = page.locator(".hero img");
    assert(
      await image.evaluate((img) =>
        img.decode().then(() => img.naturalWidth > 0),
      ),
    );
    assert.equal(await read("budget"), "77");
    await page.locator(".cook-launch").click();
    assert.equal(await page.locator(".cook-ingredients li").count(), 2);
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    await image.evaluate((img) => {
      img.src = "./missing-image.webp";
    });
    await image.waitFor({ state: "detached" });
    assert(await page.locator(".hero .photo svg").isVisible());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const server = await startServer(__dirname);
  const before = baseline && (await startServer(path.resolve(baseline)));
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "dabbara-pwa-"));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    for (const width of widths) {
      if (before) await snapshots(browser, before.url, width, true);
      await snapshots(browser, server.url, width, false);
      console.log(
        "Mobile screenshots and overflow checks passed at " + width + " px",
      );
    }
    await verifyUpdate(browser, server);
    await verify(server.url, profile);
    console.log(
      "37 recipes, cooking, stock, planning, shopping, budget, mocked prices, installability and offline checks passed",
    );
  } finally {
    await browser?.close();
    server.close();
    before?.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
