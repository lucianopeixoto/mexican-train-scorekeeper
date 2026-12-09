#!/usr/bin/env node
// Scaffolds a new language: copies the English reference locale to a new
// JSON file and registers it in locales/index.ts.
//
// Usage: npm run i18n:add -- <code> "<Display Name>"
// Example: npm run i18n:add -- de "Deutsch"
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [code, displayName] = process.argv.slice(2);
if (!code || !displayName) {
  console.error('Usage: npm run i18n:add -- <code> "<Display Name>"');
  process.exit(1);
}
if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(code)) {
  console.error(`Invalid locale code "${code}". Expected e.g. "de" or "pt-BR".`);
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const localesDir = join(here, "..", "client", "src", "locales");
const targetFile = join(localesDir, `${code}.json`);
if (existsSync(targetFile)) {
  console.error(`${code}.json already exists.`);
  process.exit(1);
}

const registryFile = join(localesDir, "index.ts");
const registry = readFileSync(registryFile, "utf8");
if (registry.includes(`code: "${code}"`)) {
  console.error(`${code} is already registered in locales/index.ts.`);
  process.exit(1);
}

// Variable name from the code: "pt-BR" -> ptBR, "zh-CN" -> zhCN.
const varName = code
  .split("-")
  .map((part, i) =>
    i === 0
      ? part.toLowerCase()
      : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase(),
  )
  .join("");

copyFileSync(join(localesDir, "en.json"), targetFile);

const importLine = `import ${varName} from "./${code}.json";`;
const lines = registry.split("\n");
const lastImportIndex = lines.reduce(
  (found, line, i) => (line.startsWith("import ") ? i : found),
  -1,
);
lines.splice(lastImportIndex + 1, 0, importLine);

const entryLine = `  { code: "${code}", name: "${displayName}", dict: ${varName} },`;
const closingIndex = lines.findIndex((line) => line.trim() === "];");
lines.splice(closingIndex, 0, entryLine);

writeFileSync(registryFile, lines.join("\n"));

console.log(`Created ${code}.json from the English reference.`);
console.log(`Registered "${displayName}" (${code}) in locales/index.ts.`);
console.log(`Next: translate the values in client/src/locales/${code}.json,`);
console.log("then run: npm run i18n:check");
