const Basket = (() => {
  const openWeeks = new Set();
  const renderMoney = (amount) => amount === null ? "inconnu" : (amount / 100).toFixed(2) + " €";
  const exactNumber = (value) => value === null ? "" : value;
  const exactPrice = (value) => value === null ? "" : (value / 100).toFixed(2);
  const inputNumber = (value, attributes) =>
    '<input type="number" inputmode="decimal" min="0" value="' + value + '" ' + attributes + ">";

  function toCents(input) {
    if (input.value === "") return null;
    if (!/^\d+(?:\.\d{1,2})?$/.test(input.value))
      throw new Error("Saisissez un prix positif ou nul avec au plus deux décimales.");
    const [euros, fraction = ""] = input.value.split(".");
    const amount = Number(euros) * 100 + Number(fraction.padEnd(2, "0"));
    if (!Number.isSafeInteger(amount)) throw new Error("Le prix dépasse le montant autorisé.");
    return amount;
  }

  function quote(line) {
    if (!line.packSize || line.quantity === null) return { packs: null, surplus: null, cents: null };
    const ratio = line.quantity / line.packSize;
    const nearest = Math.round(ratio);
    const packs = Math.max(1, Math.abs(ratio - nearest) <= Number.EPSILON * ratio
      ? nearest : Math.ceil(ratio));
    if (!Number.isSafeInteger(packs)) return { packs: null, surplus: null, cents: null };
    const cents = line.packPriceCents === null ? null : packs * line.packPriceCents;
    return { packs, surplus: packs * line.packSize - line.quantity,
      cents: Number.isSafeInteger(cents) ? cents : null };
  }

  function estimateMarkup(lines) {
    const quotes = lines.map(quote);
    const total = quotes.reduce((sum, entry) => sum + (entry.cents ?? 0), 0);
    const unknown = quotes.filter((entry) => entry.cents === null).length;
    if (!lines.length) return "";
    const amount = unknown === lines.length || !Number.isSafeInteger(total) ? "indéterminée" :
      renderMoney(total) + (unknown ? " (partielle)" : "");
    return "Caisse estimée du panier : " + amount;
  }

  function row(line, shopping) {
    const { ingredient, quantity, totalCents, packSize, packPriceCents } = line;
    const unit = esc(CATALOG[ingredient][1]);
    const missing = need(ingredient, shopping[ingredient] ?? 0);
    return '<fieldset class="basket-line" data-ingredient="' + esc(ingredient) + '">' +
      "<legend>" + ingredientLabel(ingredient, true) + "</legend>" +
      "<p>Manque actuel : " + fmt(missing) + " " + unit + "</p>" +
      '<div class="basket-fields"><label>Quantité achetée (' + unit + ")" +
      inputNumber(exactNumber(quantity), 'data-quantity step="any"') + "</label>" +
      '<label>Prix réel de la ligne (€)' + inputNumber(exactPrice(totalCents), 'data-price step="0.01"') + "</label>" +
      '<label>Quantité par paquet (' + unit + ")" +
      inputNumber(exactNumber(packSize), 'data-pack step="any" placeholder="Vrac ou inconnu"') + "</label>" +
      '<label>Prix estimé du paquet (€)' + inputNumber(exactPrice(packPriceCents), 'data-pack-price step="0.01"') +
      '</label></div><small data-line-quote></small>' +
      '<button type="button" data-remove aria-label="Retirer ' + esc(CATALOG[ingredient][0]) + '">Retirer</button></fieldset>';
  }

  function markup(w, shopping) {
    const scope = key(w);
    const draft = Journal.draft(scope);
    const lines = draft?.lines ?? [];
    return '<details id="purchase-basket"' + (openWeeks.has(scope) || lines.length ? " open" : "") +
      '><summary>Panier d’achat (' + lines.length + ')</summary>' +
      '<div class="basket-add"><label for="basket-extra">Ajouter un produit</label>' +
      '<select id="basket-extra">' +
      Object.entries(CATALOG).map(([item, [name]]) => '<option value="' + esc(item) + '">' +
        esc(name) + "</option>").join("") + '</select><button id="basket-add" type="button">Ajouter</button></div>' +
      '<p id="basket-status" role="status"></p>' +
      (lines.length
        ? '<form id="basket-form"><label>Date d’achat<input name="purchaseDay" type="date" required value="' +
          draft.purchaseDay + '"></label>' + lines.map((line) => row(line, shopping)).join("") +
          '<p id="basket-estimate" aria-live="polite"></p>' +
          '<p><small>Un prix réel laissé vide reste inconnu. Le stock reçoit les quantités achetées saisies.</small></p>' +
          '<div class="quicklinks"><button type="submit" value="save">Enregistrer le brouillon</button>' +
          '<button type="submit" value="checkout">Valider les achats</button></div></form>'
        : "<p>Le panier est vide.</p>") +
      "</details>";
  }

  function readLines(form, omitted) {
    return [...form.querySelectorAll("[data-ingredient]")]
      .filter((field) => field.dataset.ingredient !== omitted).map((field) => {
      const ingredient = field.dataset.ingredient;
      const amount = field.querySelector("[data-quantity]");
      const quantity = amount.value === "" ? null : amount.valueAsNumber;
      const packInput = field.querySelector("[data-pack]");
      const packSize = packInput.value === "" ? null : packInput.valueAsNumber;
      const packPriceCents = toCents(field.querySelector("[data-pack-price]"));
      if (quantity !== null && !(quantity > 0)) throw new Error("Chaque quantité réellement achetée doit être supérieure à zéro.");
      if (packSize !== null && !(packSize > 0)) throw new Error("Le conditionnement doit être supérieur à zéro.");
      if (packSize === null && packPriceCents !== null)
        throw new Error("Indiquez une quantité par paquet pour utiliser son prix estimé.");
      return { ingredient, quantity, totalCents: toCents(field.querySelector("[data-price]")), packSize, packPriceCents };
    });
  }

  function setup(w) {
    const scope = key(w);
    const previous = Journal.draft(scope);
    const panel = app.querySelector("#purchase-basket");
    const form = app.querySelector("#basket-form");
    const status = app.querySelector("#basket-status");
    let pending = false;
    const current = (omitted) => {
      const purchaseDay = form?.elements.purchaseDay.value ?? key(new Date());
      if (!parseDate(purchaseDay)) throw new Error("Indiquez une date d’achat valide.");
      return { purchaseDay, lines: form ? readLines(form, omitted) : [] };
    };

    async function perform(work) {
      if (pending) return;
      pending = true;
      for (const button of panel.querySelectorAll("button")) button.disabled = true;
      openWeeks.add(scope);
      panel.open = true;
      try {
        const message = await work();
        if (panel.isConnected) {
          render();
          const next = app.querySelector("#basket-status");
          next.textContent = message;
          next.tabIndex = -1;
          next.focus();
        }
      } catch (error) {
        status.textContent = error.message;
        journalMessage(error.message);
      } finally {
        pending = false;
        for (const button of panel.querySelectorAll("button")) button.disabled = false;
      }
    }

    async function save({ purchaseDay, lines }, checkout = false) {
      if (checkout && previous?.purchaseDay === purchaseDay && JSON.stringify(previous.lines) === JSON.stringify(lines))
        return previous;
      return Journal.saveDraft(scope, previous?.revision ?? null, purchaseDay, lines);
    }

    function add(ingredient) {
      perform(async () => {
        const data = current();
        if (data.lines.some((line) => line.ingredient === ingredient)) {
          await save(data);
          return "Ce produit est déjà dans le panier.";
        }
        await Journal.refresh();
        const missing = need(ingredient, totals(w)[ingredient] ?? 0);
        data.lines.push({ ingredient, quantity: missing || null, totalCents: null, packSize: null, packPriceCents: null });
        await save(data);
        return "Produit ajouté au panier.";
      });
    }

    app.querySelector("#courses-needs").addEventListener("click", (event) => {
      const button = event.target.closest("[data-basket-add]");
      if (button) add(button.dataset.basketAdd);
    });
    app.querySelector("#basket-add").onclick = () => add(app.querySelector("#basket-extra").value);
    if (!form) return;

    function updateQuotes() {
      const estimate = form.querySelector("#basket-estimate");
      const rows = [...form.querySelectorAll("[data-ingredient]")];
      let lines;
      try {
        lines = readLines(form);
      } catch {
        estimate.textContent = "Caisse estimée du panier : indéterminée";
        for (const row of rows) row.querySelector("[data-line-quote]").textContent = "";
        return;
      }
      estimate.textContent = estimateMarkup(lines);
      for (const [index, line] of lines.entries()) {
        const result = quote(line);
        rows[index].querySelector("[data-line-quote]").textContent = result.packs === null
          ? "Vrac ou conditionnement inconnu" : result.packs + " paquet(s) · surplus sur la quantité saisie : " +
            fmt(result.surplus) + " " + CATALOG[line.ingredient][1] + " · prix estimé : " + renderMoney(result.cents);
      }
    }

    form.addEventListener("input", updateQuotes);
    updateQuotes();
    form.querySelectorAll("[data-remove]").forEach((button) => {
      button.onclick = () => perform(async () => {
        await save(current(button.closest("fieldset").dataset.ingredient));
        return "Produit retiré.";
      });
    });
    form.onsubmit = (event) => {
      event.preventDefault();
      const checkout = event.submitter?.value === "checkout";
      perform(async () => {
        const data = current();
        if (checkout && data.lines.some((line) => line.quantity === null))
          throw new Error("Indiquez la quantité réellement achetée de chaque produit.");
        const draft = await save(data, checkout);
        if (!checkout) return "Brouillon enregistré.";
        await Journal.checkout(draft);
        return "Achats enregistrés. Stock et besoins actualisés.";
      });
    };
  }

  return { markup, setup };
})();
