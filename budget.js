const Budget = (() => {
  const money = (cents) => (cents / 100).toFixed(2) + " €";
  const fieldValue = (cents) => cents === null ? "" : (cents / 100).toFixed(2);
  const field = (name, cents, required = false) =>
    '<input name="' + name + '" type="number" min="0" step="0.01" inputmode="decimal" value="' +
    fieldValue(cents) + '"' + (required ? " required" : "") + ">";

  function parseMoney(control) {
    if (!control.value) return null;
    const match = control.value.match(/^(\d+)(?:\.(\d{1,2}))?$/);
    if (!match) throw new Error("Indiquez un montant positif ou nul avec au plus deux décimales.");
    const value = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
    if (!Number.isSafeInteger(value)) throw new Error("Ce montant dépasse le plafond de saisie.");
    return value;
  }

  function figures(w) {
    const details = Journal.budget(key(w));
    const past = key(w) < key(week(new Date()));
    const target = details.target?.amountCents ?? (past ? null : details.defaultTarget.amountCents);
    const contested = details.manualCents !== null && details.residualCents === null &&
      (details.receipts > 0 || details.reconciliation !== null);
    const actual = details.incomplete || contested ? null :
      details.receipts ? details.knownCents + (details.residualCents ?? 0) : details.manualCents ?? 0;
    const remaining = target === null || actual === null ? null : target - actual;
    return { ...details, past, target, actual, remaining, contested };
  }

  function summary(w) {
    const budget = figures(w);
    const targetStatus = budget.target === null ? "Inconnue" :
      money(budget.target) + (Journal.budget(key(w)).target ? "" : " (défaut suggéré)");
    return '<section class="summary budget-summary" aria-label="Bilan de la semaine">' +
      '<small>Budget restant réel</small><strong>' +
      (budget.remaining === null ? "Indéterminé" : money(budget.remaining)) + '</strong>' +
      '<dl class="budget-figures"><div><dt>Dépenses réelles</dt><dd>' +
      (budget.actual === null ? "Total indéterminé" : money(budget.actual)) +
      '</dd></div><div><dt>Budget cible</dt><dd>' + targetStatus + '</dd></div></dl>' +
      (budget.receipts || budget.manualCents !== null
        ? '<p>Reçus connus : ' + money(budget.knownCents) + (budget.incomplete ? " (partiel)" : "") +
          ' · Saisie manuelle : ' + (budget.manualCents === null ? "—" : money(budget.manualCents)) +
          (budget.residualCents === null ? "" : " · Résiduel rapproché : " + money(budget.residualCents)) + '</p>'
        : '') +
      (budget.contested ? '<p>Sources à rapprocher avant de calculer le total.</p>' : '') +
      '</section>';
  }

  function forecast(w) {
    const budget = figures(w);
    const estimate = estimateData(w);
    const after = budget.remaining === null || estimate.incomplete ? null : budget.remaining - estimate.cents;
    return '<article class="budget-estimate"><h2>' +
      (budget.past ? "Simulation au stock actuel" : "Prévision restante") + '</h2><strong>' +
      money(estimate.cents) + (estimate.incomplete ? " (partielle)" : "") +
      '</strong><small>Prix indicatifs, hors épices et conditionnements.</small>' +
      '<p>Reste après ' + (budget.past ? "simulation" : "prévision") + ' : ' +
      (after === null ? "Indéterminé" : money(after)) + '</p></article>';
  }

  function receiptAmount(receipt) {
    const known = receipt.lines.reduce((total, line) => total + (line.totalCents ?? 0), 0);
    if (receipt.lines.every((line) => line.totalCents === null)) return "Prix inconnu";
    return money(known) + (receipt.lines.some((line) => line.totalCents === null) ? " (partiel)" : "");
  }

  function lineLabel(line) {
    return ingredientLabel(line.ingredient, true) + " · " + fmt(line.quantity) + " " +
      CATALOG[line.ingredient][1] + " · " + (line.totalCents === null ? "Prix inconnu" : money(line.totalCents));
  }

  function receiptMarkup(receipt) {
    return '<details class="budget-receipt"><summary>' + dateLabel(parseDate(receipt.day)) + " · " +
      (receipt.lines.length ? receiptAmount(receipt) : "Reçu annulé") + '</summary>' +
      '<ul>' + receipt.lines.map((line) => '<li>' + lineLabel(line) + '</li>').join("") + '</ul>' +
      (receipt.lines.length ? '<form data-correct="' + esc(receipt.id) + '">' +
        receipt.lines.map((line, index) => '<fieldset><legend>' + ingredientLabel(line.ingredient, true) +
          '</legend><div class="budget-edit-fields"><label>Quantité (' + CATALOG[line.ingredient][1] +
          ')<input name="quantity-' + index + '" type="number" min="0" step="any" value="' +
          line.quantity + '" required></label><label>Prix réel de la ligne (€)' +
          field("price-" + index, line.totalCents) + '</label></div><label><input name="remove-' +
          index + '" type="checkbox"> Retirer cette ligne</label></fieldset>').join("") +
        '<label>Motif de correction<input name="reason" required></label>' +
        '<button>Enregistrer la correction</button></form>' : '') +
      (receipt.revisions.length > 1 ? '<ol class="budget-revisions">' +
        receipt.revisions.map((revision) => '<li>' +
          (revision.reason ? esc(revision.reason) : "Reçu initial") +
          (revision.lines.length ? '<ul>' + revision.lines.map((line) => '<li>' +
            lineLabel(line) + '</li>').join("") + '</ul>' : ' · Annulation') +
          '</li>').join("") + '</ol>' : '') + '</details>';
  }

  function reconciliationMarkup(budget, receipts) {
    const active = receipts.filter((receipt) => receipt.lines.length);
    if (budget.manualCents === null || (!active.length && !budget.contested)) return "";
    const action = active.length ? "Confirmer le rapprochement" : "Confirmer la saisie seule";
    const instructions = active.length
      ? "Pour chaque reçu, indiquez la part déjà incluse dans la saisie manuelle. Saisissez 0 € si le reçu est hors agrégat."
      : "Aucun reçu actif. Confirmez que la saisie manuelle de " + money(budget.manualCents) + " reste valable.";
    return '<details class="budget-reconciliation"><summary>Rapprocher la saisie et les reçus</summary>' +
      '<p>' + instructions + '</p>' +
      '<form id="budget-reconcile">' + active.map((receipt, index) => {
        const previous = budget.reconciliation?.included.find((line) =>
          line.receiptId === receipt.id && line.revision === receipt.revision);
        return '<label>Part incluse · ' + dateLabel(parseDate(receipt.day)) + ' · ' + receiptAmount(receipt) +
          field("included-" + index, previous?.amountCents ?? null, true) + '</label>';
      }).join("") + '<label>Motif du rapprochement<input name="reason" required></label>' +
      '<button>' + action + '</button></form></details>';
  }

  let selectedMonth = null;

  function monthlySummary(month) {
    const report = Journal.monthlyBudget(month);
    const partial = report.incomplete || report.unallocated.length > 0;
    const label = report.incomplete ? "Sous-total des montants connus" : "Dépenses sur reçus datés";
    const amount = report.incomplete && !report.hasKnownAmount ? "Aucun montant connu" : money(report.knownCents);
    return '<p>' + label + ' : <strong>' + amount + '</strong></p>' +
      (report.receipts ? "" : "<p>Aucun reçu daté pour ce mois.</p>") +
      (partial ? "<p>Le total réel du mois est indéterminé.</p>" : "") +
      (report.incomplete ? "<p>Certains prix des reçus sont inconnus.</p>" : "") +
      (report.unallocated.length ? "<h3>Montants historiques sans date d’achat</h3>" +
        "<p>Ces montants ne sont attribués à aucun mois. Une semaine à cheval peut apparaître dans deux bilans.</p><ul>" +
        report.unallocated.map(({ week, amountCents, reconciled }) =>
          "<li>Semaine du " + dateLabel(parseDate(week)) + " : " + money(amountCents) +
          (reconciled ? " (résiduel rapproché)" : "") + "</li>").join("") + "</ul>" : "");
  }

  function markup(w) {
    const budget = figures(w);
    const receipts = Journal.history(key(w));
    const month = selectedMonth ?? key(w).slice(0, 7);
    return '<p id="budget-status" role="status"></p>' +
      '<article class="budget-fields"><form id="budget-target">' +
      '<label>Budget cible (€)' + field("amount", budget.target, true) + '</label>' +
      '<button>Confirmer la cible de la semaine</button></form>' +
      '<form id="budget-default"><label>Défaut des nouvelles semaines (€)' +
      field("amount", budget.defaultTarget.amountCents, true) + '</label>' +
      '<button>Enregistrer le défaut</button></form>' +
      (budget.reconciliation ? "" : '<form id="budget-manual"><label>Dépenses réelles (€)' +
        field("amount", budget.manualCents) + '</label><small>Saisie manuelle de cette semaine.</small>' +
        '<button>Enregistrer la saisie manuelle</button></form>') + '</article>' +
      forecast(w) +
      '<section class="budget-history"><h2>Bilan mensuel</h2>' +
      '<label>Mois du bilan <input id="budget-month" type="month" value="' + month + '"></label>' +
      '<div id="budget-month-result" aria-live="polite">' + monthlySummary(month) + '</div></section>' +
      '<section class="budget-history"><h2>Historique des achats</h2>' +
      (receipts.length ? receipts.map(receiptMarkup).join("") : '<p>Aucun reçu cette semaine.</p>') +
      reconciliationMarkup(budget, receipts) + '</section>';
  }

  function setup(w) {
    const day = key(w);
    const budget = Journal.budget(day);
    const receipts = Journal.history(day);
    const status = app.querySelector("#budget-status");
    app.querySelector("#budget-month").onchange = (event) => {
      const month = event.target.value;
      if (!parseDate(month + "-01")) {
        event.target.value = selectedMonth ?? day.slice(0, 7);
        return;
      }
      selectedMonth = month;
      app.querySelector("#budget-month-result").innerHTML = monthlySummary(month);
    };

    function submit(form, work) {
      if (!form) return;
      form.onsubmit = async (event) => {
        event.preventDefault();
        const button = event.submitter ?? form.querySelector("button");
        if (button.disabled) return;
        button.disabled = true;
        try {
          await work(form.elements);
          if (status.isConnected) {
            render();
            app.querySelector("#budget-status").textContent = "Budget mis à jour.";
          }
        } catch (error) {
          if (error.manualChanged && status.isConnected) {
            await Journal.refresh().catch(() => {});
            if (status.isConnected) {
              render();
              app.querySelector("#budget-status").textContent = error.message;
              const details = app.querySelector(".budget-reconciliation");
              if (details) details.open = true;
            }
          } else {
            status.textContent = error.message;
          }
        } finally {
          button.disabled = false;
        }
      };
    }

    const target = (type, prior) => (fields) => {
      const amountCents = parseMoney(fields.amount);
      return Journal.commit(type, day, { amountCents, expectedRevision: prior?.id ?? null });
    };
    submit(app.querySelector("#budget-target"), target("budgetTarget", budget.target));
    submit(app.querySelector("#budget-default"), target("budgetDefault", budget.defaultTarget));
    submit(app.querySelector("#budget-manual"), (fields) => {
      const amount = parseMoney(fields.amount);
      if (amount === null) throw new Error("Indiquez un montant, y compris 0 €.");
      return Journal.commit("preference", day, { name: "spent:" + day, value: String(amount / 100) });
    });

    const active = receipts.filter((receipt) => receipt.lines.length);
    submit(app.querySelector("#budget-reconcile"), (fields) => Journal.commit("reconcile", day, {
      reason: fields.reason.value, expectedRevision: budget.reconciliation?.id ?? null,
      expectedManualCents: budget.manualCents,
      included: active.map((receipt, index) => ({
        receiptId: receipt.id, revision: receipt.revision,
        amountCents: parseMoney(fields["included-" + index]),
      })),
    }));
    for (const form of app.querySelectorAll("[data-correct]")) {
      const receipt = active.find((entry) => entry.id === form.dataset.correct);
      submit(form, (fields) => {
        const lines = receipt.lines.flatMap((line, index) => fields["remove-" + index].checked ? [] : [{
          ...line, quantity: fields["quantity-" + index].valueAsNumber,
          totalCents: parseMoney(fields["price-" + index]),
        }]);
        return Journal.commit("purchaseCorrection", receipt.day, {
          receiptId: receipt.id, expectedRevision: receipt.revision, reason: fields.reason.value, lines,
        });
      });
    }
  }

  return { summary, markup, setup };
})();
