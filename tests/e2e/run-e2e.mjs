// End-to-end check of the three linked sites in headless Chrome, with a scripted mock
// LLM router and a fake key, so no model is called and nothing leaves this machine.
// It needs the sites served first:  npm run serve   (then, in another terminal)  npm run e2e
//
// The helpers in lib/ are copied unchanged from the challenge repository's
// tests/linking/chrome (Apache-2.0).
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CdpClient } from "./lib/cdp_client.mjs";
import { ChromeLauncher } from "./lib/chrome_launcher.mjs";
import { LinkCallRun } from "./lib/link_call_run.mjs";
import { MockRouter } from "./lib/mock_router.mjs";

const KEY = "sk-test-not-a-real-key";
const ROUTER_PORT = 8791;
const DEVTOOLS_PORT = 9782;
const ROUTER = `http://127.0.0.1:${ROUTER_PORT}/v1`;
const MODEL = "gpt-4.1-mini";
const HUB = "http://127.0.0.1:8080/";
const ASHROY = "http://localhost:8081/";
const SHASTHO = "http://[::1]:8083/";

const results = [];
function expect(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "  PASS" : "  FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** The partner's chats the router saw, newest last. */
function partnerChats(router) {
  return router.records.filter((r) => r.kind === "chat" && r.role === "partner");
}

/** :return: The parsed receipt of the partner's last website tool call. */
function lastPartnerReceipt(router) {
  for (const chat of partnerChats(router).reverse()) {
    if (chat.lastToolResult) {
      try {
        return JSON.parse(chat.lastToolResult);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** :return: Console errors that are not the harmless ones the skill's docs list. */
function consoleErrors(evidence) {
  return evidence.console.filter((entry) => /error/i.test(entry.type || entry.level || "")
    && !/Password field is not contained|agent-manifest\.json|favicon/i.test(JSON.stringify(entry)));
}

async function visit(client, router, { url, message, tool, request, read, windowPlan = null, watch = [] }) {
  router.use(request, 1);
  router.aim(tool, null);
  router.read(read ? read.tool : null, read ? read.args : null);
  router.watch(watch);
  router.records.length = 0;
  const run = new LinkCallRun(client, KEY);
  let error = null;
  try {
    await run.open(url);
    await run.applySetup(ROUTER, MODEL);
    await run.turn(message, "allow", 60000, windowPlan);
    await run.finish();
  } catch (caught) {
    error = String(caught.message || caught);
  } finally {
    await run.close();
    router.read(null, null);
    router.watch([]);
  }
  return { evidence: run.evidence(), error };
}

async function main() {
  const chromePath = ChromeLauncher.locate(process.argv[2]);
  if (!chromePath) {
    console.error("Chrome not found. Pass its path: node tests/e2e/run-e2e.mjs <chrome>");
    process.exit(2);
  }
  for (const url of [HUB, ASHROY, SHASTHO]) {
    const answer = await fetch(new URL("agent-manifest.json", url)).catch(() => null);
    if (!answer?.ok) {
      console.error(`${url} is not up. Run "npm run serve" first.`);
      process.exit(2);
    }
  }
  const router = new MockRouter(KEY, "", 1, 100);
  await router.listen(ROUTER_PORT);
  const profile = await mkdtemp(path.join(os.tmpdir(), "webpilot-e2e-"));
  const chrome = new ChromeLauncher(chromePath, DEVTOOLS_PORT, profile, path.join(profile, "chrome.log"));
  await chrome.start();
  const client = await CdpClient.connect(DEVTOOLS_PORT);
  try {
    console.log("\n1. WebPilot AI asks Ashroy Shelters (shared read in a hidden frame)");
    {
      const request = "Which Charghat shelters have places for 6 people with a ramp?";
      const { evidence, error } = await visit(client, router, {
        url: HUB, message: "We are 6 in Charghat, my mother uses a wheelchair. Where can we go?",
        tool: "ashroy_shelters", request, read: { tool: "website_find_shelters", args: { union: "Charghat", people: 6, needs: ["ramp"] } },
      });
      expect("driver ran without error", error === null, error ?? "");
      expect("turn ended", evidence.outcome === "ended", evidence.outcome);
      expect("one consent card, naming Ashroy Shelters", evidence.cards === 1 && /Ashroy Shelters/.test(evidence.cardTexts[0] || ""), String(evidence.cards));
      expect("nothing reached Ashroy before the card was answered", !evidence.requests.some((r) => r.host === "localhost:8081" && r.wall && r.wall < (evidence.timing.consentAnsweredAt || 0) - 5));
      const partner = partnerChats(router)[0];
      expect("Ashroy's network ran on the visitor's model", partner?.model === MODEL, partner?.model);
      expect("Ashroy shares its reads and its hold with WebPilot AI, not its page-only form tool",
        partner && ["website_find_shelters", "website_get_shelter_state", "website_hold_places"].every((t) => partner.websiteTools.includes(t)) && !partner.websiteTools.includes("website_prefill_hold_form"),
        partner?.websiteTools.join(", "));
      const receipt = lastPartnerReceipt(router);
      expect("find_shelters ran on Ashroy's origin and found the Charghat flood shelter first",
        receipt?.status === "succeeded" && receipt.result.shelters[0].id === "charghat-cyclone-shelter", receipt?.status);
      expect("the answer reached WebPilot AI's chat", /PARTNER_ANSWER/.test(evidence.finalAnswer || ""), (evidence.finalAnswer || "").slice(0, 80));
      // On loopback hosts the runtime copies the saved key into a cookie for the page's own
      // host name (runtime/byok.js), so only partner origins are checked here.
      {
        const leaks = evidence.requests.filter((r) => !r.url.startsWith(ROUTER) && r.host !== new URL(HUB).host && (r.authorization || r.keyIn.length));
        expect("no partner site got an Authorization header or the key", leaks.length === 0, JSON.stringify(leaks.map((r) => [r.method, r.url, r.keyIn])).slice(0, 400));
      }
      expect("no console errors", consoleErrors(evidence).length === 0, JSON.stringify(consoleErrors(evidence)).slice(0, 300));
    }

    console.log("\n2. WebPilot AI holds places at Ashroy (shared write in Ashroy's own window)");
    {
      const typed = { name: "Rahima Begum", phone: "01712345678" };
      const request = "Hold places at Baliadanga College Hall for 2 adults and 1 child.";
      const { evidence, error } = await visit(client, router, {
        url: HUB, message: "Yes, hold places at Baliadanga College Hall for 2 adults and 1 child.",
        tool: "ashroy_shelters", request,
        read: { tool: "website_hold_places", args: { shelterId: "baliadanga-college", adults: 2, children: 1 } },
        windowPlan: { origin: "http://localhost:8081", fields: typed, submit: true },
        watch: Object.values(typed),
      });
      expect("driver ran without error", error === null, error ?? "");
      expect("the chat asked to open Ashroy's window", evidence.windowPrompts.length === 1, String(evidence.windowPrompts.length));
      expect("the window opened on Ashroy's origin and the visitor submitted it",
        String(evidence.partnerWindow.url).startsWith("http://localhost:8081/bridge/") && evidence.partnerWindow.acted, evidence.partnerWindow.url);
      const receipt = lastPartnerReceipt(router);
      expect("the hold succeeded with an ASH- reference", receipt?.result?.ok === true && /^ASH-/.test(receipt.result.reference), JSON.stringify(receipt?.result || {}).slice(0, 120));
      expect("the result holds no name or phone", !JSON.stringify(receipt || {}).includes("Rahima") && !JSON.stringify(receipt || {}).includes("01712345678"));
      expect("no model request ever contained the name or phone", router.records.every((r) => !r.watchedSeen || r.watchedSeen.length === 0));
      expect("WebPilot AI's page showed no dialog of its own", evidence.dialogs.length === 0, String(evidence.dialogs.length));
    }

    console.log("\n3. WebPilot AI asks Shastho Camps");
    {
      const request = "Which camps in Sonatola offer pregnancy check-ups this week?";
      const { evidence, error } = await visit(client, router, {
        url: HUB, message: "My wife is pregnant, we live in Sonatola. Where can she get a check-up?",
        tool: "shastho_camps", request, read: { tool: "website_find_camps", args: { union: "Sonatola", service: "maternal_checkup" } },
      });
      expect("driver ran without error", error === null, error ?? "");
      expect("one consent card, naming Shastho Camps", evidence.cards === 1 && /Shastho Camps/.test(evidence.cardTexts[0] || ""));
      const partner = partnerChats(router)[0];
      expect("Shastho shares reads only: no token booking from another site",
        partner && partner.websiteTools.includes("website_find_camps") && !partner.websiteTools.includes("website_book_token"), partner?.websiteTools.join(", "));
      const receipt = lastPartnerReceipt(router);
      expect("find_camps returned the Sonatola mother and child camp", receipt?.result?.camps?.[0]?.id === "sonatola-mother-child-camp");
      expect("no console errors", consoleErrors(evidence).length === 0, JSON.stringify(consoleErrors(evidence)).slice(0, 300));
    }

    console.log("\n4. Ashroy Shelters asks WebPilot AI for river levels (the reverse direction)");
    {
      const request = "Is the river above danger level in Charghat today?";
      const { evidence, error } = await visit(client, router, {
        url: ASHROY, message: "Is the river in Charghat dangerous right now?",
        tool: "webpilot_ai", request, read: { tool: "website_get_pilot_state", args: {} },
      });
      expect("driver ran without error", error === null, error ?? "");
      expect("one consent card, naming WebPilot AI", evidence.cards === 1 && /WebPilot AI/.test(evidence.cardTexts[0] || ""));
      const partner = partnerChats(router)[0];
      expect("WebPilot AI shares the river and the guide, never the household tools",
        partner && partner.websiteTools.includes("website_get_pilot_state") && !partner.websiteTools.includes("website_save_household"), partner?.websiteTools.join(", "));
      expect("WebPilot AI was not offered a call back to Ashroy", partner && !partner.tools.includes("ashroy_shelters"), partner?.tools.join(", "));
      const receipt = lastPartnerReceipt(router);
      expect("the river read says Charghat is at Danger", receipt?.result?.rivers?.gauges?.[0]?.status === "Danger");
      expect("no console errors", consoleErrors(evidence).length === 0, JSON.stringify(consoleErrors(evidence)).slice(0, 300));
    }
  } finally {
    client.close();
    await chrome.stop();
    await router.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  process.exitCode = failed.length ? 1 : 0;
}

await main();
