# Env One — Evidence

- Wrapper ID: `Strata Gate - 01` (Keeper-supplied, exact string)
- File: `env-one/index.html` (single file, 31168 bytes)
- SHA-256: `9dc1ac96002bd273186fb0c198a46a2c850d36aae30660f64d65822426e7130b`
- Test run: 2026-12-15 05:31 UTC, Node v22.23.5, Playwright Chromium, file:// load
- Result: **10/10 pass** (full output: [test-run.log](test-run.log))

| # | Test | Result |
|---|---|---|
| 01 | Single self-contained file opens from disk; Left / Planner / Right; no outside requests; no console errors | PASS |
| 02 | Status indicator: PLANNING — No Acceptance Yet + 4 steps, all HOLD | PASS |
| 03 | Wrapper ID empty by default; no placeholder format; no generator code | PASS |
| 04 | Plan with empty or blank Wrapper ID = HOLD, No Wrapper, No Output | PASS |
| 05 | "Strata Gate - 01" kept byte-exact; same value as Env Two Run / Job / Acceptance Contract (HOLD); never normalized; Plan reopens empty | PASS |
| 06 | Query box and Plan never build; Gate canBuild=false even with acceptance/proof flags | PASS |
| 07 | Strength routing: weak-side jobs HOLD + reroute; strong-side jobs PASS | PASS |
| 08 | Tool Blocker: non-Brain callers BLOCKED; Brain in Env One HOLD; Gate panel states | PASS |
| 09 | Tools dark until spec needs them; never shown as connected | PASS |
| 10 | Nothing invented: calendar / outreach empty + HOLD, no links; Env Two / Receipt ID / Jira HOLD; no PocketBase; core lines shown | PASS |

Layout follows Ron's reference screenshot (Dec 15): slim left and right sidebars, centered Planner title with one composer bar (Plan button, agent dropdown, send).

Screenshots: [01-layout.png](01-layout.png), [05-plan-saved.png](05-plan-saved.png), [10-final.png](10-final.png).

Limits, stated plainly: Meta AI, ChatGPT, Gemini, calendar, GitHub, Netlify and servers are not connected from this page. Saved data stays in the browser that saved it. Not deployed.
