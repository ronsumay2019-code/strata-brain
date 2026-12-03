# STRATA BRAIN JR — The Controlled Brain

1-week trial build for **ITSTEP Academy Davao** (ages 7-14). DEMO — NOT LIVE.

Source of truth: **Complete Notes v1** (Dec 3 2026) + Ron's build message (Dec 3 2026).
Anything neither settles is marked `[TODO — Ask Ron]`.

> Model proposes. Gate checks. Humans hold acceptance. **No Acceptance, No Execution.**

## What is here

| Part | Where | Rule (from the Notes) |
|---|---|---|
| ENV-01 THINK | `public/app.js` → `viewThink` | Agent proposes only. Reads Records + Library only (no tool calling). Provenance chips topic / partition / offset / timestamp; any missing = Amber HOLD. No Build button. |
| GATE | `core.js` → `gateFor`, `acceptanceMade` | In Library + age-fit → PASS, else HOLD. Green shelf: Teacher accepts. Yellow: Teacher + Parent each time. Red: never answered. Students, School and admin cannot accept. |
| Triple-Lock | `core.js` → `overrideRequest`, `overrideKey` | Content change: Teacher (written scope + duration) + Parent (written age approval) + School (written branch sign-off), then the I Am Strata key = the only ACCEPTANCE MADE (Ron, Dec 3), time-boxed. No single click. Red shelf never. Every unlock logged with expiry. |
| ENV-02 BUILD | `core.js` → `build` | Sandbox artifact only, mock data. Refuses email / call / booking / grade / payment. Opens Day 5 after the Day 4 Gate review. |
| Proof Room | `core.js` → `proofRoom` | View-only, append-only, SHA-256 hash-chained: who, when, what, provenance, gate, expiry. Saturday Observer notes are silent (admin only). |
| Logins | `core.js` → `login`, `auth` | 3-5 named testers, temp password + forced change, 30-min idle logout, 1 concurrent session, auto-expire Day 7 11:59 PM Manila, 1-click revoke + revoke-all. |
| Test cases | `testcases.js` | RT-001 (repro), Pit Decision (Triple-Lock), Minecraft Castle (Python + Redstone). |

## Run

```bash
node --test jr/test/*.js                     # rules tests
node jr/build-preview.js                   # private one-file preview -> jr/dist/
STRATA_JR_DATA=/path/state.json node jr/setup.js jr/trial.example.json   # once; prints temp passwords
STRATA_JR_DATA=/path/state.json node jr/server.js                         # 127.0.0.1:8787
```

The server binds to `127.0.0.1` only. Making it reachable by testers needs
Ron's own **ACCEPTANCE MADE** for that step.

## Open questions — [TODO — Ask Ron]

- Real tester names, roles and student ages; trial Day 1 date.
- Pit Decision content (it lives in the Teacher + Parent content libraries; preview uses a placeholder on the Yellow shelf).
- RT-001 exact pass criteria beyond "same answer twice".
- The real Guided Library shelves (current Library is a 5-entry mock sample).
- Password policy (currently 10+ characters).
- Hosting for the trial week (state is one JSON file; needs a persistent disk).
