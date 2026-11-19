# strata-brain: Agent Flow Visualizer

An interactive, front-end-only visualization of a two-layer agent system:

- **Layer 1, Outside Gate** (top, always visible): the user submits a query, reviews three options and a restatement, gives acceptance, answers approval requests and sees three verifiers.
- **Layer 2, Virtual Machine Control Room** (main area): brains, agents, tools, connectors and APIs working inside a sandbox window, with animated edges per event.

Everything on screen is derived from one ordered event list, replayed from mock JSON. A live event stream can replace the mock without touching the UI (see [Plugging in a live EventSource](#plugging-in-a-live-eventsource)).

Three design directions (same data, same components) are switchable from the header. See [`docs/PRESENTATION.md`](docs/PRESENTATION.md) and the screenshots in [`docs/screenshots/`](docs/screenshots/).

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
| `npm run validate:data` | Validate `src/data/*.json` against the event rules; prints a report, exits non-zero on failure |
| `npm run scan:secrets` | Scan every committable file for anything that looks like a key, token, password or credential |
| `npm run check:ui` | Browser checks: no horizontal scroll at 1440/1024/768 px, WCAG AA contrast (axe-core + token check), reduced motion, keyboard, drawer, talk-track sync and copy |
| `npm run screenshots` | Regenerate the 9 screenshots in `docs/screenshots/` |

`check:ui` and `screenshots` drive Chromium through Playwright. Playwright is **not** a project dependency: the scripts use an existing Playwright install (resolved through `NODE_PATH`). If you don't have one, run `npm i -D playwright && npx playwright install chromium`.

### Using the app

- **Header:** brain-mode badge with a THINKING → ACCEPTED → RELEASED stepper, plus the direction switcher (1 Dev Console, 2 Mission Board, 3 Storybook).
- **Timeline:** play/pause, step, speed 0.5x–4x, a "jump to" list, and a scrubber you can click or drag. Ticks are colored by edge type, with mode bands shaded behind.
- **Keyboard:** `space` play/pause, `←`/`→` step, `Esc` closes the detail drawer.
- **Interaction:**
  - Click any node, edge, flow column, verifier evidence link or "event details" to open the **detail drawer**.
  - Click a talk-track line to jump the replay there.
  - "Copy as text" copies the whole talk track as plain text.
- **Deep links:** `?dir=2&at=e018` opens Direction 2 at event `e018`.
- **Approve / Decline:** in replay mode these show the **recorded** decision. The recorded one is enabled and jumps to that decision event; there is no live branching.

## Project layout

```
src/
  types/events.ts          event model (enums, Node, ReplayEvent, payloads)
  data/nodes.json          node registry (every node that can appear)
  data/scenario.json       the ordered event list (60 events)
  data/session.json        session id, stage labels, mock spend model
  data/directions.json     names and rationales of the three design directions
  source/EventSource.ts    the adapter interface
  source/MockEventSource.ts   replays the JSON
  source/StreamEventSource.ts example live adapter (Server-Sent Events)
  source/index.ts          picks the source
  state/derive.ts          pure function: events[0..cursor] -> ViewState
  state/useEventLog.ts     append-only event log fed by any EventSource
  state/usePlayer.ts       cursor, play/pause, step, speed, seek
  components/              Header, Gate, ThinkingPanel, ControlRoom, Graph,
                           FlowLanes, Timeline, TalkTrack, DetailDrawer, ...
  styles/base.css          shared structure
  styles/dir1|2|3.css      tokens and layout per direction
scripts/
  validate-data.ts         npm run validate:data
  secret-patterns.ts       shared secret detectors
  scan-secrets.ts          npm run scan:secrets
  check-ui.mjs             npm run check:ui
  screenshots.mjs          npm run screenshots
docs/
  PRESENTATION.md          the three directions, recommendation, assumptions
  screenshots/             9 screenshots
```

## Event data structure

Two files drive everything: `src/data/nodes.json` (the registry) and `src/data/scenario.json` (the ordered events). Types live in [`src/types/events.ts`](src/types/events.ts).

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

Example event:

```json
{
  "id": "e025", "t": 46600, "type": "error",
  "from": "api-fx", "to": "tool-code",
  "chapter": "Build", "mode": "ACCEPTED", "status": "fail",
  "summary": "HTTP 503 from /v1/rates/monthly (recoverable)",
  "narrative": "The exchange-rate service was briefly unavailable; it will try again.",
  "payload": { "code": "HTTP_503", "message": "Rates service temporarily unavailable", "recoverable": true }
}
```

### Rules (enforced by `npm run validate:data`)

**Event list**
- 45–60 events, and every EventType appears at least once (the report prints a count per type).
- `t` is strictly increasing, ids are sequential, and `from`/`to` resolve in `nodes.json`.
- `summary` is at most 80 characters and `narrative` at most 140.
- Chapters run in outline order.

**Modes**
- `mode` is the mode *after* each event.
- Only `mode_change` changes it: THINKING→ACCEPTED (after an approved acceptance), ACCEPTED→RELEASED, or →THINKING (after a new query or a decline).

**Required flow**
- **Thinking:** all four thinking steps appear in order (read → analyze → inspect → dissect), there is exactly one `options_presented` with exactly 3 options, and while THINKING only the Governing brain is active and every call is marked read-only.
- **Acceptance:** acceptance events always come from the user node. One acceptance is declined, and a later one is approved, with a different revision and a revised restatement in between.
- **API retry:** `api_request` attempt 1 → `error` (recoverable) → `api_request` attempt 2 → `api_response` ok.
- **Approvals:** one approval is declined, then re-requested by the same node and approved.
- **Verification:** all three verifiers have a `verifier_check` and a `verifier_result` before the RELEASED `mode_change`.

**Safety**
- No payload key or value looks like a key, token or password.
- No URLs other than mock `evidence://`, and no email addresses or phone numbers.

### How the UI uses events

`deriveState(nodes, events, cursor)` in `src/state/derive.ts` folds `events[0..cursor]` into one `ViewState`. It covers:
- mode and chapter
- the query card and its lifecycle step
- thinking steps, options and restatements
- orchestrator activity and user status
- verifier states and approval cards
- per-node mode chips (dormant / thinking / building / done) and pause/fail flags
- stage, elapsed time and mock spend

Components only read `ViewState` and the event list. Edge color and line style come from `edgeKind(event)`.

## Plugging in a live EventSource

The UI talks to one interface ([`src/source/EventSource.ts`](src/source/EventSource.ts)):

```ts
interface EventSource {
  readonly label: string;   // shown in the header
  readonly live: boolean;   // true: the player keeps following new events
  loadNodes(): Promise<Node[]>;
  connect(handlers: {
    onEvent(e: ReplayEvent): void;   // in order, increasing t
    onEnd?(): void;
    onError?(err: Error): void;
  }): () => void;                    // returns disconnect
}
```

The app keeps an append-only event log fed by `connect`, and derives everything from that log. A mock replay and a live stream therefore behave the same.

- `MockEventSource` delivers the whole recorded scenario at once, and the player paces it.
- With a live source, events are appended as they arrive. When playback reaches the end of the log, it waits for the next event instead of stopping.

Two ways to swap it:

1. **Built-in SSE adapter.** Set `VITE_EVENT_STREAM_URL` to a Server-Sent Events endpoint that sends one JSON `ReplayEvent` per message (and an optional `end` event):

   ```bash
   VITE_EVENT_STREAM_URL=/events npm run dev
   ```

   `StreamEventSource` then replaces the mock. Node ids in the stream must exist in `nodes.json`, or you can extend `loadNodes()` to fetch the registry from your backend.
2. **Your own adapter.** Implement `EventSource` (WebSocket, polling, a message bus, ...) and return it from `createEventSource()` in [`src/source/index.ts`](src/source/index.ts).

Keep authentication server-side, for example a same-origin session cookie. Never put API keys or tokens in front-end code, in `VITE_*` variables (they are compiled into the bundle) or in the stream URL. Run `npm run validate:data` against a recorded copy of a live stream to check that it follows the same rules.

## Safety

- The mock data uses role labels instead of names, test placeholders instead of recipients, and `evidence://` pseudo-links. It contains no real credentials, private URLs or personal data.
- Connectors show only a locked **vault credential** chip. No key, token or secret value is stored or rendered, not even a masked fragment.
- `.gitignore` excludes `.env*`, `.npmrc`, key and certificate files.
- `npm run scan:secrets` checks every committable file.
