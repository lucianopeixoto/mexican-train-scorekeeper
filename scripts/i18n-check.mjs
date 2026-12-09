#!/usr/bin/env node
// Validates every locale file against the English reference: same keys,
// no missing keys, no extra keys. Also checks that every locale file is
// registered in locales/index.ts and vice versa. Exits non-zero on any
// mismatch so it can run in CI and as part of `npm run build`.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const localesDir = join(here, "..", "client", "src", "locales");
const referenceCode = "en";

function flatten(obj, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, path, out);
    } else {
      out[path] = value;
    }
  }
  return out;
}

const reference = flatten(
  JSON.parse(readFileSync(join(localesDir, `${referenceCode}.json`), "utf8")),
);
const referenceKeys = Object.keys(reference).sort();

const files = readdirSync(localesDir)
  .filter((name) => name.endsWith(".json"))
  .sort();

const registry = readFileSync(join(localesDir, "index.ts"), "utf8");
const registeredCodes = [...registry.matchAll(/code:\s*"([^"]+)"/g)].map(
  (m) => m[1],
);

let failed = false;

for (const file of files) {
  const code = file.slice(0, -".json".length);
  const keys = Object.keys(
    flatten(JSON.parse(readFileSync(join(localesDir, file), "utf8"))),
  ).sort();
  const missing = referenceKeys.filter((k) => !keys.includes(k));
  const extra = keys.filter((k) => !referenceKeys.includes(k));
  if (missing.length > 0) {
    failed = true;
    console.error(`${code}: missing keys: ${missing.join(", ")}`);
  }
  if (extra.length > 0) {
    failed = true;
    console.error(`${code}: extra keys: ${extra.join(", ")}`);
  }
  if (missing.length === 0 && extra.length === 0) {
    console.log(`${code}: OK (${keys.length} keys)`);
  }
  if (!registeredCodes.includes(code)) {
    failed = true;
    console.error(`${code}: locale file exists but is not registered in locales/index.ts`);
  }
}

for (const code of registeredCodes) {
  if (!files.includes(`${code}.json`)) {
    failed = true;
    console.error(`${code}: registered in locales/index.ts but ${code}.json is missing`);
  }
}

if (failed) {
  console.error("i18n check failed.");
  process.exit(1);
}
console.log("i18n check passed.");
