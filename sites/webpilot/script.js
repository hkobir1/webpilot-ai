// WebPilot AI page script. One page object, App.page, serves the page's own forms and
// the assistant's actions (site-actions.js), so both follow one set of rules.
import { PilotStore } from "./js/pilot-store.js";

/**
 * The hub page: river watch, the household plan, the safety board and the guide.
 */
export class App {
  static page = null;

  /**
   * :param doc: The document, or null in Node tests.
   */
  constructor(doc) {
    this.doc = doc;
    this.store = new PilotStore();
  }

  /**
   * Today, the river at every gauge, the household and its plan, the board, emergency
   * numbers and the partner sites' links.
   *
   * :return: Plain JSON.
   */
  getState() {
    return {
      today: PilotStore.today(),
      unions: [...PilotStore.UNIONS],
      rivers: PilotStore.rivers(),
      household: this.store.household ? { ...this.store.household } : null,
      plan: this.store.plan(),
      board: this.store.board(),
      guideTopics: Object.fromEntries(Object.entries(PilotStore.GUIDE).map(([key, entry]) => [key, entry.title])),
      emergency: { ...PilotStore.EMERGENCY },
      links: this.links(),
    };
  }

  /** Save the household and redraw its plan. */
  saveHousehold(input) {
    const result = this.store.saveHousehold(input);
    if (result.ok) {
      this.renderHousehold();
      this.renderPlan();
    }
    return result;
  }

  /** Tick or untick one checklist step. */
  setChecklistItem(itemId, done) {
    const result = this.store.setChecklistItem(itemId, done);
    if (result.ok) {
      this.renderPlan();
    }
    return result;
  }

  /** Check a board post without changing anything, for the confirmation dialog. */
  checkStatus(input) {
    return this.store.checkStatus(input);
  }

  /** Post on the board, from the page's form or after the visitor confirms in chat. */
  postStatus(input) {
    const result = this.store.postStatus(input);
    if (result.ok) {
      this.renderBoard();
      const error = this.doc?.querySelector("#status-error");
      if (error) {
        error.hidden = true;
      }
    }
    return result;
  }

  /** One topic of the safety guide. */
  guide(topic) {
    return PilotStore.guide(topic);
  }

  /** :return: The page's links, label to address. */
  links() {
    const links = {};
    for (const anchor of this.doc?.querySelectorAll("a[data-fact]") ?? []) {
      links[anchor.dataset.fact || anchor.textContent.trim()] = anchor.href;
    }
    return links;
  }

  // ---- Rendering. Nothing below runs in Node. ----

  renderAll() {
    this.renderRivers();
    this.renderHousehold();
    this.renderPlan();
    this.renderBoard();
    this.renderGuide();
  }

  renderRivers() {
    const body = this.doc?.querySelector("#river-rows");
    if (!body) {
      return;
    }
    const rivers = PilotStore.rivers();
    body.replaceChildren();
    for (const gauge of rivers.gauges) {
      const row = this.doc.createElement("tr");
      const status = this.el("td", "");
      status.append(this.el("span", gauge.status, "badge " + gauge.status.toLowerCase()));
      const sign = gauge.change24hM > 0 ? "+" : "";
      row.append(
        this.el("td", gauge.union),
        this.el("td", gauge.station),
        this.el("td", `${gauge.levelM.toFixed(2)} m`),
        this.el("td", `${gauge.dangerM.toFixed(2)} m`),
        this.el("td", `${gauge.trend} (${sign}${gauge.change24hM.toFixed(2)} m / 24 h)`),
        status,
      );
      body.append(row);
    }
    this.doc.querySelector("#river-time").textContent = `Read at ${rivers.readAt}. ${rivers.source}.`;
  }

  renderHousehold() {
    const form = this.doc?.querySelector("#household-form");
    const h = this.store.household;
    if (!form || !h) {
      return;
    }
    form.elements.union.value = h.union;
    for (const key of ["adults", "children", "elderly"]) {
      form.elements[key].value = h[key];
    }
    for (const key of ["pregnant", "disability", "livestock", "dailyMedicines"]) {
      form.elements[key].checked = h[key];
    }
    this.doc.querySelector("#household-error").hidden = true;
  }

