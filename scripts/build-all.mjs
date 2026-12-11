// Builds (or with --check, only checks) the agent network of every site, with the
// challenge's official build script and each site's own copy of the runtime.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const config = JSON.parse(readFileSync(new URL("../sites.config.json", import.meta.url), "utf8"));
const check = process.argv.includes("--check");
let failed = false;
for (const site of config.sites) {
  const dir = `sites/${site.folder}`;
  console.log(`\n=== ${site.folder} (${site.network}) ===`);
  const args = [
    "vendor/agentify-website/scripts/build_network.mjs",
    `${dir}/${site.network}.hocon`,
    "--manifest", `${dir}/agent-manifest.json`,
    "--runtime", `${dir}/runtime`,
  ];
  if (check) {
    args.push("--check");
  }
  const run = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  failed ||= run.status !== 0;
}
process.exitCode = failed ? 1 : 0;
