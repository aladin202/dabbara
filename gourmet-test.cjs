// Run with Chromium and Playwright installed. Set CHROMIUM_PATH for a system browser.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require("playwright");

const screenshots = process.env.SCREENSHOTS;
const baseline = process.env.BASELINE;
const migrations = Object.fromEntries(
  [4, 5, 6, 7].map((version) => [version, process.env["PWA_V" + version]]),
);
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
  ".txt": "text/plain; charset=utf-8",
};

async function startServer(root) {
  const faults = new Map();
  const faultHits = new Map();
  const server = http.createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (faults.has(pathname)) {
      const fault = faults.get(pathname);
      faultHits.set(pathname, (faultHits.get(pathname) ?? 0) + 1);
      if (fault === "disconnect") {
        request.socket.destroy();
        return;
      }
      response.writeHead(fault, {
        "Content-Type": "text/javascript",
        "Cache-Control": "no-store",
      });
      response.end(
        fault === 200 ? 'throw new Error("Unexpected release");' : "",
      );
      return;
    }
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
    faults,
    faultHits,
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

async function verifyUpdate(browser, server, version, previous) {
  const context = await makeContext(browser, 390);
  let page = await context.newPage();
  let stage = "initialisation";
  let shellHitsBefore = null;
  let referenceState = null;
  const attempts = [];
  const readWorkerState = () => page.evaluate(async () => {
    const workers = navigator.serviceWorker;
    const registration = await workers?.getRegistration();
    return {
      url: location.href,
      origin: location.origin,
      controller: workers?.controller?.state ?? null,
      scope: registration?.scope ?? null,
      controllerScript: workers?.controller?.scriptURL ?? null,
      activeScript: registration?.active?.scriptURL ?? null,
      active: registration?.active?.state ?? null,
      waiting: registration?.waiting?.state ?? null,
      installing: registration?.installing?.state ?? null,
      caches: await caches.keys(),
    };
  }).catch((error) => ({ unavailable: error.message }));

  try {
    let oldCache = "dabbara-v" + version;
    if (version === "7") {
      const worker = await fs.readFile(path.join(previous, "sw.js"), "utf8");
      const release = worker.match(/const RELEASE = "([^"]+)"/);
      assert(release, "V7 baseline must include a release fingerprint");
      oldCache += "-" + release[1];
    }
    server.setRoot(path.resolve(previous));
    await page.clock.setFixedTime(stamp);
    await page.goto(server.url);
    // The initial page need not be claimed by the first installation.
    const readyBy = Date.now() + 10_000;
    do {
      referenceState = await readWorkerState();
      if (referenceState.active === "activated" && referenceState.caches?.includes(oldCache)) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    } while (Date.now() < readyBy);
    assert.equal(referenceState.active, "activated", "The reference worker must finish installing");
    assert(referenceState.caches?.includes(oldCache), "The reference cache must exist before fault injection");
    if (referenceState.controller !== "activated") await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
    const referenceController = await page.evaluateHandle(() => navigator.serviceWorker.controller);
    referenceState = await readWorkerState();
    assert.equal(referenceState.controller, "activated", "The reference worker must control the page before fault injection");
    assert.equal(referenceState.active, "activated");
    const expected = await page.evaluate(() => {
      const d = new Date(2026, 11, 6, 12);
      const w = week(d);
      localStorage.setItem("stock:chicken", "473.5");
      localStorage.setItem("stock:rice", "110");
      localStorage.setItem("stock:egg", "6");
      localStorage.setItem("budget", "86.50");
      localStorage.setItem("spent:" + key(w), "24.17");
      localStorage.setItem("meal:" + key(d), "13");
      localStorage.setItem("meal:" + key(add(d, -1)), "19");
      localStorage.setItem(
        "cooked:" + key(d) + ":breakfast",
        JSON.stringify({
          id: meals(d)[0],
          used: [
            ["bread", 70],
            ["cheese", 35],
          ],
        }),
      );
      localStorage.setItem(
        "cooked:" + key(add(d, -1)) + ":dinner",
        JSON.stringify({
          id: 19,
          used: [
            ["salmon", 210],
            ["potato", 150],
          ],
        }),
      );
      const items = Object.entries(totals(w)).filter(
        ([item, q]) => need(item, q) > 0,
      );
      for (const [item, q] of items.slice(0, 2)) {
        localStorage.setItem(
          "buy:" + key(w) + ":" + item,
          String(need(item, q)),
        );
      }
      return { ...localStorage };
    });
    const readData = () => page.evaluate(() => ({ ...localStorage }));
    const updateWorker = async () => {
      const before = await readWorkerState();
      const hits = server.faultHits.get("/app.js") ?? 0;
      const attempt = { stage, before };
      attempts.push(attempt);
      try {
        const result = await page.evaluate(async () => {
            const registration = await navigator.serviceWorker.getRegistration();
            if (!registration) throw new Error("Inscription du service worker introuvable");
            return new Promise((resolve, reject) => {
              const found = () => {
                const candidate = registration.installing ?? registration.waiting;
                // A rejected candidate can be cleared before Chromium delivers updatefound.
                if (!candidate) return resolve("redundant");
                const check = () => {
                  if (["installed", "redundant"].includes(candidate.state))
                    resolve(candidate.state);
                };
                candidate.addEventListener("statechange", check);
                check();
              };
              registration.addEventListener("updatefound", found, { once: true });
              registration.update().catch((error) => {
                registration.removeEventListener("updatefound", found);
                reject(error);
              });
            });
        });
        attempt.result = result;
        return result;
      } catch (error) {
        attempt.error = error.message;
        throw error;
      } finally {
        attempt.faultyShellRequests = (server.faultHits.get("/app.js") ?? 0) - hits;
        attempt.after = await readWorkerState();
      }
    };

    server.setRoot(__dirname);
    // Each blocked deployment must leave the old controller/cache intact.
    for (const fault of [404, 503, "disconnect", 200]) {
      stage = "rejet du shell " + fault;
      server.faults.set("/app.js", fault);
      const hitsBefore = server.faultHits.get("/app.js") ?? 0;
      shellHitsBefore = hitsBefore;
      let state;
      try {
        state = await updateWorker();
      } catch (error) {
        if (!error.message.includes("with script ('Unknown'): Not found")) throw error;
        // Chromium can reject the request before creating an install candidate.
        // Retry once so the test still verifies a candidate rejected by the fault.
        state = await updateWorker();
      }
      assert.equal(state, "redundant");
      assert((server.faultHits.get("/app.js") ?? 0) > hitsBefore,
        "The rejected install must have requested the faulty shell");
      assert(await page.evaluate((previous) =>
        navigator.serviceWorker.controller === previous && previous?.state === "activated", referenceController),
      "The rejected install must retain the original activated controller");
      assert.deepEqual(await page.evaluate(() => caches.keys()), [oldCache]);
      assert.deepEqual(await readData(), expected);
    }
    shellHitsBefore = null;
    stage = "réouverture hors ligne avant mise à jour";
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.locator('input[type="date"]').count(), 1);
    assert.deepEqual(await readData(), expected);
    await context.setOffline(false);
    server.faults.clear();

    stage = "installation du shell valide";
    assert.equal(await updateWorker(), "installed");
    assert(
      await page.evaluate(async () =>
        Boolean((await navigator.serviceWorker.getRegistration()).waiting),
      ),
    );
    assert((await page.evaluate(() => caches.keys())).includes(oldCache));
    // A write through the old inventory while the new worker is waiting must survive.
    await page.evaluate(() => localStorage.setItem("stock:chicken", "478.5"));
    expected["stock:chicken"] = "478.5";
    assert.deepEqual(await readData(), expected);
    await page.close(); // Let the previous controller release its last client.
    stage = "activation dans un nouvel onglet";
    page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    await page.goto(server.url);
    stage = "contrôle du cache après activation";
    await page.waitForFunction(async (cache) => {
      const keys = await caches.keys();
      return (
        !keys.includes(cache) &&
        keys.some((key) => key.startsWith("dabbara-v7-"))
      );
    }, oldCache);
    assert.deepEqual(await readData(), expected);

    stage = "contrôle du shell après activation";
    server.faults.set("/app.js", 503);
    server.faults.set("/release-check", 404);
    assert.equal(
      (await page.goto(server.url + "/release-check")).status(),
      200,
    );
    await page.locator(".meal").first().waitFor();
    assert.equal(await page.locator(".meal").count(), 3);
    server.faults.set("/release-check", 503);
    assert.equal((await page.reload()).status(), 200);
    await page.locator(".meal").first().waitFor();
    assert.equal(await page.locator(".meal").count(), 3);
    server.faults.set("/app.js", 200);
    const pinnedScript = await page.evaluate(async () =>
      (await fetch("app.js?release=other")).text(),
    );
    assert.equal(
      pinnedScript,
      await fs.readFile(path.join(__dirname, "app.js"), "utf8"),
    );
    const unknownAsset = await page.evaluate(
      async () => (await fetch("missing.js")).status,
    );
    assert.equal(unknownAsset, 404);

    stage = "réouverture hors ligne après activation";
    await page.close();
    await context.setOffline(true);
    page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    await page.goto(server.url);
    assert.deepEqual(await readData(), expected);
    assert(await page.locator('[data-slot="breakfast"]').isChecked());
    assert(
      await page
        .locator(".meal h2")
        .nth(1)
        .textContent()
        .then((name) => name.includes("سلمون")),
    );
    assert(
      await page
        .locator(".meal h2")
        .nth(2)
        .textContent()
        .then((name) => name.includes("بالكاري")),
    );
    await go(page, "Courses");
    assert.equal(await page.locator(".shopping-row input:checked").count(), 2);
    await go(page, "Profil");
    assert.equal(
      await page.locator(".budget-summary strong").textContent(),
      "62.33 €",
    );
    await page.getByRole("button", { name: "Stock", exact: true }).click();
    assert.equal(
      await page.locator('[data-key="stock:chicken"]').inputValue(),
      "478.5",
    );
    assert.deepEqual(await readData(), expected);
    assert.deepEqual(
      await page.evaluate(() => {
        const archive = JSON.parse(Backup.exportData(localStorage));
        const journal = Journal.readArchive(Journal.exportData()).candidate;
        if (journal.values["stock:chicken"] !== archive.entries["stock:chicken"] ||
            Object.keys(journal.receipts).length || journal.events.length)
          throw new Error("La migration doit préserver le dernier stock sans créer de reçu");
        const entries = Backup.read(JSON.stringify({ ...archive, version: 1 }));
        if (JSON.stringify(entries) !== JSON.stringify(Backup.read(JSON.stringify(archive))))
          throw new Error("Les formats 1 et 2 diffèrent sur les données historiques");
        const restored = new Map();
        const destination = {
          getItem: (name) => restored.get(name) ?? null,
          setItem: (name, value) => restored.set(name, value),
        };
        const { additions } = Backup.preview(destination, entries);
        Backup.restore(destination, entries, additions);
        return Object.fromEntries(restored);
      }),
      expected,
    );
    console.log(
      "V" +
        version +
        " → V7: rejected 404, 503, dropped connection and mismatched HTTP 200; exact data (" +
        Object.keys(expected).length +
        " keys), cache fallback and offline reopen passed",
    );
  } catch (error) {
    const browserState = await readWorkerState();
    const diagnostics = {
      version, stage, referenceState, attempts, browserState,
      ...(shellHitsBefore === null ? {} : {
        faultyShellRequests: (server.faultHits.get("/app.js") ?? 0) - shellHitsBefore,
      }),
    };
    throw new Error("Échec du test de migration " + JSON.stringify(diagnostics), { cause: error });
  } finally {
    server.faults.clear();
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
    page.on("dialog", (dialog) => dialog.accept());
    const errors = [];
    const external = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, async (route) => {
      external.push(route.request().url());
      await route.abort();
    });
    await page.clock.install({ time: stamp });
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() =>
      Boolean(navigator.serviceWorker.controller),
    );
    await page.locator(".meal").first().waitFor();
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
    const item = await page.evaluate(async () => {
      const [item, used] = get(meals(date)[0]).ingredients[0];
      await Journal.commit("recount", key(date), { ingredient: item, quantity: 999 });
      return { item, used };
    });
    const read = (key) => page.evaluate((key) => Journal.value(key), key);
    await page.locator('[data-slot="breakfast"]').check();
    await page.waitForFunction(() => Journal.preparation(key(date), "breakfast"));
    assert.equal(await read("stock:" + item.item), String(999 - item.used));
    await page.locator('[data-slot="breakfast"]').check();
    await page.waitForFunction(() => Journal.preparation(key(date), "breakfast"));
    assert.equal(await read("stock:" + item.item), String(999 - item.used));
    assert(await read("cooked:" + dateKey + ":breakfast"));
    await page.locator('[data-slot="breakfast"]').uncheck();
    await page.waitForFunction(() => !Journal.preparation(key(date), "breakfast"));
    assert.equal(await read("stock:" + item.item), "999");
    const lunch = await page.locator(".meal h2").nth(1).textContent();
    const oldDinner = await page.locator(".meal h2").nth(2).textContent();
    await page.locator(".change-dinner").click();
    await page.waitForFunction((old) => document.querySelectorAll(".meal h2")[2]?.textContent !== old, oldDinner);
    assert.equal(await page.locator(".meal h2").nth(1).textContent(), lunch);
    assert.notEqual(
      await page.locator(".meal h2").nth(2).textContent(),
      oldDinner,
    );
    const dinnerIngredient = await page.evaluate(async () => {
      const [item, used] = get(meals(date)[2]).ingredients[0];
      await Journal.commit("recount", key(date), { ingredient: item, quantity: 999 });
      return { item, used };
    });
    await page.locator('[data-slot="dinner"]').check();
    await page.waitForFunction(() => Journal.preparation(key(date), "dinner"));
    assert.equal(
      await read("stock:" + dinnerIngredient.item),
      String(999 - dinnerIngredient.used),
    );
    assert(await page.locator(".change-dinner").isDisabled());
    await page.reload();
    await page.locator('[data-slot="dinner"]:checked').waitFor();
    assert(await page.locator('[data-slot="dinner"]').isChecked());
    assert.equal(
      await read("stock:" + dinnerIngredient.item),
      String(999 - dinnerIngredient.used),
    );
    await page.locator('[data-slot="dinner"]').uncheck();
    await page.waitForFunction(() => !Journal.preparation(key(date), "dinner"));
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

    const stepsByRecipe = await page.evaluate(() => Object.fromEntries(R.map((r) => [r.id, r.steps])));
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

    await page.locator('.gallery-card[onclick="recipe(13)"]').click();
    await page.locator(".cook-launch").click();
    const next = page.getByRole("button", { name: "التالي" });
    await next.click();
    assert(
      (await page.locator(".cook-ingredients").innerText()).includes(
        "150غ روز",
      ),
    );
    await page.locator("#cook-minutes").fill("10");
    await page.getByRole("button", { name: "Démarrer" }).click();
    await page.clock.fastForward(120_000);
    await next.click();
    assert(
      (await page.locator(".cook-stage").innerText()).includes(
        "بالتوازي مع الروز",
      ),
    );
    assert.match(
      await page.locator("#cook-clock").textContent(),
      /^8:00$|^7:59$/,
    );
    // Jump wall-clock time without executing interval callbacks, then return to the page.
    const now = await page.evaluate(() => Date.now());
    await page.clock.setSystemTime(now + 240_000);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    assert.match(
      await page.locator("#cook-clock").textContent(),
      /^4:00$|^3:59$/,
    );
    await page.getByRole("button", { name: "السابق" }).click();
    assert.match(
      await page.locator("#cook-clock").textContent(),
      /^4:00$|^3:59$/,
    );
    await page.clock.fastForward(241_000);
    await next.click();
    assert.equal(
      await page.locator("#timer-status").textContent(),
      "Temps écoulé",
    );
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    console.log(
      "Curry timer passed: rice → parallel chicken → rice, suspended callbacks, expiration retained",
    );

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
    await page.locator(".shopping-progress").filter({ hasText: "1 /" }).waitFor();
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
    await page.getByRole("button", { name: "Confirmer la cible de la semaine" }).click();
    await page.locator("#budget-status").filter({ hasText: "Budget mis à jour" }).waitFor();
    await page.getByLabel("Dépenses réelles (€)").fill("12");
    await page.getByRole("button", { name: "Enregistrer la saisie manuelle" }).click();
    await page.locator(".budget-summary strong").filter({ hasText: "65.00 €" }).waitFor();
    assert.equal(
      await page.locator(".budget-summary strong").textContent(),
      "65.00 €",
    );
    await page.reload();
    await page.locator(".budget-summary").waitFor();
    assert(await read(shoppingKey));
    assert.equal(await read("stock:steak"), "123");
    assert.equal(await page.evaluate(() => Journal.budget(key(week(period))).target.amountCents), 7700);

    await go(page, "Courses");
    await page.getByRole("button", { name: "Prix", exact: true }).click();
    assert.equal(external.length, 0);
    const options = await page.locator("#ingredient option").allTextContents();
    assert(
      options.length &&
        options.every((option) => /\(.*\p{Script=Arabic}.*\)/u.test(option)),
    );
    assert.equal(await page.locator("#priceLogin").count(), 0);
    assert.equal(await page.locator("#priceResults p").count(), 0);
    await page.getByRole("button", { name: "Actualiser les prix" }).click();
    await page.getByText("Résultats simulés").waitFor();
    assert.match(await page.locator("#priceResults").innerText(), /Exemple fictif/);
    assert.deepEqual(external, []);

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
    assert.equal(await page.evaluate(() => Journal.budget(key(week(period))).target.amountCents), 7700);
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

