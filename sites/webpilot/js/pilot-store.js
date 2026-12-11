// WebPilot AI: the hub site's data and rules.
// Pure logic with no DOM, shared by the page (script.js), the agent actions
// (site-actions.js), the action bridge other sites call (bridge/) and the tests.
// River data is fictional demo data for the fictional Nodipur upazila.

/**
 * River gauges, the household plan, the public safety board and the safety guide.
 */
export class PilotStore {
  static STORAGE_KEY = "webpilot.state.v1";

  static UNIONS = ["Charghat", "Baliadanga", "Sonatola", "Purbapara", "Majhirchar"];

  /**
   * One gauge per union on the fictional Kalindi river, read at 06:00 today.
   * Levels in metres above the reference datum.
   */
  static GAUGES = [
    { union: "Charghat", station: "Charghat ferry ghat", levelM: 19.62, dangerM: 19.5, change24hM: 0.21 },
    { union: "Majhirchar", station: "Majhirchar boat landing", levelM: 18.83, dangerM: 19.1, change24hM: 0.17 },
    { union: "Sonatola", station: "Sonatola sluice gate", levelM: 17.41, dangerM: 17.8, change24hM: 0.09 },
    { union: "Baliadanga", station: "Baliadanga bridge", levelM: 20.12, dangerM: 20.8, change24hM: 0.02 },
    { union: "Purbapara", station: "Purbapara embankment", levelM: 21.05, dangerM: 21.9, change24hM: -0.06 },
  ];

  /** Within this many metres of the danger level, a union is on warning. */
  static WARNING_MARGIN_M = 0.5;

  static EMERGENCY = {
    "National emergency (police, fire, ambulance)": "999",
    "Flood and cyclone early warning (free)": "1090",
  };

  static STATUSES = {
    safe_at_home: "Safe at home",
    moved_to_shelter: "Moved to a shelter",
    with_relatives: "Staying with relatives",
  };

  /** Every checklist step the plan can hold. Each has a rule saying when it applies. */
  static STEPS = {
    move_now: "Move to a shelter now: the river at your gauge is above the danger level",
    be_ready: "Choose a shelter and be ready to move: the river is close to the danger level",
    know_shelter: "Know your nearest shelter and the safest way to reach it",
    go_bag: "Pack a go-bag (see the safety guide)",
    documents: "Seal ID cards, land papers and certificates in a plastic bag",
    phones: "Charge phones and a power bank; save 999 and 1090",
    water: "Keep safe drinking water: boil it or use purification tablets",
    electricity: "Know how to switch off the main electricity switch",
    ramp: "Choose a shelter with a step-free ramp for the person who needs it",
    elderly_move_early: "Move elderly people early, before roads flood",
    children_watch: "Never leave children alone near water; keep ORS for them",
    livestock: "Move livestock to high ground early, or find a shelter with a livestock area",
    maternal: "Find the nearest camp with pregnancy check-ups, and the way to the hospital",
    medicines: "Pack 7 days of daily medicines and prescriptions",
  };

