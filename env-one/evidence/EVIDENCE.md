# Env One — Evidence

- Wrapper ID: `Strata Gate - 01` (Keeper-supplied, exact string)
- File: `env-one/index.html` (single file, 47609 bytes)
- SHA-256: `e3cccde300a59f4cd179e002d76a6c3d3a8a7fd22240d4fab7e9b2856fc49733`
- Test run: 2026-12-15 10:36 UTC, Node v22.23.5, Playwright Chromium, file:// load
- Result: **10/10 pass, 0 fail** (TAP) (full output: [test-run.log](test-run.log))

| # | Test | Result |
|---|---|---|
| 01 | Single self-contained file opens from disk; Left / Planner / Right; no outside requests; no console errors | PASS |
| 02 | Status indicator: PLANNING — No Acceptance Yet + 4 steps, all HOLD | PASS |
| 03 | Wrapper ID empty by default; no placeholder format; no generator code | PASS |
| 04 | Save without a Wrapper ID saves a DRAFT; Wrapper stays blank, nothing generated; Gate: Wrapper required only for Acceptance, Run, Output | PASS |
| 05 | Save plan works: project folder added, "Strata Gate - 01" saved byte-exact under that folder (plan list + sidebar tree), survives reload; Env Two carry = same value (HOLD); Plan reopens empty | PASS |
| 06 | Query box and Plan never build; Gate canBuild=false even with acceptance/proof flags | PASS |
| 07 | Strength routing: weak-side jobs HOLD + reroute; strong-side jobs PASS | PASS |
| 08 | Tool Blocker: non-Brain callers BLOCKED, Brain in Env One HOLD; Gate panel states; Tools dark until spec needs them, never connected | PASS |
| 09 | LOCKED Project Ideas under Features, read-only; Make a Copy = NEW draft in picked folder, "Copied from" + source Wrapper ID (blank if none), no new Wrapper ID; originals unchanged after copy and reload; draft and full export download as JSON files | PASS |
| 10 | Nothing invented: calendar / outreach empty + HOLD, no links; Env Two / Receipt ID / Jira HOLD; no PocketBase; core lines shown | PASS |

Layout follows Ron's reference screenshot (Dec 15): slim left and right sidebars, centered Planner title with one composer bar (Plan button, agent dropdown, send).

Screenshots: [01-layout.png](01-layout.png), [05-plan-saved.png](05-plan-saved.png), [09-locked-copy.png](09-locked-copy.png), [10-final.png](10-final.png). Exported file from the test run: [export-draft-sample.json](export-draft-sample.json).

Limits, stated plainly: Meta AI, ChatGPT, Gemini, calendar, GitHub, Netlify and servers are not connected from this page. Saved data stays in the browser that saved it. Not deployed.

## Dec 15 fix: Save plan + project folders
- Save plan button is now its own click handler (type=button) and the form's Enter key also saves; one code path, wrapped so any error shows "Save failed … Not saved" as HOLD instead of failing silently.
- After a save the page says "SAVED · Plan #n saved in <folder>", scrolls to the new plan and outlines it. Before, the plan list sat below the fold, so a save could look like nothing happened.
- Project folders (planning structure only, this browser only): add a folder in the left sidebar or type a new one in the Plan form. Plans are grouped under their folder in the Plans list and listed under the folder in the sidebar. Click a folder to filter. Older plans without a folder show under "Unfiled".
- If browser storage is blocked, the plan still saves for the visit and the page says so.

## Dec 15 (later): LOCKED Project Ideas, Make a Copy, export
- Ron's rule change: a draft saves WITHOUT a Wrapper ID. The Wrapper ID is required only for Acceptance, Run, Output (Env Two). Nothing is generated; a blank stays blank.
- LOCKED Project Ideas (left panel, under Features): Keeper locks an idea (title, one-line direction, source Wrapper ID or blank). Locked ideas are frozen; there is no edit control.
- Make a Copy: picks a project folder, creates a NEW draft plan with "Copied from: <title> · Source Wrapper ID: <id or blank>". The copy has no Wrapper ID. The original is untouched (test 09 compares it byte-for-byte before and after, and after reload).
- Export: every plan has "Export draft" (one JSON file) and the Plans header has "Export all (file)". Browser storage is not proof; the file is.
- Outreach: still HOLD / not connected; Keeper can add a typed note, nothing else.