async function verifyComparatorFixtures(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(url);
    await page.locator(".meal").first().waitFor();
    const results = await page.evaluate(() => {
      const { packSize, normalize, quote, compare } = GroceryCompare;
      const product = normalize({ id: "a", title: "Fixture", pack_size: "3,3 g", price: 2, available: true }, "fixture");
      const sizes = ["0 g", "2 × 1,5 pièces", "2 × 0,5 pièces", "300 g / 180 g égoutté", "2 x 3 x 100 g"];
      const exact = quote(product, 9.9, "g");
      const above = quote(product, 9.9001, "g");
      return {
        rejected: sizes.map(packSize), converted: packSize("2 × 250 ml"),
        invalidOffers: [
          { id: "", price: 1 }, { id: true, price: 1 }, { id: "a", price: true },
          { id: "a", price: [1] }, { id: "a", price: "1.001" },
        ].map((offer) => normalize({ title: "Fixture", pack_size: "250 g", ...offer }, "fixture")),
        decimalPrice: quote(normalize({ id: " b ", title: "Fixture", pack_size: "250 g", price: "0,29", available: true },
          "fixture"), 750, "g").totalCents,
        exact: [exact.packs, exact.totalCents, exact.remainder],
        above: [above.packs, above.totalCents, above.remainder],
        withoutApproval: compare([product], 9.9, "g", []).length,
        withApproval: compare([product], 9.9, "g", ["fixture:a"]).length,
      };
    });
    assert.deepEqual(results, {
      rejected: [null, null, null, null, null], converted: { quantity: 500, unit: "ml" },
      invalidOffers: [null, null, null, null, null], decimalPrice: 87,
      exact: [3, 600, 0], above: [4, 800, 3.2999], withoutApproval: 0, withApproval: 1,
    });
    await go(page, "Courses");
    await page.getByRole("button", { name: "Prix", exact: true }).click();
    await page.locator("#ingredient").selectOption("chicken");
    await page.evaluate(() => {
      GroceryAPI.search = async () => ({ data: { products: [
        null, false, [],
        { id: "invalid-pack", title: "Format objet", pack_size: { toString: null }, price: 1, available: true },
        { id: "invalid-title", title: { toString: null }, pack_size: "100 kg", price: 1, available: true },
        { id: "missing-title", pack_size: "100 kg", price: 1, available: true },
        { id: "fixture-max", title: "Offre valide", pack_size: "100 kg",
          price: "90071992547409.82", available: true },
      ] } });
    });
    await page.getByRole("button", { name: "Actualiser les prix" }).click();
    const offer = page.locator("#priceResults p");
    await offer.waitFor();
    assert.equal(await offer.count(), 1);
    assert.match(await offer.innerText(), /Offre valide.*90071992547409\.82 €/);
    console.log("Comparator fixtures: discrete quantities, exact decimal packs and approval passed");
  } finally {
    await context.close();
  }
}

async function verifyMonthlyBudget(browser, url) {
  const context = await makeContext(browser, 360);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(url + "/#budget?semaine=2026-12-26");
    const month = page.locator("#budget-month");
    await month.waitFor();
    await page.evaluate(async () => {
      const receipt = (day, id, totalCents) => Journal.commit("purchase", day, {
        lines: [{ ingredient: "egg", quantity: 2, totalCents }],
      }, id);
      await receipt("2026-12-31", "dec-receipt", 1500);
      await receipt("2027-01-01", "jan-receipt", 2300);
      await receipt("2027-01-01", "unknown-receipt", null);
      await Journal.commit("preference", "2026-12-26", { name: "spent:2026-12-26", value: "80" });
      await Journal.commit("purchaseCorrection", "2026-12-31", {
        receiptId: "dec-receipt", expectedRevision: "dec-receipt", reason: "Correction",
        lines: [{ ingredient: "egg", quantity: 2, totalCents: 1700 }],
      });
    });
    await page.reload();
    const report = page.locator("#budget-month-result");
    assert.match(await report.innerText(), /17\.00 €/);
    assert.match(await report.innerText(), /80\.00 €/);
    assert.doesNotMatch(await report.innerText(), /23\.00 €/);
    await month.fill("2027-01");
    assert.match(await report.innerText(), /23\.00 €/);
    assert.match(await report.innerText(), /80\.00 €/);
    assert.match(await report.innerText(), /prix des reçus sont inconnus/);
    assert.doesNotMatch(await report.innerText(), /17\.00 €/);
    await page.evaluate(() => Journal.commit("purchaseCorrection", "2027-01-01", {
      receiptId: "jan-receipt", expectedRevision: "jan-receipt", reason: "Annulation", lines: [],
    }));
    await page.reload();
    await month.fill("2027-01");
    assert.match(await report.innerText(), /Aucun montant connu/);
    assert.match(await report.innerText(), /total réel du mois est indéterminé/);
    assert.doesNotMatch(await report.locator("strong").innerText(), /0[.,]00/);
    await page.evaluate(() => Journal.commit("purchase", "2027-01-01", {
      lines: [{ ingredient: "egg", quantity: 1, totalCents: 0 }],
    }, "free-receipt"));
    await page.reload();
    await month.fill("2027-01");
    assert.match(await report.innerText(), /Sous-total des montants connus/);
    assert.equal(await report.locator("strong").innerText(), "0.00 €");
    await capture(page, "after", 360, "14-monthly-budget");
    console.log("Monthly budget: local purchase dates, crossing weeks, cancellations and unknown prices passed");
  } finally {
    await context.close();
  }
}

