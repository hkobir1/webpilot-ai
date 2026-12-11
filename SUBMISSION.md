# Devpost submission: WebPilot AI

Copy each block into the matching field on the Devpost "Project details" page.

---

## Tagline (Project overview)

> When the river rises, one chat pilots you across a town's agentic websites: shelters, health camps and river warnings, with consent before every cross-site call.

---

## About the project (paste into "About the project")

```markdown
## Inspiration
Every monsoon, millions of families in Bangladesh face the same scramble. Is the river above the danger level? Which shelter still has room, a ramp for grandmother and a place for the cow? Which camp has ORS for the children today? The answers exist, but they are spread across separate organisations, each with its own notice board, phone tree or website. We asked what the **open agentic web** could do here: not one more app that tries to own everything, but **many small sites that keep their own data and their own agents**, with one assistant that can ask all of them for you, with your permission.

## What it does
WebPilot AI is a working mini agentic web of **three independent websites on three origins**, set in the fictional riverside upazila of Nodipur:

- **WebPilot AI** (the hub) reads the river gauge in each union, turns your household (adults, children, elderly, pregnancy, disability, livestock, daily medicines) into a **flood plan and checklist**, posts "we are safe" to a public board with no names, and answers safety questions through a `safety_guide` specialist agent.
- **Ashroy Shelters** lists flood shelters with **live places left** and facilities, and lets families **hold places** for 6 hours.
- **Shastho Camps** lists free health camps by union, service (ORS, snakebite referral, pregnancy check-ups, vaccination…) and day, and books **queue tokens**.

Ask WebPilot AI *"We are 6 in Charghat, my mother uses a wheelchair, what should we do?"* It checks the river (above the danger level), saves your plan, then shows a **consent card** before it asks Ashroy Shelters. Ashroy's own agent network then runs **in your browser** and searches Ashroy's live data on Ashroy's own origin. When you say "hold it", **Ashroy opens its own window**, where you type your name and phone. WebPilot AI's chat gets back only the hold code. Your personal details never pass through any AI.

The links run both ways: Ashroy's assistant can ask WebPilot AI for river levels, and any other agentic site can call all three networks.

## How we built it
- **Spec first.** We built to the Worldwide Agentic Web **MVP Profile 0.3**. Each site publishes `agent-manifest.json`, a resolved `<network>.network.json` built from a Neuro SAN **HOCON** source, `links.json` and `.well-known` discovery files, all served with CORS.
- **Browser runtime.** Each site embeds the challenge's nsdeploy browser runtime, unchanged, with bring-your-own-key chat (Otari, OpenRouter, OpenAI and other OpenAI-compatible providers). There is no backend: all three sites are static.
- **Site actions.** Each page exports one page object. The page's own buttons and the agent's `website_*` tools call the **same functions**, so a human and an agent follow one set of rules. The rules live in pure JS "store" modules shared by the page, the agent tools, the cross-site bridge and the tests. Actions are marked `read`, `write` or `irreversible`. Irreversible actions (booking a token, posting to the public board) open a confirmation dialog with readable details, and that dialog runs the site's own check first, so it never offers a button that would fail.
- **Cross-site sharing.** Each site's `bridge/bridge-actions.js` decides what other sites may use: public reads for everyone (`"*"`), and the shelter hold **only** for WebPilot AI's exact origin, opened in Ashroy's own window (`confirmsInWindow`).
- **Verification.** The official build script validates every network. 29 Node tests run the real runtime with a scripted model. They cover the call budget (each model call stays under 16,000 characters), every business rule, the dialogs, and a privacy check that no agent tool takes a name or phone number. The official `check_partner.mjs` verifies every link. An end-to-end check drives **headless Chrome** through four cross-site journeys against a mock LLM router: **28/28 checks pass**, including "nothing reaches the partner before Allow", "the name typed in Ashroy's window never appears in any model request" and "no partner site gets the API key".

## Challenges we ran into
- **Privacy across sites.** The obvious design, "the assistant collects your name and books", sends personal data through the LLM and to a second site. We moved every personal detail into the owning site's own window or form, so agents handle only shelter ids and head counts.
- **Small context budgets.** Every model call carries the instructions and every tool schema, and a partner network runs on the visitor's key. We kept one agent per site, plus one specialist where the knowledge really is separate, and moved "when to call me" rules into tool descriptions.
- **Dates without a clock.** Models have no clock, so every read returns today's date and the bookable days with weekdays, computed afresh on each call. Tests pin the clock.
- **Testing consent and windows** without an API key or real money. We reused the challenge repo's Chrome DevTools helpers and mock router, and built journeys that answer consent cards and fill in the partner's window like a real visitor.

## Accomplishments that we're proud of
- A genuinely **interconnected** agentic web: 3 origins, 4 agents, links in both directions, and both a shared read and a shared write.
- **Zero personal data through AI**, checked end to end in a real browser.
- **Honest agents.** They answer only from tool results, refuse what their site cannot do ("we cannot send a boat"), and point to 999 when a life is at risk.
- No server, no database and no AI bill for any of the sites, yet they really work together.

## What we learned
The open agentic web works best when each site stays small, owns its rules and **shares narrowly**: reads for everyone, writes only to named partners, and personal details only in the site's own window. Consent cards and per-site bridges make a multi-agent system something a visitor can understand and trust.

## What's next for WebPilot AI
- Connect real data: Bangladesh Flood Forecasting and Warning Centre river levels through a shared read, and union-level shelter lists run by local volunteers.
- A **Bangla** interface and voice input for low-literacy users, and SMS fallbacks.
- A publisher-funded router so families can chat without their own key.
- More partner sites (boat rescue rosters, relief distribution, livestock shelters), each joining by publishing a manifest, with no central platform.
```

