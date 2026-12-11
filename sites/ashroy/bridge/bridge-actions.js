// The actions Ashroy Shelters shares with other agent sites through its action bridge.
// The bridge runs this in a hidden frame on this site's origin, with no page: it uses a
// fresh ShelterStore, never the page. Only the names in the manifest's
// "actions.agentTools" reach a partner's agents.
import { ShelterStore } from "../js/shelter-store.js";
import { HoldWindow } from "./hold-window.js";

/**
 * Shares the shelter reads with every site, and the hold with the sites in HoldWindow.CALLERS.
 */
class BridgeActions {
  /** The reads return only what the public page shows, so every site may use them. */
  static EVERY_SITE = ["*"];

  /** This site's home page, so a partner's assistant can link to it. */
  static PAGE = new URL("../", import.meta.url).href;

  /**
   * :param actions: The runtime registry facade with register(definition).
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readState());
    actions.register(BridgeActions.find());
    actions.register(HoldWindow.definition());
  }

  /** :return: The public part of the page's read: no holds, no form. */
  static readState() {
    return {
      name: "get_shelter_state",
      description: "Read today's date, every shelter with places left and facilities, the hold rules, what to bring and this site's link. Changes nothing. Call it before answering about shelters.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const store = new ShelterStore(null);
        return {
          today: ShelterStore.today(),
          unions: [...ShelterStore.UNIONS],
          facilities: { ...ShelterStore.FACILITIES },
          shelters: store.listShelters(),
          rules: {
            holdHours: ShelterStore.HOLD_HOURS,
            maxPeoplePerHold: ShelterStore.MAX_PARTY,
            bring: [...ShelterStore.BRING],
          },
          links: { "Ashroy Shelters": BridgeActions.PAGE },
        };
      },
    };
  }

  /** :return: The shelter search, as on the page. */
  static find() {
    return {
      name: "find_shelters",
      description: "Find shelters that fit a household: places for that many people and every facility it needs. Returns shelters best first, each with fits, placesLeft and what is missing. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          union: { type: "string", enum: [...ShelterStore.UNIONS], description: "The household's union, to list its shelters first. Leave out if unknown." },
          people: { type: "integer", minimum: 1, maximum: 200, description: "How many people need places." },
          needs: {
            type: "array",
            maxItems: 7,
            items: { type: "string", enum: ShelterStore.facilityKeys() },
            description: "Facilities the household needs, such as ramp or livestock_area.",
          },
        },
      },
      execute: (args) => ({ ...new ShelterStore(null).findShelters(args), link: BridgeActions.PAGE }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