  /** The safety guide, by topic. General guidance, not medical advice. */
  static GUIDE = {
    go_bag: {
      title: "Flood go-bag",
      steps: [
        "ID cards, land papers, certificates and some cash, sealed in a plastic bag",
        "Daily medicines for 7 days, prescriptions, and ORS packets",
        "Drinking water, dry food (chira, muri, biscuits) and a cup per person",
        "Water purification tablets, a torch, a charged phone and a power bank",
        "A change of clothes, a sheet, sanitary items, soap",
        "Baby food and nappies if you have a baby",
      ],
    },
    drinking_water: {
      title: "Safe drinking water",
      steps: [
        "Do not drink flood water or water from a tubewell that went under water until it has been pumped clean and checked",
        "Boil water at a rolling boil for at least one minute, then cool it covered",
        "Or use water purification tablets exactly as the packet says, and wait the time it gives",
        "Store water in a clean, covered pot and pour it out; do not dip hands or cups in",
        "Mix ORS with clean water in exactly the amount written on the packet",
      ],
    },
    snakebite: {
      title: "Snakebite first aid",
      steps: [
        "Call 999 and go to the Upazila Health Complex at once: antivenom is given there",
        "Keep the person calm and still; carry them if you can",
        "Keep the bitten arm or leg still, like a broken bone, with a splint",
        "Take off rings, bangles, watches and tight clothes near the bite",
        "Do not cut the bite, suck it, tie a tight cord, put herbs or ice on it, or wait for an ojha",
        "If they vomit, lay them on their left side",
      ],
    },
    electricity: {
      title: "Electricity in a flood",
      steps: [
        "Switch off the main switch before water comes in, from a dry place",
        "Never touch switches, wires or appliances with wet hands or while standing in water",
        "Stay far away from fallen power lines and report them",
        "Do not use any appliance that was under water until an electrician checks it",
      ],
    },
    children_elderly: {
      title: "Children, elderly people and people with disabilities",
      steps: [
        "Drowning is a leading cause of death for young children in Bangladesh: an adult watches them at all times near water",
        "For diarrhoea, give ORS and zinc and keep breastfeeding; go to a camp or hospital if the child is very sleepy, has sunken eyes or passes no urine",
        "Move elderly people and people with disabilities early, while roads are open",
        "Keep their medicines, glasses, hearing aids and walking aids in the go-bag",
      ],
    },
    after_flood: {
      title: "After the water goes down",
      steps: [
        "Go home only when local officials say it is safe",
        "Check walls and roof for damage before going in; watch for snakes",
        "Throw away food that flood water touched",
        "Clean floors and pots with bleach and clean water; dry bedding in the sun",
        "Have the tubewell pumped clean before drinking from it again",
      ],
    },
  };

  /** Fictional posts already on the board this morning, minutes after 06:00. */
  static SEED_BOARD = [
    { union: "Sonatola", status: "moved_to_shelter", people: 5, message: "At the madrasa, first floor. Space for 2 more families.", minutes: 70 },
    { union: "Charghat", status: "moved_to_shelter", people: 7, message: "Water reached the yard at dawn. All safe at the flood shelter.", minutes: 25 },
    { union: "Purbapara", status: "safe_at_home", people: 4, message: "", minutes: 95 },
  ];

  static now = () => new Date();

  /**
   * :param storage: A Storage-like object, or null to keep state only in memory.
   */
  constructor(storage = PilotStore.defaultStorage()) {
    this.storage = storage;
    this.household = null;
    this.done = {};
    this.posts = [];
    if (this.storage) {
      try {
        const saved = JSON.parse(this.storage.getItem(PilotStore.STORAGE_KEY) || "{}");
        this.household = saved.household ?? null;
        this.done = saved.done ?? {};
        this.posts = Array.isArray(saved.posts) ? saved.posts : [];
      } catch {
        // Start fresh on bad saved data.
      }
    }
  }

  static defaultStorage() {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  }

  static stepIds() {
    return Object.keys(PilotStore.STEPS);
  }

  static topics() {
    return Object.keys(PilotStore.GUIDE);
  }

