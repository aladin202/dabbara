# Acceptance checklist
- Compare screenshots at 360, 390 and 430 CSS px with approved mockup; no overflow or hidden controls.
- All 37 recipes open; ingredients individually checkable, original text and quantities retained; guided cooking available and verified for each recipe.
- Search and filters work; back navigation restores context.
- Breakfast/dinner cooked toggles deduct stock once; lunch remains leftovers without cooked checkbox.
- Week navigation, shopping checklist, stock edits, budget edits and persistence survive reload.
- Grocery price calls only after explicit user action; mock network in tests; no paid calls.
- PWA manifest, PNG icons, standalone and offline shell remain functional; version caches and ensure online updates without clearing user data.
- Test keyboard/focus, RTL/LTR, contrast, timers, missing image fallback. No fabricated ratings or nutrition.
- Deliver PR with before/after screenshots of Today, Planning, Recipes, detail, Cooking, Courses, Profile, Budget, Stock; test commands/results, asset provenance, known limitations. Do not merge.