async function verifyWeeklyBudget(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    await page.goto(url + "/#budget?semaine=2026-12-05");
    await page.locator("#budget-target").waitFor();
    const target = page.getByLabel("Budget cible (€)", { exact: true });
    const remaining = page.locator(".budget-summary strong");
    await target.fill("150");
    await page.getByRole("button", { name: "Confirmer la cible de la semaine" }).click();
    await remaining.filter({ hasText: "150.00 €" }).waitFor();
    await page.getByLabel("Défaut des nouvelles semaines (€)").fill("123");
    await page.getByRole("button", { name: "Enregistrer le défaut" }).click();
    await page.locator("#budget-status").filter({ hasText: "Budget mis à jour" }).waitFor();
    assert.equal(await target.inputValue(), "150.00");
    await page.locator('[data-week="7"]').click();
    assert.equal(await target.inputValue(), "123.00");
    await page.locator('[data-week="-7"]').click();
    assert.equal(await target.inputValue(), "150.00");
    await page.locator('[data-week="-7"]').click();
    assert.equal(await target.inputValue(), "");
    await page.getByRole("heading", { name: "Simulation au stock actuel" }).waitFor();
    await page.locator('[data-week="7"]').click();
    await page.getByLabel("Dépenses réelles (€)", { exact: true }).fill("100");
    await page.getByRole("button", { name: "Enregistrer la saisie manuelle" }).click();
    await remaining.filter({ hasText: "50.00 €" }).waitFor();
    await page.evaluate(async () => {
      await Journal.commit("purchase", "2026-12-06", {
        lines: [{ ingredient: "egg", quantity: 12, totalCents: 3000 }],
      }, "budget-receipt");
      await Journal.commit("purchase", "2026-12-12", {
        lines: [{ ingredient: "flour", quantity: 500, totalCents: null }],
      }, "following-week");
    });
    await page.reload();
    await remaining.filter({ hasText: "Indéterminé" }).waitFor();
    assert.equal(await page.locator(".budget-receipt").count(), 1);
    await page.getByText("Rapprocher la saisie et les reçus").click();
    await page.locator('[name="included-0"]').fill("30.00");
    await page.getByLabel("Motif du rapprochement").fill("Déjà inclus");
    await page.getByRole("button", { name: "Confirmer le rapprochement" }).click();
    await remaining.filter({ hasText: "50.00 €" }).waitFor();
    assert.equal(await page.evaluate(() => Journal.value("stock:egg")), "12");
    await page.locator(".budget-receipt summary").click();
    await page.locator('[data-correct] [name="price-0"]').fill("25.00");
    await page.getByLabel("Motif de correction").fill("Prix du ticket vérifié");
    await page.getByRole("button", { name: "Enregistrer la correction" }).click();
    await remaining.filter({ hasText: "Indéterminé" }).waitFor();
    assert.equal(await page.evaluate(() => Journal.value("stock:egg")), "12");
    await page.locator(".budget-receipt summary").click();
    assert.match(await page.locator(".budget-revisions").innerText(), /Prix du ticket vérifié/);
    await capture(page, "after", 390, "13-budget-history");
    await page.getByText("Rapprocher la saisie et les reçus").click();
    await page.locator('[name="included-0"]').fill("25.00");
    await page.getByLabel("Motif du rapprochement").fill("Montant du reçu corrigé");
    await page.getByRole("button", { name: "Confirmer le rapprochement" }).click();
    await remaining.filter({ hasText: "50.00 €" }).waitFor();
    await page.locator(".budget-receipt summary").click();
    await page.locator('[name="remove-0"]').check();
    await page.getByLabel("Motif de correction").fill("Achat annulé");
    await page.getByRole("button", { name: "Enregistrer la correction" }).click();
    await remaining.filter({ hasText: "Indéterminé" }).waitFor();
    const cancelled = await page.evaluate(() => Journal.exportData());
    await page.reload();
    await remaining.filter({ hasText: "Indéterminé" }).waitFor();
    assert.equal(await page.evaluate(() => Journal.exportData()), cancelled);
    await page.getByText("Rapprocher la saisie et les reçus").click();
    await page.getByLabel("Motif du rapprochement").fill("La saisie seule reste valable");
    await page.getByRole("button", { name: "Confirmer la saisie seule" }).click();
    await remaining.filter({ hasText: "50.00 €" }).waitFor();
    const confirmed = await page.evaluate(() => ({
      archive: Journal.exportData(), stock: Journal.value("stock:egg"),
      residual: Journal.budget("2026-12-05").residualCents,
    }));
    assert.equal(confirmed.stock, "0");
    assert.equal(confirmed.residual, 10000);
    assert.equal(JSON.parse(confirmed.archive).commands.length, JSON.parse(cancelled).commands.length + 1);
    await page.reload();
    await remaining.filter({ hasText: "50.00 €" }).waitFor();
    assert.equal(await page.evaluate(() => Journal.exportData()), confirmed.archive);
    await page.locator('[data-week="7"]').click();
    assert.equal(await page.locator(".budget-receipt summary").count(), 1);
    assert.match(await page.locator(".budget-receipt summary").innerText(), /Prix inconnu/);
    assert.equal(await remaining.innerText(), "Indéterminé");
    await context.setOffline(true);
    await page.reload();
    await page.locator(".budget-receipt summary").waitFor();
    assert.equal(await remaining.innerText(), "Indéterminé");
    console.log("Weekly budget: fixed targets, unknown history, receipt date, reconciliation, corrections and offline passed");
  } finally {
    await context.close();
  }
}

async function verifyStaleBudget(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const budgetUrl = url + "/#budget?semaine=2026-12-05";
    const first = await context.newPage();
    await first.clock.setFixedTime(stamp);
    await first.goto(budgetUrl);
    await first.locator("#budget-manual").waitFor();
    await first.evaluate(async () => {
      await Journal.commit("preference", "2026-12-05", { name: "spent:2026-12-05", value: "100" });
      await Journal.commit("purchase", "2026-12-06", {
        lines: [{ ingredient: "egg", quantity: 12, totalCents: 3000 }],
      }, "stale-budget-receipt");
    });
    await first.reload();
    await first.getByText("Rapprocher la saisie et les reçus").click();
    await first.locator('[name="included-0"]').fill("30");
    await first.getByLabel("Motif du rapprochement").fill("Inclus dans les 100 €");

    const second = await context.newPage();
    await second.clock.setFixedTime(stamp);
    await second.goto(budgetUrl);
    await second.getByLabel("Dépenses réelles (€)", { exact: true }).fill("120");
    await second.getByRole("button", { name: "Enregistrer la saisie manuelle" }).click();
    await second.locator("#budget-status").filter({ hasText: "Budget mis à jour" }).waitFor();
    const before = await second.evaluate(() => Journal.exportData());
    await first.getByRole("button", { name: "Confirmer le rapprochement" }).click();
    await first.locator("#budget-status").filter({ hasText: "La saisie manuelle a changé" }).waitFor();
    assert.equal(await first.evaluate(() => Journal.exportData()), before);
    assert.equal(await first.getByLabel("Dépenses réelles (€)", { exact: true }).inputValue(), "120.00");
    assert.equal(await first.locator(".budget-summary strong").innerText(), "Indéterminé");
    await first.reload();
    await first.locator("#budget-manual").waitFor();
    assert.equal(await first.evaluate(() => Journal.exportData()), before);
    assert.equal(await first.locator(".budget-summary strong").innerText(), "Indéterminé");
    console.log("Stale budget reconciliation: reloaded current manual amount, no journal write");
  } finally {
    await context.close();
  }
}

async function verifyJournalUpdate(browser, server, previous) {
  const releasePattern = /const RELEASE = "([^"]+)"/;
  const [oldWorkerSource, newWorkerSource] = await Promise.all(
    [previous, __dirname].map((root) => fs.readFile(path.join(root, "sw.js"), "utf8")),
  );
  const previousRelease = oldWorkerSource.match(releasePattern)?.[1];
  const candidateRelease = newWorkerSource.match(releasePattern)?.[1];
  assert(previousRelease && candidateRelease, "Les deux versions doivent fournir une empreinte PWA.");
  assert.notEqual(previousRelease, candidateRelease,
    "JOURNAL_BASELINE doit pointer vers une version avec journal et une empreinte PWA différente du candidat.");
  const oldCache = "dabbara-v7-" + previousRelease;
  const context = await makeContext(browser, 390);
  try {
    server.setRoot(previous);
    let page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    await page.goto(server.url);
    await page.locator(".meal").first().waitFor();
    await page.reload();
    await page.locator(".meal").first().waitFor();
    const archive = await page.evaluate(async () => {
      await Journal.commit("purchase", "2026-12-06", {
        lines: [{ ingredient: "egg", quantity: 12, totalCents: 199 }],
      }, "receipt-before-basket");
      return Journal.exportData();
    });

    server.setRoot(__dirname);
    const workerEvent = context.waitForEvent("serviceworker");
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update();
    });
    await page.waitForFunction(async () =>
      Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
    const nextWorker = await workerEvent;
    await page.close();
    // Wait for activation with no in-scope page, so the new navigation cannot pin the old worker again.
    await nextWorker.evaluate((previousName) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        clearInterval(check);
        reject(new Error("L’ancien cache ne s’est pas libéré après fermeture des clients."));
      }, 5000);
      const check = setInterval(async () => {
        if ((await caches.keys()).includes(previousName)) return;
        clearInterval(check);
        clearTimeout(timeout);
        resolve();
      }, 50);
    }), oldCache);
    page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    await page.goto(server.url);
    await page.locator(".meal").first().waitFor();
    assert.equal(await page.evaluate(() => Journal.exportData()), archive);
    assert.equal(await page.evaluate(() => Journal.value("stock:egg")), "12");
    await go(page, "Courses");
    await page.locator("#purchase-basket").waitFor();
    console.log("Journal-enabled V7 update: receipt and stock retained in IndexedDB");
  } finally {
    server.setRoot(__dirname);
    await context.close();
  }
}

