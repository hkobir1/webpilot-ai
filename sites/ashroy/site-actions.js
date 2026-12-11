// Registers Ashroy Shelters' page operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". The names in
// "actions.agentTools" become model tools called website_<name>.
import { App } from "./script.js";
import { ShelterStore } from "./js/shelter-store.js";

/**
 * The shelter page's operations as agent actions. Each wraps App.page, so the
 * assistant and the page's own forms share one set of rules.
 */
class SiteActions {
  /**
   * :param actions: The runtime registry facade with register(definition).
   */
  static registerActions(actions) {
    actions.register(SiteActions.readState());
    actions.register(SiteActions.find());
    actions.register(SiteActions.prefill());
  }

  /** :return: The read of the whole page. */
  static readState() {
    return {
      name: "get_shelter_state",
      description: "Read today's date, every shelter with places left and facilities, the hold rules, what to bring, the hold form, holds made in this browser and the page's links. Call it before answering about shelters or holds, and again in each turn that needs it: places change.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** :return: The shelter search, a read that changes nothing on the page. */
  static find() {
    return {
      name: "find_shelters",
      description: "Find shelters that fit a household: places for that many people and every facility it needs. Returns shelters best first, each with fits, placesLeft and what is missing. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          union: { type: "string", enum: [...ShelterStore.UNIONS], description: "The visitor's union, to list its shelters first. Leave out if unknown." },
          people: { type: "integer", minimum: 1, maximum: 200, description: "How many people need places." },
          needs: {
            type: "array",
            maxItems: 7,
            items: { type: "string", enum: ShelterStore.facilityKeys() },
            description: "Facilities the household needs, such as ramp for a wheelchair user or livestock_area for cattle.",
          },
        },
      },
      execute: (args) => App.page.findShelters(args),
    };
  }

  /** :return: The write that fills the hold form, leaving name and phone to the visitor. */
  static prefill() {
    return {
      name: "prefill_hold_form",
      description: "Call it only when the visitor asks to hold places. Fills the hold form on this page with a shelter id from find_shelters or get_shelter_state and the number of adults, children and elderly. Does not hold anything: the visitor then types their name and mobile number on the page and presses Hold places. Never ask for their name or number in the chat. Returns the draft, or ok false with the site's reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["shelterId", "adults"],
        properties: {
          shelterId: { type: "string", enum: ShelterStore.shelterIds(), description: "Shelter id from find_shelters or get_shelter_state." },
          adults: { type: "integer", minimum: 0, maximum: 30, description: "Adults aged 18 to 59." },
          children: { type: "integer", minimum: 0, maximum: 30, description: "Children under 18." },
          elderly: { type: "integer", minimum: 0, maximum: 30, description: "People aged 60 or more." },
        },
      },
      execute: (args) => App.page.prefillHold(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
