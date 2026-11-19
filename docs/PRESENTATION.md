# Agent Flow Visualizer: three design directions

All three directions run on the same data (`src/data/*.json`), the same event model, the same derived state and the same components. Only tokens, layout and two layout strategies differ:

- the Control Room uses a column graph in Direction 1, swimlanes in Direction 2 and a radial stage map in Direction 3
- the talk track is a terminal log in Direction 1, a chapter board in Direction 2 and a story column in Direction 3

Switch directions from the header, or with `?dir=1|2|3`.

## Side by side

| | 1 · Dev Console (requester-defined) | 2 · Mission Board | 3 · Storybook |
| --- | --- | --- | --- |
| Audience | Engineers who read logs and traces | Operators, product reviewers, approvers | Non-technical viewers, demos, stakeholders |
| Layout metaphor | Console: dense gate strip on top; Control Room as a **column graph** (brains → agents → tools → connectors → APIs), talk track as a side terminal | Operations board: gate as **numbered columns** (1 Request · 2 Query · 3 Decision · 4 Checks · 5 Inbox); Control Room as **swimlanes over time** (sideways sequence diagram); talk track as a **chapter board** | Editorial story: the quoted query leads the gate; **talk track is the main column**; Control Room as a **radial stage map** (brains in the center, workers, tools, outside services on the rim) |
| Visual language | Near-black, subtle 24px grid, 1px borders, monospace for IDs, logs and talk track, restrained status accents plus one accent per brain mode, minimal decoration | Light grey board, white cards, sans-serif, rounded 8–10px, color reserved for status, pill-shaped mode badge | Warm paper, serif headings, large 15–16px body, rounded 14px cards and pill nodes, soft shadows |
| Strength | Highest information density; call direction reads like a stack trace; keyboard-first | Best for order and hand-offs: you see *when* each actor acted and how calls and results pair up | Easiest to follow without training; narration is never hidden |
| Trade-off | Busiest screen; needs a wide viewport to breathe | Topology is less visible (who is connected to whom) | Less dense; the graph is smaller than in Direction 1 |
| Screenshots | [THINKING](screenshots/d1-thinking.png) · [handoff](screenshots/d1-handoff.png) · [RELEASED](screenshots/d1-released.png) | [THINKING](screenshots/d2-thinking.png) · [handoff](screenshots/d2-handoff.png) · [RELEASED](screenshots/d2-released.png) | [THINKING](screenshots/d3-thinking.png) · [handoff](screenshots/d3-handoff.png) · [RELEASED](screenshots/d3-released.png) |

### Direction 2: Mission Board (rationale)

This direction is for operators and product reviewers, who care more about sequence and hand-offs than about topology.
- **Gate:** a numbered board of columns: Request, Query, Decision, Checks and Inbox.
- **Control Room:** a swimlane flow with one lane per layer of the system and one row per node. Time runs left to right, and every event is drawn as an arrow between node rows in its own column, like a sequence diagram turned on its side.
- **Talk track:** a board with one column per chapter.
- **Visual language:** light theme, sans-serif, roomy cards, and color reserved for status.

### Direction 3: Storybook (rationale)

This direction is for non-technical viewers and presentations.
- **Talk track:** leads as a large, chapter-by-chapter story column with serif headings.
- **Gate:** opens with the quoted query.
- **Control Room:** a compact stage map. The brains sit in the center, agents around them, tools on the next ring and outside services on the rim, so you can see the work move outward.
- **Visual language:** warm paper colors, large type, rounded cards. Plain words come first, and technical detail is one click away in the detail drawer.

## Recommendation

**I recommend Direction 1 (Dev Console) as the default, with Direction 3 (Storybook) as the presentation mode, both switchable as they are today.**

- Direction 1 fits the product's real users: people who supervise agents, watch tool, connector and API calls, and need to spot a failed call or a paused approval fast. The column graph makes direction of work visible (left = thinking, right = outside world), and the density keeps the Gate, Control Room, timeline and talk track on one screen at laptop width.
- Direction 3 is the one to put in front of a non-technical decision-maker. The talk track already carries the full story in plain language, and the stage map shows "work moving outward" with no legend needed.
- Direction 2 is the strongest *analysis* view, because it is the only one that shows timing and call/result pairing at a glance. However, it hides topology. I'd keep it as an optional "sequence" view inside Direction 1 rather than a separate theme, if you want to reduce to two.