---

## Built with (tags)

```
javascript, html5, css3, node.js, open-agentic-web, neuro-san, hocon, nsdeploy, otari, openrouter, byok, agent-to-agent, chrome-devtools-protocol, cloudflare-pages
```

## "Try it out" links

- WebPilot AI (hub): `https://<your-webpilot-host>/`
- Ashroy Shelters: `https://<your-ashroy-host>/`
- Shastho Camps: `https://<your-shastho-host>/`
- Source code: `https://github.com/<you>/webpilot-ai`
- Agent network URLs: `https://<webpilot-host>/webpilot_ai`, `https://<ashroy-host>/ashroy_shelters`, `https://<shastho-host>/shastho_camps`

## Image gallery (3:2, from `docs/screenshots/`)

1. `webpilot-hero.png`: the hub and its assistant
2. `webpilot-river-plan.png`: river watch and the household plan
3. `webpilot-how-it-works.png`: the three sites and the consent flow
4. `ashroy-shelters.png`: live places left and facilities
5. `ashroy-hold.png`: the hold form (personal details stay on the site)
6. `shastho-camps.png`: camps by service and day

Add a screenshot of the **consent card** and of **Ashroy's hold window** from a live run.

---

## Video demo script (about 3 minutes)

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:20 | Hub hero, river watch table (Charghat at **Danger**) | "In a flood, the help is spread across separate organisations. WebPilot AI is one chat that asks all of them, on the open agentic web." |
| 0:20–0:35 | Open `agent-manifest.json` on each site | "Three independent static sites on three origins. Each publishes its own agent network and decides what it shares." |
| 0:35–1:10 | Chat: "We are 6 in Charghat, my mother uses a wheelchair, we have a cow. What should we do?" Plan appears on the page | "It reads the river, which is above the danger level, and saves our household plan. The checklist on the page updates." |
| 1:10–1:45 | Consent card for Ashroy Shelters, then Allow. Agents panel shows Ashroy working | "Before it contacts another site, I see who and exactly what it will ask. Ashroy's own agent now runs in my browser and reads Ashroy's live places on Ashroy's origin." |
| 1:45–2:20 | "Hold it." Chat asks to open Ashroy's window, I type name and phone, the code comes back | "To hold places, Ashroy opens its own window. My name and number go only to Ashroy. The chat gets just the hold code." |
| 2:20–2:40 | "My wife is pregnant. Any camp this week?" Shastho consent card, then the answer | "The same flow with the health camps. Each site shares only what it chooses." |
| 2:40–2:50 | "Can you send a rescue boat?" | "And it's honest: no site here can send a boat, so it says so and gives 999." |
| 2:50–3:00 | Terminal: `npm test` and `npm run e2e` passing | "All of it is verified: 29 tests and 28 end-to-end browser checks. No server, no AI bill. Open source." |

---

## Registry entry (pull request to `docs/agentic_websites.md` in cognizant-ai-labs/agentic-web)

```
|https://<webpilot-host>/|WebPilot AI| One chat for a town's flood help: checks the river, builds a household flood plan and checklist, and asks the town's shelter and health-camp sites after a consent card; holds shelter places in the shelter's own window so names and phone numbers never pass through AI. Fictional demo data. Callable by peers: shares river levels and a safety guide.| <your DevPost team> | [Link](https://<webpilot-host>/webpilot_ai.network.json) |
|https://<ashroy-host>/|Ashroy Shelters (WebPilot AI)| Flood shelters with live places left and facilities (ramp, women's room, livestock area); holds places for a household. Callable by peers: shares its shelter search with every site and a place hold, made in its own window, with WebPilot AI. Fictional demo data.| <your DevPost team> | [Link](https://<ashroy-host>/ashroy_shelters.network.json) |
|https://<shastho-host>/|Shastho Camps (WebPilot AI)| Free flood-season health camps by union, service and day, with queue tokens booked after a confirmation. Callable by peers: shares its camp search with every site. Fictional demo data.| <your DevPost team> | [Link](https://<shastho-host>/shastho_camps.network.json) |
```
