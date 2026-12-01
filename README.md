# Strata Brain

> **Mock replay.** Everything this app shows is a replay of recorded mock data in `src/data/*.json`. It is not a real run, and no real agents, tools, services or people are involved.

An interactive, front-end-only visualization of a two-layer agent system:

- **Layer 1, Outside Gate** (top, always visible): the user submits a query, reviews three options and a restatement, gives acceptance, answers approval requests and sees three verifiers.
- **Gate bar** (between the layers, always visible): the only crossing point between Layer 1 and Layer 2.
- **Layer 2, Virtual Machine Control Room** (main area): brains, agents, tools, connectors and APIs working inside a sandbox window, with animated edges per event.

Everything on screen is derived from one ordered event list, replayed from mock JSON. A live event stream can replace the mock without touching the UI (see [Plugging in a live EventSource](#plugging-in-a-live-eventsource)).

## Run it

Requires Node.js 20.19+ (tested with Node 22) and npm.

```bash
npm install && npm run dev
```

Open the printed local URL (default `http://localhost:5173/`).

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check (`tsc --noEmit`) and production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run validate:data` | Validate both scenarios: main (22 checks) and "Record unreadable" (12 checks). Prints a separate report for each and exits non-zero if either fails |
| `npm run scan:secrets` | Scan every committable file for anything that looks like a key, token, password or credential |
| `npm run check:ui` | Browser checks of the direction roles, intro, Builder view, "mock replay" labels, Gate bar, "Record unreadable", layout at 1440/1024/768 px, WCAG AA contrast, reduced motion, keyboard and talk track |
| `npm run screenshots` | Regenerate the 11 screenshots in `docs/screenshots/` |

`check:ui` and `screenshots` drive Chromium through Playwright. Playwright is **not** a project dependency: the scripts use an existing Playwright install (resolved through `NODE_PATH`). If you don't have one, run `npm i -D playwright && npx playwright install chromium`.

## Deploy to a shareable link (Vercel)

The app is a static site (no server, no secrets), so it can be hosted anywhere that serves `dist/`. `vercel.json` sets it up for Vercel:

- Install `npm ci`, then build with `validate:data`, `scan:secrets` and `build`, so a deploy fails if the data or secret checks fail.
- Output `dist/`, long cache on hashed `assets/`.
- Leave `VITE_EVENT_STREAM_URL` unset so the deployed site stays a mock replay.

To deploy: import the repository in Vercel (framework preset Vite is picked up from `vercel.json`), or run `npx vercel` from the repo root.

**Link to share:** `https://<your-deployment>/?view=portal` opens straight on Mission Board and skips the 60-second intro. Add `&scenario=record-unreadable` or `&at=e018` to open a specific scenario or event.

## Views and their roles

| View | Role | How you get there |
| --- | --- | --- |
| **Mission Board** (Direction 2) | **Main portal view, default on load.** | See the details below this table |
| **Dev Console** (Direction 1) | **Builder view only, never in demos.** | The **Builder view** switch in the header. The switch is not remembered: every load starts with it off |
| **Storybook** (Direction 3) | **Intro only, never proof.** It is not offered as a normal direction. | Plays automatically on first load; the **Intro** button replays it |

**Mission Board details**
- Layer 1 is a numbered board with a one-line "Now:" status, readable in about 3 seconds.
- Layer 2 is a light swimlane timeline.
- The talk-track cards are grouped as Gate steps.

**Dev Console details**
- While the switch is on, a banner reads **"Builder view — not for demo. Mock replay."**

**Storybook (intro) details**
- It is labelled **"Intro — not proof. Mock replay."**
- **First load:** it auto-plays the main replay from e001 at 2x for at most 60 seconds or until the replay ends, whichever comes first. It then switches to Mission Board at e001, paused.
- **Controls:** **Skip intro** ends it early.
- **First-load memory:** stored in `localStorage`, wrapped in try/catch. If storage is unavailable, the intro shows again on the next load.
- **Reduced motion:** a static intro (one fixed frame, e018, with no autoplay or animation) and Skip, still capped at 60 seconds.

**Labels**
- **"MOCK REPLAY"** is in the header in every view. The Gate bar, both layers and both scenario names are also labelled "mock replay".

**Scenarios** (header "Scenario" control, or `?scenario=record-unreadable`)
- **Main: monthly sales report (mock replay)**, 63 events.
- **Record unreadable (mock replay)**, 4 events. The Governing brain cannot read the record. Its only output is "Memory fails.", mode stays THINKING, the Gate bar shows HOLD, and nothing crosses the Gate.

**URL parameters** (an explicit `view`, `scenario` or `at` skips the first-load intro)
- `?view=portal | builder | storybook` (`storybook` = a static, labelled intro frame for inspection)
- `?scenario=main | record-unreadable`
- `?at=e018` (start at that event)

**Using the replay**
- **Timeline:** play/pause, step, speed 0.5x–4x, a "jump to" list, and a scrubber you can click or drag. Ticks are colored by edge type, with mode bands shaded behind.
- **Keyboard:** `space` play/pause, `←`/`→` step, `Esc` closes the detail drawer.
- **Detail drawer:** click any node, edge, flow column, Gate category, verifier evidence link or "event details" to open it.
- **Talk track:** click a card to jump the replay there. "Copy as text" copies the whole talk track as plain text, labelled mock replay.
- **Approve / Decline:** these show the **recorded** decision. The recorded one is enabled and jumps to that decision event; there is no live branching.

## The Gate bar

```
Gate = Restate + Human Approved + Command Ran + Test 10/10 + Document Exists NOW + PR/Commit
```

- The bar sits between Layer 1 and Layer 2, pinned with the header and Layer 1. It is the only crossing point.
- Its three crossing points match the Control Room's top ports: User · Approval inbox, Orchestrator, Verifiers.
- It shows each category's status at the current replay point and an overall "n/6 met", labelled mock replay. It highlights whenever an event crosses.
- **Two-sided:**
  - **To enter Building** = Restate + Human Approved.
  - **To release** = all 6.
  - **HOLD** = "No build crosses", shown while Building is not entered.

How each category is derived, all from mock replay events by `computeGate()` in [`src/state/gate.ts`](src/state/gate.ts). The validator uses the same code.

| Category | Met when |
| --- | --- |
| Restate | A restatement exists and it is the one the user approved (R-2, revision 2) |
| Human Approved | The user's acceptance is approved (e016) |
| Command Ran | A Bash command's own output reports `exit 0` (e044) |
| Test 10/10 | Every test that ran passed (100%, not literally ten) **and** a verifier_result confirms it. It shows "Test 10/10 (all passed): 18/18 builder-reported, awaiting verifier" after e047, and "Test 10/10 (all passed): 18/18, verifier-confirmed (verifier-1). Mock replay." from e063 |
| Document Exists NOW | Only a verifier_result confirms it (e053). The builder's own "6 PDF files written" (e033) is never enough |
| PR/Commit | A successful GitHub commit / PR event (e061, exception A1) |

**Category → verifier_result mapping (by the matching verifier_check's `checking` text)**

| Category | verifier_check (`checking`) | verifier_result |
| --- | --- | --- |
| Test 10/10 | e062 verifier-1: "All tests that ran passed" | e063 pass, `evidence://Q-1042/verifier-1/test-report.txt` |
| Document Exists NOW | e050 verifier-2: "Each PDF renders and follows the template" | e053 pass, `evidence://Q-1042/verifier-2/render-report.html` |

**How each kind of edge is drawn at the Gate bar.** Edges between Layer 1 and Layer 2 always run through the bar's crossing points: the ports at the top of the Control Room in the graph views, and the Gate bar band between lanes in Mission Board.

| Traffic | Which events | Drawn as |
| --- | --- | --- |
| Thinking traffic | Any crossing while mode is THINKING (query in, options and restatement out) | Thin dotted line in the THINKING colour, tagged "read-only". Never blocked |
| Build traffic | Other crossings: the Stage A handoff, build messages, approvals, verifier checks, results | Normal edge style, *only* once Restate + Human Approved are met. Before that it is drawn as a stub that stops at the bar with a red bar mark ("blocked at Gate: needs Restate + Human Approved") |
| Release traffic | The RELEASED mode change, the Stage B handoff and the release | Thick line in the RELEASED colour, *only* at 6/6. Before that it is drawn as a stub that stops at the bar ("blocked at Gate: n/6") |

In the mock data no build or release traffic is ever attempted early, so no blocked stubs appear in either scenario. The blocked drawing is implemented for a live stream.

## Project layout

```
src/
  types/events.ts                    event model (enums, Node, ReplayEvent, payloads)
  data/nodes.json                    node registry (every node that can appear)
  data/scenario.json                 main scenario (63 events: e001-e060 + e061-e063)
  data/scenario-record-unreadable.json  "Record unreadable" scenario (4 events)
  data/session.json                  session id, stage labels, mock spend model
  data/directions.json               names, roles and rationales of the three directions
  source/EventSource.ts              the adapter interface
  source/MockEventSource.ts          replays the JSON
  source/StreamEventSource.ts        example live adapter (Server-Sent Events)
  source/index.ts                    picks the source and scenario
  state/derive.ts                    pure function: events[0..cursor] -> ViewState
  state/gate.ts                      the Gate: categories, two sides, crossings (shared with validator)
  state/useEventLog.ts               append-only event log fed by any EventSource
  state/usePlayer.ts                 cursor, play/pause, step, speed, seek
  components/                        Header, Gate, GateBar, ThinkingPanel, ControlRoom, Graph,
                                     FlowLanes, Timeline, TalkTrack, DetailDrawer, ...
  styles/base.css, dir1|2|3.css      shared structure, tokens and layout per direction
scripts/
  validate-data.ts                   npm run validate:data (both scenarios)
  baseline/main-e001-e060.json       sha256 of each original event (commit 6029daf) for check #4
  secret-patterns.ts                 shared secret detectors
  scan-secrets.ts                    npm run scan:secrets
  check-ui.mjs                       npm run check:ui
  screenshots.mjs                    npm run screenshots
docs/
  PRESENTATION.md                    the three directions, their fixed roles, assumptions
  screenshots/                       11 screenshots (all mock replay)
```

## Event data structure

Types live in [`src/types/events.ts`](src/types/events.ts).

```ts
type Mode     = "THINKING" | "ACCEPTED" | "RELEASED";
type Chapter  = "Query" | "Thinking" | "Options" | "Acceptance" | "Build"
              | "Approvals" | "Testing" | "Verification" | "Release";
type Status   = "info" | "running" | "waiting" | "ok" | "fail" | "declined" | "n/a";
type NodeKind = "user" | "orchestrator" | "verifier" | "brain" | "agent"
              | "tool" | "connector" | "api";

interface Node {
  id: string;            // "brain-governing", "conn-database", ...
  kind: NodeKind;
  label: string;
  layer: "gate" | "control_room";
  stage?: "A" | "B";     // control-room nodes only
  model?: string;        // brains/agents only, display text
  credential?: "vault";  // connectors only: shown as a locked chip, never a value
}

interface ReplayEvent {
  id: string;            // "e001", "e002", ...
  t: number;             // ms offset; strictly increasing
  type: EventType;       // query, mode_change, thinking_step, ... error (21 types)
  from: string;          // node id
  to: string;            // node id (same id for self-events)
  chapter: Chapter;
  mode: Mode;            // the mode AFTER this event
  status: Status;
  summary: string;       // technical line, <= 80 chars
  narrative: string;     // plain-language line, <= 140 chars (the only narration source)
  payload?: Payload;     // shape depends on `type`, see PayloadMap in events.ts
}
```

### Main scenario: 22 checks (`npm run validate:data`, report 1/2)

There are three deliberate exceptions to the original data and rules.

**Exception A1 and the appended verifier pair**
- **A1:** one `connector_call` from the Builder lead to GitHub (`e061`, right after e047). Its connector value is copied from e030, the action is "commit report job and open PR (mock)", and the result is "commit and PR recorded (mock)".
- **The pair:** a `verifier_check` (`e062`, "All tests that ran passed") and its `verifier_result` (`e063`, pass), right after e054.
- **Nothing else changed:** e001–e060 are unchanged. Check #4 compares each of them with its sha256 from commit 6029daf.

**Checks**
1. Node registry rules.
2. 45–63 events (60 original + A1 + the 2 appended verifier events).
3. Every EventType appears at least once.
4. Ids are unique; e001–e060 are unchanged and in order; e061–e063 are the only appended ids, at their stated positions.

5–21. These are the original rules, unchanged:
   - `t` strictly increasing; from/to resolve; enum values and field lengths; chapter order; payload shapes
   - the thinking steps in order; exactly 3 options
   - acceptance only from the user; one decline then a later approval with a different revision
   - the mode rules; read-only THINKING
   - the API retry (attempt 1 → error → attempt 2 → ok); approval declined → re-requested → approved
   - all three verifiers before RELEASED; release in Stage B
   - no secret-like payloads; no URLs, emails or phone numbers

22. The Gate is 6/6 at the RELEASED mode_change, computed with the same code the UI uses.

### "Record unreadable": 12 checks (report 2/2)

1. Basic rules: ids, `t`, node references, field lengths and payload shapes.
2. Only existing event types are used.
3. Mode never leaves THINKING.
4. No handoff.
5. No acceptance.
6. All 6 Gate categories are not met at every point, and HOLD is on (same code as the UI).
7. The only brain output is the agent_message "Memory fails.".
8. The read step has status `fail`.
9. No event crosses layers.
10. Safety: nothing secret-like, and no URLs or emails.

## Plugging in a live EventSource

The UI talks to one interface ([`src/source/EventSource.ts`](src/source/EventSource.ts)):

```ts
interface EventSource {
  readonly label: string;   // shown in the UI
  readonly live: boolean;   // true: the player keeps following new events
  loadNodes(): Promise<Node[]>;
  connect(handlers: {
    onEvent(e: ReplayEvent): void;   // in order, increasing t
    onEnd?(): void;
    onError?(err: Error): void;
  }): () => void;                    // returns disconnect
}
```

The app keeps an append-only event log fed by `connect`, and derives everything from that log (including the Gate). A mock replay and a live stream therefore behave the same.

- `MockEventSource` delivers a recorded scenario at once, and the player paces it.
- With a live source, events are appended as they arrive. When playback reaches the end of the log, it waits for the next event instead of stopping.

Two ways to swap it:

1. **Built-in SSE adapter.** Set `VITE_EVENT_STREAM_URL` to a Server-Sent Events endpoint that sends one JSON `ReplayEvent` per message (and an optional `end` event):

   ```bash
   VITE_EVENT_STREAM_URL=/events npm run dev
   ```

   This adapter has not been run against a real stream.
2. **Your own adapter.** Implement `EventSource` and return it from `createEventSource()` in [`src/source/index.ts`](src/source/index.ts).

If you connect a live stream, update the "MOCK REPLAY" labels so they describe the real source. Keep authentication server-side, for example a same-origin session cookie. Never put API keys or tokens in front-end code, in `VITE_*` variables (they are compiled into the bundle) or in the stream URL.

## Safety

- The mock data uses role labels instead of names, test placeholders instead of recipients, and `evidence://` pseudo-links. It contains no real credentials, private URLs or personal data.
- Connectors show only a locked **vault credential** chip. No key, token or secret value is stored or rendered, not even a masked fragment.
- `.gitignore` excludes `.env*`, `.npmrc`, key and certificate files.
- `npm run scan:secrets` checks every committable file.
