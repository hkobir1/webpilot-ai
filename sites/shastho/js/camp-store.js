// Shastho Camps: the site's data and business rules.
// Pure logic with no DOM, shared by the page (script.js), the agent actions
// (site-actions.js), the action bridge other sites call (bridge/) and the tests.
// All data is fictional demo data for the fictional Nodipur upazila.

/**
 * Free flood-season health camps, their days, services and queue tokens.
 */
export class CampStore {
  static STORAGE_KEY = "shastho.tokens.v1";

  /** How many days ahead a token can be booked, today included. */
  static DAYS_AHEAD = 7;

  /** Most patients one token covers. */
  static MAX_PATIENTS = 4;

  static UNIONS = ["Charghat", "Baliadanga", "Sonatola", "Purbapara", "Majhirchar"];

  static SERVICES = {
    ors_zinc: "Oral rehydration salts (ORS) and zinc for diarrhoea",
    water_tablets: "Water purification tablets",
    wound_care: "Wound cleaning and dressing",
    skin_infections: "Treatment for skin infections",
    snakebite_referral: "Snakebite check and fast referral for antivenom",
    maternal_checkup: "Pregnancy check-ups",
    child_vaccination: "Child vaccination",
    doctor_consult: "General doctor consultation",
  };

  /** Weekday numbers as Date.getDay() gives them: 0 is Sunday. */
  static EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

  /** Fictional camps. */
  static CAMPS = [
    {
      id: "charghat-union-camp",
      code: "CHG",
      name: "Charghat Union Health Camp",
      union: "Charghat",
      place: "Charghat Union Parishad hall, ground floor",
      days: CampStore.EVERY_DAY,
      opens: "09:00",
      closes: "16:00",
      dailyTokens: 60,
      services: ["ors_zinc", "water_tablets", "wound_care", "child_vaccination", "doctor_consult"],
    },
    {
      id: "majhirchar-boat-clinic",
      code: "MBC",
      name: "Majhirchar Floating Boat Clinic",
      union: "Majhirchar",
      place: "Moored at the Majhirchar boat landing",
      days: CampStore.EVERY_DAY,
      opens: "10:00",
      closes: "14:00",
      dailyTokens: 30,
      services: ["ors_zinc", "water_tablets", "wound_care", "skin_infections", "doctor_consult"],
    },
    {
      id: "sonatola-mother-child-camp",
      code: "SMC",
      name: "Sonatola Mother and Child Camp",
      union: "Sonatola",
      place: "Sonatola Family Welfare Centre",
      days: [0, 2, 4],
      opens: "09:00",
      closes: "13:00",
      dailyTokens: 40,
      services: ["maternal_checkup", "child_vaccination", "ors_zinc", "doctor_consult"],
    },
    {
      id: "sonatola-first-aid-post",
      code: "SFA",
      name: "Sonatola Madrasa First-Aid Post",
      union: "Sonatola",
      place: "Sonatola Dakhil Madrasa, first floor (inside the shelter)",
      days: CampStore.EVERY_DAY,
      opens: "08:00",
      closes: "20:00",
      dailyTokens: 50,
      services: ["ors_zinc", "water_tablets", "wound_care"],
    },
    {
      id: "baliadanga-outreach-camp",
      code: "BOC",
      name: "Baliadanga Health Complex Outreach Camp",
      union: "Baliadanga",
      place: "Baliadanga College gate, next to the shelter",
      days: CampStore.EVERY_DAY,
      opens: "09:00",
      closes: "17:00",
      dailyTokens: 80,
      services: ["snakebite_referral", "doctor_consult", "wound_care", "skin_infections", "ors_zinc"],
    },
    {
      id: "purbapara-weekend-camp",
      code: "PWC",
      name: "Purbapara Weekend Health Camp",
      union: "Purbapara",
      place: "Purbapara Community Centre",
      days: [5, 6],
      opens: "10:00",
      closes: "15:00",
      dailyTokens: 45,
      services: ["ors_zinc", "water_tablets", "skin_infections", "child_vaccination"],
    },
  ];

  /** Clock hook, so tests can pin today's date. */
  static now = () => new Date();

  /**
   * :param storage: A Storage-like object, or null to keep tokens only in memory.
   */
  constructor(storage = CampStore.defaultStorage()) {
    this.storage = storage;
    this.tokens = [];
    if (this.storage) {
      try {
        const saved = JSON.parse(this.storage.getItem(CampStore.STORAGE_KEY) || "[]");
        if (Array.isArray(saved)) {
          this.tokens = saved;
        }
      } catch {
        this.tokens = [];
      }
    }
  }

