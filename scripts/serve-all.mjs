// Serves the three sites on three different local host names, as the agentify-website
// skill's "Two linked sites" section asks: 127.0.0.1, localhost and [::1]. On one host
// name the runtime's key cookie would reach the partner sites.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const config = JSON.parse(readFileSync(new URL("../sites.config.json", import.meta.url), "utf8"));
const children = [];
for (const site of config.sites) {
  const url = new URL(site.local);
  const args = ["vendor/agentify-website/scripts/serve_site.mjs", `sites/${site.folder}`, "--port", String(site.port)];
  if (url.hostname === "[::1]") {
    args.push("--host", "::1");
  } else {
    args.push("--open-as", url.hostname);
  }
  const child = spawn(process.execPath, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk) => process.stdout.write(`[${site.folder}] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[${site.folder}] ${chunk}`));
  children.push(child);
}
console.log("\nOpen WebPilot AI at http://127.0.0.1:8080/  (Ctrl+C stops all three sites)\n");
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const child of children) {
      child.kill();
    }
    process.exit(0);
  });
}
