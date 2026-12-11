// Ashroy Shelters: network, actions, business rules, bridge and privacy.
import assert from "node:assert/strict";
import test from "node:test";
import { SiteHarness, memoryStorage, pinClock } from "../../../tests/harness.mjs";
import { ShelterStore } from "../js/shelter-store.js";

// A Tuesday morning, so tests pass on any day.
pinClock(ShelterStore, "2026-12-15T10:00:00");
const { App } = await import("../script.js");
const { HoldWindow } = await import("../bridge/hold-window.js");
const site = await new SiteHarness(new URL("../", import.meta.url), "ashroy_shelters", "http://localhost:8081").init();

test("network is valid and grounded, and calls only WebPilot AI", () => {
  site.checkNetwork();
  const front = site.network.getAgentSpec("ashroy_assistant");
  assert.deepEqual(front.tools, [site.manifest.allowed_peers[0] + "/webpilot_ai"]);
  assert.ok(front.instructions.includes("This site cannot send boats"));
  assert.ok(front.instructions.includes("Partner tools ask another site's assistant"));
});

test("agentTools match the page and bridge actions", async () => {
  const { page, shared } = await site.checkActionsMatchManifest();
  assert.deepEqual([...page.keys()].sort(), ["find_shelters", "get_shelter_state", "prefill_hold_form"]);
  assert.deepEqual([...shared.keys()].sort(), ["find_shelters", "get_shelter_state", "hold_places"]);
});

test("the read runs as a tool within the call budget", async (t) => {
  const state = await site.checkReadRuns("get_shelter_state", t);
  assert.equal(state.today.date, "2026-12-15");
  assert.equal(state.shelters.length, ShelterStore.SHELTERS.length);
});

test("no agent action takes a name or phone number", async () => {
  const { page, shared } = await site.checkActionsMatchManifest();
  for (const entry of [...page.values(), ...shared.values()]) {
    const fields = Object.keys(entry.inputSchema.properties ?? {});
    assert.ok(!fields.some((field) => /name|phone|email|address/i.test(field)), `${entry.name} takes personal details: ${fields}`);
  }
});

test("find_shelters ranks shelters that fit in the union first and names what is missing", () => {
  const result = new ShelterStore(null).findShelters({ union: "Charghat", people: 6, needs: ["ramp"] });
  assert.equal(result.ok, true);
  assert.equal(result.shelters[0].id, "charghat-cyclone-shelter");
  assert.equal(result.shelters[0].fits, true);
  assert.equal(result.shelters[0].placesLeft, 300 - 214);
  const school = result.shelters.find((s) => s.id === "charghat-high-school");
  assert.equal(school.fits, false);
  assert.deepEqual(school.missing, ["Step-free ramp"]);
  // Fitting shelters in other unions come before non-fitting ones in Charghat.
  assert.ok(result.shelters.indexOf(school) > result.shelters.findIndex((s) => s.union !== "Charghat" && s.fits));
});

test("find_shelters refuses an unknown union", () => {
  assert.equal(new ShelterStore(null).findShelters({ union: "Dhaka" }).ok, false);
});

test("prefill_hold_form fills the form through the agent, and a full shelter changes nothing", async () => {
  const { model } = await site.run([
    { tool: "website_prefill_hold_form", arguments: { shelterId: "baliadanga-college", adults: 2, children: 3, elderly: 1 } },
    { text: "Filled in." },
  ]);
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.ok, true);
  assert.equal(App.page.getState().holdForm.people, 6);
  const before = App.page.getState().holdForm;
  const refused = App.page.prefillHold({ shelterId: "sonatola-primary-school", adults: 6 });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /only 2 places left/);
  assert.deepEqual(App.page.getState().holdForm, before);
});

test("a hold checks the details, takes places and expires after 6 hours", () => {
  const store = new ShelterStore(memoryStorage());
  const shelter = ShelterStore.shelter("purbapara-community-centre");
  const request = { shelterId: shelter.id, adults: 2, children: 1, elderly: 0 };
  const bad = store.hold(request, { name: "R", phone: "12345" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["name", "phone"]);
  assert.equal(store.placesLeft(shelter), 68);
  const good = store.hold(request, { name: "  Rahima Begum ", phone: "017 1234 5678" });
  assert.equal(good.ok, true);
  assert.match(good.reference, /^ASH-[A-Z2-9]{4}$/);
  assert.equal(good.heldUntil, "16:00 on 2026-12-15");
  assert.equal(store.placesLeft(shelter), 65);
  assert.equal(store.activeHolds()[0].reference, good.reference);
  // The receipt never carries the details the visitor typed.
  assert.ok(!JSON.stringify(good).includes("Rahima") && !JSON.stringify(good).includes("01712345678"));
  const restore = pinClock(ShelterStore, "2026-12-15T16:01:00");
  assert.equal(store.placesLeft(shelter), 68);
  restore();
  pinClock(ShelterStore, "2026-12-15T10:00:00");
});

test("a party over 20 or with no one is refused", () => {
  const store = new ShelterStore(null);
  assert.equal(store.checkRequest({ shelterId: "baliadanga-college", adults: 21 }).ok, false);
  assert.equal(store.checkRequest({ shelterId: "baliadanga-college", adults: 0 }).ok, false);
  assert.equal(store.checkRequest({ shelterId: "baliadanga-college", adults: 20 }).ok, true);
});

test("the bridge shares public facts only, and the hold only with WebPilot AI", async () => {
  const shared = await site.bridgeActions();
  const state = await shared.get("get_shelter_state").execute({});
  assert.ok(!("myHolds" in state) && !("holdForm" in state));
  assert.deepEqual(shared.get("get_shelter_state").callerOrigins, ["*"]);
  assert.deepEqual(shared.get("hold_places").callerOrigins, site.manifest.allowed_peers);
  assert.equal(shared.get("hold_places").confirmsInWindow, true);
  // A request the site would refuse gets the site's reason and no window.
  const refused = HoldWindow.start({ shelterId: "sonatola-primary-school", adults: 10 }, { callerOrigin: "http://127.0.0.1:8080" });
  assert.equal(refused.ok, false);
  // What the calling assistant gets back has no personal details.
  const result = HoldWindow.result({ reference: "ASH-TEST", shelter: "X", union: "Y", landmark: "Z", people: 2, heldUntil: "16:00", name: "secret", phone: "01700000000" });
  assert.ok(!JSON.stringify(result).includes("secret") && !JSON.stringify(result).includes("0170"));
});
