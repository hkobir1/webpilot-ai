# WebPilot AI

**When the river rises, one chat pilots you across the town's websites.**

WebPilot AI is an entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It is a small, working *open agentic web*: three independent websites on three origins. Each one publishes its own agent network and decides what it shares, and their agents call each other in the visitor's browser.

| Site | What it does | Agent network | Shares with other sites |
| --- | --- | --- | --- |
| **WebPilot AI** (hub) | Reads the river, builds a household flood plan and checklist, posts "we are safe" to a public board, and asks the other two sites | `webpilot_ai`: front agent `webpilot` + specialist `safety_guide` | River levels and the safety guide (reads, any site) |
| **Ashroy Shelters** | Flood shelters with places left and facilities (ramp, women's room, livestock area…), and place holds | `ashroy_shelters`: `ashroy_assistant` (calls WebPilot AI for river levels) | Shelter search (any site), plus a **place hold** (WebPilot AI only) that opens in Ashroy's own window |
| **Shastho Camps** | Free health camps by union, service and day, and queue tokens | `shastho_camps`: `shastho_assistant` | Camp search (any site). Tokens are booked only on its own page |

![WebPilot AI](docs/screenshots/webpilot-hero.png)

> **Fictional demo.** Nodipur upazila, the Kalindi river, the shelters and the camps are invented. In a real emergency in Bangladesh call **999**. For flood and cyclone warnings call **1090**.

## Why this matters

In a flood, the help a family needs is spread across separate organisations: a shelter committee, a health camp, the river-warning service. Each has its own site, its own data and its own rules. Families should not have to work out which site holds which answer. On the open agentic web, each organisation keeps its own site and its own agent, and a visitor's assistant can ask all of them:

- **No central platform.** Every site is static, owns its data and publishes `agent-manifest.json` plus its network file. Nobody has to join a marketplace.
- **The visitor stays in control.** Before any cross-site call, a **consent card** shows the partner's name, its host and the exact request. Nothing is sent before *Allow*.
- **Personal details never pass through an AI.** To hold shelter places, Ashroy opens **its own window**, where the visitor types their name and phone number. WebPilot AI's chat gets back only the hold code.
- **No server and no AI bill for the sites.** Every agent runs in the visitor's browser on the visitor's own key (bring your own key: Otari, OpenRouter, OpenAI and other OpenAI-compatible providers).
- **Grounded answers.** Agents answer only from tool results, such as places left, gauge readings and open days. Each one has a list of what its site cannot do, so it says so plainly (for example, "we cannot send a boat").

## How a cross-site call works

```
Visitor ─▶ WebPilot AI chat (127.0.0.1:8080 / your https host)
            │  "Find a shelter with a ramp for 6 people in Charghat"
            ▼
       webpilot agent ── tool: ashroy_shelters ──▶ [Consent card: Ashroy Shelters · host · request]
                                                        │ Allow
                                                        ▼
            fetch https://ashroy…/agent-manifest.json + ashroy_shelters.network.json
            run Ashroy's network IN THE VISITOR'S BROWSER, on the visitor's model and key
                     │
                     ├─ website_find_shelters ─▶ hidden iframe on Ashroy's origin (bridge) ─▶ live places left
                     └─ website_hold_places  ─▶ Ashroy's own window: visitor types name + phone ─▶ "ASH-7K3Q"
            ▼
       webpilot agent answers with the shelter, places left, Ashroy's link and the hold code
```

The browser runtime enforces: `allowed_peers` with a closed peer policy, at most one call per partner and four per message, a 90-second budget, no chat history or private data sent to partners, partners running on the *caller's* model and step limit, and no call back to the calling site.

## Run it locally

Needs **Node.js 22+**. There is nothing to install.

```bash
npm run build      # build and check the three agent networks (official build script)
npm test           # 29 unit and integration tests on the real runtime, with a scripted model
npm run serve      # serve the sites on 127.0.0.1:8080, localhost:8081 and [::1]:8083
```

Open **http://127.0.0.1:8080/**, expand **⚙ AI model settings**, and connect a provider. *Connect with Otari* and *Connect with OpenRouter* work, or you can paste a key. Challenge registrants get free Otari credits. Then try:

- *I live in Charghat with my wife, 3 children and my old mother. What should we do today?*
- *Find a shelter with a ramp for 5 people in Sonatola and a camp with ORS tomorrow.*
- *Hold places at Baliadanga College Hall for 2 adults and 1 child.*
- *Mark our family of 4 in Purbapara as safe at home on the board.*
- *Can you send a rescue boat to my house?* (it declines honestly)

The three sites use three different host names on purpose. On loopback hosts the runtime keeps the key in a cookie that any page on the same host name could read. Use a key with a low spending limit for local tests. Afterwards, select *Delete setup* under *Advanced settings* and close the tab.

### End-to-end check in real Chrome (no API key needed)

With `npm run serve` running, in a second terminal:

```bash
npm run e2e        # 28 checks in headless Chrome against a scripted mock LLM router
```

It checks four journeys: WebPilot AI → Ashroy (shared read), WebPilot AI → Ashroy (hold in Ashroy's window), WebPilot AI → Shastho, and Ashroy → WebPilot AI. Among other things, it checks that exactly one consent card appears, that nothing reaches a partner before *Allow*, that partners run on the visitor's model, that the name and phone typed in Ashroy's window never appear in any model request, that no partner receives the key, and that the pages log no console errors.

## Deploy (three origins)

The sites must be on **different origins**: same-origin partners skip the consent card. Any static HTTPS host that honours `_headers` works. Cloudflare Pages and Netlify both do.

1. Pick the three production origins and put them in [`sites.config.json`](sites.config.json).
2. `npm run urls:production`. This rewrites partner tools, `link_labels`, `allowed_peers`, bridge callers and page links, then rebuilds and checks.
3. Deploy each folder as its own project. With Cloudflare Pages:
   ```bash
   npx wrangler pages deploy sites/webpilot --project-name webpilot-ai
   npx wrangler pages deploy sites/ashroy   --project-name ashroy-shelters
   npx wrangler pages deploy sites/shastho  --project-name shastho-camps
   ```
4. Check every link from the outside:
   ```bash
   node vendor/agentify-website/scripts/check_partner.mjs https://ashroy-shelters.pages.dev/ashroy_shelters --origin https://webpilot-ai.pages.dev
   node vendor/agentify-website/scripts/check_partner.mjs https://shastho-camps.pages.dev/shastho_camps  --origin https://webpilot-ai.pages.dev
   node vendor/agentify-website/scripts/check_partner.mjs https://webpilot-ai.pages.dev/webpilot_ai      --origin https://ashroy-shelters.pages.dev
   ```
5. To develop locally again, run `npm run urls:local`.

Each site's `_headers` serves the public agent files with `Access-Control-Allow-Origin: *` and locks down `runtime/sandbox-worker.js` with a CSP, as the spec asks.

**Network URLs** (for registries such as the challenge's [list of agentic websites](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md) and the NANDA Index): `https://<host>/webpilot_ai`, `https://<host>/ashroy_shelters`, `https://<host>/shastho_camps`.

## Repository layout

```
sites/
  webpilot/   ashroy/   shastho/        one static site each, deployable as-is
    index.html, styles.css, script.js    the page; script.js exports App.page
    js/*-store.js                        business rules, shared by page, agent and bridge
    site-actions.js                      page operations → website_* agent tools
    site.js                              mounts the assistant, confirmation dialogs
    <network>.hocon                      SOURCE of the agent network (Neuro SAN HOCON)
    <network>.network.json               built from the .hocon (do not edit)
    agent-manifest.json, links.json      public manifest (spec §3)
    bridge/bridge-actions.js             what the site shares with other agentic sites
    bridge/hold-window.js                (Ashroy) the shared write, in Ashroy's own window
    .well-known/, agent-mcp.json         generated discovery files
    runtime/                             the challenge's browser runtime, unchanged
    tests/                               per-site tests
tests/harness.mjs                        shared test harness on the real runtime
tests/e2e/                               headless-Chrome end-to-end check + screenshots
vendor/agentify-website/                 the challenge's official skill: build/serve/check scripts, runtime, templates
scripts/                                 build-all, serve-all, set-urls
```

## What the assistants send

Each assistant sends the visitor's messages, and the page data it reads, to the AI provider the visitor picks. A partner call sends only the short request shown on the consent card. It never sends the chat history, names, phone numbers or codes. The partner's network runs in the visitor's browser, on the visitor's key, so each call costs a few thousand tokens more than the card's estimate.

## Known limits

- These are static demo sites. Holds, tokens and board posts are kept in each origin's browser storage, and a real deployment would send them to the organisation's server.
- In the challenge runtime, `write` actions such as filling in a form run without a dialog. Only `irreversible` actions ask first. This project keeps every write undoable and puts every change that matters behind a confirmation or the partner's own window.
- A partner that accepts a connection and never answers leaves the chat waiting until the page is reloaded (a runtime limit).

## Credits and licence

Apache-2.0. The browser runtime (`sites/*/runtime/`) is nsdeploy's, through the challenge's *agentify-website* skill. The `vendor/agentify-website/` scripts and `tests/e2e/lib/` come from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web). All of these are Apache-2.0 and unchanged. See [NOTICE](NOTICE).