  renderPlan() {
    const box = this.doc?.querySelector("#plan");
    if (!box) {
      return;
    }
    const plan = this.store.plan();
    box.replaceChildren();
    if (!plan) {
      box.append(this.el("p", "Save your household to get a plan and checklist.", "muted"));
      return;
    }
    const head = this.el("div", "", "card-head");
    head.append(this.el("h3", `${plan.urgency}: ${plan.union}`), this.el("span", plan.river.status, "badge " + plan.river.status.toLowerCase()));
    box.append(head);
    box.append(this.el("p", `River at ${plan.river.station}: ${plan.river.levelM.toFixed(2)} m, danger level ${plan.river.dangerM.toFixed(2)} m, ${plan.river.trend.toLowerCase()}.`, "muted"));
    const list = this.el("ul", "", "checklist");
    for (const item of plan.checklist) {
      const li = this.doc.createElement("li");
      const label = this.el("label", "", "check");
      const box2 = this.doc.createElement("input");
      box2.type = "checkbox";
      box2.checked = item.done;
      box2.addEventListener("change", () => this.setChecklistItem(item.id, box2.checked));
      label.append(box2, this.doc.createTextNode(" " + item.step));
      li.append(label);
      list.append(li);
    }
    box.append(list);
  }

  renderBoard() {
    const list = this.doc?.querySelector("#board");
    if (!list) {
      return;
    }
    list.replaceChildren();
    for (const post of this.store.board()) {
      const li = this.el("li", "", "post");
      li.append(this.el("strong", `${post.time} · ${post.union}: ${post.status}`), this.el("span", ` (${post.people} people)`));
      if (post.message) {
        li.append(this.el("p", post.message, "muted"));
      }
      list.append(li);
    }
  }

  renderGuide() {
    const box = this.doc?.querySelector("#guide");
    if (!box || box.childElementCount) {
      return;
    }
    for (const key of PilotStore.topics()) {
      const entry = PilotStore.guide(key);
      const details = this.doc.createElement("details");
      details.className = "panel";
      details.append(this.el("summary", entry.title));
      const list = this.el("ul", "", "plain");
      for (const step of entry.steps) {
        list.append(this.el("li", step));
      }
      details.append(list);
      box.append(details);
    }
  }

  /** Wire the page's own forms. */
  wire() {
    const form = this.doc.querySelector("#household-form");
    for (const union of PilotStore.UNIONS) {
      form.elements.union.append(new Option(union, union));
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.saveHousehold({
        union: form.elements.union.value,
        adults: Number(form.elements.adults.value) || 0,
        children: Number(form.elements.children.value) || 0,
        elderly: Number(form.elements.elderly.value) || 0,
        pregnant: form.elements.pregnant.checked,
        disability: form.elements.disability.checked,
        livestock: form.elements.livestock.checked,
        dailyMedicines: form.elements.dailyMedicines.checked,
      });
      const error = this.doc.querySelector("#household-error");
      error.hidden = result.ok;
      if (!result.ok) {
        error.textContent = result.reason;
        form.elements[result.field]?.focus();
      }
    });
    const status = this.doc.querySelector("#status-form");
    for (const union of PilotStore.UNIONS) {
      status.elements.union.append(new Option(union, union));
    }
    for (const [key, label] of Object.entries(PilotStore.STATUSES)) {
      status.elements.status.append(new Option(label, key));
    }
    status.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.postStatus({
        union: status.elements.union.value,
        status: status.elements.status.value,
        people: Number(status.elements.people.value),
        message: status.elements.message.value,
      });
      const error = this.doc.querySelector("#status-error");
      if (!result.ok) {
        error.hidden = false;
        error.textContent = result.reason;
        status.elements[result.field]?.focus();
      } else {
        status.elements.message.value = "";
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