  static isoDate(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  static clock(date) {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  static today() {
    const now = PilotStore.now();
    return {
      date: PilotStore.isoDate(now),
      readable: now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
      time: PilotStore.clock(now),
    };
  }

  /**
   * The river at every gauge, worst first.
   *
   * :return: Each union's level, danger level, status and 24-hour change.
   */
  static rivers() {
    const rows = PilotStore.GAUGES.map((gauge) => {
      const gap = Math.round((gauge.dangerM - gauge.levelM) * 100) / 100;
      const status = gap <= 0 ? "Danger" : gap <= PilotStore.WARNING_MARGIN_M ? "Warning" : "Normal";
      return {
        union: gauge.union,
        station: gauge.station,
        levelM: gauge.levelM,
        dangerM: gauge.dangerM,
        aboveDangerM: Math.round((gauge.levelM - gauge.dangerM) * 100) / 100,
        change24hM: gauge.change24hM,
        trend: gauge.change24hM > 0.05 ? "Rising" : gauge.change24hM < -0.05 ? "Falling" : "Steady",
        status: status,
      };
    });
    const order = { Danger: 0, Warning: 1, Normal: 2 };
    rows.sort((a, b) => order[a.status] - order[b.status] || b.aboveDangerM - a.aboveDangerM);
    return {
      readAt: `06:00 on ${PilotStore.today().date}`,
      source: "Fictional Kalindi river gauges (demo data)",
      gauges: rows,
    };
  }

  /** :return: One union's gauge, or undefined. */
  static river(union) {
    return PilotStore.rivers().gauges.find((gauge) => gauge.union === union);
  }

  /**
   * Check and save the household, then rebuild its plan. Changes nothing on a refusal.
   *
   * :param input: union, adults, children, elderly and the yes/no needs.
   * :return: The household and its plan, or a refusal.
   */
  saveHousehold(input) {
    if (!PilotStore.UNIONS.includes(input.union)) {
      return { ok: false, reason: `Choose a union: ${PilotStore.UNIONS.join(", ")}.`, field: "union" };
    }
    let people = 0;
    for (const field of ["adults", "children", "elderly"]) {
      const value = input[field] ?? 0;
      if (!Number.isInteger(value) || value < 0 || value > 30) {
        return { ok: false, reason: `The number of ${field} must be a whole number from 0 to 30.`, field: field };
      }
      people += value;
    }
    if (people < 1) {
      return { ok: false, reason: "The household needs at least one person.", field: "adults" };
    }
    this.household = {
      union: input.union,
      adults: input.adults ?? 0,
      children: input.children ?? 0,
      elderly: input.elderly ?? 0,
      people: people,
      pregnant: Boolean(input.pregnant),
      disability: Boolean(input.disability),
      livestock: Boolean(input.livestock),
      dailyMedicines: Boolean(input.dailyMedicines),
    };
    this.save();
    return { ok: true, household: { ...this.household }, plan: this.plan() };
  }

  /**
   * The household's plan: its river, the steps that apply, what to ask the shelter and
   * camp sites for.
   *
   * :return: The plan, or null without a household.
   */
  plan() {
    const h = this.household;
    if (!h) {
      return null;
    }
    const river = PilotStore.river(h.union);
    const ids = [];
    ids.push(river.status === "Danger" ? "move_now" : river.status === "Warning" ? "be_ready" : "know_shelter");
    ids.push("go_bag", "documents", "phones", "water", "electricity");
    if (h.disability) {
      ids.push("ramp");
    }
    if (h.elderly > 0) {
      ids.push("elderly_move_early");
    }
    if (h.children > 0) {
      ids.push("children_watch");
    }
    if (h.livestock) {
      ids.push("livestock");
    }
    if (h.pregnant) {
      ids.push("maternal");
    }
    if (h.dailyMedicines) {
      ids.push("medicines");
    }
    const shelterNeeds = ["drinking_water", "toilets"];
    if (h.disability || h.elderly > 0) {
      shelterNeeds.push("ramp");
    }
    if (h.livestock) {
      shelterNeeds.push("livestock_area");
    }
    if (h.pregnant || h.adults + h.elderly > 1) {
      shelterNeeds.push("womens_room");
    }
    const careNeeds = [];
    if (h.children > 0) {
      careNeeds.push("ors_zinc", "child_vaccination");
    }
    if (h.pregnant) {
      careNeeds.push("maternal_checkup");
    }
    return {
      union: h.union,
      river: river,
      urgency: river.status === "Danger" ? "Move today" : river.status === "Warning" ? "Get ready to move" : "Prepare",
      checklist: ids.map((id) => ({ id: id, step: PilotStore.STEPS[id], done: Boolean(this.done[id]) })),
      shelterSearch: { union: h.union, people: h.people, needs: shelterNeeds },
      careSearch: careNeeds,
    };
  }

  /**
   * Tick or untick one checklist step.
   *
   * :param itemId: The step id.
   * :param done: Whether it is done.
   * :return: The updated plan, or a refusal.
   */
  setChecklistItem(itemId, done) {
    const plan = this.plan();
    if (!plan) {
      return { ok: false, reason: "Save the household first: the checklist comes from it.", field: "itemId" };
    }
    if (!plan.checklist.some((item) => item.id === itemId)) {
      return { ok: false, reason: "That step is not in this household's checklist.", field: "itemId" };
    }
    this.done[itemId] = Boolean(done);
    this.save();
    return { ok: true, plan: this.plan() };
  }

  /**
   * Check a board post without changing anything.
   *
   * :param input: union, status, people and an optional message.
   * :return: {ok: true, statusLabel} or a refusal.
   */
  checkStatus(input) {
    if (!PilotStore.UNIONS.includes(input.union)) {
      return { ok: false, reason: `Choose a union: ${PilotStore.UNIONS.join(", ")}.`, field: "union" };
    }
    if (!Object.hasOwn(PilotStore.STATUSES, input.status)) {
      return { ok: false, reason: "Choose a status: safe at home, moved to a shelter or staying with relatives.", field: "status" };
    }
    if (!Number.isInteger(input.people) || input.people < 1 || input.people > 30) {
      return { ok: false, reason: "People must be a whole number from 1 to 30.", field: "people" };
    }
    const message = String(input.message ?? "").trim();
    if (message.length > 120) {
      return { ok: false, reason: "Keep the message under 120 characters.", field: "message" };
    }
    if (/\d{6,}/.test(message.replace(/[\s-]/g, "")) || /@/.test(message)) {
      return { ok: false, reason: "The board is public: leave phone numbers and emails out of the message.", field: "message" };
    }
    return { ok: true, statusLabel: PilotStore.STATUSES[input.status], message: message };
  }

  /**
   * Post a status on the public board. Checks first and changes nothing on a refusal.
   *
   * :return: The post, or a refusal.
   */
  postStatus(input) {
    const check = this.checkStatus(input);
    if (!check.ok) {
      return check;
    }
    const post = {
      id: `post-${this.posts.length + 1}-${PilotStore.now().getTime()}`,
      union: input.union,
      status: input.status,
      people: input.people,
      message: check.message,
      at: PilotStore.now().getTime(),
    };
    this.posts.push(post);
    this.save();
    return { ok: true, posted: PilotStore.publicPost(post), board: this.board() };
  }

  /** :return: A post as the board shows it. */
  static publicPost(post) {
    return {
      union: post.union,
      status: PilotStore.STATUSES[post.status],
      people: post.people,
      message: post.message,
      time: PilotStore.clock(new Date(post.at)),
    };
  }

  /** :return: The newest board posts first: this browser's and the seeded ones. */
  board() {
    const now = PilotStore.now();
    const six = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0).getTime();
    const seeded = PilotStore.SEED_BOARD.map((seed) => ({ ...seed, at: six + seed.minutes * 60000 }));
    return [...this.posts, ...seeded].sort((a, b) => b.at - a.at).slice(0, 10).map(PilotStore.publicPost);
  }

  /**
   * One topic of the safety guide.
   *
   * :param topic: The topic key.
   * :return: The topic's title and steps, or a refusal.
   */
  static guide(topic) {
    const entry = PilotStore.GUIDE[topic];
    if (!entry) {
      return { ok: false, reason: `Unknown topic. Topics: ${PilotStore.topics().join(", ")}.`, field: "topic" };
    }
    return { ok: true, topic: topic, title: entry.title, steps: [...entry.steps], note: "General safety guidance, not medical advice. In an emergency call 999." };
  }

  save() {
    if (this.storage) {
      try {
        this.storage.setItem(PilotStore.STORAGE_KEY, JSON.stringify({ household: this.household, done: this.done, posts: this.posts }));
      } catch {
        // Storage full or blocked: keep going in memory.
      }
    }
  }
}
