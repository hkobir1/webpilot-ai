// Switches every cross-site URL between the local and production origins in
// sites.config.json: partner tools, link_labels, allowed_peers, bridge callers and page
// links. Then rebuild with `npm run build`.
//   node scripts/set-urls.mjs production
//   node scripts/set-urls.mjs local
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const target = process.argv[2];
if (!["local", "production"].includes(target)) {
  console.error("Usage: node scripts/set-urls.mjs local|production");
  process.exit(2);
}
const root = new URL("..", import.meta.url).pathname;
const config = JSON.parse(readFileSync(path.join(root, "sites.config.json"), "utf8"));
const other = target === "local" ? "production" : "local";
const pairs = config.sites.map((site) => [site[other], site[target]]);
for (const site of config.sites) {
  if (target === "production" && !site.production.startsWith("https://")) {
    console.error(`Production origin for ${site.folder} must use https.`);
    process.exit(2);
  }
}
// Only the site's own source files: never the runtime, tests or generated files.
const SOURCES = /\.(hocon|html|js|json)$/;
const SKIP = new Set(["runtime", "tests", "node_modules"]);
let changed = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (SKIP.has(name)) {
      continue;
    }
    if (statSync(full).isDirectory()) {
      walk(full);
    } else if (SOURCES.test(name)) {
      const before = readFileSync(full, "utf8");
      let after = before;
      for (const [from, to] of pairs) {
        after = after.split(from).join(to);
      }
      if (after !== before) {
        writeFileSync(full, after);
        changed += 1;
        console.log(`updated ${path.relative(root, full)}`);
      }
    }
  }
}
walk(path.join(root, "sites"));
console.log(`\n${changed} files now use ${target} origins. Run: npm run build`);
