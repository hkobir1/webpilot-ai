// The reads Shastho Camps shares with other agent sites through its action bridge.
// They run in a hidden frame on this origin, with a fresh CampStore and no page, and
// return only what the public page shows, so every site may use them. Token booking
// stays on this site's own page.
import { CampStore } from "../js/camp-store.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readState());
    actions.register(BridgeActions.find());
  }

  static readState() {
    return {
      name: "get_camp_state",
      description: "Read today's date, the bookable days, every camp with its place, hours, services and open days with tokens left, and this site's link. Changes nothing. Tokens are booked only on this site's own page.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const store = new CampStore(null);
        return {
          today: CampStore.today(),
          days: CampStore.days().map((day) => ({ date: day.date, readable: day.readable, label: day.label })),
          services: { ...CampStore.SERVICES },
          camps: store.listCamps(),
          rules: { maxPatientsPerToken: CampStore.MAX_PATIENTS, cost: "Camps and tokens are free.", booking: "Tokens are booked on the Shastho Camps page." },
          links: { "Shastho Camps": BridgeActions.PAGE },
        };
      },
    };
  }

  static find() {
    return {
      name: "find_camps",
      description: "Find camps by union, service and day in the next 7 days. Camps in the union come first, each with its open days and tokens left. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          union: { type: "string", enum: [...CampStore.UNIONS], description: "The household's union. Leave out if unknown." },
          service: { type: "string", enum: CampStore.serviceKeys(), description: "The care needed, such as ors_zinc for diarrhoea or maternal_checkup for pregnancy." },
          date: { type: "string", format: "date", description: "One day as YYYY-MM-DD. Leave out for the next 7 days." },
        },
      },
      execute: (args) => ({ ...new CampStore(null).findCamps(args), link: BridgeActions.PAGE }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
