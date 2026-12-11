// The reads WebPilot AI shares with other agent sites through its action bridge.
// They run in a hidden frame on this origin with no page, and return only public facts
// (river gauges and the safety guide), so every site may use them.
import { PilotStore } from "../js/pilot-store.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.rivers());
    actions.register(BridgeActions.guide());
  }

  static rivers() {
    return {
      name: "get_pilot_state",
      description: "Read today's date, the river at every union's gauge in Nodipur (level, danger level, trend and status: Danger, Warning or Normal, worst first), the safety guide's topics, emergency numbers and WebPilot AI's link. Changes nothing. Household plans and the board stay on WebPilot AI's own page.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        today: PilotStore.today(),
        rivers: PilotStore.rivers(),
        guideTopics: Object.fromEntries(Object.entries(PilotStore.GUIDE).map(([key, entry]) => [key, entry.title])),
        emergency: { ...PilotStore.EMERGENCY },
        links: { "WebPilot AI": BridgeActions.PAGE },
      }),
    };
  }

  static guide() {
    return {
      name: "get_safety_guide",
      description: "Read one topic of WebPilot AI's flood safety guide: go_bag, drinking_water, snakebite, electricity, children_elderly or after_flood. Returns its steps. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: { type: "string", enum: PilotStore.topics(), description: "The guide topic." },
        },
      },
      execute: (args) => ({ ...PilotStore.guide(args.topic), link: BridgeActions.PAGE }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
