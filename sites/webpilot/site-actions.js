// Registers WebPilot AI's page operations with the agent runtime.
// The names in agent-manifest.json "actions.agentTools" become tools called website_<name>.
import { App } from "./script.js";
import { PilotStore } from "./js/pilot-store.js";

/**
 * The hub page's operations as agent actions, each wrapping App.page.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readState());
    actions.register(SiteActions.saveHousehold());
    actions.register(SiteActions.setChecklistItem());
    actions.register(SiteActions.postStatus());
    actions.register(SiteActions.guide());
  }

  static readState() {
    return {
      name: "get_pilot_state",
      description: "Read today's date, the river at every union's gauge (level, danger level, trend, status), the saved household and its plan (checklist, shelterSearch and careSearch to pass to partner sites), the public safety board, the safety guide's topics, emergency numbers and the partner sites' links. Call it before answering about the river, the plan or the board, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static saveHousehold() {
    return {
      name: "save_household",
      description: "Call it when the visitor tells you their union and who lives with them. Saves the household on this page and returns its flood plan: the river in its union, the checklist, and the shelterSearch and careSearch to ask partner sites with. Ask for the union if you do not know it. Returns ok false with the site's reason on bad input.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["union", "adults"],
        properties: {
          union: { type: "string", enum: [...PilotStore.UNIONS], description: "The household's union in Nodipur." },
          adults: { type: "integer", minimum: 0, maximum: 30, description: "Adults aged 18 to 59." },
          children: { type: "integer", minimum: 0, maximum: 30, description: "Children under 18." },
          elderly: { type: "integer", minimum: 0, maximum: 30, description: "People aged 60 or more." },
          pregnant: { type: "boolean", description: "Someone in the household is pregnant." },
          disability: { type: "boolean", description: "Someone needs step-free access, such as a wheelchair user." },
          livestock: { type: "boolean", description: "The household keeps cattle, goats or poultry." },
          dailyMedicines: { type: "boolean", description: "Someone takes medicine every day." },
        },
      },
      execute: (args) => App.page.saveHousehold(args),
    };
  }

  static setChecklistItem() {
    return {
      name: "set_checklist_item",
      description: "Call it only when the visitor says they have done, or not done, a step of their checklist. Ticks or unticks one step by its id from the plan's checklist. Returns the updated plan.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["itemId", "done"],
        properties: {
          itemId: { type: "string", enum: PilotStore.stepIds(), description: "The step id from plan.checklist." },
          done: { type: "boolean", description: "True when the step is done." },
        },
      },
      execute: (args) => App.page.setChecklistItem(args.itemId, args.done),
    };
  }

  static postStatus() {
    return {
      name: "post_safety_status",
      description: "Post the household's safety status on WebPilot AI's public board, which everyone can read. Call it only when the visitor asks. Needs the union, the status and how many people; the message is optional and must hold no names, phone numbers or addresses. The browser asks the visitor to confirm. Returns the post, or ok false with the site's reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["union", "status", "people"],
        properties: {
          union: { type: "string", enum: [...PilotStore.UNIONS], description: "The household's union." },
          status: { type: "string", enum: Object.keys(PilotStore.STATUSES), description: "safe_at_home, moved_to_shelter or with_relatives." },
          people: { type: "integer", minimum: 1, maximum: 50, description: "How many people the status covers." },
          message: { type: "string", maxLength: 200, description: "Optional short public note, with no names or numbers." },
        },
      },
      execute: (args) => App.page.postStatus(args),
    };
  }

  static guide() {
    return {
      name: "get_safety_guide",
      description: "Read one topic of WebPilot AI's flood safety guide: go_bag, drinking_water, snakebite, electricity, children_elderly or after_flood. Returns its steps. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: { type: "string", enum: PilotStore.topics(), description: "The guide topic." },
        },
      },
      execute: (args) => App.page.guide(args.topic),
    };
  }
}

export const registerActions = SiteActions.registerActions;