async function verifyBasket(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const first = await context.newPage();
    await first.clock.setFixedTime(stamp);
    await first.goto(url);
    await first.locator(".meal").first().waitFor();
    const setup = await first.evaluate(async () => {
      const w = week(date);
      const shopping = totals(w);
      const initial = shopping.egg - 8;
      await Journal.commit("recount", key(date), { ingredient: "egg", quantity: initial });
      return { scope: key(w), initial, offList: Object.keys(CATALOG).find((item) => !(item in shopping)) };
    });
    await go(first, "Courses");
    const eggs = first.locator('[data-key="buy:' + setup.scope + ':egg"]');
    assert.equal(await eggs.inputValue(), "8");
    await eggs.check();
    await first.locator(".shopping-progress").filter({ hasText: "1 /" }).waitFor();
    assert.equal(await first.evaluate((scope) => Journal.draft(scope), setup.scope), null);
    assert.equal(await first.evaluate(() => Journal.value("stock:egg")), String(setup.initial));

    await first.locator('[data-basket-add="egg"]').click();
    const eggLine = first.locator('.basket-line[data-ingredient="egg"]');
    assert.equal(await eggLine.locator("[data-quantity]").inputValue(), "8");
    await eggLine.locator("[data-pack]").fill("12");
    await eggLine.locator("[data-pack-price]").fill("3.50");
    assert.match(await eggLine.locator("[data-line-quote]").innerText(), /1 paquet.*surplus.*4.*3\.50/);
    await eggLine.locator("[data-quantity]").fill("12");

    await first.locator("#basket-extra").selectOption(setup.offList);
    await first.locator("#basket-add").click();
    const extraLine = first.locator('.basket-line[data-ingredient="' + setup.offList + '"]');
    assert.equal(await extraLine.locator("[data-quantity]").inputValue(), "");
    await first.getByRole("button", { name: "Valider les achats" }).click();
    await first.locator("#basket-status").filter({ hasText: "Indiquez la quantité" }).waitFor();
    await extraLine.locator("[data-quantity]").fill("2");
    await extraLine.locator("[data-price]").fill("0");
    await first.locator('[name="purchaseDay"]').fill("2026-12-12");
    await first.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await first.locator("#basket-status").filter({ hasText: "Brouillon enregistré" }).waitFor();
    const saved = await first.evaluate((scope) => Journal.draft(scope), setup.scope);
    assert.equal(saved.purchaseDay, "2026-12-12");
    assert.equal(saved.lines[0].totalCents, null);
    assert.equal(saved.lines[1].totalCents, 0);
    await capture(first, "after", 390, "12-basket");
    await first.reload();
    assert.equal(await eggLine.locator("[data-quantity]").inputValue(), "12");

    const second = await context.newPage();
    await second.clock.setFixedTime(stamp);
    await second.goto(first.url());
    await second.getByRole("button", { name: "Valider les achats" }).waitFor();
    const stale = await context.newPage();
    await stale.addInitScript(() => { globalThis.BroadcastChannel = undefined; });
    await stale.clock.setFixedTime(stamp);
    await stale.goto(first.url());
    await stale.getByRole("button", { name: "Enregistrer le brouillon" }).waitFor();
    await stale.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await stale.locator("#basket-status").filter({ hasText: "Brouillon enregistré" }).waitFor();
    assert.equal(await stale.evaluate((scope) => Journal.draft(scope).revision, setup.scope), saved.revision);
    await Promise.all([first, second].map((page) =>
      page.getByRole("button", { name: "Valider les achats" }).click()));
    await Promise.all([first, second].map((page) =>
      page.locator("#basket-status").filter({ hasText: "Achats enregistrés" }).waitFor()));
    await stale.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await stale.locator("#basket-status").filter({ hasText: "Le brouillon a changé" }).waitFor();
    await stale.close();
    await first.waitForFunction(({ scope }) => Journal.draft(scope) === null, setup);
    await first.evaluate(() => Journal.refresh());
    const result = await first.evaluate(() => {
      const archive = Journal.readArchive(Journal.exportData()).candidate;
      return { stock: Journal.value("stock:egg"), purchases: Object.values(archive.receipts) };
    });
    assert.equal(result.stock, String(setup.initial + 12));
    assert.equal(result.purchases.length, 1);
    assert.equal(result.purchases[0].id, "draft-purchase:" + saved.id);
    assert.equal(result.purchases[0].day, "2026-12-12");
    assert.deepEqual(result.purchases[0].lines.map((line) => line.totalCents), [null, 0]);
    const editedRetry = await second.evaluate(async (draft) => {
      const edited = { ...draft, lines: [{ ...draft.lines[0], quantity: 24 }, ...draft.lines.slice(1)] };
      try {
        await Journal.checkout(edited);
      } catch (error) {
        return error.message;
      }
      return "";
    }, saved);
    assert.match(editedRetry, /Identifiant d.opération déjà utilisé/);
    assert.equal(await first.locator('[data-basket-add="egg"]').count(), 0);
    await first.getByText(/Déjà couverts par le stock/).click();
    assert.match(await first.locator(".shopping-covered").innerText(), /Œufs/);

    const partial = first.locator("[data-basket-add]").first();
    const partialItem = await partial.getAttribute("data-basket-add");
    const prior = await first.evaluate((item) => ({
      before: stock(item), missing: need(item, totals(week(period))[item]),
    }), partialItem);
    await partial.click();
    const partialLine = first.locator('.basket-line[data-ingredient="' + partialItem + '"]');
    await partialLine.locator("[data-quantity]").fill(String(prior.missing / 2));
    await first.getByRole("button", { name: "Valider les achats" }).click();
    await first.locator("#basket-status").filter({ hasText: "Achats enregistrés" }).waitFor();
    assert.equal(await first.evaluate((item) => stock(item), partialItem), prior.before + prior.missing / 2);
    assert(await first.locator('[data-basket-add="' + partialItem + '"]').isVisible());
    console.log("Basket: checkboxes, known packs, unknown/free prices, date, partial purchase and same-draft two-tab checkout passed");
  } finally {
    await context.close();
  }
}

async function verifyCookingResume(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.clock.install({ time: stamp });
    await page.goto(url + "/#recettes/recipe/13");
    const launch = page.getByRole("button", { name: "ابدأ الطياب" });
    await launch.waitFor();
    const journalBefore = await page.evaluate(() => Journal.exportData());
    await launch.click();
    const next = page.getByRole("button", { name: "التالي", exact: true });
    await next.click();
    const action = page.locator("[data-action]").first();
    await action.check();
    await page.getByRole("button", { name: "3 min", exact: true }).click();
    const deadline = await page.evaluate(() => cookDeadline);
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    const restart = page.getByRole("button", { name: "عاود من الأول" });
    await restart.waitFor();
    page.once("dialog", (dialog) => dialog.dismiss());
    await restart.click();
    await page.getByRole("button", { name: "كمّل الطياب" }).click();
    assert.equal(await page.evaluate(() => cookingIndex), 1);
    assert(await action.isChecked());
    await page.clock.setSystemTime(new Date(deadline - 25_000));
    await page.reload();
    await page.waitForFunction(() => cookingIndex === 1 && cookDeadline > 0);
    assert.equal(await page.evaluate(() => cookDeadline), deadline);
    assert(await action.isChecked());
    await page.clock.setSystemTime(new Date(deadline + 1_000));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.equal(await page.locator("#timer-status").textContent(), "Temps écoulé");
    while (await next.count()) await next.click();
    await page.getByRole("button", { name: "تمّ", exact: true }).click();
    await launch.waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem(cookSessionKey(13))), null);
    assert.equal(await page.evaluate(() => Journal.exportData()), journalBefore);
    await launch.click();
    assert.equal(await page.evaluate(() => cookingIndex), 0);
    assert.equal(await page.locator("#cook-clock").textContent(), "0:00");
    await next.click();
    await action.check();
    await page.getByRole("button", { name: "3 min", exact: true }).click();
    await page.getByRole("button", { name: "Réinitialiser" }).click();
    assert.equal(await page.evaluate(() => cookingIndex), 1);
    assert(await action.isChecked());
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await restart.click();
    assert.equal(await page.evaluate(() => cookingIndex), 0);
    assert.equal(await page.evaluate(() => cookActions.size), 0);
    assert.equal(await page.locator("#cook-clock").textContent(), "0:00");
    assert.equal(await page.evaluate(() => Journal.exportData()), journalBefore);
    console.log("Cooking resume: recipe return, reload, expiry and independent finish passed");
  } finally {
    await context.close();
  }
}

async function verifyRecipeSearch(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(url + "/#recettes");
    const search = page.locator("#recipeSearch");
    const cards = page.locator(".gallery-card");
    await cards.first().waitFor();
    const ids = () => cards.evaluateAll((items) => items.map((item) =>
      Number(item.getAttribute("onclick").match(/recipe\((\d+)\)/)[1])));
    for (const [query, id] of [["soupe champignons", 9], ["شُربة فطر", 9], ["شربة بالفطر", 9], ["شوربة بالفطر", 9], ["SOUPE LENTILLES", 26]]) {
      await search.fill(query);
      assert.equal((await ids())[0], id, query);
    }
    for (const [query, id] of [["soupe champignnos", 9], ["شربة بالفطز", 9], ["soupe lentiles", 26]]) {
      await search.fill(query);
      assert.equal((await ids())[0], id, query);
    }
    for (const query of ["xyzxyz", "soupx champignnos", "zz"]) {
      await search.fill(query);
      assert.deepEqual(await ids(), [], query);
    }
    await search.fill("champignons");
    const ranked = await ids();
    assert(ranked.length > 1);
    assert(await page.evaluate((id) => recipeSearchIndex.get(id).names.includes("champignons"), ranked[0]));
    const category = await page.evaluate(() => get(9).category);
    await page.locator('[data-cat="' + category + '"]').click();
    await search.fill("soupe champ");
    assert.deepEqual(await ids(), [9]);
    await search.clear();
    for (const [category, expected] of [
      ["soups", [9, 26]],
      ["desserts", [8]],
      ["fish", [4, 19, 20, 25, 28, 30, 35]],
    ]) {
      await page.locator('[data-cat="' + category + '"]').click();
      assert.deepEqual((await ids()).sort((a, b) => a - b), expected, category);
    }
    await page.locator('[data-cat="breakfast"]').click();
    assert((await ids()).includes(28));
    await page.locator('[data-cat="soups"]').click();
    await search.fill("lentiles");
    const filteredSoups = await ids();
    assert.equal(filteredSoups[0], 26);
    assert(filteredSoups.every((id) => id === 9 || id === 26));
    await page.locator("#recipeReset").click();
    assert.equal(await search.inputValue(), "");
    assert.equal(await page.locator('[data-cat="all"]').getAttribute("aria-pressed"), "true");
    assert.equal(await cards.count(), 37);
    const allergens = page.locator("#recipeAllergen");
    await allergens.selectOption("celery");
    assert.deepEqual(await ids(), [1]);
    await allergens.selectOption("hazelnut");
    assert.deepEqual(await ids(), [8]);
    await page.locator('[data-cat="fish"]').click();
    await allergens.selectOption("crustaceans");
    assert.deepEqual(await ids(), [4]);
    await search.fill("xyzxyz");
    await page.getByRole("status").filter({ hasText: "Cela ne prouve pas l’absence de l’allergène." }).waitFor();
    await search.clear();
    await allergens.selectOption("fish");
    assert(!(await ids()).includes(4));
    await page.locator('[data-cat="breakfast"]').click();
    await allergens.selectOption("egg");
    assert((await ids()).includes(37));
    await cards.filter({ hasText: "Toast بالجبن" }).click();
    await page.getByText("Option documentée : Œuf.").waitFor();
    await page.getByText("Allergènes documentés : Lait.").waitFor();
    await page.goBack();
    assert.equal(await allergens.inputValue(), "egg");
    await page.locator("#recipeReset").click();
    assert.equal(await allergens.inputValue(), "");
    assert.equal(await cards.count(), 37);
    console.log("Recipe search: bilingual soup aliases, ranking, category and reset passed");
  } finally {
    await context.close();
  }
}

