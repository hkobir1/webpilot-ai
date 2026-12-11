// Ashroy Shelters: the site's data and business rules.
// Pure logic with no DOM, shared by the page (script.js), the agent actions
// (site-actions.js), the action bridge other sites call (bridge/) and the tests.
// All data is fictional demo data for the fictional Nodipur upazila.

/**
 * Flood shelters, places left and place holds for one browser.
 */
export class ShelterStore {
  /** Where this browser keeps its holds. Same origin, so the page and the bridge window share it. */
  static STORAGE_KEY = "ashroy.holds.v1";

  /** Largest household one hold can cover. */
  static MAX_PARTY = 20;

  /** How long a shelter keeps held places for a household that has not arrived. */
  static HOLD_HOURS = 6;

  /** The unions of Nodipur upazila. */
  static UNIONS = ["Charghat", "Baliadanga", "Sonatola", "Purbapara", "Majhirchar"];

  /** Facility keys and the words the page shows for them. */
  static FACILITIES = {
    ramp: "Step-free ramp",
    womens_room: "Separate room for women and girls",
    livestock_area: "Raised area for livestock",
    drinking_water: "Safe drinking water",
    toilets: "Toilets",
    solar_light: "Solar lights and phone charging",
    first_aid: "First-aid corner",
  };

  /** What each household should bring to a shelter. */
  static BRING = [
    "National ID cards, land papers and certificates in a sealed plastic bag",
    "Regular medicines for 7 days, and prescriptions",
    "Drinking water, dry food (chira, muri, biscuits) and a cup for each person",
    "Oral rehydration salts (ORS) and water purification tablets",
    "A torch, a charged phone and a power bank",
    "A change of clothes, a sheet or blanket, and sanitary items",
    "Baby food and nappies if you have a baby",
  ];

  /** Fictional shelters. baseOccupied is the people already inside today. */
  static SHELTERS = [
    {
      id: "charghat-high-school",
      name: "Charghat High School (upper floors)",
      union: "Charghat",
      kind: "School building",
      capacity: 180,
      baseOccupied: 162,
      facilities: ["womens_room", "drinking_water", "toilets", "solar_light"],
      landmark: "Next to the Charghat bazaar mosque",
    },
    {
      id: "charghat-cyclone-shelter",
      name: "Charghat Multipurpose Flood Shelter",
      union: "Charghat",
      kind: "Raised flood shelter",
      capacity: 300,
      baseOccupied: 214,
      facilities: ["ramp", "womens_room", "livestock_area", "drinking_water", "toilets", "solar_light", "first_aid"],
      landmark: "On the embankment road, 1 km north of the ferry ghat",
    },
    {
      id: "majhirchar-embankment-camp",
      name: "Majhirchar Embankment Camp",
      union: "Majhirchar",
      kind: "Embankment camp",
      capacity: 120,
      baseOccupied: 47,
      facilities: ["livestock_area", "drinking_water", "toilets"],
      landmark: "On the flood embankment, east of the boat landing",
    },
    {
      id: "sonatola-primary-school",
      name: "Sonatola Government Primary School",
      union: "Sonatola",
      kind: "School building",
      capacity: 90,
      baseOccupied: 88,
      facilities: ["ramp", "drinking_water", "toilets"],
      landmark: "Behind the Sonatola union office",
    },
    {
      id: "sonatola-madrasa",
      name: "Sonatola Dakhil Madrasa (first floor)",
      union: "Sonatola",
      kind: "School building",
      capacity: 140,
      baseOccupied: 61,
      facilities: ["womens_room", "drinking_water", "toilets", "first_aid"],
      landmark: "On the Sonatola–Purbapara road",
    },
    {
      id: "baliadanga-college",
      name: "Baliadanga College Hall",
      union: "Baliadanga",
      kind: "College building",
      capacity: 220,
      baseOccupied: 70,
      facilities: ["ramp", "womens_room", "drinking_water", "toilets", "solar_light", "first_aid"],
      landmark: "Baliadanga college campus, main hall",
    },
    {
      id: "purbapara-community-centre",
      name: "Purbapara Community Centre",
      union: "Purbapara",
      kind: "Community centre",
      capacity: 80,
      baseOccupied: 12,
      facilities: ["ramp", "drinking_water", "toilets", "solar_light"],
      landmark: "Beside the Purbapara union health centre",
    },
  ];

