// Ashroy Shelters page script. One page object, App.page, serves the page's own forms
// and the assistant's actions (site-actions.js), so both follow one set of rules.
import { ShelterStore } from "./js/shelter-store.js";

/**
 * The shelter page: search, the hold form and this browser's holds.
 */
export class App {
  /** The one page object. site-actions.js and site.js import it. */
  static page = null;

  /**
   * :param doc: The document, or null in Node tests.
   */
  constructor(doc) {
    this.doc = doc;
    this.store = new ShelterStore();
    this.lastSearch = this.store.findShelters({});
    this.formDraft = null;
  }

  /**
   * Everything the assistant needs: today's date, shelters with places left, the hold
   * rules, this browser's holds and the page's links.
   *
   * :return: Plain JSON.
   */
  getState() {
    return {
      today: ShelterStore.today(),
      unions: [...ShelterStore.UNIONS],
      facilities: { ...ShelterStore.FACILITIES },
      shelters: this.store.listShelters(),
      rules: {
        holdHours: ShelterStore.HOLD_HOURS,
        maxPeoplePerHold: ShelterStore.MAX_PARTY,
        howToHold: "The visitor types the household head's name and a mobile number in the hold form on this page and presses Hold places. The assistant can fill in the shelter and the number of people first.",
        bring: [...ShelterStore.BRING],
      },
      holdForm: this.formDraft,
      myHolds: this.store.activeHolds(),
      links: this.links(),
    };
  }

  /**
   * Search shelters without changing the page.
   *
   * :param query: union, people and needs.
   * :return: The search result.
   */
  findShelters(query) {
    return this.store.findShelters(query);
  }

  /**
   * Run a search and show it in the results panel, as the page's search form does.
   *
   * :param query: union, people and needs.
   * :return: The search result.
   */
  search(query) {
    const result = this.store.findShelters(query);
    if (result.ok) {
      this.lastSearch = result;
      this.renderResults();
    }
    return result;
  }

  /**
   * Fill the hold form with a shelter and a party, leaving the name and phone to the
   * visitor. Refuses a shelter that cannot take the party and changes nothing then.
   *
   * :param request: shelterId, adults, children and elderly.
   * :return: The draft and next step, or {ok: false, reason, field}.
   */
  prefillHold(request) {
    const check = this.store.checkRequest(request);
    if (!check.ok) {
      return check;
    }
    this.formDraft = {
      shelterId: check.shelter.id,
      shelter: check.shelter.name,
      adults: request.adults ?? 0,
      children: request.children ?? 0,
      elderly: request.elderly ?? 0,
      people: check.people,
    };
    this.renderForm();
    return {
      ok: true,
      holdForm: this.formDraft,
      next: "The hold form on this page now shows the shelter and the people. The visitor types the name and mobile number there and presses Hold places. Nothing is held yet.",
    };
  }

  /**
   * Hold places, from the page's own form. The assistant never calls this: the visitor
   * types their details and presses the button.
   *
   * :param request: shelterId, adults, children and elderly.
   * :param details: name and phone.
   * :return: The receipt or a refusal.
   */
  hold(request, details) {
    const result = this.store.hold(request, details);
    if (result.ok) {
      this.formDraft = null;
      this.lastSearch = this.store.findShelters({});
      this.renderAll();
      this.showReceipt(result);
    }
    return result;
  }

  /**
   * Links the page shows, with their addresses, for the assistant to pass on.
   *
   * :return: Label to URL.
   */
  links() {
    const links = {};
    if (!this.doc) {
      return links;
    }
    for (const anchor of this.doc.querySelectorAll("a[data-fact]")) {
      links[anchor.textContent.trim()] = anchor.href;
    }
    return links;
  }

  /**
   * Text of one page element, for facts that only the HTML holds.
   *
   * :param selector: The element's selector.
   * :return: Its text, or "" in Node.
   */
  text(selector) {
    return this.doc?.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? "";
  }

  // ---- Rendering. Nothing below runs in Node. ----

  /** Draw every panel. */
  renderAll() {
    this.renderResults();
    this.renderForm();
    this.renderHolds();
  }

  /** Draw the search results. */
  renderResults() {
    const list = this.doc?.querySelector("#shelter-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    for (const shelter of this.lastSearch.shelters) {
      const card = this.el("article", "", "card shelter" + (shelter.fits ? "" : " dim"));
      const head = this.el("div", "", "card-head");
      head.append(this.el("h3", shelter.name), this.el("span", shelter.status, "badge " + shelter.status.toLowerCase().replace(/\s/g, "-")));
      card.append(head);
      card.append(this.el("p", `${shelter.union} union · ${shelter.kind} · ${shelter.landmark}`, "muted"));
      const meter = this.el("div", "", "meter");
      const fill = this.el("span", "");
      fill.style.width = `${Math.round(100 * (shelter.capacity - shelter.placesLeft) / shelter.capacity)}%`;
      meter.append(fill);
      card.append(meter, this.el("p", `${shelter.placesLeft} of ${shelter.capacity} places left`, "places"));
      const tags = this.el("ul", "", "tags");
      for (const facility of shelter.facilities) {
        tags.append(this.el("li", facility));
      }
      card.append(tags);
      if (shelter.missing?.length) {
        card.append(this.el("p", "Missing: " + shelter.missing.join(", "), "warn"));
      }
      const pick = this.el("button", "Hold places here", "secondary");
      pick.type = "button";
      pick.disabled = shelter.placesLeft === 0;
      pick.addEventListener("click", () => {
        const form = this.doc.querySelector("#hold-form");
        form.elements.shelterId.value = shelter.id;
        form.scrollIntoView({ behavior: "smooth", block: "center" });
        form.elements.adults.focus();
      });
      card.append(pick);
      list.append(card);
    }
    const summary = this.doc.querySelector("#search-summary");
    const s = this.lastSearch.search;
    summary.textContent = `Showing shelters for ${s.people} ${s.people === 1 ? "person" : "people"} in ${s.union === "any" ? "any union" : s.union + " first"}${s.needs.length ? ", needing " + s.needs.join(", ") : ""}. Updated ${this.lastSearch.asOf.time}.`;
  }