async function verifyRecipePhotos(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(url + "/#recettes/recipe/12");
    await page.locator(".recipe-detail h1").waitFor();
    assert.match(await page.evaluate(() => metrics(6)), /45–65 min au four/);
    assert.equal(await page.evaluate(() => get(33).duration.max), 10);
    assert.match(await page.evaluate(() => metrics(33)), /10 min/);
    await page.goto(url + "/#recettes/recipe/33");
    await page.locator(".recipe-body").getByText(/10 دقايق/).first().waitFor();
    assert.doesNotMatch(await page.locator(".recipe-detail").innerText(), /15 min/);
    const checks = [
      [7, 15, "fresh-cheese"], [8, 3, "oil"],
      [2, 7, "mustard"], [5, 16, "lemon"], [5, 30, null],
      [6, 1, "yogurt"], [6, 21, "yogurt"], [10, 12, "yogurt"],
      [3, 6, "oil"], [4, 7, "oil"], [6, 2, "oil"],
      [6, 17, "oil"], [7, 7, "oil"], [10, 10, "oil"],
      [15, 2, "frozen-veg"], [15, 3, "eggs"], [15, 4, "garlic"], [15, 5, "oil"],
      [1, 3, "black-pepper"], [2, 17, "black-pepper"], [6, 9, "black-pepper"],
      [6, 26, "black-pepper"], [7, 2, "black-pepper"], [7, 18, "black-pepper"],
      [11, 10, "black-pepper"], [12, 10, "black-pepper"], [13, 12, "black-pepper"],
      [16, 5, "black-pepper-cracked"], [17, 9, "black-pepper"], [19, 7, "black-pepper"],
      [25, 9, "black-pepper"], [26, 10, "black-pepper"], [30, 5, "black-pepper"],
      [15, 7, null], [22, 4, "pepper"],
      [4, 3, "tomato-paste"], [5, 11, "tomato-paste"], [10, 9, "tomato-paste"],
      [12, 2, "canned-tomato"], [12, 3, "tomato-paste"],
      [17, 2, "canned-tomato"], [17, 3, "tomato-paste"], [26, 5, "tomato-paste"],
      [9, 0, "mushroom"], [9, 7, null], [9, 9, "oil"], [10, 0, "chicken"], [19, 2, null],
    ];
    const newVisualRows = [
      [20, "i4", "fromage-blanc"],
      [10, "i15", "evaporated-milk"],
      [8, "i3", "creamed-honey"],
      [7, "i15", "skim-milk"],
      [1, "i20", "baking-powder"],
      [6, "i19", "sumac"],
      [1, "i12", "msg-crystals"],
      [7, "i4", "red-pepper-flakes"],
      [13, "i9", "curry-powder"],
      [7, "i7", "smoked-paprika"],
      [7, "i20", "smoked-paprika"],
      [8, "i2", "white-sugar"],
      [1, "i10", "dried-basil"],
      [12, "i14", "dried-basil"],
      [5, "i16", "honey"],
      [7, "i11", "honey"],
      [10, "i9", "honey"],
      [1, "i5", "ground-white-pepper"],
      [6, "i12", null],
      [3, "i10", "garlic-powder"],
      [5, "i3", "garlic-powder"],
      [5, "i33", "garlic-powder"],
      [7, "i5", "garlic-powder"],
      [10, "i3", "garlic-powder"],
      [2, "i7", "ketchup"],
      [5, "i15", "ketchup"],
      [2, "i9", "pickled-gherkins"],
      [2, "i10", null],
      [6, "i7", "ground-cumin"],
      [10, "i8", "ground-cumin"],
      [26, "i9", "ground-cumin"],
      [6, "i9", "ground-coriander"],
      [7, "i21", "grated-nutmeg"], [18, "i9", "grated-nutmeg"],
      [1, "i8", null], [1, "i11", null], [1, "i14", null], [1, "i19", null], [3, "i5", null],
      [2, "i11", "sweet-paprika"],
      [2, "i16", "sweet-paprika"],
      [10, "i7", "sweet-paprika"],
      [4, "i2", "raw-peeled-shrimp"],
      [1, "i3", null], [17, "i8", null], [26, "i10", null],
      [5, "i7", "all-purpose-flour"], [10, "i21", "table-salt"],
      [3, "i13", "dried-parsley"],
      [5, "i5", "dried-parsley"],
      [10, "i6", "dried-parsley"],
      [11, "i14", "dried-parsley"],
      [2, "i6", "mayonnaise"],
      [6, "i23", "mayonnaise"],
      [10, "i14", "mayonnaise"],
      [24, "i6", "mayonnaise"],
      [4, "i6", "harissa"],
      [5, "i13", "harissa"],
      [10, "i17", "harissa"],
      [8, "i8", "hazelnuts"],
      [8, "i6", "chocolate-chips"],
      [1, "i18", "all-purpose-flour"], [8, "i1", "all-purpose-flour"], [8, "i5", "cocoa-powder"],
      [1, "i7", "dried-oregano"], [10, "i5", "dried-oregano"],
      [3, "i11", "onion-powder"], [7, "i6", "onion-powder"],
      [10, "i4", "onion-powder"], [10, "i20", "onion-powder"],
      [3, "i3", "green-beans"], [9, "i5", "zucchini"],
      [2, "i22", "fresh-parsley"], [3, "i9", "fresh-parsley"], [7, "i12", "fresh-parsley"],
      [6, "i8", "ground-turmeric"], [13, "i10", "ground-turmeric"],
      [1, "i1", "table-salt"], [2, "i19", "table-salt"], [5, "i2", "table-salt"],
      [6, "i11", "table-salt"], [6, "i20", "table-salt"], [6, "i26", "table-salt"],
      [7, "i2", "table-salt"], [7, "i18", "table-salt"], [10, "i2", "table-salt"],
      [11, "i10", "table-salt"], [12, "i10", "table-salt"], [13, "i14", "table-salt"],
      [25, "i9", "table-salt"],
    ];
    for (const [id, row, asset] of newVisualRows) {
      const position = await page.evaluate(([id, row]) =>
        get(id).detail.flatMap((block) => block.ingredients ?? []).findIndex((item) => item.id === row), [id, row]);
      assert(position >= 0, row);
      checks.push([id, position, asset]);
    }
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    const catalogErrors = await page.evaluate(async () => {
      const creditsResponse = await fetch("./assets/credits-visuels-10-b.txt");
      const credits = await creditsResponse.text();
      if (!creditsResponse.ok || !credits.includes("Veganbaking.net") || !credits.includes("Jason Terk") || !credits.includes("raw-peeled-shrimp.webp") || !credits.includes("pickled-gherkins.webp") || !credits.includes("ground-white-pepper.webp")) return ["crédits indisponibles hors ligne"];
      const newCredits = [
        ["fromage-blanc.webp", "Pancrat", "https://creativecommons.org/licenses/by-sa/3.0/"],
        ["evaporated-milk.webp", "HV", "Domaine public"],
        ["creamed-honey.webp", "Deerpeter", "https://creativecommons.org/licenses/by-sa/4.0/"],
        ["skim-milk.webp", "Kim Piper Werker", "https://creativecommons.org/licenses/by-sa/2.0/"],
        ["baking-powder.webp", "Rainer Zenz", "https://creativecommons.org/licenses/by-sa/3.0/"],
        ["sumac.webp", "Copyflow", "https://creativecommons.org/licenses/by-sa/4.0/"],
        ["msg-crystals.webp", "Ragesoss", "https://creativecommons.org/licenses/by-sa/3.0/"],
        ["red-pepper-flakes.webp", "Quadell", "https://creativecommons.org/licenses/by-sa/3.0/"],
        ["curry-powder.webp", "Henna", "https://creativecommons.org/licenses/by-sa/1.0/"],
        ["smoked-paprika.webp", "Cortex pb", "https://creativecommons.org/licenses/by-sa/4.0/"],
        ["white-sugar.webp", "Douglas P Perkins", "https://creativecommons.org/licenses/by/3.0/"],
        ["ground-coriander.webp", "Gaurav Dhwaj Khadka", "https://creativecommons.org/licenses/by-sa/4.0/"],
        ["grated-nutmeg.webp", "Friman", "https://creativecommons.org/licenses/by-sa/3.0/"],
      ];
      for (const [file, author, license] of newCredits) {
        const entry = credits.split("\n\n").find((paragraph) => paragraph.startsWith(file));
        if (!entry?.includes(author) || !entry.includes(license)) return [`crédit incomplet : ${file}`];
      }
      const release = await fetch("./release-files.json").then((response) => response.json());
      const errors = [];
      function blocks(html) {
        const template = document.createElement("template");
        template.innerHTML = html;
        return [...template.content.querySelectorAll("h3, p, label")].map((element) =>
          [element.tagName, element.hasAttribute("data-detail-kind") ? "recipe-check ingredient" :
            element.className, element.textContent]);
      }
      for (const recipe of R) {
        if (!recipe.detail) {
          errors.push([recipe.id, "détails structurés absents"]);
          continue;
        }
        const ids = new Set();
        for (const block of recipe.detail) {
          for (const row of block.ingredients ?? (block.step ? [block.step] : [])) {
            if (!row.id || ids.has(row.id)) errors.push([recipe.id, "identifiant de ligne", row.id]);
            ids.add(row.id);
            if (row.visual && (!Object.hasOwn(ingredientPhotos, row.visual) ||
                !Object.hasOwn(release, "./assets/" + ingredientPhotos[row.visual] + ".webp"))) {
              errors.push([recipe.id, "visuel manquant dans le cache", row.visual]);
            }
          }
        }
        if (JSON.stringify(blocks(recipeDetail(recipe.detail, recipe.id))) !==
            JSON.stringify(blocks(recipeBody(recipe.body, recipe.id)))) {
          errors.push([recipe.id, "écart entre la source et les blocs rendus"]);
        }
      }
      return errors;
    });
    assert.deepEqual(catalogErrors, []);
    for (const [id, position, asset] of checks) {
      await page.goto(url + "/#recettes/recipe/" + id);
      const row = page.locator(".ingredient-grid > .recipe-check").nth(position);
      await row.waitFor();
      assert.equal(await row.locator("img").getAttribute("src", { timeout: 2000 }).catch(() => null),
        asset ? "assets/" + asset + ".webp" : null);
      if (asset) assert(await row.locator("img").evaluate(async (image) => {
        await image.decode();
        return image.naturalWidth > 0;
      }));
    }
    await page.goto(url + "/#recettes/recipe/12");
    for (const [id, kind, count] of [
      [2, "instruction", 3], [5, "instruction", 17], [8, "equipment", 7],
      [2, "note", 2], [3, "note", 2], [5, "note", 1], [6, "equipment", 2], [7, "note", 2], [10, "note", 1],
    ]) {
      await page.goto(url + "/#recettes/recipe/" + id);
      const rows = page.locator('[data-detail-kind="' + kind + '"]');
      assert.equal(await rows.count(), count);
      assert.equal(await rows.locator("img").count(), 0);
      const first = rows.first().locator("input");
      const key = await first.getAttribute("data-recipe-check");
      await first.check();
      await page.locator(".cook-launch").click();
      await page.getByRole("button", { name: "Retour à la recette" }).click();
      assert.equal(await first.getAttribute("data-recipe-check"), key);
      assert(await first.isChecked());
    }
    await page.goto(url + "/#recettes/recipe/12");
    for (const [id, row, label] of [
      [1, "i4", "مغرفة صغيرة فلفل أكحل"],
      [13, "i13", "ربع مغرفة صغيرة فلفل أكحل"],
    ]) {
      await page.goto(url + "/#recettes/recipe/" + id);
      const tile = page.locator('.ingredient:has(input[data-recipe-check="' + id + ':' + row + '"])');
      assert.equal(await tile.locator("bdi").textContent(), label);
      assert.equal(await tile.locator("img").getAttribute("src"), "assets/black-pepper.webp");
      await page.locator(".cook-launch").click();
      await page.reload();
      const guideIngredient = page.locator(".cook-ingredients li").filter({ hasText: "فلفل أكحل" });
      await guideIngredient.first().waitFor({ state: "visible", timeout: 3000 });
      assert.deepEqual(await guideIngredient.allTextContents(), [label]);
    }
    await page.goto(url + "/#recettes/recipe/12");
    const reordered = await page.evaluate(() => {
      const blocks = structuredClone(get(12).detail);
      const rows = blocks.find((block) => block.ingredients?.some((row) => row.visual === "paste")).ingredients;
      const canned = rows.findIndex((row) => row.visual === "tomatoCan");
      const paste = rows.findIndex((row) => row.visual === "paste");
      recipeChecks.add("12:" + rows[paste].id);
      rows[paste].label = rows[paste].label.replace(/\d+/, "25");
      [rows[canned], rows[paste]] = [rows[paste], rows[canned]];
      rows.splice(canned, 0, { id: "test-new", label: "Ingrédient de test" });
      const template = document.createElement("template");
      template.innerHTML = recipeDetail(blocks, 12);
      return [...template.content.querySelectorAll(".recipe-check.ingredient img")]
        .filter((img) => /(?:tomato-paste|canned-tomato)\.webp$/.test(img.src))
        .map((image) => [image.getAttribute("src"), image.closest("label").querySelector("input").checked]);
    });
    assert.deepEqual(reordered, [["assets/tomato-paste.webp", true], ["assets/canned-tomato.webp", false]]);
    const duplicates = await page.evaluate(() => {
      const blocks = structuredClone(get(6).detail);
      const label = "20مل عصير قارص";
      const matching = blocks.flatMap((block) => block.ingredients ?? []).filter((row) => row.label === label);
      const firstGroup = blocks.find((block) => block.ingredients?.includes(matching[0]));
      recipeChecks.add("6:" + matching[1].id);
      firstGroup.ingredients.unshift({ ...matching[0], id: "test-duplicate" });
      const template = document.createElement("template");
      template.innerHTML = recipeDetail(blocks, 6);
      return [...template.content.querySelectorAll(".recipe-check.ingredient")]
        .filter((tile) => tile.querySelector("bdi").textContent === label)
        .map((tile) => tile.querySelector("input").checked);
    });
    assert.deepEqual(duplicates, [false, false, true]);
    await page.goto(url + "/#recettes/recipe/15");
    const tiles = page.locator(".recipe-check.ingredient");
    await tiles.nth(2).waitFor();
    assert.equal(await tiles.count(), 8);
    assert.match(await tiles.nth(2).innerText(), /petits pois، سفنارية، ذرة\)/);
    const eggs = tiles.nth(3).locator("input");
    const garlic = tiles.nth(4).locator("input");
    await eggs.check();
    await page.locator(".cook-launch").click();
    await page.getByRole("button", { name: "Retour à la recette" }).click();
    await tiles.nth(3).locator("input:checked").waitFor();
    assert(await eggs.isChecked());
    assert(!(await garlic.isChecked()));

    console.log("Recipe photos: exact assets, ambiguous fallback and stable tile identity offline passed");
  } finally {
    await context.close();
  }
}