  /** Clock hook, so tests can pin today's date. */
  static now = () => new Date();

  /**
   * Load this browser's holds.
   *
   * :param storage: A Storage-like object, or null to keep holds only in memory.
   */
  constructor(storage = ShelterStore.defaultStorage()) {
    this.storage = storage;
    this.holds = [];
    if (this.storage) {
      try {
        const saved = JSON.parse(this.storage.getItem(ShelterStore.STORAGE_KEY) || "[]");
        if (Array.isArray(saved)) {
          this.holds = saved;
        }
      } catch {
        this.holds = [];
      }
    }
  }

  /**
   * The browser's localStorage when there is one.
   *
   * :return: The storage, or null in Node or when storage is blocked.
   */
  static defaultStorage() {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  }

  /** :return: Every shelter id, for action schemas. */
  static shelterIds() {
    return ShelterStore.SHELTERS.map((shelter) => shelter.id);
  }

  /** :return: Every facility key, for action schemas. */
  static facilityKeys() {
    return Object.keys(ShelterStore.FACILITIES);
  }

  /**
   * Find one shelter.
   *
   * :param id: The shelter id.
   * :return: The shelter, or undefined.
   */
  static shelter(id) {
    return ShelterStore.SHELTERS.find((shelter) => shelter.id === id);
  }

  /**
   * Today's date for the model, which has no clock.
   *
   * :return: The ISO date and a readable form.
   */
  static today() {
    const now = ShelterStore.now();
    return {
      date: ShelterStore.isoDate(now),
      readable: now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
      time: ShelterStore.clock(now),
    };
  }

