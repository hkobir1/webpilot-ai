// Shastho Camps page script. One page object, App.page, serves the page's own forms
// and the assistant's actions (site-actions.js), so both follow one set of rules.
import { CampStore } from "./js/camp-store.js";

/**
 * The camps page: the camp finder, the token form and this browser's tokens.
 */
export class App {
  static page = null;

  /**
   * :param doc: The document, or null in Node tests.
   */
  constructor(doc) {
    this.doc = doc;
    this.store = new CampStore();
    this.lastSearch = this.store.findCamps({});
    this.lastToken = null;
  }

  /**
   * Today's date, the bookable days, every camp with its open days and tokens left,
   * this browser's tokens and the page's links.
   *
   * :return: Plain JSON.
   */
  getState() {
    return {
      today: CampStore.today(),
      days: CampStore.days().map((day) => ({ date: day.date, readable: day.readable, label: day.label })),
      services: { ...CampStore.SERVICES },
      camps: this.store.listCamps(),
      rules: {
        maxPatientsPerToken: CampStore.MAX_PATIENTS,
        bookDaysAhead: CampStore.DAYS_AHEAD,
        cost: "Camps and tokens are free.",
      },
      myTokens: this.store.myTokens(),
      latestToken: this.lastToken,
      links: this.links(),
    };
  }

  /** Search camps without changing the page. */
  findCamps(query) {
    return this.store.findCamps(query);
  }

  /** Check a token request without changing anything, for the confirmation dialog. */
  checkToken(request) {
    return this.store.checkToken(request);
  }

  /**
   * Book a token, from the page's form or from the assistant after the visitor confirms.
   *
   * :param request: campId, date, service and patients.
   * :return: The receipt or a refusal.
   */
  bookToken(request) {
    const result = this.store.bookToken(request);
    if (result.ok) {
      this.lastToken = result;
      this.lastSearch = this.store.findCamps(this.lastQuery ?? {});
      this.renderAll();
      this.showReceipt(result);
    }
    return result;
  }

  /** :return: The page's links, label to address. */
  links() {
    const links = {};
    for (const anchor of this.doc?.querySelectorAll("a[data-fact]") ?? []) {
      links[anchor.textContent.trim()] = anchor.href;
    }
    return links;
  }

  // ---- Rendering. Nothing below runs in Node. ----

  renderAll() {
    this.renderCamps();
    this.renderForm();
    this.renderTokens();
  }

  /** Draw the camp cards for the last search. */
  renderCamps() {
    const list = this.doc?.querySelector("#camp-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.lastSearch.camps.length) {
      list.append(this.el("p", this.lastSearch.note, "muted"));
    }
    for (const camp of this.lastSearch.camps) {
      const card = this.el("article", "", "card");
      const head = this.el("div", "", "card-head");
      head.append(this.el("h3", camp.name), this.el("span", camp.hours, "badge"));
      card.append(head, this.el("p", `${camp.union} union · ${camp.place}`, "muted"));
      const tags = this.el("ul", "", "tags");
      for (const service of camp.services) {
        tags.append(this.el("li", service));
      }
      card.append(tags);
      const days = this.el("p", "", "muted");
      days.textContent = "Open: " + (camp.openDays.length
        ? camp.openDays.map((day) => `${day.label || day.readable.split(",")[0]} (${day.note || day.tokensLeft + " tokens"})`).join(" · ")
        : "not in the next 7 days");
      card.append(days);
      list.append(card);
    }
  }

  /** Fill the token form's lists. */
  renderForm() {
    const form = this.doc?.querySelector("#token-form");
    if (!form) {
      return;
    }
    const keep = (select, options) => {
      const current = select.value;
      select.replaceChildren(...options);
      select.value = current;
    };
    keep(form.elements.campId, [new Option("Choose a camp", ""), ...CampStore.CAMPS.map((camp) => new Option(`${camp.name} (${camp.union})`, camp.id))]);
    keep(form.elements.date, CampStore.days().map((day) => new Option(`${day.label ? day.label + ", " : ""}${day.readable}`, day.date)));
    keep(form.elements.service, Object.entries(CampStore.SERVICES).map(([key, label]) => new Option(label, key)));
    this.doc.querySelector("#form-error").hidden = true;
  }

  renderTokens() {
    const list = this.doc?.querySelector("#my-tokens");
    if (!list) {
      return;
    }
    list.replaceChildren();
    const tokens = this.store.myTokens();
    if (!tokens.length) {
      list.append(this.el("li", "No tokens in this browser yet.", "muted"));
    }
    for (const token of tokens) {
      list.append(this.el("li", `${token.token}: ${token.camp}, ${token.date}, ${token.patients} patient(s), ${token.service}`));
    }
  }

  /** Show a new token next to the form, as the page's own button does. */
  showReceipt(result) {
    const box = this.doc?.querySelector("#token-receipt");
    if (!box) {
      return;
    }
    box.hidden = false;
    box.replaceChildren(
      this.el("h3", `Your token: ${result.token}`),
      this.el("p", `${result.camp}, ${result.place}. ${result.day}, ${result.hours}. ${result.service}, ${result.patients} patient(s). ${result.bring}`),
    );
  }

  /** Wire the page's own forms. */
  wire() {
    const search = this.doc.querySelector("#search-form");
    for (const union of CampStore.UNIONS) {
      search.elements.union.append(new Option(union, union));
    }
    for (const [key, label] of Object.entries(CampStore.SERVICES)) {
      search.elements.service.append(new Option(label, key));
    }
    for (const day of CampStore.days()) {
      search.elements.date.append(new Option(`${day.label ? day.label + ", " : ""}${day.readable}`, day.date));
    }
    search.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = {};
      for (const key of ["union", "service", "date"]) {
        if (search.elements[key].value) {
          query[key] = search.elements[key].value;
        }
      }
      this.lastQuery = query;
      this.lastSearch = this.store.findCamps(query);
      this.renderCamps();
    });
    const form = this.doc.querySelector("#token-form");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.bookToken({
        campId: form.elements.campId.value,
        date: form.elements.date.value,
        service: form.elements.service.value,
        patients: Number(form.elements.patients.value),
      });
      const error = this.doc.querySelector("#form-error");
      if (!result.ok) {
        error.hidden = false;
        error.textContent = result.reason;
        form.elements[result.field]?.focus();
      }
    });
  }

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
