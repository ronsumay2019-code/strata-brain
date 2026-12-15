# Env One — Evidence

- Wrapper ID: `Strata Gate - 01` (Keeper-supplied, exact string)
- File: `env-one/index.html` (single file, 37440 bytes)
- SHA-256: `d2fd686b0d150104329aa4a184f404768693ca48dd97ee436d828f0a648a25fd`
- Test run: 2026-12-15 08:52 UTC, Node v22.23.5, Playwright Chromium, file:// load
- Result: **10/10 pass, 0 fail** (TAP) (full output: [test-run.log](test-run.log))

| # | Test | Result |
|---|---|---|
| 01 | Single self-contained file opens from disk; Left / Planner / Right; no outside requests; no console errors | PASS |
| 02 | Status indicator: PLANNING — No Acceptance Yet + 4 steps, all HOLD | PASS |
| 03 | Wrapper ID empty by default; no placeholder format; no generator code | PASS |
| 04 | Plan with empty or blank Wrapper ID = HOLD (Not saved. No Wrapper, No Output) | PASS |
| 05 | Save plan works: project folder added, "Strata Gate - 01" saved byte-exact under that folder (plan list + sidebar tree), survives reload; Env Two carry = same value (HOLD); Plan reopens empty | PASS |
| 06 | Query box and Plan never build; Gate canBuild=false even with acceptance/proof flags | PASS |
| 07 | Strength routing: weak-side jobs HOLD + reroute; strong-side jobs PASS | PASS |
| 08 | Tool Blocker: non-Brain callers BLOCKED; Brain in Env One HOLD; Gate panel states | PASS |
| 09 | Tools dark until spec needs them; never shown as connected | PASS |
| 10 | Nothing invented: calendar / outreach empty + HOLD, no links; Env Two / Receipt ID / Jira HOLD; no PocketBase; core lines shown | PASS |

Layout follows Ron's reference screenshot (Dec 15): slim left and right sidebars, centered Planner title with one composer bar (Plan button, agent dropdown, send).

Screenshots: [01-layout.png](01-layout.png), [05-plan-saved.png](05-plan-saved.png), [10-final.png](10-final.png).

Limits, stated plainly: Meta AI, ChatGPT, Gemini, calendar, GitHub, Netlify and servers are not connected from this page. Saved data stays in the browser that saved it. Not deployed.

## Dec 15 fix: Save plan + project folders
- Save plan button is now its own click handler (type=button) and the form's Enter key also saves; one code path, wrapped so any error shows "Save failed … Not saved" as HOLD instead of failing silently.
- After a save the page says "SAVED · Plan #n saved in <folder>", scrolls to the new plan and outlines it. Before, the plan list sat below the fold, so a save could look like nothing happened.
- Project folders (planning structure only, this browser only): add a folder in the left sidebar or type a new one in the Plan form. Plans are grouped under their folder in the Plans list and listed under the folder in the sidebar. Click a folder to filter. Older plans without a folder show under "Unfiled".
- If browser storage is blocked, the plan still saves for the visit and the page says so.
