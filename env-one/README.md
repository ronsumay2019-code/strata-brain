# Env One — Planning

Wrapper ID: `Strata Gate - 01` (Keeper: Ron. Keeper supplies it. No generator, no format, no rename, no reformat.)

Env One is **planning only**: thinking, planning, general questions, visibility. It sits before a query and before an acceptance. Env One never accepts, never builds, never runs. Env Two is HOLD.

## Open it
- Double-click `index.html`, or drag that one file onto Netlify Drop. It is one self-contained file: no build step, no folders, no outside requests.
- Plans, query drafts and the planning log are saved in this browser only (localStorage). Nothing is shared or synced.

## Layout
| Left | Center | Right |
|---|---|---|
| Slim sidebar: Project folders (plans grouped per project, this browser only) + features; Calendar (Upcoming / Done / Next, visibility only) | Centered Planner title + one composer bar (Query box managed by Meta AI, Plan button, Agent dropdown, save-draft button); then Plans and Planning log | Outreach (ChatGPT); Tools (GitHub / Netlify / backend servers); Tool Blocker + Coded Gate; Strengths |

Status indicator (always visible): **PLANNING — No Acceptance Yet** · One Query · One Acceptance · One Full Run · One Finish and Tested Product.

## Drafts, LOCKED ideas, export
- A plan saves as a **draft without a Wrapper ID**. The Wrapper ID is needed only for Acceptance, Run, Output (Env Two, HOLD).
- **LOCKED Project Ideas** (left, under Features): Keeper-locked ideas (title, one-line direction, source Wrapper ID or blank). Never edited in place. **Make a Copy** creates a new draft in the folder the Keeper picks, showing "Copied from" and the source Wrapper ID; the copy gets no Wrapper ID.
- **Export draft** / **Export all (file)** download JSON files. Browser storage is not proof; the exported file is.

## Coded rules
- **Wrapper ID**: input is empty by default and empty again every time Plan is pressed. The Keeper's string is stored exactly as typed. `carry(id)` gives the same value for Env One (Wrapper ID / Planning ID) and Env Two (Run ID / Job ID / Acceptance Contract, HOLD). Purpose changes, value does not. Receipt ID = Env Two, HOLD, not built.
- **Strength routing (the guard)**: ChatGPT = social / outreach / positioning / campaigns. Claude = one builder + PR. Gemini = builds that touch the Google environment. Meta AI = draft queries, Gatekeeper / audit, documentation. A job on an agent's weak side is HOLD and rerouted to the owner. Documentation goes to Meta AI, so the builder never documents its own build.
- **Tool Blocker**: `callTool` from any caller other than Brain = BLOCKED ("No tool call outside Brain"). Brain in Env One = HOLD. Nothing is executed.
- **Coded Gate**: no build without Acceptance; No Wrapper, No Output; missing proof = HOLD, not PASS; build in Env One = BLOCKED. `requestBuild` always returns HOLD in Env One.
- **Query box**: managed by Meta AI. Saves a planning draft only. Meta AI is not connected, so no answer is invented. After a Plan is saved, the box is filled with a draft built from the Plan (a fixed template, labelled as such).
- **Tools**: dark until a saved Plan's spec needs them (code jobs light GitHub; websites light Netlify; systems / server / API light backend servers). Lit means "needed by spec · not connected · HOLD". Never shown as connected.
- **Calendar / Outreach**: not connected, HOLD. No events, meeting links, tasks, counts or users are invented.

Out of scope (not built): Env Two, Receipt ID, PocketBase auth, Jira (HOLD).

## Tests
`node --test env-one/tests/env-one.test.mjs` (needs Playwright + Chromium). 10 coded tests open the file from disk. Latest result: 10/10 pass, see [evidence/EVIDENCE.md](evidence/EVIDENCE.md).

Brain calling, not tool calling. Don't Chat. Don't Call. Check The Nodes.
