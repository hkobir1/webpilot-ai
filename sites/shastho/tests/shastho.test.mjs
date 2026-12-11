// Shastho Camps: network, actions, business rules, confirmation dialog and bridge.
import assert from "node:assert/strict";
import test from "node:test";
import { SiteHarness, memoryStorage, pinClock } from "../../../tests/harness.mjs";
import { CampStore } from "../js/camp-store.js";

// Tuesday 15 December 2026, 10:00.
pinClock(CampStore, "2026-12-15T10:00:00");
const { App } = await import("../script.js");
const { AssistantMount } = await import("../site.js");
const site = await new SiteHarness(new URL("../", import.meta.url), "shastho_camps", "http://[::1]:8083").init();

test("network is valid and grounded, with no partners", () => {
  site.checkNetwork();
  assert.deepEqual(site.network.getAgentSpec("shastho_assistant").tools, []);
  assert.deepEqual(site.manifest.allowed_peers, []);
});

test("agentTools match the page and bridge actions; booking stays on the page", async () => {
  const { page, shared } = await site.checkActionsMatchManifest();
  assert.deepEqual([...page.keys()].sort(), ["book_token", "find_camps", "get_camp_state"]);
  assert.deepEqual([...shared.keys()].sort(), ["find_camps", "get_camp_state"]);
});

test("the read runs as a tool within the call budget, with dates and weekdays", async (t) => {
  const state = await site.checkReadRuns("get_camp_state", t);
  assert.equal(state.days[0].date, "2026-12-15");
  assert.equal(state.days[0].label, "Today");
  assert.equal(state.days[1].label, "Tomorrow");
  assert.match(state.days[0].readable, /Tue/);
  assert.equal(state.days.length, 7);
});

test("find_camps filters by service and day; camps closed that day are left out", () => {
  const store = new CampStore(null);
  const maternal = store.findCamps({ union: "Sonatola", service: "maternal_checkup" });
  assert.deepEqual(maternal.camps.map((c) => c.id), ["sonatola-mother-child-camp"]);
  // Sun, Tue and Thu in the window starting Tue 15 Dec.
  assert.deepEqual(maternal.camps[0].openDays.map((d) => d.date), ["2026-12-15", "2026-12-17", "2026-12-20"]);
  const tuesday = store.findCamps({ date: "2026-12-15" });
  assert.ok(!tuesday.camps.some((c) => c.id === "purbapara-weekend-camp"));
  assert.equal(store.findCamps({ date: "2027-01-30" }).ok, false);
});

test("book_token is offered only with a confirmation callback", async () => {
  const registry = await site.registry();
  assert.ok(!(await site.frontToolNames(registry, undefined)).includes("website_book_token"));
  assert.ok((await site.frontToolNames(registry, async () => true)).includes("website_book_token"));
});

test("a declined token books nothing; an approved one takes tokens", async () => {
  const args = { campId: "charghat-union-camp", date: "2026-12-16", service: "ors_zinc", patients: 2 };
  const camp = CampStore.camp(args.campId);
  const left = App.page.store.tokensLeft(camp, args.date);
  const declined = await site.run([{ tool: "website_book_token", arguments: args }, { text: "Not booked." }], async () => false);
  assert.equal(declined.model.toolResults(1)[0].status, "cancelled");
  assert.equal(App.page.store.tokensLeft(camp, args.date), left);
  const approved = await site.run([{ tool: "website_book_token", arguments: args }, { text: "Booked." }], async () => true);
  const receipt = approved.model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.ok, true);
  assert.match(receipt.result.token, /^CHG-1216-\d{3}$/);
  assert.equal(App.page.store.tokensLeft(camp, args.date), left - 2);
  assert.equal(App.page.getState().myTokens[0].token, receipt.result.token);
});

test("the site's checks refuse wrong days, services, sizes and closed camps", () => {
  const store = new CampStore(memoryStorage());
  const base = { campId: "sonatola-mother-child-camp", date: "2026-12-17", service: "maternal_checkup", patients: 1 };
  assert.equal(store.checkToken(base).ok, true);
  assert.match(store.checkToken({ ...base, date: "2026-12-16" }).reason, /not open on Wed/);
  assert.match(store.checkToken({ ...base, service: "snakebite_referral" }).reason, /does not offer/);
  assert.match(store.checkToken({ ...base, patients: 5 }).reason, /1 to 4/);
  assert.match(store.checkToken({ ...base, date: "2026-12-22" }).reason, /can be booked from/);
  const restore = pinClock(CampStore, "2026-12-15T16:30:00");
  assert.match(store.checkToken({ campId: "charghat-union-camp", date: "2026-12-15", service: "ors_zinc", patients: 1 }).reason, /closed for today/);
  restore();
  pinClock(CampStore, "2026-12-15T10:00:00");
});

test("the confirmation dialog has real words and details, and refuses what the site refuses", () => {
  const words = AssistantMount.DIALOGS.book_token;
  for (const key of ["title", "sentence", "confirm", "decline"]) {
    assert.ok(words[key] && !words[key].includes("TODO"));
  }
  const item = { action: "book_token", origin: "http://[::1]:8083", effect: "irreversible", arguments: { campId: "baliadanga-outreach-camp", date: "2026-12-18", service: "snakebite_referral", patients: 1 } };
  const content = AssistantMount.dialogContent(item);
  assert.equal(content.details.Camp, "Baliadanga Health Complex Outreach Camp");
  assert.match(content.details.Day, /Fri/);
  assert.equal(content.refusal, undefined);
  const refused = AssistantMount.dialogContent({ ...item, arguments: { ...item.arguments, patients: 9 } });
  assert.match(refused.refusal, /1 to 4/);
  assert.ok(!AssistantMount.GREETING.includes("TODO"));
});

test("the bridge shares camp facts with every site and no tokens", async () => {
  const shared = await site.bridgeActions();
  const state = await shared.get("get_camp_state").execute({});
  assert.ok(!("myTokens" in state));
  const found = await shared.get("find_camps").execute({ union: "Charghat", service: "ors_zinc" });
  assert.equal(found.camps[0].id, "charghat-union-camp");
  assert.ok(found.link);
});