  /** :return: The date as YYYY-MM-DD in local time. */
  static isoDate(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /** :return: The time as HH:MM in local time. */
  static clock(date) {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  /**
   * People held at one shelter by holds that have not expired.
   *
   * :param id: The shelter id.
   * :return: The number of people.
   */
  heldAt(id) {
    const now = ShelterStore.now().getTime();
    let people = 0;
    for (const hold of this.holds) {
      if (hold.shelterId === id && hold.expiresAt > now) {
        people += hold.people;
      }
    }
    return people;
  }

  /**
   * Places left at a shelter right now.
   *
   * :param shelter: The shelter.
   * :return: The number of places left, never below zero.
   */
  placesLeft(shelter) {
    return Math.max(0, shelter.capacity - shelter.baseOccupied - this.heldAt(shelter.id));
  }

  /**
   * One shelter as plain data for the page and the agents.
   *
   * :param shelter: The shelter.
   * :return: Public facts about it, with readable facility names.
   */
  publicShelter(shelter) {
    const left = this.placesLeft(shelter);
    return {
      id: shelter.id,
      name: shelter.name,
      union: shelter.union,
      kind: shelter.kind,
      landmark: shelter.landmark,
      capacity: shelter.capacity,
      placesLeft: left,
      status: left === 0 ? "Full" : left < 20 ? "Nearly full" : "Open",
      facilities: shelter.facilities.map((key) => ShelterStore.FACILITIES[key]),
      facilityKeys: [...shelter.facilities],
    };
  }

  /**
   * Every shelter with its places left.
   *
   * :return: The shelters as plain data.
   */
  listShelters() {
    return ShelterStore.SHELTERS.map((shelter) => this.publicShelter(shelter));
  }

  /**
   * Count the people in a party, after checking each count.
   *
   * :param party: An object with adults, children and elderly.
   * :return: {ok: true, people} or {ok: false, reason, field}.
   */
  static countParty(party) {
    let people = 0;
    for (const field of ["adults", "children", "elderly"]) {
      const value = party[field] ?? 0;
      if (!Number.isInteger(value) || value < 0) {
        return { ok: false, reason: `The number of ${field} must be a whole number, 0 or more.`, field: field };
      }
      people += value;
    }
    if (people < 1) {
      return { ok: false, reason: "Add at least one person.", field: "adults" };
    }
    if (people > ShelterStore.MAX_PARTY) {
      return { ok: false, reason: `One hold covers at most ${ShelterStore.MAX_PARTY} people. Make a second hold for the rest.`, field: "adults" };
    }
    return { ok: true, people: people };
  }

  /**
   * Find shelters that fit a household, best first: shelters in the visitor's union that
   * fit, then other shelters that fit, then the ones that do not.
   *
   * :param query: union (optional), people (optional, default 1) and needs (facility keys).
   * :return: The matches, each with fits and what is missing, and the search echoed back.
   */
  findShelters(query = {}) {
    const people = query.people ?? 1;
    const needs = query.needs ?? [];
    if (query.union !== undefined && !ShelterStore.UNIONS.includes(query.union)) {
      return { ok: false, reason: `Unknown union. Choose one of: ${ShelterStore.UNIONS.join(", ")}.`, field: "union" };
    }
    for (const need of needs) {
      if (!Object.hasOwn(ShelterStore.FACILITIES, need)) {
        return { ok: false, reason: `Unknown need "${need}".`, field: "needs" };
      }
    }
    const results = [];
    for (const shelter of ShelterStore.SHELTERS) {
      const facts = this.publicShelter(shelter);
      const missing = needs.filter((need) => !shelter.facilities.includes(need)).map((need) => ShelterStore.FACILITIES[need]);
      const fits = facts.placesLeft >= people && missing.length === 0;
      const sameUnion = query.union === undefined || shelter.union === query.union;
      results.push({
        ...facts,
        fits: fits,
        sameUnion: sameUnion,
        missing: missing,
        rank: (fits ? 0 : 2) + (sameUnion ? 0 : 1),
      });
    }
    results.sort((a, b) => a.rank - b.rank || b.placesLeft - a.placesLeft);
    for (const result of results) {
      delete result.rank;
    }
    return {
      ok: true,
      asOf: ShelterStore.today(),
      search: { union: query.union ?? "any", people: people, needs: needs.map((need) => ShelterStore.FACILITIES[need]) },
      shelters: results,
      note: "Places left change as families arrive. A hold keeps places for " + ShelterStore.HOLD_HOURS + " hours.",
    };
  }

  /**
   * Check a hold request without changing anything: the shelter and the party.
   *
   * :param request: shelterId, adults, children and elderly.
   * :return: {ok: true, shelter, people} or {ok: false, reason, field}.
   */
  checkRequest(request) {
    const shelter = ShelterStore.shelter(request.shelterId);
    if (!shelter) {
      return { ok: false, reason: "Unknown shelter. Choose one from the list.", field: "shelterId" };
    }
    const party = ShelterStore.countParty(request);
    if (!party.ok) {
      return party;
    }
    const left = this.placesLeft(shelter);
    if (left < party.people) {
      return {
        ok: false,
        reason: left === 0
          ? `${shelter.name} is full. Choose another shelter.`
          : `${shelter.name} has only ${left} places left for ${party.people} people. Choose another shelter or split the household.`,
        field: "shelterId",
      };
    }
    return { ok: true, shelter: shelter, people: party.people };
  }

  /**
   * Check the details the visitor typed, the same way on the page and in the bridge window.
   *
   * :param details: name and phone.
   * :return: Errors by field name; empty when all is fine.
   */
  static detailErrors(details) {
    const errors = {};
    const name = String(details.name ?? "").trim();
    if (name.length < 2) {
      errors.name = "Enter the name of the head of the household.";
    } else if (name.length > 80) {
      errors.name = "Keep the name under 80 characters.";
    }
    const phone = String(details.phone ?? "").replace(/[\s-]/g, "");
    if (!/^(\+?880)?01[3-9]\d{8}$/.test(phone)) {
      errors.phone = "Enter a Bangladeshi mobile number, such as 01X XXXX XXXX.";
    }
    return errors;
  }

  /**
   * The lines a visitor sees before confirming a hold.
   *
   * :param request: A request that checkRequest accepted.
   * :return: Readable lines.
   */
  summaryLines(request) {
    const check = this.checkRequest(request);
    if (!check.ok) {
      return [check.reason];
    }
    return [
      `Shelter: ${check.shelter.name}, ${check.shelter.union}`,
      `Where: ${check.shelter.landmark}`,
      `People: ${check.people} (${request.adults ?? 0} adults, ${request.children ?? 0} children, ${request.elderly ?? 0} elderly)`,
      `Places left now: ${this.placesLeft(check.shelter)}`,
      `The shelter keeps the places for ${ShelterStore.HOLD_HOURS} hours. Volunteers call the number you give if plans change.`,
    ];
  }

  /**
   * Hold places at a shelter. Checks everything first and changes nothing on a refusal.
   *
   * :param request: shelterId, adults, children and elderly.
   * :param details: name and phone, typed by the visitor.
   * :return: The hold's public receipt, or {ok: false, reason, field, errors}.
   */
  hold(request, details) {
    const check = this.checkRequest(request);
    if (!check.ok) {
      return check;
    }
    const errors = ShelterStore.detailErrors(details);
    const fields = Object.keys(errors);
    if (fields.length) {
      return { ok: false, reason: Object.values(errors).join(" "), field: fields[0], errors: errors };
    }
    const now = ShelterStore.now();
    const expires = new Date(now.getTime() + ShelterStore.HOLD_HOURS * 3600 * 1000);
    const hold = {
      reference: ShelterStore.newReference(this.holds),
      shelterId: check.shelter.id,
      people: check.people,
      adults: request.adults ?? 0,
      children: request.children ?? 0,
      elderly: request.elderly ?? 0,
      name: String(details.name).trim(),
      phone: String(details.phone).replace(/[\s-]/g, ""),
      createdAt: now.getTime(),
      expiresAt: expires.getTime(),
    };
    this.holds.push(hold);
    this.save();
    return {
      ok: true,
      reference: hold.reference,
      shelter: check.shelter.name,
      union: check.shelter.union,
      landmark: check.shelter.landmark,
      people: hold.people,
      heldUntil: `${ShelterStore.clock(expires)} on ${ShelterStore.isoDate(expires)}`,
      placesLeft: this.placesLeft(check.shelter),
    };
  }

  /**
   * This browser's holds that have not expired, newest first, for its own page only.
   *
   * :return: The holds with shelter names. Never shared with other sites.
   */
  activeHolds() {
    const now = ShelterStore.now().getTime();
    return this.holds
      .filter((hold) => hold.expiresAt > now)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((hold) => ({
        reference: hold.reference,
        shelter: ShelterStore.shelter(hold.shelterId)?.name ?? hold.shelterId,
        people: hold.people,
        heldUntil: `${ShelterStore.clock(new Date(hold.expiresAt))} on ${ShelterStore.isoDate(new Date(hold.expiresAt))}`,
      }));
  }

  /** Write the holds to storage, when there is one. */
  save() {
    if (this.storage) {
      try {
        this.storage.setItem(ShelterStore.STORAGE_KEY, JSON.stringify(this.holds));
      } catch {
        // Storage full or blocked: the hold still stands for this page.
      }
    }
  }

  /**
   * Make a short reference that no hold in this browser has.
   *
   * :param holds: The existing holds.
   * :return: A reference such as ASH-7K3Q.
   */
  static newReference(holds) {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (;;) {
      let code = "ASH-";
      for (let i = 0; i < 4; i += 1) {
        code += letters[Math.floor(Math.random() * letters.length)];
      }
      if (!holds.some((hold) => hold.reference === code)) {
        return code;
      }
    }
  }
}
