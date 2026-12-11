// WebPilot AI hub: network and partners, actions, plan rules, board and bridge.
import assert from "node:assert/strict";
import test from "node:test";
import { SiteHarness, memoryStorage, pinClock } from "../../../tests/harness.mjs";
import { PilotStore } from "../js/pilot-store.js";

pinClock(PilotStore, "2026-12-15T09:30:00");
const { App } = await import("../script.js");
const { AssistantMount } = await import("../site.js");
const site = await new SiteHarness(new URL("../", import.meta.url), "webpilot_ai", "http://127.0.0.1:8080").init();

test("network is valid: a front agent, a guide specialist and two partner sites", () => {
  site.checkNetwork();
  const front = site.network.getAgentSpec("webpilot");
  const kinds = front.tools.map((ref) => site.network.classifyTool(ref).kind);
  assert.deepEqual(kinds.filter((kind) => kind === "remote").length, 2);
  assert.ok(front.tools.includes("safety_guide"));
  for (const url of front.tools.filter((ref) => ref.startsWith("http"))) {
    assert.ok(site.config.link_labels[url], `No consent-card label for ${url}`);
    assert.ok(site.manifest.allowed_peers.includes(new URL(url).origin), `${url} is not in allowed_peers`);
  }
  assert.ok(front.instructions.includes("call 999"));
});

test("agentTools match the page and bridge actions", async () => {
  const { page, shared } = await site.checkActionsMatchManifest();
  assert.deepEqual([...page.keys()].sort(), ["get_pilot_state", "get_safety_guide", "post_safety_status", "save_household", "set_checklist_item"]);
  assert.deepEqual([...shared.keys()].sort(), ["get_pilot_state", "get_safety_guide"]);
});

test("the read runs as a tool within the call budget, with rivers worst first", async (t) => {
  const state = await site.checkReadRuns("get_pilot_state", t);
  assert.equal(state.rivers.gauges[0].union, "Charghat");
  assert.equal(state.rivers.gauges[0].status, "Danger");
  assert.deepEqual(state.rivers.gauges.map((g) => g.status), ["Danger", "Warning", "Warning", "Normal", "Normal"]);
  assert.equal(state.emergency["National emergency (police, fire, ambulance)"], "999");
});

test("save_household builds a plan that fits the household and its river", async () => {
  const { model } = await site.run([
    { tool: "website_save_household", arguments: { union: "Charghat", adults: 2, children: 3, elderly: 1, disability: true, livestock: true } },
    { text: "Saved." },
  ]);
  const plan = model.toolResults(1)[0].result.plan;
  const ids = plan.checklist.map((item) => item.id);
  assert.equal(plan.urgency, "Move today");
  assert.equal(ids[0], "move_now");
  for (const id of ["ramp", "elderly_move_early", "children_watch", "livestock"]) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.ok(!ids.includes("maternal") && !ids.includes("medicines"));
  assert.deepEqual(plan.shelterSearch, { union: "Charghat", people: 6, needs: ["drinking_water", "toilets", "ramp", "livestock_area", "womens_room"] });
  assert.deepEqual(plan.careSearch, ["ors_zinc", "child_vaccination"]);
  assert.equal(App.page.getState().household.people, 6);
});

test("a calm union gets 'Prepare'; bad input changes nothing", () => {
  const store = new PilotStore(memoryStorage());
  assert.equal(store.saveHousehold({ union: "Purbapara", adults: 1, pregnant: true }).plan.urgency, "Prepare");
  const before = JSON.stringify(store.household);
  assert.equal(store.saveHousehold({ union: "Atlantis", adults: 1 }).ok, false);
  assert.equal(store.saveHousehold({ union: "Purbapara", adults: 0 }).ok, false);
  assert.equal(JSON.stringify(store.household), before);
  assert.ok(store.plan().checklist.some((item) => item.id === "maternal"));
});

test("checklist steps tick, and steps outside the plan are refused", () => {
  const store = new PilotStore(memoryStorage());
  assert.equal(store.setChecklistItem("go_bag", true).ok, false);
  store.saveHousehold({ union: "Sonatola", adults: 2 });
  assert.equal(store.setChecklistItem("go_bag", true).plan.checklist.find((i) => i.id === "go_bag").done, true);
  assert.equal(store.setChecklistItem("livestock", true).ok, false);
});

test("post_safety_status needs confirmation; a decline posts nothing", async () => {
  const registry = await site.registry();
  assert.ok(!(await site.frontToolNames(registry, undefined)).includes("website_post_safety_status"));
  const args = { union: "Majhirchar", status: "moved_to_shelter", people: 4, message: "At the embankment camp." };
  const before = App.page.store.board().length;
  const declined = await site.run([{ tool: "website_post_safety_status", arguments: args }, { text: "ok" }], async () => false, registry);
  assert.equal(declined.model.toolResults(1)[0].status, "cancelled");
  assert.equal(App.page.store.posts.length, 0);
  const approved = await site.run([{ tool: "website_post_safety_status", arguments: args }, { text: "ok" }], async () => true, registry);
  const result = approved.model.toolResults(1)[0].result;
  assert.equal(result.ok, true);
  assert.equal(result.posted.status, "Moved to a shelter");
  assert.equal(App.page.store.board()[0].union, "Majhirchar");
  assert.ok(App.page.store.board().length >= before);
});

test("the board refuses phone numbers and emails, and the dialog refuses them too", () => {
  const store = new PilotStore(memoryStorage());
  assert.match(store.checkStatus({ union: "Sonatola", status: "safe_at_home", people: 2, message: "Call 01712 345678" }).reason, /public/);
  assert.equal(store.checkStatus({ union: "Sonatola", status: "safe_at_home", people: 2, message: "mail me a@b.c" }).ok, false);
  const item = { action: "post_safety_status", origin: "http://127.0.0.1:8080", effect: "irreversible", arguments: { union: "Sonatola", status: "with_relatives", people: 3 } };
  const content = AssistantMount.dialogContent(item);
  assert.equal(content.details.Status, "Staying with relatives");
  assert.ok(content.title && !content.title.includes("TODO"));
  const refused = AssistantMount.dialogContent({ ...item, arguments: { ...item.arguments, message: "+8801712345678" } });
  assert.match(refused.refusal, /public/);
});

test("the safety guide covers every topic and refuses unknown ones", () => {
  for (const topic of PilotStore.topics()) {
    const entry = PilotStore.guide(topic);
    assert.equal(entry.ok, true);
    assert.ok(entry.steps.length >= 4);
  }
  assert.ok(PilotStore.guide("snakebite").steps.some((s) => s.includes("Do not cut")));
  assert.equal(PilotStore.guide("cooking").ok, false);
});

test("the bridge shares the river and the guide, never the household or the board", async () => {
  const shared = await site.bridgeActions();
  for (const definition of shared.values()) {
    assert.deepEqual(definition.callerOrigins, ["*"]);
    assert.equal(definition.effect, "read");
  }
  const state = await shared.get("get_pilot_state").execute({});
  assert.ok(!("household" in state) && !("board" in state) && !("plan" in state));
  assert.equal(state.rivers.gauges[0].status, "Danger");
});
