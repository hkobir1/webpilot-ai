// The shelter hold that Ashroy Shelters shares with partner agent sites.
// bridge-actions.js registers it. It runs in a window on this site that the visitor
// sees, not in the partner's page: the visitor checks the hold and types the household
// head's name and mobile number here. The calling assistant gets back only the hold's
// reference and what was held, never what the visitor typed.
// Adapted from the agentify-website skill's templates/bridge/write-window.js (Apache-2.0).
import { ShelterStore } from "../js/shelter-store.js";

/**
 * Holds places at a shelter for a partner site's visitor, with the page form's rules.
 * The window shares this origin's storage, so the hold also shows on Ashroy's own page.
 */
export class HoldWindow {
  /** The sites allowed to ask for a hold, as exact origins with the port. Never "*". */
  static CALLERS = [
    "http://127.0.0.1:8080",
  ];

  /** The visitor's own details, which the agents never see. */
  static FIELDS = [
    { name: "name", label: "Name of the household head", type: "text", autocomplete: "name", maxLength: 80 },
    { name: "phone", label: "Mobile number", type: "tel", autocomplete: "tel", maxLength: 16 },
  ];

  static SITE_NAME = "Ashroy Shelters";

  static CONFIRM_LABEL = "Hold these places";

  /** :return: The shared write's definition. */
  static definition() {
    return {
      name: "hold_places",
      description: "Hold places at one shelter for a household, in one call. Call find_shelters first and use a shelter id where fits is true. Call it only once the visitor agrees. A window opens on Ashroy Shelters, where the visitor checks the hold and types the household head's name and mobile number, so never ask for them. It returns once the visitor has confirmed or cancelled there: with ok true, the places are held. Returns the hold reference, the shelter and until when it holds the places, or ok false with the site's reason.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: HoldWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["shelterId", "adults"],
        properties: {
          shelterId: { type: "string", enum: ShelterStore.shelterIds(), description: "Shelter id from find_shelters." },
          adults: { type: "integer", minimum: 0, maximum: 30, description: "Adults aged 18 to 59." },
          children: { type: "integer", minimum: 0, maximum: 30, description: "Children under 18." },
          elderly: { type: "integer", minimum: 0, maximum: 30, description: "People aged 60 or more." },
        },
      },
      execute: HoldWindow.start,
    };
  }

  /**
   * Check the request with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const store = new ShelterStore();
    const check = store.checkRequest(args);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const state = {
      store: store,
      request: args,
      caller: HoldWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(HoldWindow.showForm.bind(null, state));
  }

  /** Show the summary and the details form, and wait for the visitor. */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = `${HoldWindow.SITE_NAME}: hold places`;
    HoldWindow.addStyles();
    const box = HoldWindow.element("main", "", "window-main");
    box.append(HoldWindow.intro(state), HoldWindow.summaryCard(state), HoldWindow.form(state, box));
    document.body.append(HoldWindow.header(), box);
    state.form.elements[HoldWindow.FIELDS[0].name].focus();
  }

  /** Add the site's stylesheet. */
  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
  }

  /** :return: The site's header, so the visitor sees whose window this is. */
  static header() {
    const header = HoldWindow.element("header", "", "site-header");
    const inner = HoldWindow.element("div", "", "wrap");
    inner.append(HoldWindow.element("span", HoldWindow.SITE_NAME, "brand"));
    header.append(inner);
    return header;
  }

  /** :return: Which site asked, and where the visitor's details go. */
  static intro(state) {
    const intro = HoldWindow.element("section", "", "intro");
    intro.append(
      HoldWindow.element("h1", "Hold places at a flood shelter"),
      HoldWindow.element("p", `The assistant on ${state.caller} asked Ashroy Shelters to hold these places for you. Type your details here, not in the chat. When you confirm, that chat gets the hold code and the shelter, not your name or number.`),
      HoldWindow.element("p", "Fictional demo: no real shelter is contacted. In an emergency in Bangladesh call 999.", "demo-note"),
    );
    return intro;
  }

  /** :return: What will happen, from the store's own summary. */
  static summaryCard(state) {
    const card = HoldWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are confirming");
    for (const line of state.store.summaryLines(state.request)) {
      card.append(HoldWindow.element("p", line));
    }
    return card;
  }

  /** :return: The details form with the confirm button and Cancel. */
  static form(state, box) {
    const form = HoldWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    state.messages.request = HoldWindow.message("request");
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(HoldWindow.element("legend", "Your details"));
    for (const field of HoldWindow.FIELDS) {
      fieldset.append(HoldWindow.field(state, field));
    }
    const confirmButton = HoldWindow.element("button", HoldWindow.CONFIRM_LABEL);
    confirmButton.type = "submit";
    const cancelButton = HoldWindow.element("button", "Don't hold", "secondary");
    cancelButton.type = "button";
    const actions = HoldWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", HoldWindow.submit.bind(null, state, box));
    cancelButton.addEventListener("click", HoldWindow.cancel.bind(null, state, box));
    return form;
  }

  /** :return: One labelled input with its error line. */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = HoldWindow.element("div", "", "field");
    const label = HoldWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = true;
    state.messages[field.name] = HoldWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /** Check the details with the site's rules, and hold the places when they pass. */
  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = {};
    for (const field of HoldWindow.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    const done = state.store.hold(state.request, details);
    if (!done.ok) {
      const errors = done.errors || { request: done.reason };
      HoldWindow.showErrors(state, errors);
      return;
    }
    state.done = true;
    box.replaceChildren(HoldWindow.confirmation(state, done));
    state.resolve(HoldWindow.result(done));
  }

  /** Show each error under its field and focus the first one. */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) {
          first = input;
        }
      }
    }
    first?.focus();
  }

  /** :return: The confirmation shown in this window, with the visitor's own details. */
  static confirmation(state, done) {
    const box = HoldWindow.element("section", "", "panel confirmation");
    box.append(
      HoldWindow.element("h2", `Places held: ${done.reference}`),
      HoldWindow.element("p", `${done.people} people at ${done.shelter} (${done.landmark}), held until ${done.heldUntil}. Show this code at the volunteer desk.`),
      HoldWindow.element("p", `This window closes now. The chat on ${state.caller} shows the code too.`),
    );
    return box;
  }

  /** End the action without a hold, after the visitor clicks Don't hold. */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = HoldWindow.element("section", "", "panel");
    notice.append(
      HoldWindow.element("h2", "Nothing held"),
      HoldWindow.element("p", `No places were held. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({ ok: false, reason: "The visitor chose not to hold places in Ashroy Shelters' window. Nothing was held." });
  }

  /**
   * :param done: The store's receipt.
   * :return: What the calling assistant gets: never the name or the number.
   */
  static result(done) {
    return {
      ok: true,
      reference: done.reference,
      shelter: done.shelter,
      union: done.union,
      landmark: done.landmark,
      people: done.people,
      heldUntil: done.heldUntil,
      note: "Held. The visitor checked it and typed their details in Ashroy Shelters' window, which has now closed.",
    };
  }

  /** :return: The calling site's host, or "another site". */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /** :return: An element with text and an optional class. */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /** :return: A hidden error line for one field. */
  static message(name) {
    const line = HoldWindow.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
