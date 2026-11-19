# Agent Flow Visualizer: three directions and their fixed roles

> **Mock replay.** Every screen and screenshot here is a replay of recorded mock data. It is not a real run.

All three directions run on the same data (`src/data/*.json`), the same event model, the same derived state (including the Gate, `src/state/gate.ts`) and the same components. **The requester fixed their roles; they are not a recommendation.**

## Roles

| | 2 · Mission Board | 1 · Dev Console | 3 · Storybook |
| --- | --- | --- | --- |
| **Role** | **Main portal view, default on load** | **Builder view only, never in demos** | **Intro only, never proof** |
| How it appears | Every load (after the intro on first load) | Hidden by default behind the header **Builder view** switch. The switch is not remembered | Plays once on first load; the header **Intro** button replays it. Not offered as a normal direction |
| Label | "MOCK REPLAY" in the header; Gate bar labelled mock replay | Banner **"Builder view — not for demo. Mock replay."** plus "MOCK REPLAY" in the header | Banner **"Intro — not proof. Mock replay."** plus "MOCK REPLAY" in the header |
| Layer 1 | Numbered board (Request · Query · Decision · Checks · Inbox) with a one-line "Now:" status, readable in about 3 seconds | Dense dark strip | Story header that leads with the quoted query |
| Layer 2 | **Timeline swimlanes**: light operations board, one lane per layer, time left to right, the Gate bar as a band between Layer 1 and Layer 2 | Column graph: brains → agents → tools → connectors → APIs | Radial stage map |
| Talk track | **Cards grouped as Gate steps** (Restate · Human Approved · Command Ran · Test 10/10 + PR/Commit · Document Exists NOW · Release 6/6) | Terminal log | Large story column |
| Screenshots (mock replay) | [THINKING](screenshots/d2-thinking.png) · [handoff](screenshots/d2-handoff.png) · [RELEASED](screenshots/d2-released.png) | [THINKING](screenshots/d1-thinking.png) · [handoff](screenshots/d1-handoff.png) · [RELEASED](screenshots/d1-released.png) | [THINKING](screenshots/d3-thinking.png) · [handoff](screenshots/d3-handoff.png) · [RELEASED](screenshots/d3-released.png) |

Also: [the Gate bar](screenshots/gate-bar.png) (Mission Board at e048, 4/6) and ["Record unreadable"](screenshots/record-unreadable.png) (Mission Board at e004).

**How the intro (Storybook) behaves**
- **First load:** auto-plays the main replay from e001 at 2x for at most 60 seconds or until the replay ends, whichever comes first. It then switches to Mission Board at e001, paused.
- **Skip:** ends it early.
- **First-load memory:** kept in `localStorage`, wrapped in try/catch. If storage is unavailable, the intro shows again.
- **Reduced motion:** a static intro (one fixed frame, e018) with Skip, still capped at 60 seconds.

## The Gate bar

`Gate = Restate + Human Approved + Command Ran + Test 10/10 + Document Exists NOW + PR/Commit`

- It sits between Layer 1 and Layer 2, pinned with the header and Layer 1. It is the only crossing point.
- It shows each category's status, "n/6 met" and a mock replay label.
- **Two-sided:**
  - to enter Building = Restate + Human Approved
  - to release = all 6
  - HOLD = "No build crosses"
- **How each kind of edge is drawn:**
  - **Thinking traffic:** a dotted read-only line, never blocked.
  - **Build traffic:** drawn through the bar only once Building is entered. Before that it is a stub that stops at the bar with a red bar mark.
  - **Release traffic:** a thick RELEASED-coloured line only at 6/6. Before that it is a stub that stops at the bar.

**Category → verifier_result mapping**, by the matching verifier_check's `checking` text:

| Category | verifier_check | verifier_result |
| --- | --- | --- |
| Test 10/10 | e062 verifier-1 "All tests that ran passed" | e063 pass |
| Document Exists NOW | e050 verifier-2 "Each PDF renders and follows the template" | e053 pass |

In the main mock replay, the Gate reaches 6/6 at e063, before the RELEASED mode change (e057 is checked by validation check #22). Release is never shown at 5/6.

## Assumptions

**Data and validation**
1. **Exceptions to the main scenario (approved):**
   - **A1, e061:** a GitHub commit/PR `connector_call`, connector copied from e030, placed after e047.
   - **The appended verifier pair, e062/e063:** after e054.
   - **Validation edits:** the range becomes 45–63, check #4 is reworded, and check #22 is added.
   - **Unchanged:** e001–e060 are byte-identical to commit 6029daf, and check #4 compares each against a stored sha256.
   - **Narration left as it was:** e055 still says "All three verifiers passed". It was written before the appended check and was deliberately not edited.
2. **Command Ran** uses the first Bash result whose own output says `exit 0` (e044). The test run's output (e047) has no exit status, so it is not used for this category.
3. **Test 10/10 counts** are parsed from the test result's output ("18 passed, 0 failed" → 18/18).
4. **Document Exists NOW** stays met after e053 for the rest of the replay. The mock has no later event that removes the document.
5. **Crossing events** are events whose two nodes are in different layers. Events between two gate nodes (query, acceptance, verifier results to the orchestrator) don't cross.
6. **Classification of crossing traffic:**
   - **Release traffic:** the RELEASED mode change, the Stage B handoff and the release.
   - **Thinking traffic:** anything that crosses while mode is THINKING.
   - **Build traffic:** everything else.
7. **"Record unreadable"** has 4 events, and none of them cross layers:
   - the query (user → orchestrator)
   - the THINKING mode change (an orchestrator self-event)
   - the failed read (Governing brain → File tool, status `fail`)
   - "Memory fails." (a Governing brain self-message)

   Its narration says the record could not be read. It shows HOLD from the first event.

**App behaviour**

8. **Deep links:** an explicit `view`, `scenario` or `at` in the URL skips the first-load intro. `?view=storybook` shows a static, labelled intro frame; the screenshots use it.
9. **Approve / Decline** show the recorded decision. The recorded one is enabled and jumps to that event; there is no live branching.
10. **Pinned area:** the header, Layer 1 and the Gate bar are pinned on screens at least 760px tall. Layer 1 scrolls inside its own box when its content is taller than about 31% of the screen height.
11. **Keyboard shortcuts** (space, ←/→, Esc) work in every view.
12. **Live stream:** the example SSE adapter (`VITE_EVENT_STREAM_URL`) has not been run against a real stream. Only the mock replay path has been run.
13. **Contrast measurement:** `check:ui` temporarily un-sticks the header and removes Direction 1's 2.5%-white grid lines while it measures, so axe can read backgrounds. A token check covers text axe cannot measure.
14. **Fonts and versions:** only system fonts are used. Vite is pinned to 6.4.5.
15. **Outside projects:** no code, assets, logos or branding were taken from other projects.