  /** Fill the hold form's shelter list and any draft from the assistant. */
  renderForm() {
    const form = this.doc?.querySelector("#hold-form");
    if (!form) {
      return;
    }
    const select = form.elements.shelterId;
    const current = select.value;
    select.replaceChildren(new Option("Choose a shelter", ""));
    for (const shelter of this.store.listShelters()) {
      const option = new Option(`${shelter.name} (${shelter.placesLeft} left)`, shelter.id);
      option.disabled = shelter.placesLeft === 0;
      select.append(option);
    }
    select.value = current;
    if (this.formDraft) {
      select.value = this.formDraft.shelterId;
      form.elements.adults.value = this.formDraft.adults;
      form.elements.children.value = this.formDraft.children;
      form.elements.elderly.value = this.formDraft.elderly;
      const note = this.doc.querySelector("#draft-note");
      note.hidden = false;
      note.textContent = `The assistant filled in ${this.formDraft.shelter} for ${this.formDraft.people} people. Type your name and mobile number, then press Hold places.`;
    }
    this.doc.querySelector("#form-error").hidden = true;
  }

  /** Draw this browser's holds. */
  renderHolds() {
    const list = this.doc?.querySelector("#my-holds");
    if (!list) {
      return;
    }
    const holds = this.store.activeHolds();
    list.replaceChildren();
    if (!holds.length) {
      list.append(this.el("li", "No holds in this browser yet.", "muted"));
    }
    for (const hold of holds) {
      list.append(this.el("li", `${hold.reference}: ${hold.people} people at ${hold.shelter}, held until ${hold.heldUntil}`));
    }
  }

  /**
   * Show a new hold's receipt next to the form.
   *
   * :param result: The hold receipt.
   */
  showReceipt(result) {
    const box = this.doc?.querySelector("#hold-receipt");
    if (!box) {
      return;
    }
    box.hidden = false;
    box.replaceChildren(
      this.el("h3", `Places held: ${result.reference}`),
      this.el("p", `${result.people} people at ${result.shelter} (${result.landmark}). Held until ${result.heldUntil}. Show this code to the volunteer desk.`),
    );
    this.doc.querySelector("#draft-note").hidden = true;
  }

  /** Wire the page's own forms. */
  wire() {
    const search = this.doc.querySelector("#search-form");
    search.addEventListener("submit", (event) => {
      event.preventDefault();
      const needs = [...search.querySelectorAll("input[name=needs]:checked")].map((box) => box.value);
      const union = search.elements.union.value || undefined;
      this.search({ union: union, people: Number(search.elements.people.value) || 1, needs: needs });
    });
    const form = this.doc.querySelector("#hold-form");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const request = {
        shelterId: form.elements.shelterId.value,
        adults: Number(form.elements.adults.value) || 0,
        children: Number(form.elements.children.value) || 0,
        elderly: Number(form.elements.elderly.value) || 0,
      };
      const result = this.hold(request, { name: form.elements.name.value, phone: form.elements.phone.value });
      const error = this.doc.querySelector("#form-error");
      if (!result.ok) {
        error.hidden = false;
        error.textContent = result.reason;
        form.elements[result.field]?.focus();
        return;
      }
      form.reset();
      this.renderForm();
    });
    const bring = this.doc.querySelector("#what-to-bring");
    for (const item of ShelterStore.BRING) {
      bring.append(this.el("li", item));
    }
    const unions = search.elements.union;
    for (const union of ShelterStore.UNIONS) {
      unions.append(new Option(union, union));
    }
    const needs = this.doc.querySelector("#needs-boxes");
    for (const [key, label] of Object.entries(ShelterStore.FACILITIES)) {
      const wrap = this.el("label", "", "check");
      const box = this.doc.createElement("input");
      box.type = "checkbox";
      box.name = "needs";
      box.value = key;
      wrap.append(box, document.createTextNode(" " + label));
      needs.append(wrap);
    }
  }

  /**
   * Make an element with text and a class.
   *
   * :return: The element.
   */
  el(tag, text, className = "") {
    const element = this.doc.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }
}

App.page = new App(typeof document === "undefined" ? null : document);
if (typeof window !== "undefined") {
  App.page.wire();
  App.page.renderAll();
}
