// Takes 3:2 screenshots of the three sites for the README and the Devpost gallery.
// Needs the sites served first (npm run serve).
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CdpClient } from "./lib/cdp_client.mjs";
import { ChromeLauncher } from "./lib/chrome_launcher.mjs";

const SHOTS = [
  ["webpilot-hero", "http://127.0.0.1:8080/", 0],
  ["webpilot-river-plan", "http://127.0.0.1:8080/", "#river"],
  ["webpilot-how-it-works", "http://127.0.0.1:8080/", "#how"],
  ["ashroy-shelters", "http://localhost:8081/", "#find"],
  ["ashroy-hold", "http://localhost:8081/", "#hold"],
  ["shastho-camps", "http://[::1]:8083/", "#find"],
];
const out = new URL("../../docs/screenshots/", import.meta.url).pathname;
const profile = await mkdtemp(path.join(os.tmpdir(), "webpilot-shots-"));
const chrome = new ChromeLauncher(ChromeLauncher.locate(process.argv[2]), 9783, profile, path.join(profile, "chrome.log"));
await chrome.start();
const client = await CdpClient.connect(9783);
try {
  for (const [name, url, anchor] of SHOTS) {
    const { targetId } = await client.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await client.send("Target.attachToTarget", { targetId, flatten: true });
    await client.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false }, sessionId);
    await client.send("Page.enable", {}, sessionId);
    await client.send("Page.navigate", { url }, sessionId);
    await CdpClient.sleep(2500);
    if (anchor) {
      await client.evaluate(sessionId, `document.querySelector(${JSON.stringify(anchor)}).scrollIntoView(); window.scrollBy(0, -16); true`);
      await CdpClient.sleep(400);
    }
    const shot = await client.send("Page.captureScreenshot", { format: "png" }, sessionId);
    await writeFile(path.join(out, `${name}.png`), Buffer.from(shot.data, "base64"));
    console.log(`docs/screenshots/${name}.png`);
    await client.send("Target.closeTarget", { targetId });
  }
} finally {
  client.close();
  await chrome.stop();
}
