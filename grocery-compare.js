/* Pure comparison helpers; no network or credentials. */
(function (root) {
  function decimalParts(value) {
    const [mantissa, exponent = "0"] = String(value).split("e");
    const [integer, fraction = ""] = mantissa.split(".");
    return { coefficient: BigInt(integer + fraction), scale: Number(exponent) - fraction.length };
  }

  function packSize(value) {
    if (typeof value !== "string") return null;
    const text = value.toLowerCase().replace(/,/g, ".").trim();
    const match = text.match(/^(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l|pièces?|œufs|oeufs)$/u);
    if (!match) return null;
    const count = Number(match[1] ?? 1);
    const amount = Number(match[2]);
    const unit = match[3];
    const mass = unit === "kg" || unit === "g";
    const volume = ["ml", "cl", "l"].includes(unit);
    if (!Number.isSafeInteger(count) || count <= 0 || !Number.isFinite(amount) || amount <= 0)
      return null;
    if (!mass && !volume && !Number.isSafeInteger(amount)) return null;
    const { coefficient, scale } = decimalParts(match[2]);
    const conversion = { kg: 3, l: 3, cl: 1 }[unit] ?? 0;
    const quantity = Number(coefficient * BigInt(count) + "e" + (scale + conversion));
    if (!Number.isFinite(quantity) || quantity <= 0 ||
        (!mass && !volume && !Number.isSafeInteger(quantity))) return null;
    return { quantity, unit: mass ? "g" : volume ? "ml" : "pièce" };
  }

  function retailPriceCents(value) {
    if (typeof value !== "number" && typeof value !== "string") return null;
    const match = String(value).trim().match(/^(\d+)(?:[.,](\d{1,2}))?$/);
    if (!match) return null;
    const cents = Number(match[1] + (match[2] ?? "").padEnd(2, "0"));
    return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
  }

  function normalize(product, retailer) {
    if (!product || typeof product !== "object" || Array.isArray(product)) return null;
    const pack = packSize(product.pack_size);
    const rawId = product.id ?? product.product_id;
    const id = typeof rawId === "string" ? rawId.trim()
      : Number.isSafeInteger(rawId) && rawId >= 0 ? String(rawId) : "";
    const title = product.title ?? product.name;
    const cents = retailPriceCents(product.price);
    if (!pack || !id || cents === null || typeof title !== "string" || !title.trim()) return null;
    return {
      retailer, id,
      title: title.trim(), priceCents: cents, ...pack,
      available: product.available === true || product.availability === "InStock",
      url: product.url ?? null,
    };
  }

  function quote(product, quantity, unit) {
    if (!product?.available || product.unit !== unit || !Number.isFinite(quantity) || quantity <= 0 ||
        !Number.isFinite(product.quantity) || product.quantity <= 0) return null;
    if (!Number.isSafeInteger(product.priceCents) || product.priceCents <= 0) return null;
    const need = decimalParts(quantity);
    const pack = decimalParts(product.quantity);
    const scale = Math.min(need.scale, pack.scale);
    const required = need.coefficient * 10n ** BigInt(need.scale - scale);
    const size = pack.coefficient * 10n ** BigInt(pack.scale - scale);
    const packCount = (required + size - 1n) / size;
    const packs = Number(packCount);
    const totalCents = packs * product.priceCents;
    if (!Number.isSafeInteger(packs) || !Number.isSafeInteger(totalCents)) return null;
    const remainder = Number((packCount * size - required) + "e" + scale);
    return { ...product, packs, totalCents, remainder };
  }

  function compare(products, quantity, unit, approvedIds) {
    const approved = new Set(approvedIds ?? []);
    return products.filter((product) => product && approved.has(product.retailer + ":" + product.id))
      .map((product) => quote(product, quantity, unit))
      .filter(Boolean)
      .sort((a, b) => a.totalCents - b.totalCents || a.remainder - b.remainder);
  }

  function formatCents(cents) {
    const digits = String(cents).padStart(3, "0");
    return digits.slice(0, -2) + "." + digits.slice(-2);
  }

  root.GroceryCompare = { packSize, normalize, quote, compare, formatCents };
})(globalThis);
