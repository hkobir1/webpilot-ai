// Registers Shastho Camps' page operations with the agent runtime.
// The names in agent-manifest.json "actions.agentTools" become tools called website_<name>.
import { App } from "./script.js";
import { CampStore } from "./js/camp-store.js";

/**
 * The camps page's operations as agent actions, each wrapping App.page.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readState());
    actions.register(SiteActions.find());
    actions.register(SiteActions.book());
  }

  static readState() {
    return {
      name: "get_camp_state",
      description: "Read today's date and time, the bookable days, every camp with its place, hours, services and open days with tokens left, the token rules, tokens booked in this browser and the page's links. Call it before answering about camps or tokens, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static find() {
    return {
      name: "find_camps",
      description: "Find camps by union, service and day in the next 7 days. Camps in the union come first, each with its open days and tokens left. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          union: { type: "string", enum: [...CampStore.UNIONS], description: "The visitor's union. Leave out if unknown." },
          service: { type: "string", enum: CampStore.serviceKeys(), description: "The care needed, such as ors_zinc for diarrhoea or maternal_checkup for pregnancy." },
          date: { type: "string", format: "date", description: "One day as YYYY-MM-DD, from get_camp_state days. Leave out for the next 7 days." },
        },
      },
      execute: (args) => App.page.findCamps(args),
    };
  }

  static book() {
    return {
      name: "book_token",
      description: "Book a free queue token at a camp for one day and one service. Use a camp id, a date and a service from find_camps or get_camp_state where the camp is open with tokens left. Ask how many patients first. Needs no name or phone number. The browser asks the visitor to confirm. Returns the token number, or ok false with the site's reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["campId", "date", "service", "patients"],
        properties: {
          campId: { type: "string", enum: CampStore.campIds(), description: "Camp id from find_camps or get_camp_state." },
          date: { type: "string", format: "date", description: "The day as YYYY-MM-DD, from the camp's openDays." },
          service: { type: "string", enum: CampStore.serviceKeys(), description: "The service the patients need, from the camp's serviceKeys." },
          patients: { type: "integer", minimum: 1, maximum: 10, description: "How many patients the token covers." },
        },
      },
      execute: (args) => App.page.bookToken(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