async function verifyLeftovers(browser, url) {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const friday = await context.newPage();
    friday.on("dialog", (dialog) => dialog.accept());
    await friday.goto(url + "/#aujourdhui?menu=2026-12-11");
    await friday.locator("[data-reserve-leftover]").waitFor();
    await friday.evaluate(async () => {
      for (const [ingredient, quantity] of get(dinner(menuDate())).ingredients)
        await Journal.commit("recount", "2026-12-11", { ingredient, quantity: quantity * 2 });
    });
    const saturday = await context.newPage();
    saturday.on("dialog", (dialog) => dialog.accept());
    await saturday.goto(url + "/#planning?planning=2026-12-12&semaine=2026-12-12");
    await saturday.getByText("Reste prévu, portion indisponible").waitFor();
    await friday.locator("[data-reserve-leftover]").check();
    await friday.locator('[data-slot="dinner"]').check();
    const use = saturday.locator("[data-leftover-use]");
    await use.waitFor();
    const stock = () => saturday.evaluate(async () => {
      await Journal.refresh();
      return Object.keys(CATALOG).map((item) => Journal.value("stock:" + item));
    });
    const before = await stock();
    await use.click();
    await saturday.getByText("Reste consommé").waitFor();
    assert.deepEqual(await stock(), before);
    assert(await saturday.evaluate(() => {
      const restored = Journal.readArchive(Journal.exportData()).candidate;
      return Object.values(restored.leftovers).some((portion) => portion.consumedBy !== null);
    }));
    await friday.locator('[data-slot="dinner"]').click();
    await friday.getByText("Annulez d’abord la confirmation du déjeuner lié à ce dîner.").waitFor();
    assert.deepEqual(await stock(), before);
    await saturday.locator("[data-leftover-undo]").click();
    await use.waitFor();
    await friday.locator('[data-slot="dinner"]').uncheck();
    await saturday.getByText("Reste prévu, portion indisponible").waitFor();
    const replacement = saturday.locator("[data-lunch-plan]");
    const withoutReplacement = await saturday.evaluate(() => upcomingRecipes(week(menuDate())).length);
    await replacement.selectOption({ index: 1 });
    await saturday.locator('[data-slot="lunch"]').waitFor();
    assert.equal(await saturday.evaluate(() => upcomingRecipes(week(menuDate())).length), withoutReplacement + 1);
    await saturday.locator('[data-slot="lunch"]').check();
    await saturday.waitForFunction(() => Boolean(Journal.preparation("2026-12-12", "lunch")));
    await saturday.reload();
    assert(await saturday.locator('[data-slot="lunch"]').isChecked());
    assert(await saturday.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log("Leftovers across weeks, correction ordering and replacement passed");
  } finally {
    await context.close();
  }
}

async function verifyCrossTabCourses(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const courses = await context.newPage();
    await courses.goto(url + "/#courses?semaine=2027-01-02");
    const chicken = courses.locator('.shopping-item:has([data-basket-add="chicken"])');
    await chicken.getByText(/Besoin : 600 g/).waitFor();
    await courses.locator('[data-basket-add="egg"]').click();
    const eggs = courses.locator('#basket-form [data-ingredient="egg"] [data-quantity]');
    await eggs.fill("17");

    const planning = await context.newPage();
    await planning.goto(url + "/#planning?planning=2027-01-02&semaine=2027-01-02");
    await planning.locator("[data-lunch-plan]").selectOption("13");
    await chicken.getByText(/Besoin : 900 g/).waitFor();
    assert.equal(await eggs.inputValue(), "17");
    await chicken.getByRole("button").click();
    await courses.locator('#basket-form [data-ingredient="chicken"]').waitFor();
    const lines = await courses.evaluate(() => Journal.draft("2027-01-02").lines);
    assert.equal(lines.find((line) => line.ingredient === "chicken").quantity, 900);
    assert.equal(lines.find((line) => line.ingredient === "egg").quantity, 17);
    console.log("Cross-tab Courses: fresh needs and draft quantity, unsaved input retained");
  } finally {
    await context.close();
  }
}

async function verifyStaleDinner(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const first = await context.newPage();
    await first.clock.setFixedTime(stamp);
    await first.goto(url);
    await first.locator(".meal").first().waitFor();
    const oldDinner = await first.locator(".meal h2").last().innerText();
    await first.evaluate(async () => {
      for (const [ingredient, quantity] of get(16).ingredients)
        await Journal.commit("recount", key(date), { ingredient, quantity });
    });
    const second = await context.newPage();
    await second.clock.setFixedTime(stamp);
    await second.goto(url);
    await second.locator(".change-dinner").click();
    await second.waitForFunction(() => dinner(date) === 13);
    await first.waitForFunction(() => dinner(date) === 13);
    // A previously rendered card can still be clicked before the next redraw.
    assert.equal(await first.locator(".meal h2").last().innerText(), oldDinner);
    const before = await first.evaluate(() => Journal.exportData());
    await first.locator('[data-slot="dinner"]').click();
    await first.waitForFunction((old) => [...document.querySelectorAll(".meal h2")].at(-1)?.textContent !== old, oldDinner);
    assert(!(await first.locator('[data-slot="dinner"]').isChecked()));
    assert.equal(await first.evaluate(() => Journal.exportData()), before);
    assert.match(await first.locator("#journal-status").innerText(), /repas a changé/i);

    // V3 archives created before the guard may contain exactly this old sequence.
    const replayed = await first.evaluate((before) => {
      const archive = JSON.parse(before);
      archive.commands.push({ id: "ancien-repas", type: "prepare", day: key(date), recordedAt: Date.now(),
        data: { slot: "dinner", recipeId: 16, revision: get(16).ingredientRevision, confirmedShortage: [] } });
      return Journal.readArchive(JSON.stringify(archive)).candidate.events.at(-1).data.recipeId;
    }, before);
    assert.equal(replayed, 16);
    console.log("Stale dinner: cross-tab confirmation rejected with no stock movement; V3 replay preserved");
  } finally {
    await context.close();
  }
}

async function verifyJournal(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    await context.route("**/legacy-window.html", (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>Ancienne fenêtre ouverte</p>" }));
    const old = await context.newPage();
    await old.goto(url + "/legacy-window.html");
    await old.evaluate(() => {
      localStorage.setItem("stock:chicken", "200");
      localStorage.setItem("spent:2026-12-05", "100");
      localStorage.setItem("stock:salmon", "123");
      localStorage.setItem("cooked:2026-12-05:dinner", JSON.stringify({
        id: 19, used: [["salmon", 200]], ingredientRevision: 1,
      }));
    });
    const page = await context.newPage();
    await page.goto(url);
    await page.locator("#journal-status").filter({ hasText: "ancienne PWA" }).waitFor();
    await old.evaluate(() => localStorage.setItem("stock:chicken", "210"));
    await old.close();
    await page.reload();
    await page.locator(".meal").first().waitFor();
    assert.equal(await page.evaluate(() => Journal.value("stock:chicken")), "210");

    const peer = await context.newPage();
    await peer.goto(url);
    await peer.locator(".meal").first().waitFor();
    const receipt = {
      lines: [{ ingredient: "egg", quantity: 12, totalCents: 3000 }],
    };
    const buy = (tab) => tab.evaluate((receipt) =>
      Journal.commit("purchase", "2026-12-05", receipt, "same-draft"), receipt);
    const purchases = await Promise.all([buy(page), buy(peer)]);
    assert.equal(purchases[0].id, purchases[1].id);
    const result = await page.evaluate(async () => {
      const day = "2026-12-05";
      const commit = (type, data, id) => Journal.commit(type, day, data, id);
      await Journal.refresh();
      const eggBefore = Journal.value("stock:egg");
      const before = Journal.exportData();
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args);
        this.transaction.abort();
        return request;
      };
      let aborted = false;
      try {
        await commit("purchase", { lines: [{ ingredient: "egg", quantity: 1, totalCents: null }] }, "interrupted");
      } catch {
        aborted = true;
      } finally {
        IDBObjectStore.prototype.put = put;
      }
      await Journal.refresh();
      const unchanged = Journal.exportData() === before;
      const disputed = Journal.budget(day);
      await commit("reconcile", { reason: "Reçu inclus dans l’ancien total",
        expectedRevision: null, expectedManualCents: 10000, included: [{ receiptId: "same-draft", revision: "same-draft", amountCents: 3000 }] });
      const reconciled = Journal.budget(day);
      await commit("recount", { ingredient: "egg", quantity: 8 });
      await commit("purchaseCorrection", { receiptId: "same-draft", expectedRevision: "same-draft",
        reason: "Correction du ticket", lines: [{ ingredient: "egg", quantity: 10, totalCents: 2500 }] });
      const afterCount = Journal.value("stock:egg");
      const invalidated = Journal.budget(day);
      await commit("cancelPreparation", { slot: "dinner", expectedPreparation: null,
        expectedLegacy: Journal.value("cooked:" + day + ":dinner") });
      const legacyStock = Journal.value("stock:salmon");
      await commit("recount", { ingredient: "oil", quantity: 0.3 });
      await commit("purchase", { lines: [{ ingredient: "oil", quantity: 0.1, totalCents: null }] }, "small");
      const fractional = Journal.value("stock:oil");
      await commit("purchase", { lines: [{ ingredient: "chicken", quantity: 1, totalCents: 0 }] }, "late-receipt");
      let recountRejected = false;
      try {
        await commit("recount", { ingredient: "chicken", quantity: 8, expectedQuantity: 210 });
      } catch {
        recountRejected = true;
      }
      return { eggBefore, aborted, unchanged, disputed, reconciled, afterCount, invalidated, legacyStock, fractional, recountRejected };
    });
    assert.equal(result.eggBefore, "12");
    assert(result.aborted && result.unchanged);
    assert.equal(result.disputed.manualCents, 10000);
    assert.equal(result.disputed.knownCents, 3000);
    assert.equal(result.disputed.residualCents, null);
    assert.equal(result.reconciled.residualCents, 7000);
    assert.equal(result.invalidated.residualCents, null);
    assert.equal(result.afterCount, "8");
    assert.equal(result.legacyStock, "123");
    assert.equal(result.fractional, "0.4");
    assert(result.recountRejected);

    await page.evaluate(() => Journal.commit("preference", "2026-12-06", { name: "meal:2026-12-06", value: "13" }));
    const preview = await page.evaluate(() => get(13).ingredients.map(([item, amount]) =>
      [item, Math.max(0, amount - Number(Journal.value("stock:" + item) ?? 0))])
      .filter(([, amount]) => amount > 0));
    await peer.evaluate(() => Journal.commit("recount", "2026-12-06", { ingredient: "chicken", quantity: 200 }));
    const prepared = await page.evaluate(async (confirmedShortage) => {
      const day = "2026-12-06";
      const data = { slot: "dinner", recipeId: 13, revision: 1, confirmedShortage };
      let shortage;
      try {
        await Journal.commit("prepare", day, data, "meal-attempt");
      } catch (error) {
        shortage = error.shortage;
      }
      if (!shortage) throw new Error("Le manque modifié doit être reconfirmé");
      const before = Journal.preparation(day, "dinner");
      const meal = await Journal.commit("prepare", day, { ...data, confirmedShortage: shortage }, "meal-attempt");
      return { shortage, before, used: meal.used, after: Journal.value("stock:chicken") };
    }, preview);
    assert(prepared.shortage.some(([id, amount]) => id === "chicken" && amount === 100));
    assert.equal(prepared.before, null);
    assert(prepared.used.some(([id, amount]) => id === "chicken" && amount === 200));
    assert.equal(prepared.after, "0");

    const restored = await page.evaluate(async () => {
      await Journal.commit("recount", "2026-12-06", { ingredient: "chicken", quantity: 11 });
      await Journal.commit("cancelPreparation", "2026-12-06",
        { slot: "dinner", expectedPreparation: "meal-attempt", expectedLegacy: null });
      return Journal.value("stock:chicken");
    });
    assert.equal(restored, "11");

    const exported = await page.evaluate(() => Journal.exportData());
    const secondContext = await makeContext(browser, 390);
    try {
      const clean = await secondContext.newPage();
      await clean.goto(url);
      await clean.locator(".meal").first().waitFor();
      await clean.evaluate(async (archive) => {
        const { candidate } = Journal.readArchive(archive);
        await Journal.restoreArchive(candidate);
        await Journal.restoreArchive(candidate);
      }, exported);
      assert.equal(await clean.evaluate(() => Journal.exportData()), exported);
    } finally {
      await secondContext.close();
    }

    // A stale client that bypasses the worker barrier must never be silently ignored.
    await peer.evaluate(() => localStorage.setItem("stock:chicken", "321"));
    await page.locator("#journal-status").filter({ hasText: "ancienne version a modifié" }).waitFor();
    assert.equal(await page.evaluate(() => Journal.exportData()), exported);
    const rejected = await page.evaluate(async () => {
      try {
        await Journal.commit("recount", "2026-12-06", { ingredient: "chicken", quantity: 22 });
      } catch {
        return localStorage.getItem("stock:chicken") === "321";
      }
      return false;
    });
    assert(rejected);
    console.log("Journal: migration barrier, concurrent stale writes, idempotence, abort, stock, reconciliation and V3 restore");
  } finally {
    await context.close();
  }
}

