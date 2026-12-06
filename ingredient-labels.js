function ingredientLabel(id, markup = false) {
  const [name] = CATALOG[id];
  const translation = ingredientTranslations[id];
  if (!translation) return name;
  return (
    (markup ? esc(name) : name) +
    (markup
      ? ' <span class="ingredient-translation">(<bdi lang="ar-TN" dir="rtl">' +
        esc(translation) +
        "</bdi>)</span>"
      : " (\u2067" + translation + "\u2069)")
  );
}
