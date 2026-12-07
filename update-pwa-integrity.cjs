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
  "./poc-prices.html",
  "./gourmet.css",
  "./gourmet.js",
  "./app.js",
  "./backup.js",
  "./journal.js",
  "./basket.js",
  "./budget.js",
  "./device-status.js",
  "./recipe-data.js",
  "./recipe-catalog.js",
  "./backup-v1-limits.js",
  "./ingredient-labels.js",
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
const releaseFiles = path.join(__dirname, "release-files.json");
const worker = path.join(__dirname, "sw.js");
const source = fs.readFileSync(worker, "utf8");
const expectedWorker = source.replace(
  /const RELEASE = "[^"]+";/,
  'const RELEASE = "' + integrity(manifest) + '";',
);
if (process.argv.includes("--check")) {
  if (fs.readFileSync(releaseFiles, "utf8") !== manifest || source !== expectedWorker) {
    console.error("Empreintes PWA obsolètes. Exécuter node update-pwa-integrity.cjs.");
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(releaseFiles, manifest);
  fs.writeFileSync(worker, expectedWorker);
}