async function verifyOfflineCookingStartup(browser, url) {
  const context = await makeContext(browser, 360);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    const page = await context.newPage();
    await page.goto(url + "/#recettes/recipe/13");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.locator(".cook-launch").first().click();
    await page.getByRole("button", { name: "التالي", exact: true }).click();
    await page.locator("[data-action]").first().check();
    await page.getByRole("button", { name: "3 min", exact: true }).click();
    const before = await page.evaluate(() => [cookDeadline, Journal.exportData()]);
    await context.setOffline(true);
    // Deterministically reproduce register() remaining pending after suspension.
    await page.addInitScript(() => {
      navigator.serviceWorker.register = () => {
        window.registrationAttempted = true;
        return new Promise(() => {});
      };
    });
    await page.reload();
    await page.locator("#cook-clock").waitFor({ timeout: 6000 });
    assert(await page.evaluate(() => window.registrationAttempted && !!navigator.serviceWorker.controller));
    assert.equal(await page.evaluate(() => cookingIndex), 1);
    assert(await page.locator("[data-action]").first().isChecked());
    assert.deepEqual(await page.evaluate(() => [cookDeadline, Journal.exportData()]), before);
    console.log("Offline cooking restored with pending worker registration");
  } finally {
    await context.close();
  }
}

async function verifyBackup(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(url + "/#profil");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.locator("#export-backup").waitFor();
    await page.evaluate(() => Journal.commit("preference", "2026-12-05", { name: "budget", value: "77" }));
    const read = (key) => page.evaluate((key) => Journal.value(key), key);
    await page.locator("#device-status").filter({ hasText: /Version [a-f0-9]{12}/ }).waitFor();
    await page.evaluate(() => localStorage.setItem("unrelated", "local"));
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exporter la sauvegarde" }).click();
    const download = await downloadEvent;
    const journal = JSON.parse(await fs.readFile(await download.path(), "utf8"));
    assert.equal(journal.version, 3);
    assert.equal(journal.commands[0].data.value, "77");
    assert.equal(journal.opening.unrelated, undefined);
    const exported = { format: "dabbara-backup", version: 2, entries: {} };

    const fileInput = page.locator("#backup-file");
    const status = page.locator("#backup-status");
    const restore = page.getByRole("button", { name: "Restaurer les ajouts" });
    let uploadNumber = 0;
    const upload = (file) => fileInput.setInputFiles({
      name: "dabbara-test-" + ++uploadNumber + ".json", mimeType: "application/json",
      buffer: Buffer.from(typeof file === "string" ? file : JSON.stringify(file)),
    });
    await upload("{");
    await status.filter({ hasText: "JSON valide" }).waitFor();
    await upload({ ...exported, version: 99 });
    await status.filter({ hasText: "Impossible de lire" }).waitFor();
    await upload({ ...exported, entries: { budget: "1", "stock:rice": "250" } });
    await status.filter({ hasText: "1 conflit(s)" }).waitFor();
    assert(await restore.isHidden());
    assert.equal(await read("stock:rice"), null);
    const dinnerKey = "cooked:2026-12-05:dinner";
    const inconsistent = [
      ["spent:2026-12-06", "42"],
      ["buy:2026-12-06:rice", "250"],
      [dinnerKey, JSON.stringify({ id: 19, used: [["chicken", 250], ["chicken", 250]] })],
      [dinnerKey, JSON.stringify({ id: 19, used: [["chicken", 250]] })],
      [dinnerKey, JSON.stringify({ id: 19, used: [["salmon", 100], ["salmon", 100]] })],
      [dinnerKey, JSON.stringify({ id: 19, used: [["salmon", 301]] })],
    ];
    const beforeRejectedImports = await page.evaluate(() => Journal.exportData());
    for (const [name, value] of inconsistent) {
      await fileInput.setInputFiles([]);
      await status.waitFor({ state: "hidden" });
      await upload({ ...exported, entries: { "stock:rice": "250", [name]: value } });
      await status.filter({ hasText: "Impossible de lire" }).waitFor();
      assert(await restore.isHidden(), name);
      assert.equal(await page.evaluate(() => Journal.exportData()), beforeRejectedImports);
    }
    const compatible = { ...exported, entries: { budget: "77", "stock:rice": "250" } };
    await upload(compatible);
    await status.filter({ hasText: "1 ajout(s)" }).waitFor();
    await restore.click();
    await status.filter({ hasText: "1 entrée(s) restaurée(s)" }).waitFor();
    assert.equal(await read("stock:rice"), "250");
    assert.equal(await page.evaluate(() => localStorage.getItem("unrelated")), "local");
    await upload(compatible);
    await status.filter({ hasText: "0 ajout(s) · 2 identique(s)" }).waitFor();
    assert(await restore.isHidden());

    await context.setOffline(true);
    await page.reload();
    await page.locator("#device-status").filter({ hasText: "Hors ligne" }).waitFor();
    assert.equal(await read("stock:rice"), "250");
    console.log("Backup: export, invalid inputs, conflict, restore, idempotence and offline status passed");
  } finally {
    await context.close();
  }
}

async function verifyAuditedQuantities(browser, url) {
  const scenarios = [
    { id: 10, ingredient: "lemon", required: 60, initial: 100, previous: 50 },
    { id: 4, ingredient: "cream", required: 250, initial: 300, previous: 300 },
  ];
  for (const { id, ingredient, required, initial, previous } of scenarios) {
    const context = await makeContext(browser, 390);
    try {
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
      const page = await context.newPage();
      await page.clock.setFixedTime(stamp);
      page.on("dialog", (dialog) => dialog.accept());
      await page.goto(url);
      await page.locator(".meal").first().waitFor();
      const { day, weekStart } = await page.evaluate(async ({ id }) => {
        const day = key(date);
        const selectedWeek = week(date);
        for (let offset = 0; offset < 7; offset++) {
          const planned = add(selectedWeek, offset);
          for (const [slot, mealId] of [["breakfast", meals(planned)[0]], ["dinner", dinner(planned)]]) {
            if (slot === "dinner" && key(planned) === day) continue;
            const recipe = get(mealId);
            await Journal.commit("prepare", key(planned), { slot, recipeId: mealId,
              revision: recipe.ingredientRevision, confirmedShortage: recipe.ingredients });
          }
        }
        await Journal.commit("preference", day, { name: "meal:" + day, value: String(id) });
        return { day, weekStart: key(selectedWeek) };
      }, { id });
      await go(page, "Courses");
      const shopping = page.locator('[data-key="buy:' + weekStart + ':' + ingredient + '"]');
      assert.equal(await shopping.inputValue(), String(required), "Courses, recette " + id);
      await page.evaluate(({ ingredient, initial, day }) =>
        Journal.commit("recount", day, { ingredient, quantity: initial }), { ingredient, initial, day });
      await go(page, "اليوم");
      const cooked = page.locator('[data-slot="dinner"]');
      await cooked.check();
      await page.waitForFunction(() => Journal.preparation(key(date), "dinner"));
      const result = await page.evaluate(({ id, ingredient, day, previous }) => {
        const name = "cooked:" + day + ":dinner";
        const record = JSON.parse(Journal.value(name));
        const previousRecord = JSON.stringify({ id, ingredientRevision: 1, used: [[ingredient, previous]] });
        const archive = JSON.stringify({ format: "dabbara-backup", version: 2, entries: { [name]: previousRecord } });
        return {
          stock: Journal.value("stock:" + ingredient),
          used: record.used.find(([item]) => item === ingredient)[1],
          revision: record.ingredientRevision,
          previousStillValid: Backup.read(archive)[0][1] === previousRecord,
        };
      }, { id, ingredient, day, previous });
      assert.deepEqual(result, {
        stock: String(initial - required), used: required, revision: 2, previousStillValid: true,
      });
      await cooked.uncheck();
      await page.waitForFunction(() => !Journal.preparation(key(date), "dinner"));
      assert.equal(await page.evaluate((ingredient) => Journal.value("stock:" + ingredient), ingredient), String(initial));
    } finally {
      await context.close();
    }
  }
  console.log("Audited quantities: weekly shopping, cooked stock, undo and prior revision passed");
}

