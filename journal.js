// One IndexedDB transaction publishes the event and its projected state together.
const Journal = (() => {
  const storeName = "journal";
  const record = "household";
  const format = "dabbara-journal";
  let connection;
  let view;
  const listeners = [];
  const remoteListeners = [];
  const channel = typeof BroadcastChannel === "function"
    ? new BroadcastChannel("dabbara-journal") : null;

  const canonical = (value) => JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]])) : item);
  const equal = (a, b) => canonical(a) === canonical(b);
  const requireRule = (valid, message = "Opération du journal invalide.") => {
    if (!valid) throw new Error(message);
  };
  const legacySnapshot = () => JSON.parse(Backup.exportData(localStorage)).entries;
  const legacyEntries = (entries) =>
    Backup.read(JSON.stringify({ format: "dabbara-backup", version: 2, entries }));
  const divergence = "Une ancienne version a modifié les données locales. Les écritures sont suspendues. Exportez les deux sources avant rapprochement.";
  const stockKey = (item) => "stock:" + item;
  const slotKey = (day, slot) => "cooked:" + day + ":" + slot;
  const cents = (value) => Number.isSafeInteger(value) && value >= 0;
  const quantity = (value) => Number.isFinite(value) && value >= 0;
  const itemExists = (item) => typeof item === "string" && Object.hasOwn(CATALOG, item);
  const stock = (state, item) => Number(state.values[stockKey(item)] ?? 0);
  const endOfWeek = (day) => key(week(parseDate(day)));
  // Add decimal quantities without intermediate binary rounding (for example 0.3 - 0.1).
  function sum(left, right) {
    function parts(value) {
      const [mantissa, exponent = "0"] = String(value).split("e");
      const [integer, fraction = ""] = mantissa.split(".");
      return [BigInt(integer + fraction), Number(exponent) - fraction.length];
    }
    const [a, aScale] = parts(left);
    const [b, bScale] = parts(right);
    const scale = Math.min(aScale, bScale);
    const integer = a * 10n ** BigInt(aScale - scale) + b * 10n ** BigInt(bScale - scale);
    return Number(integer + "e" + scale);
  }

  function preparationQuantities(state, planned) {
    const used = planned.map(([item, amount]) => [item, Math.min(stock(state, item), amount)]);
    const shortage = planned.map(([item, amount], index) => [item, sum(amount, -used[index][1])])
      .filter(([, amount]) => amount > 0);
    return { used, shortage };
  }

  const find = (state, id) => state.events.find((event) => event.id === id);
  const checkedDate = (date) => requireRule(Boolean(parseDate(date)));
  const nonempty = (text) => typeof text === "string" && text.trim().length > 0;

  function initial(opening, legacy) {
    legacyEntries(opening);
    return { opening, legacy, values: { ...opening }, events: [],
      stockCounts: {}, preparations: {}, receipts: {}, reconciliations: {} };
  }

  function updateStock(state, item, value) {
    requireRule(quantity(value), "Le stock corrigé serait négatif. Effectuez un recomptage.");
    state.values[stockKey(item)] = String(value);
  }

  function validateLines(lines) {
    requireRule(Array.isArray(lines) && lines.length > 0);
    for (const line of lines) {
      requireRule(itemExists(line.ingredient) && quantity(line.quantity) && line.quantity > 0);
      requireRule(line.totalCents === null || cents(line.totalCents));
    }
    requireRule(cents(lines.reduce((sum, line) => sum + (line.totalCents ?? 0), 0)));
  }

  function differences(before, after) {
    const delta = new Map();
    for (const [lines, direction] of [[before, -1], [after, 1]]) {
      for (const { ingredient, quantity } of lines)
        delta.set(ingredient, sum(delta.get(ingredient) ?? 0, direction * quantity));
    }
    return delta;
  }

  function apply(state, command, replay = false) {
    const { id, type, day, recordedAt, data } = command;
    requireRule(nonempty(id) && id.length <= 120 && !Object.hasOwn(Object.prototype, id) && Number.isFinite(recordedAt));
    checkedDate(day);
    const duplicate = find(state, id);
    if (duplicate) {
      const same = duplicate.type === type && duplicate.day === day && equal(duplicate.data, data);
      requireRule(same, "Identifiant d’opération déjà utilisé pour d’autres données.");
      return duplicate;
    }
    const sequence = state.events.length + 1;
    const event = { id, type, day, recordedAt, data, sequence };

    switch (type) {
      case "draftUpdate": {
        requireRule(endOfWeek(day) === day);
        checkedDate(data.purchaseDay);
        const draft = state.drafts?.[day];
        requireRule((draft?.revision ?? null) === data.expectedRevision,
          "Le brouillon a changé dans une autre fenêtre. Rechargez-le avant de continuer.");
        requireRule(Array.isArray(data.lines));
        const seen = new Set();
        for (const line of data.lines) {
          requireRule(itemExists(line.ingredient) && !seen.has(line.ingredient));
          requireRule(line.quantity === null || quantity(line.quantity) && line.quantity > 0);
          requireRule(line.totalCents === null || cents(line.totalCents));
          requireRule(line.packSize === null || quantity(line.packSize) && line.packSize > 0);
          requireRule(line.packPriceCents === null || line.packSize !== null && cents(line.packPriceCents));
          seen.add(line.ingredient);
        }
        event.draftId = draft?.id ?? id;
        (state.drafts ??= {})[day] = {
          id: event.draftId, revision: id, week: day, purchaseDay: data.purchaseDay, lines: data.lines,
        };
        break;
      }
      case "purchase": {
        validateLines(data.lines);
        if (data.draft) {
          const draft = state.drafts?.[data.draft.week];
          requireRule(draft?.id === data.draft.id && draft.revision === data.draft.revision &&
            id === "draft-purchase:" + draft.id && day === draft.purchaseDay && equal(draft.lines, data.lines),
            "Le brouillon a changé ou a déjà été validé. Rechargez le panier.");
          delete state.drafts[draft.week];
        }
        for (const [item, delta] of differences([], data.lines))
          updateStock(state, item, sum(stock(state, item), delta));
        state.receipts[id] = { id, day, lines: data.lines, sequence, revision: id };
        break;
      }
      case "purchaseCorrection": {
        const receipt = Object.hasOwn(state.receipts, data.receiptId) && state.receipts[data.receiptId];
        requireRule(receipt && receipt.revision === data.expectedRevision && receipt.day === day,
          "Le reçu a changé. Ouvrez sa dernière révision.");
        requireRule(nonempty(data.reason));
        requireRule(Array.isArray(data.lines));
        if (data.lines.length) validateLines(data.lines);
        for (const [item, delta] of differences(receipt.lines, data.lines)) {
          if ((state.stockCounts[item] ?? 0) < receipt.sequence)
            updateStock(state, item, sum(stock(state, item), delta));
        }
        state.receipts[receipt.id] = { ...receipt, lines: data.lines, revision: id };
        break;
      }
      case "recount":
        requireRule(itemExists(data.ingredient) && quantity(data.quantity));
        requireRule(data.expectedQuantity === undefined || stock(state, data.ingredient) === data.expectedQuantity,
          "Le stock a changé. Vérifiez le solde puis confirmez de nouveau le recomptage.");
        updateStock(state, data.ingredient, data.quantity);
        state.stockCounts[data.ingredient] = sequence;
        break;
      case "prepare": {
        requireRule(["breakfast", "dinner", "lunch"].includes(data.slot));
        const name = slotKey(day, data.slot);
        requireRule(!Object.hasOwn(state.values, name), "Ce repas a déjà été confirmé.");
        if ((!replay || data.slot === "lunch") && plannedRecipe(parseDate(day), data.slot, (key) => state.values[key] ?? null) !== data.recipeId) {
          const error = new Error("Le repas a changé. Vérifiez la nouvelle carte avant de confirmer.");
          error.menuChanged = true;
          throw error;
        }
        const recipe = catalog.get(data.recipeId);
        requireRule(recipe && Number.isSafeInteger(data.revision) && data.revision > 0);
        const planned = RecipeCatalog.quantitiesForRevision(recipe, data.revision);
        requireRule(Boolean(planned));
        const { used, shortage } = preparationQuantities(state, planned);
        if (!equal(shortage, data.confirmedShortage)) {
          const error = new Error("Le manque a changé. Confirmez les nouvelles quantités.");
          error.shortage = shortage;
          throw error;
        }
        for (const [item, amount] of used) updateStock(state, item, sum(stock(state, item), -amount));
        state.values[name] = JSON.stringify({ id: recipe.id, used, ingredientRevision: data.revision });
        state.preparations[name] = id;
        if (data.reserveLeftover !== undefined) {
          requireRule(data.slot === "dinner" && typeof data.reserveLeftover === "boolean");
          if (data.reserveLeftover) (state.leftovers ??= {})[id] = { day, consumedBy: null };
        }
        event.used = used;
        event.shortage = shortage;
        break;
      }
      case "planLunch": {
        const name = "lunch:" + day;
        requireRule(!Object.hasOwn(state.values, slotKey(day, "lunch")) &&
          (state.values[name] ?? null) === data.expectedRecipe,
          "Le déjeuner a changé. Rechargez la carte.");
        requireRule(data.recipeId === null || Number.isSafeInteger(data.recipeId) && catalog.get(data.recipeId));
        if (data.recipeId === null) delete state.values[name];
        else state.values[name] = String(data.recipeId);
        break;
      }
      case "consumeLeftover": {
        requireRule(!Object.hasOwn(state.values, "lunch:" + day),
          "Un déjeuner de remplacement est sélectionné.");
        const origin = state.preparations[slotKey(key(add(parseDate(day), -1)), "dinner")];
        const leftover = origin && state.leftovers?.[origin];
        requireRule(leftover && origin === data.preparationId && leftover.consumedBy === null,
          "Cette portion n’est plus disponible. Rechargez le déjeuner.");
        const lunch = slotKey(day, "lunch");
        requireRule(!Object.hasOwn(state.values, lunch), "Ce déjeuner a déjà été confirmé.");
        leftover.consumedBy = id;
        state.values[lunch] = JSON.stringify({ id: find(state, origin).data.recipeId, used: [] });
        break;
      }
      case "cancelLeftover": {
        const consumption = find(state, data.expectedConsumption);
        const leftover = consumption && state.leftovers?.[consumption.data.preparationId];
        requireRule(consumption?.type === "consumeLeftover" && consumption.day === day &&
          leftover?.consumedBy === consumption.id, "La confirmation du déjeuner a changé.");
        leftover.consumedBy = null;
        delete state.values[slotKey(day, "lunch")];
        break;
      }
      case "cancelPreparation": {
        requireRule(["breakfast", "dinner", "lunch"].includes(data.slot));
        const name = slotKey(day, data.slot);
        requireRule(Object.hasOwn(state.values, name), "Le repas est déjà annulé.");
        const preparation = find(state, state.preparations[name]);
        requireRule((preparation?.id ?? null) === data.expectedPreparation &&
          (preparation || state.values[name] === data.expectedLegacy), "Le repas a changé.");
        requireRule(data.slot !== "lunch" || preparation,
          "Annulez la confirmation du reste depuis la carte du déjeuner.");
        const leftover = preparation && state.leftovers?.[preparation.id];
        requireRule(!leftover?.consumedBy,
          "Annulez d’abord la confirmation du déjeuner lié à ce dîner.");
        if (leftover) delete state.leftovers[preparation.id];
        const returned = [];
        // An opening balance already includes legacy debits. A later physical count supersedes earlier movements.
        for (const [item, amount] of preparation?.used ?? []) {
          if ((state.stockCounts[item] ?? 0) < preparation.sequence) {
            updateStock(state, item, sum(stock(state, item), amount));
            returned.push([item, amount]);
          }
        }
        event.returned = returned;
        event.preparationId = preparation?.id ?? null;
        if (!preparation) event.legacyMeal = state.values[name];
        delete state.preparations[name];
        delete state.values[name];
        break;
      }
      case "budgetTarget":
      case "budgetDefault": {
        requireRule(endOfWeek(day) === day && cents(data.amountCents));
        const previous = type === "budgetTarget" ? state.targets?.[day] : state.budgetDefault;
        requireRule((previous?.id ?? null) === data.expectedRevision,
          "Le budget a changé dans une autre fenêtre. Rechargez la semaine.");
        const target = { id, amountCents: data.amountCents };
        if (type === "budgetTarget") (state.targets ??= {})[day] = target;
        else state.budgetDefault = target;
        break;
      }
      case "preference": {
        requireRule(/^(budget$|meal:|buy:|spent:)/.test(data.name));
        legacyEntries({ [data.name]: data.value });
        if (data.name.startsWith("meal:"))
          requireRule(!Object.hasOwn(state.values, "cooked:" + data.name.slice(5) + ":dinner"),
            "Le dîner a déjà été confirmé.");
        if (data.name.startsWith("spent:"))
          requireRule(!Object.hasOwn(state.reconciliations, data.name.slice(6)),
            "Cet agrégat a déjà été rapproché.");
        state.values[data.name] = data.value;
        break;
      }
      case "importLegacy": {
        const entries = legacyEntries(data.entries);
        const plan = Backup.preview({ getItem: (name) => state.values[name] ?? null }, entries);
        requireRule(!plan.conflicts.length && equal(plan.additions, data.additions),
          "Les données ont changé. Vérifiez à nouveau la prévisualisation.");
        for (const [name, value] of plan.additions) state.values[name] = value;
        break;
      }
      case "reconcile": {
        requireRule(endOfWeek(day) === day);
        const original = state.values["spent:" + day];
        const originalCents = Math.round(Number(original) * 100);
        requireRule(original !== undefined && cents(originalCents) && nonempty(data.reason));
        if ((!replay || data.expectedManualCents !== undefined) &&
            data.expectedManualCents !== originalCents) {
          const error = new Error("La saisie manuelle a changé. Vérifiez le montant et confirmez de nouveau.");
          error.manualChanged = true;
          throw error;
        }
        const prior = Object.hasOwn(state.reconciliations, day) && state.reconciliations[day];
        requireRule((prior?.id ?? null) === data.expectedRevision, "Le rapprochement a changé.");
        const weekReceipts = receiptsForWeek(state, day);
        requireRule(Array.isArray(data.included) && (weekReceipts.length > 0 || prior) &&
          data.included.length === weekReceipts.length,
          "Indiquez le rapprochement de chaque reçu de cette semaine, y compris ceux hors agrégat.");
        const seen = new Set();
        let included = 0;
        for (const { receiptId, amountCents, revision } of data.included) {
          const receipt = weekReceipts.find((entry) => entry.id === receiptId);
          requireRule(!seen.has(receiptId) && receipt && receipt.revision === revision);
          const known = receipt.lines.reduce((sum, line) => sum + (line.totalCents ?? 0), 0);
          requireRule(cents(amountCents) && amountCents <= known);
          included += amountCents;
          seen.add(receiptId);
        }
        requireRule(included <= originalCents);
        state.reconciliations[day] = { id, originalCents, residualCents: originalCents - included, included: data.included };
        event.originalCents = originalCents;
        event.residualCents = originalCents - included;
        break;
      }
      default:
        throw new Error("Type d’opération inconnu.");
    }
    state.events.push(event);
    return event;
  }

  function receiptsForWeek(state, day) {
    return Object.values(state?.receipts ?? {}).filter((receipt) =>
      endOfWeek(receipt.day) === day && receipt.lines.length);
  }

  function budget(day) {
    const aggregate = value("spent:" + day);
    const receipts = receiptsForWeek(view, day);
    const knownCents = receipts.flatMap((receipt) => receipt.lines)
      .reduce((sum, line) => sum + (line.totalCents ?? 0), 0);
    const incomplete = receipts.some((receipt) => receipt.lines.some((line) => line.totalCents === null));
    const reconciliation = view?.reconciliations[day];
    const reconciled = reconciliation?.included.length === receipts.length &&
      reconciliation.included.every(({ receiptId, revision }) =>
        receipts.some((receipt) => receipt.id === receiptId && receipt.revision === revision));
    return { manualCents: aggregate === null ? null : Math.round(Number(aggregate) * 100),
      knownCents, receipts: receipts.length, incomplete,
      residualCents: reconciled ? reconciliation.residualCents : null,
      target: view?.targets?.[day] ?? null,
      defaultTarget: view?.budgetDefault ?? { id: null, amountCents: Math.round(Number(value("budget") ?? 50) * 100) },
      reconciliation: reconciliation ? structuredClone(reconciliation) : null };
  }

  function monthlyBudget(month) {
    requireRule(typeof month === "string" && /^\d{4}-\d{2}$/.test(month));
    const first = parseDate(month + "-01");
    requireRule(Boolean(first));
    const receipts = Object.values(view?.receipts ?? {}).filter((receipt) =>
      receipt.day.startsWith(month + "-") && receipt.lines.length);
    const lines = receipts.flatMap((receipt) => receipt.lines);
    const unallocated = Object.keys(view?.values ?? {})
      .filter((name) => name.startsWith("spent:"))
      .map((name) => name.slice(6))
      .sort()
      .flatMap((day) => {
        const start = parseDate(day);
        if (!start || (day.slice(0, 7) !== month && key(add(start, 6)).slice(0, 7) !== month)) return [];
        const { manualCents, residualCents } = budget(day);
        const amountCents = residualCents ?? manualCents;
        return amountCents ? [{ week: day, amountCents, reconciled: residualCents !== null }] : [];
      });
    return {
      knownCents: lines.reduce((total, line) => total + (line.totalCents ?? 0), 0),
      receipts: receipts.length,
      incomplete: lines.some((line) => line.totalCents === null),
      hasKnownAmount: lines.some((line) => line.totalCents !== null),
      unallocated,
    };
  }

  function history(day) {
    const receipts = Object.values(view?.receipts ?? {}).filter((receipt) => endOfWeek(receipt.day) === day);
    return receipts.sort((a, b) => b.day.localeCompare(a.day) || b.sequence - a.sequence).map((receipt) => ({
      ...structuredClone(receipt),
      revisions: view.events.filter((event) =>
        event.id === receipt.id || (event.type === "purchaseCorrection" && event.data.receiptId === receipt.id))
        .map((event) => ({ type: event.type, id: event.id, time: event.recordedAt,
          reason: event.data.reason ?? null, lines: structuredClone(event.data.lines) })),
    }));
  }

  function open() {
    return new Promise((resolve, reject) => {
      // Version 1 clients cannot enforce the link between a dinner and its consumed portion.
      const request = indexedDB.open("dabbara-journal", 2);
      request.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) request.result.createObjectStore(storeName);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Fermez les autres fenêtres Dabbara puis réessayez."));
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    });
  }

  function transaction(mode, run) {
    return new Promise((resolve, reject) => {
      const tx = connection.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = store.get(record);
      let result;
      let failure;
      request.onsuccess = () => {
        try {
          result = run(request.result, store);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Transaction annulée."));
      tx.oncomplete = () => resolve(result);
    });
  }

  function verifyLegacy(state) {
    requireRule(equal(state.legacy, legacySnapshot()), divergence);
  }

  function publish(state) {
    view = state;
    for (const listener of listeners) listener();
  }

  async function refresh() {
    if (connection) publish(await transaction("readonly", (state) => state));
  }

  async function start(worker) {
    connection ??= await open();
    let state = await transaction("readonly", (previous) => previous);
    if (!state) {
      requireRule(worker, "La mise à jour hors ligne doit être active avant la migration du journal.");
      const alone = await new Promise((resolve) => {
        const ports = new MessageChannel();
        const timer = setTimeout(() => { ports.port1.close(); resolve(false); }, 2000);
        ports.port1.onmessage = (event) => {
          clearTimeout(timer);
          ports.port1.close();
          resolve(event.data === true);
        };
        worker.postMessage({ type: "journal-migration" }, [ports.port2]);
      });
      requireRule(alone, "Fermez les autres fenêtres Dabbara, y compris l’ancienne PWA, puis rechargez cette page.");
      state = await transaction("readwrite", (previous, store) => {
        if (previous) return previous;
        const legacy = legacySnapshot();
        const next = initial(legacy, legacy);
        verifyLegacy(next);
        store.put(next, record);
        return next;
      });
    }
    publish(state);
  }

  async function commit(type, day, data, id = crypto.randomUUID()) {
    const { state, event } = await transaction("readwrite", (state, store) => {
      verifyLegacy(state);
      const before = state.events.length;
      const event = apply(state, { id, type, day, recordedAt: Date.now(), data });
      verifyLegacy(state);
      if (state.events.length !== before) store.put(state, record);
      return { state, event };
    });
    publish(state);
    channel?.postMessage({ affectsLeftovers: ["planLunch", "consumeLeftover", "cancelLeftover", "cancelPreparation"].includes(type) ||
      type === "prepare" && (data.reserveLeftover || data.slot === "lunch") });
    return event;
  }

  function draft(week) {
    return view?.drafts?.[week] ?? null;
  }

  async function saveDraft(week, expected, purchaseDay, lines) {
    const current = draft(week);
    if (current && current.revision === expected && current.purchaseDay === purchaseDay &&
        equal(current.lines, lines)) {
      return transaction("readonly", (state) => {
        verifyLegacy(state);
        const stored = state.drafts?.[week];
        requireRule(stored?.revision === expected,
          "Le brouillon a changé dans une autre fenêtre. Rechargez-le avant de continuer.");
        return stored;
      });
    }
    const event = await commit("draftUpdate", week, {
      expectedRevision: expected, purchaseDay, lines,
    });
    return { id: event.draftId, revision: event.id, week, purchaseDay, lines };
  }

  function checkout(draft) {
    return commit("purchase", draft.purchaseDay, {
      lines: draft.lines,
      draft: { id: draft.id, week: draft.week, revision: draft.revision },
    }, "draft-purchase:" + draft.id);
  }

  function exportData() {
    return JSON.stringify({ format, version: 3, opening: view.opening,
      commands: view.events.map(({ id, type, day, recordedAt, data }) => ({ id, type, day, recordedAt, data })) }, null, 2);
  }

  function readArchive(text) {
    const data = JSON.parse(text);
    if (data?.format !== format) return { legacy: Backup.read(text) };
    requireRule(data.version === 3 && data.opening && Array.isArray(data.commands), "Sauvegarde du journal invalide.");
    const candidate = initial(data.opening, {});
    // Archived commands describe completed events, including those saved before the menu guard.
    for (const command of data.commands) apply(candidate, command, true);
    requireRule(candidate.events.length === data.commands.length, "Identifiants dupliqués dans la sauvegarde.");
    return { candidate };
  }

  function matches(state, candidate) {
    return equal(state.opening, candidate.opening) && equal(state.events, candidate.events);
  }

  async function restoreArchive(candidate) {
    const state = await transaction("readwrite", (state, store) => {
      verifyLegacy(state);
      if (matches(state, candidate)) return state;
      requireRule(!Object.keys(state.opening).length && !state.events.length,
        "La restauration d’un journal différent nécessite un profil de navigateur vide.");
      const restored = { ...candidate, legacy: state.legacy };
      store.put(restored, record);
      return restored;
    });
    publish(state);
    channel?.postMessage("updated");
  }

  function value(name) { return view?.values[name] ?? null; }
  function status() {
    return view && !equal(view.legacy, legacySnapshot()) ? divergence : "";
  }
  const storageView = { getItem: value };
  channel?.addEventListener("message", async ({ data }) => {
    try {
      await refresh();
      if (data?.affectsLeftovers) for (const listener of remoteListeners) listener();
    } catch (error) {
      console.error(error);
    }
  });
  window.addEventListener("storage", () => { if (view) publish(view); });

  return { start, refresh, commit, budget, monthlyBudget, history, value, status, storageView, exportData, readArchive, restoreArchive,
    draft, saveDraft, checkout,
    onChange: (listener) => listeners.push(listener),
    onRemoteChange: (listener) => remoteListeners.push(listener),
    isEmpty: () => !Object.keys(view.opening).length && !view.events.length,
    matches: (candidate) => matches(view, candidate),
    previewShortage: (recipe) => preparationQuantities(view, recipe.ingredients).shortage,
    leftover: (day) => {
      const origin = view?.preparations[slotKey(key(add(parseDate(day), -1)), "dinner")];
      const reservation = origin && view.leftovers?.[origin];
      return reservation ? { ...reservation, preparationId: origin, recipeId: find(view, origin).data.recipeId } : null;
    },
    preparation: (day, slot) => view?.preparations[slotKey(day, slot)] ?? null };
})();