  /** :return: localStorage, or null in Node or when blocked. */
  static defaultStorage() {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  }

  static campIds() {
    return CampStore.CAMPS.map((camp) => camp.id);
  }

  static serviceKeys() {
    return Object.keys(CampStore.SERVICES);
  }

  static camp(id) {
    return CampStore.CAMPS.find((camp) => camp.id === id);
  }

  /** :return: The date as YYYY-MM-DD in local time. */
  static isoDate(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /** :return: A date such as "Tue, 15 Dec 2026". */
  static readable(date) {
    return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  /**
   * The bookable days, today first, worked out from the clock on every call.
   *
   * :return: Each day with date, readable, weekday number and label (Today, Tomorrow).
   */
  static days() {
    const now = CampStore.now();
    const days = [];
    for (let offset = 0; offset < CampStore.DAYS_AHEAD; offset += 1) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
      days.push({
        date: CampStore.isoDate(day),
        readable: CampStore.readable(day),
        weekday: day.getDay(),
        label: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : "",
      });
    }
    return days;
  }

  /** :return: Today's date and time for the model. */
  static today() {
    const now = CampStore.now();
    return {
      date: CampStore.isoDate(now),
      readable: CampStore.readable(now),
      time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      bookableFrom: CampStore.days()[0].date,
      bookableTo: CampStore.days()[CampStore.DAYS_AHEAD - 1].date,
    };
  }

  /**
   * Tokens other families already took: a fixed share of the day's tokens, so the demo
   * looks lived-in and gives the same numbers on every page load.
   *
   * :return: The number of tokens issued elsewhere.
   */
  static baseIssued(camp, date) {
    let hash = 0;
    for (const char of camp.id + date) {
      hash = (hash * 31 + char.charCodeAt(0)) % 1000;
    }
    return Math.floor(camp.dailyTokens * (0.35 + (hash % 50) / 100));
  }

  /** :return: Patients booked from this browser for a camp and date. */
  bookedHere(camp, date) {
    return this.tokens.filter((token) => token.campId === camp.id && token.date === date).reduce((sum, token) => sum + token.patients, 0);
  }

  /** :return: Tokens left for a camp on a date. */
  tokensLeft(camp, date) {
    return Math.max(0, camp.dailyTokens - CampStore.baseIssued(camp, date) - this.bookedHere(camp, date));
  }

  /**
   * Whether a camp has closed for today already.
   *
   * :return: True when date is today and the closing time has passed.
   */
  static closedForToday(camp, date) {
    const now = CampStore.now();
    if (date !== CampStore.isoDate(now)) {
      return false;
    }
    const [hours, minutes] = camp.closes.split(":").map(Number);
    return now.getHours() * 60 + now.getMinutes() >= hours * 60 + minutes;
  }

  /**
   * One camp with its open days in the booking window.
   *
   * :return: Public facts, never another family's token.
   */
  publicCamp(camp) {
    const openDays = [];
    for (const day of CampStore.days()) {
      if (camp.days.includes(day.weekday)) {
        const closed = CampStore.closedForToday(camp, day.date);
        openDays.push({
          date: day.date,
          readable: day.readable,
          label: day.label,
          tokensLeft: closed ? 0 : this.tokensLeft(camp, day.date),
          note: closed ? "Closed for today" : "",
        });
      }
    }
    return {
      id: camp.id,
      name: camp.name,
      union: camp.union,
      place: camp.place,
      hours: `${camp.opens}–${camp.closes}`,
      services: camp.services.map((key) => CampStore.SERVICES[key]),
      serviceKeys: [...camp.services],
      openDays: openDays,
    };
  }

  listCamps() {
    return CampStore.CAMPS.map((camp) => this.publicCamp(camp));
  }

  /**
   * Find camps by union, service and date. Camps in the union come first.
   *
   * :param query: union, service and date, all optional.
   * :return: Matching camps with their open days, or a refusal.
   */
  findCamps(query = {}) {
    if (query.union !== undefined && !CampStore.UNIONS.includes(query.union)) {
      return { ok: false, reason: `Unknown union. Choose one of: ${CampStore.UNIONS.join(", ")}.`, field: "union" };
    }
    if (query.service !== undefined && !Object.hasOwn(CampStore.SERVICES, query.service)) {
      return { ok: false, reason: "Unknown service.", field: "service" };
    }
    const days = CampStore.days();
    if (query.date !== undefined && !days.some((day) => day.date === query.date)) {
      return { ok: false, reason: `Camps list days from ${days[0].date} to ${days[days.length - 1].date} only.`, field: "date" };
    }
    const results = [];
    for (const camp of CampStore.CAMPS) {
      if (query.service && !camp.services.includes(query.service)) {
        continue;
      }
      const facts = this.publicCamp(camp);
      if (query.date) {
        facts.openDays = facts.openDays.filter((day) => day.date === query.date);
        if (!facts.openDays.length) {
          continue;
        }
      }
      facts.inUnion = query.union === undefined || camp.union === query.union;
      results.push(facts);
    }
    results.sort((a, b) => Number(b.inUnion) - Number(a.inUnion));
    return {
      ok: true,
      today: CampStore.today(),
      search: {
        union: query.union ?? "any",
        service: query.service ? CampStore.SERVICES[query.service] : "any",
        date: query.date ?? "next 7 days",
      },
      camps: results,
      note: results.length ? "Camps are free. Bring any prescription or vaccination card you have." : "No camp matches. Try another day, union or service.",
    };
  }

  /**
   * Check a token request without changing anything.
   *
   * :param request: campId, date, service and patients.
   * :return: {ok: true, camp, day, tokensLeft, serviceName, dateReadable} or a refusal.
   */
  checkToken(request) {
    const camp = CampStore.camp(request.campId);
    if (!camp) {
      return { ok: false, reason: "Unknown camp. Choose one from the list.", field: "campId" };
    }
    const day = CampStore.days().find((d) => d.date === request.date);
    if (!day) {
      const days = CampStore.days();
      return { ok: false, reason: `Tokens can be booked from ${days[0].readable} to ${days[days.length - 1].readable} only.`, field: "date" };
    }
    if (!camp.days.includes(day.weekday)) {
      return { ok: false, reason: `${camp.name} is not open on ${day.readable}.`, field: "date" };
    }
    if (CampStore.closedForToday(camp, day.date)) {
      return { ok: false, reason: `${camp.name} has closed for today (it closes at ${camp.closes}). Choose another day.`, field: "date" };
    }
    if (!camp.services.includes(request.service)) {
      return { ok: false, reason: `${camp.name} does not offer ${CampStore.SERVICES[request.service] ?? "that service"}.`, field: "service" };
    }
    const patients = request.patients;
    if (!Number.isInteger(patients) || patients < 1 || patients > CampStore.MAX_PATIENTS) {
      return { ok: false, reason: `One token covers 1 to ${CampStore.MAX_PATIENTS} patients.`, field: "patients" };
    }
    const left = this.tokensLeft(camp, day.date);
    if (left < patients) {
      return { ok: false, reason: left === 0 ? `${camp.name} has no tokens left on ${day.readable}.` : `${camp.name} has only ${left} tokens left on ${day.readable}.`, field: "patients" };
    }
    return {
      ok: true,
      camp: camp,
      day: day,
      dateReadable: day.readable,
      serviceName: CampStore.SERVICES[request.service],
      tokensLeft: left,
    };
  }

  /**
   * Book a queue token. Checks everything first and changes nothing on a refusal.
   *
   * :param request: campId, date, service and patients.
   * :return: The token receipt, or a refusal.
   */
  bookToken(request) {
    const check = this.checkToken(request);
    if (!check.ok) {
      return check;
    }
    const number = check.camp.dailyTokens - check.tokensLeft + 1;
    const token = {
      token: `${check.camp.code}-${request.date.slice(5).replace("-", "")}-${String(number).padStart(3, "0")}`,
      campId: check.camp.id,
      date: request.date,
      service: request.service,
      patients: request.patients,
      createdAt: CampStore.now().getTime(),
    };
    this.tokens.push(token);
    this.save();
    return {
      ok: true,
      token: token.token,
      camp: check.camp.name,
      place: check.camp.place,
      day: check.day.readable,
      date: request.date,
      hours: `${check.camp.opens}–${check.camp.closes}`,
      service: check.serviceName,
      patients: request.patients,
      tokensLeft: this.tokensLeft(check.camp, request.date),
      bring: "Bring this token number, and any prescription or vaccination card.",
    };
  }

  /** :return: This browser's tokens for today and later, soonest first. */
  myTokens() {
    const today = CampStore.isoDate(CampStore.now());
    return this.tokens
      .filter((token) => token.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((token) => ({
        token: token.token,
        camp: CampStore.camp(token.campId)?.name ?? token.campId,
        date: token.date,
        service: CampStore.SERVICES[token.service],
        patients: token.patients,
      }));
  }

  save() {
    if (this.storage) {
      try {
        this.storage.setItem(CampStore.STORAGE_KEY, JSON.stringify(this.tokens));
      } catch {
        // Storage full or blocked: the token still stands for this page.
      }
    }
  }
}