async function verifyRecipeCatalog(browser, url) {
  const context = await makeContext(browser, 390);
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    await page.clock.setFixedTime(stamp);
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(url);
    await page.locator(".meal").first().waitFor();
    assert.equal(await page.evaluate(() => R.length), 37);
    const evidence = await page.evaluate(() => {
      const data = structuredClone(RECIPE_DATA);
      const synthetic = { ...data.recipes[12], id: 70, name: "Fixture de référentiel",
        ingredientRevision: 2, previousIngredients: { 1: [["rice", 10]] },
        ingredients: [["rice", 20]] };
      data.recipes.push(synthetic);
      const extended = RecipeCatalog.create(data);
      const totals = RecipeCatalog.sumIngredients([extended.get(70), extended.get(70)]);
      const oldLimits = RecipeCatalog.quantitiesForRevision(extended.get(70), 1);
      assertCatalogRejected({ ...data, recipes: [...data.recipes, synthetic] });
      assertCatalogRejected({ ...data, recipes: [ ...data.recipes.slice(0, -1),
        { ...synthetic, ingredients: [["missingIngredient", 20]] } ] });
      return { totals, oldLimits, counts: R.filter((r) => r.id <= 10 && r.ingredients.length).length };

      function assertCatalogRejected(candidate) {
        try {
          RecipeCatalog.create(candidate);
        } catch {
          return;
        }
        throw new Error("Entrée incohérente acceptée par le référentiel");
      }
    });
    assert.deepEqual(evidence, { totals: { rice: 40 }, oldLimits: [["rice", 10]], counts: 10 });

    // A catalogue entry absent from the legacy rotation still feeds planning and stock.
    await page.evaluate(async () => {
      await Journal.commit("preference", key(date), { name: "meal:" + key(date), value: "3" });
      await Journal.commit("recount", key(date), { ingredient: "greenBean", quantity: 600 });
    });
    await page.reload();
    assert.match(await page.locator(".meal").last().innerText(), /لوبيا خضرا/);
    await page.locator('[data-slot="dinner"]').check();
    await page.waitForFunction(() => Journal.preparation(key(date), "dinner"));
    assert.equal(await page.evaluate(() => Journal.value("stock:greenBean")), "0");
    const roundTrip = await page.evaluate(() => Journal.readArchive(Journal.exportData()).candidate.values);
    assert(Object.entries(roundTrip).some(([key, value]) => key.startsWith("cooked:") && JSON.parse(value).id === 3));
    await page.locator('[data-slot="dinner"]').uncheck();
    await page.waitForFunction(() => !Journal.preparation(key(date), "dinner"));
    assert.equal(await page.evaluate(() => Journal.value("stock:greenBean")), "600");
    await go(page, "Courses");
    await page.locator(".shopping-covered summary").click();
    assert.match(await page.locator(".shopping-covered").innerText(), /Haricots verts/);
    assert.match(await page.locator("#app").innerText(), /estimation partielle/);
    // Load a data-only addition through the app entry point. Keep the fixture out of the release.
    const extension = await browser.newContext({ serviceWorkers: "block" });
    try {
      await extension.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
      await extension.route("**/fixture-bootstrap.html", (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>Test de référentiel</p>" }));
      await extension.route("**/recipe-data.js", async (route) => {
        const source = await fs.readFile(path.join(__dirname, "recipe-data.js"), "utf8");
        await route.fulfill({ contentType: "text/javascript", body: source + `
          RECIPE_DATA.recipes.push({
            ...RECIPE_DATA.recipes[2], id: 70, name: "Fixture de référentiel", photo: null
          });` });
      });
      const extendedPage = await extension.newPage();
      await extendedPage.goto(url + "/fixture-bootstrap.html");
      const fixture = await page.evaluate(() => ({
        opening: {}, legacy: {}, values: {}, events: [], stockCounts: {},
        preparations: {}, receipts: {}, reconciliations: {},
      }));
      await extendedPage.evaluate((state) => new Promise((resolve, reject) => {
        const request = indexedDB.open("dabbara-journal", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("journal");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("journal", "readwrite");
          transaction.objectStore("journal").put(state, "household");
          transaction.oncomplete = () => { request.result.close(); resolve(); };
        };
      }), fixture);
      await extendedPage.goto(url + "/#recettes");
      await extendedPage.locator('[data-cat="chicken"]').click();
      await extendedPage.getByRole("button", { name: "Fixture de référentiel" }).click();
      assert.equal(await extendedPage.locator(".recipe-detail h1").innerText(), "Fixture de référentiel");
      await extendedPage.locator(".cook-launch").click();
      assert.equal(await extendedPage.locator(".cook-stage h1").innerText(), "Fixture de référentiel");
    } finally {
      await extension.close();
    }
    console.log("Recipe catalog: extensibility, invalid records, planning and backup compatibility passed");
  } finally {
    await context.close();
  }
}

async function verifyMidnight(browser, url) {
  const context = await browser.newContext({ timezoneId: "Europe/Paris" });
  const beforeMidnight = new Date("2026-12-04T22:59:50Z");
  const afterMidnight = new Date("2026-12-04T23:00:10Z");
  const menuDate = (page) => page.getByLabel("Date du menu");
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    const page = await context.newPage();
    page.on("dialog", (dialog) => dialog.accept());
    await page.clock.install({ time: beforeMidnight });
    await page.goto(url);
    await go(page, "Courses");
    assert.match(await page.locator(".week-label").innerText(), /28\/11\/2026/);
    await page.locator('[data-week="-7"]').click();
    await go(page, "اليوم");
    assert.equal(await menuDate(page).inputValue(), "2026-12-04");
    assert(!page.url().includes("menu="));
    assert(page.url().includes("semaine=2026-11-21"));

    // The page can resume after midnight without running scheduled callbacks.
    await page.clock.setSystemTime(afterMidnight);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.equal(await menuDate(page).inputValue(), "2026-12-05");
    await page.reload();
    assert.equal(await menuDate(page).inputValue(), "2026-12-05");
    await page.locator('[data-slot="breakfast"]').check();
    await page.waitForFunction(() => Journal.preparation(key(date), "breakfast"));
    const readCooked = (value) => page.evaluate((value) =>
      Journal.value("cooked:" + value + ":breakfast"), value);
    assert(await readCooked("2026-12-05"));
    assert.equal(await readCooked("2026-12-04"), null);
    await go(page, "Courses");
    assert.match(await page.locator(".week-label").innerText(), /21\/11\/2026/);

    const selected = await context.newPage();
    selected.on("dialog", (dialog) => dialog.accept());
    await selected.clock.install({ time: beforeMidnight });
    await selected.goto(url);
    await menuDate(selected).fill("2026-12-03");
    await go(selected, "Planning");
    await go(selected, "اليوم");
    await selected.clock.fastForward(20_000);
    assert.equal(await menuDate(selected).inputValue(), "2026-12-03");
    assert.match(await selected.locator(".menu-dates").innerText(), /Aujourd’hui 05\/12\/2026/);
    await selected.reload();
    assert.equal(await menuDate(selected).inputValue(), "2026-12-03");
    await selected.locator('[data-slot="breakfast"]').check();
    await selected.waitForFunction(() => Journal.preparation(key(date), "breakfast"));
    await page.evaluate(() => Journal.refresh());
    assert(await readCooked("2026-12-03"));
    await go(selected, "Courses");
    assert.match(await selected.locator(".week-label").innerText(), /05\/12\/2026/);

    const linked = await context.newPage();
    await linked.clock.install({ time: beforeMidnight });
    await linked.goto(url + "/#courses?menu=2026-12-04");
    await linked.clock.fastForward(20_000);
    assert.match(await linked.locator(".week-label").innerText(), /05\/12\/2026/);
    await go(linked, "اليوم");
    assert.equal(await menuDate(linked).inputValue(), "2026-12-04");
    console.log("Midnight in Europe/Paris: resume, reload, explicit dates and weeks, cooked keys passed");
  } finally {
    await context.close();
  }
}

async function verifyNavigation(browser, url) {
  const context = await makeContext(browser, 390);
  const page = await context.newPage();
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    await page.clock.install({ time: stamp });
    await page.goto(url + "/manifest.json");
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const menu = page.getByLabel("Date du menu");
    assert.match(await page.locator(".menu-dates").innerText(), /06\/12\/2026/);
    await menu.fill("2026-12-31");

    await go(page, "Planning");
    await page.locator('[data-week="7"]').click();
    await page.locator('[data-date="2026-12-15"]').click();
    assert.match(await page.locator(".week-label").innerText(), /12\/12\/2026 au 18\/12\/2026/);

    await go(page, "Courses");
    assert.match(await page.locator(".week-label").innerText(), /05\/12\/2026/);
    for (let i = 0; i < 4; i++) await page.locator('[data-week="7"]').click();
    assert.match(await page.locator(".week-label").innerText(), /02\/01\/2027 au 08\/01\/2027/);
    await page.getByRole("button", { name: "Stock", exact: true }).click();
    await page.goBack();
    await page.getByRole("heading", { name: "Courses" }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Stock");
    await page.goForward();
    await page.getByRole("heading", { name: "Stock disponible" }).waitFor();
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    await page.getByRole("heading", { name: "Courses" }).waitFor();
    await go(page, "اليوم");
    assert.equal(await menu.inputValue(), "2026-12-31");
    assert.match(await page.locator(".menu-dates").innerText(), /Aujourd’hui 06\/12\/2026/);

    await go(page, "Recettes");
    const card = page.locator('.gallery-card[onclick="recipe(37)"]');
    await card.scrollIntoViewIfNeeded();
    const scroll = await page.evaluate(() => window.scrollY);
    assert(scroll > 0);
    await card.click();
    const recipeUrl = page.url();
    await page.locator(".cook-launch").click();
    await page.getByRole("button", { name: "Démarrer" }).click();
    await page.getByRole("button", { name: "التالي" }).click();
    await page.goBack();
    await page.locator(".recipe-detail").waitFor();
    await page.clock.fastForward(60_000);
    await page.goForward();
    assert.equal(await page.locator(".cook-progress").getAttribute("aria-valuenow"), "2");
    assert.match(await page.locator("#cook-clock").innerText(), /^4:00$|^3:59$/);
    await page.goBack();
    await page.goBack();
    assert.equal(await page.evaluate(() => document.activeElement.className), "gallery-card");
    assert.equal(await page.evaluate(() => window.scrollY), scroll);

    const direct = await context.newPage();
    await direct.goto(url + "/manifest.json");
    await direct.goto(recipeUrl);
    await direct.getByRole("button", { name: "Retour", exact: true }).click();
    await direct.getByRole("heading", { name: "Recettes" }).waitFor();
    await direct.goBack();
    assert(new URL(direct.url()).pathname.endsWith("/manifest.json"));

    await context.setOffline(true);
    await page.goto(url + "/#budget?semaine=2026-12-26");
    await page.reload();
    assert.match(await page.locator(".week-label").innerText(), /26\/12\/2026 au 01\/01\/2027/);
    assert.equal(await page.evaluate(() => key(week(period))), "2026-12-26");
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    await page.getByRole("heading", { name: "Mon espace" }).waitFor();
    console.log("Navigation: history, focus, scroll, timer, dates and offline direct routes passed");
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
    await verifyWeeklyBudget(browser, server.url);
    await verifyMonthlyBudget(browser, server.url);
    await verifyComparatorFixtures(browser, server.url);
    await verifyStaleBudget(browser, server.url);
    await verifyBasket(browser, server.url);
    await verifyStaleDinner(browser, server.url);
    await verifyLeftovers(browser, server.url);
    await verifyCrossTabCourses(browser, server.url);
    await verifyJournal(browser, server.url);
    await verifyAuditedQuantities(browser, server.url);
    await verifyRecipeCatalog(browser, server.url);
    await verifyRecipePhotos(browser, server.url);
    await verifyRecipeSearch(browser, server.url);
    await verifyCookingResume(browser, server.url);
    await verifyOfflineCookingStartup(browser, server.url);
    await verifyBackup(browser, server.url);
    for (const [version, previous] of Object.entries(migrations)) {
      if (previous) await verifyUpdate(browser, server, version, previous);
    }
    await verifyMidnight(browser, server.url);
    await verifyNavigation(browser, server.url);
    if (process.env.JOURNAL_BASELINE) await verifyJournalUpdate(browser, server, process.env.JOURNAL_BASELINE);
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