## Assumptions

**Scope and behaviour**
1. **Replay decisions:** Approve / Decline show the *recorded* decision. The recorded button is enabled and jumps to that decision event; the other is disabled. There is no live branching.
2. **Initial mode:** the mode before the first event is THINKING, the default. The first `mode_change` after the query is therefore THINKING → THINKING (the "new query resets the mode" event).
3. **Final user decision:** this is modelled as a second `acceptance` (approved, for R-2) in the Release chapter, before the RELEASED `mode_change`. The validator's decline/approve rule uses the first declined and the next approved acceptance.
4. **Approvals:** these are raised by the Builder lead (the requester pauses). AP-1, sending a test email to the 6 managers, is declined. AP-2, sending to the sandbox inbox only, is approved.
5. **The API that fails and is retried** is called by the Code execution tool (tool → API). Connectors also call out, so both "tools or connectors call APIs" cases appear.
6. **Brain mode chips:**
   - THINKING: the Governing brain is *thinking* and everything else is *dormant*.
   - Acceptance: the Governing brain becomes *done*.
   - The stage-A handoff wakes the Builder (*building*). Other agents wake on their first event in ACCEPTED.
   - RELEASED: every awake brain or agent becomes *done*.
7. **THINKING-mode dimming:** all brains and agents except the Governing brain are dimmed. Tools and connectors stay lit only if the Governing brain read from them.

**Data and events**

8. **Stage B node:** the one stage-B node, `api-live` ("Live report delivery"), is shown locked (dashed, lock icon) until the stage-B handoff.
9. **Payments connector:** it is in the registry but unused in this scenario. It shows that the registry lists every node that *can* appear.
10. **Gate ports:** events between gate nodes and control-room nodes are drawn to three ports on the VM window's top edge: User · Approval inbox, Orchestrator, Verifiers. A paused requester keeps a dashed line up to the inbox port until the approval is answered.
11. **Edge colors** come from event type: message, call, result, read-only (any call during THINKING), approval, verify, handoff/mode, failed. Failed calls are red, dashed and marked with an ✕. The graph shows the last 6 events, fading with age.
12. **Mock spend** is a per-event-type cost table in `session.json` and is labelled "mock". Model names are display strings such as `reasoning-xl (mock)`.
13. **Mock identities:** names are role labels ("Requester (Sales Ops)"), recipients are "test placeholders", and evidence links use a pseudo-scheme `evidence://…` that opens the detail drawer.
14. **Thinking pipeline** progress is out of 6 (4 thinking steps + options + restatement).

**Platform and checks**

15. **Gate visibility:** the header and the Gate are sticky (always visible) on viewports at least 760px tall. If the Gate's content is taller than its slot (38–48% of the viewport height), it scrolls inside its own box. This happens at tablet width and short laptop screens.
16. **Keyboard shortcuts** (space, ←/→, Esc) work in all three directions, not only Direction 1. Space is ignored while a button, input or select has focus, so it doesn't double-fire.
17. **Live stream:** `StreamEventSource` (Server-Sent Events) is an example adapter, enabled only when `VITE_EVENT_STREAM_URL` is set. It was not exercised against a real stream; only the mock path was run.
18. **Fonts:** only system font stacks are used, so the app does not depend on a font network fetch. Rendering differs slightly by OS.
19. **Contrast measurement:** `check:ui` temporarily un-sticks the header and removes Direction 1's 2.5%-white grid lines while it measures, so axe can read backgrounds. A token check then covers text axe cannot measure: every text color on every surface, including 16% tints.
20. **Vite:** pinned to 6.4.5, the latest 6.x released more than two weeks ago at build time, because `npm audit` flagged 6.3.5.
21. **Outside projects:** no code, assets, logos or branding were taken from other visualizers. Interaction ideas (timeline scrubber, swimlanes, detail drawer) are generic patterns.
