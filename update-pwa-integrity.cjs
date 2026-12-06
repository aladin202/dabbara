// Run after editing a published shell file: node update-pwa-integrity.cjs
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

function integrity(content) {
  return "sha256-" + createHash("sha256").update(content).digest("base64");
}

const assets = require("./assets/precache.json");
const files = [
  "./",
  "./index.html",
  "./gourmet.css",
  "./gourmet.js",
  "./app.js",
  "./recipes.js",
  "./ingredients.js",
  "./ingredient-labels.js",
  "./cooking-steps.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./grocery-api.js",
  "./grocery-compare.js",
  ...assets,
];
const hashes = Object.fromEntries(
  files.map((file) => [
    file,
    integrity(
      fs.readFileSync(
        path.join(__dirname, file === "./" ? "index.html" : file),
      ),
    ),
  ]),
);
const manifest = JSON.stringify(hashes, null, 2) + "\n";
fs.writeFileSync(path.join(__dirname, "release-files.json"), manifest);
const worker = path.join(__dirname, "sw.js");
const source = fs.readFileSync(worker, "utf8");
fs.writeFileSync(
  worker,
  source.replace(
    /const RELEASE = "[^"]+";/,
    'const RELEASE = "' + integrity(manifest) + '";',
  ),
);
