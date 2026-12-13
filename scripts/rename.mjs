#!/usr/bin/env node
// Gives the project its name. Run once, from the project folder:
//   node scripts/rename.mjs --name "Nova" --ticker NOVA --domain nova.xyz [--x novahq] [--github novahq/nova]
// Rewrites the placeholders PQBrand / pqbrand / PQBRAND / PQTKR / pqbrand.example in every text file
// (web, CLI, deploy scripts, the key-derivation labels in lib/engine/keys.ts), renames cli/bin/pqbrand.mjs,
// and fills lib/brand.ts. `node scripts/rename.mjs --check` lists any placeholder still left.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const SKIP = new Set(["node_modules", ".next", ".next-prod", ".deploy", ".data", ".git", "_src"]);
const TEXT = /(\.(ts|tsx|mjs|js|json|md|sh|css|txt|svg|yml|yaml)|^LICENSE)$/;
const self = path.join(root, "scripts", "rename.mjs");
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (TEXT.test(e.name) && p !== self) files.push(p);
  }
})(root);

const TOKENS = /pqbrand\.example|PQBRAND|PQBrand|pqbrand|PQTKR/g;
if (process.argv.includes("--check")) {
  const left = files.filter((f) => TOKENS.test(fs.readFileSync(f, "utf8")) && (TOKENS.lastIndex = 0, true)).map((f) => path.relative(root, f));
  console.log(left.length ? `placeholders still in ${left.length} files:\n  ${left.join("\n  ")}` : "no placeholders left");
  process.exit(0);
}

if (arg("domain-only")) {
  const dom = arg("domain-only").toLowerCase(); if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dom)) throw new Error("--domain-only example.com");
  let k = 0; for (const f of files) { const s = fs.readFileSync(f, "utf8"), t = s.replaceAll("pqbrand.example", dom); if (t !== s) { fs.writeFileSync(f, t); k++; } }
  console.log(`domain set to ${dom} in ${k} files`); process.exit(0);
}
const name = arg("name"), ticker = (arg("ticker") || "").replace(/^\$/, "").toUpperCase(), domain = (arg("domain") || "").toLowerCase();
if (!name || !/^[A-Za-z][A-Za-z0-9 ]{1,30}$/.test(name)) throw new Error('--name "Name" (letters, digits, spaces)');
if (!/^[A-Z0-9]{2,12}$/.test(ticker)) throw new Error("--ticker ABC (2-12 letters or digits)");
if (domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error("--domain example.com");
const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "");
const map = { "pqbrand.example": domain || "pqbrand.example", PQBRAND: slug.toUpperCase(), PQBrand: name, pqbrand: slug, PQTKR: ticker };

let n = 0;
for (const f of files) {
  const s = fs.readFileSync(f, "utf8"), t = s.replace(TOKENS, (m) => map[m]);
  if (t !== s) { fs.writeFileSync(f, t); n++; }
}
const bin = path.join(root, "cli/bin/pqbrand.mjs");
if (fs.existsSync(bin)) fs.renameSync(bin, path.join(root, `cli/bin/${slug}.mjs`));

const brandFile = path.join(root, "lib/brand.ts");
let b = fs.readFileSync(brandFile, "utf8");
const x = arg("x"), gh = arg("github");
if (x) b = b.replace(/x: ".*?",/, `x: "https://x.com/${x.replace(/^@/, "")}",`);
if (gh) b = b.replace(/github: ".*?",/, `github: "https://github.com/${gh}",`);
fs.writeFileSync(brandFile, b);
console.log(`renamed to ${name} ($${ticker}, ${domain || "domain pending"}, slug "${slug}") in ${n} files`);
