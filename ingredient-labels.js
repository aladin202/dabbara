// Keyed by the existing catalog IDs. French stays the source for price queries.
const ingredientTranslations = {
  chicken: "دجاج حلال",
  beef: "لحم بقري مفروم حلال",
  steak: "ستيك بقري حلال",
  salmon: "سلمون",
  ham: "جامبون دندون حلال",
  pasta: "مقرونة",
  rice: "روز",
  lentil: "عدس أحمر",
  tomatoCan: "طماطم مرحية معلّبة",
  paste: "طماطم معجونة",
  tuna: "تن مصفّى",
  corn: "ذرة",
  oil: "زيت",
  soy: "صوص الصوجا حلال",
  mayo: "مايونيز",
  mustard: "موتارد",
  bread: "خبز كامل",
  tortilla: "تورتيّا",
  egg: "عظم",
  cheese: "جبن حلال",
  cream: "كريمة",
  butter: "زبدة",
  blanc: "فرماج بلان",
  freshCheese: "جبن طري",
  yogurt: "ياغورت طبيعي",
  potato: "بطاطا",
  carrot: "سفنارية",
  onion: "بصل",
  garlic: "ثوم",
  pepper: "فلفل حلو",
  mushroom: "شومبينيون",
  lettuce: "سلاطة خضرا",
  tomato: "طماطم",
  cucumber: "خيار",
  avocado: "أفوكادو",
  lemon: "عصير قارص",
  frozenVeg: "خضرة مجمّدة مخلوطة",
  broccoli: "بروكولي",
};

function ingredientLabel(id, markup = false) {
  const [name] = CATALOG[id];
  const translation = ingredientTranslations[id];
  if (!translation) return name;
  return (
    name +
    (markup
      ? ' <span class="ingredient-translation">(<bdi lang="ar-TN" dir="rtl">' +
        translation +
        "</bdi>)</span>"
      : " (\u2067" + translation + "\u2069)")
  );
}
