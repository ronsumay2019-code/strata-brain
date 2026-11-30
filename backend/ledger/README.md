# Backend Activity Ledger

Strata Brain's backend record of everything that happens between a Query and its acceptance decision.
It follows ChatGPT's "Dual-Environment Execution & Acceptance Specification, Draft v0.1" (SB-001 to SB-010).
The Meta frontend shows these events and the agent workflow runs the work. This ledger is the proof layer underneath both.

| File | What it does |
|---|---|
| `types.ts` | The 13 Draft v0.1 fields, the actions, `dev-test` and `production-live` |
| `ledger.ts` | `ActivityLedger`: append-only JSONL per environment, hash chain, `verify()` |
| `lifecycle.ts` | `StrataBackend`: the 7-step lifecycle, promotion, corrections |
| `proofs.ts` | Repro Test and Provenance Test |
| `touch-report.ts` | Back-End Touch Report, generated only from ledger files |
| `ledger.test.ts` | Tamper, separation, HOLD, approval, inheritance, repro and provenance tests |

## Rules the code enforces

- **Append only.** There is no update or delete. A correction is a new event pointing to the old one.
- **Backend-controlled.** Event ID, Environment ID, Timestamp and the hash fields are set by the backend. A caller that supplies one is refused.
- **Integrity.** `integrityRef = sha256(prevHash + canonical event)`. An edited, removed or reordered line makes `verify()` FAIL, and the ledger refuses to append to a broken chain.
- **Two environments.** Each store directory is stamped with its environment. Opening it as the other one throws.
- **Missing specs = HOLD.** An acceptance missing any field is recorded as HOLD and can never be run.
- **Only an explicit approval counts.** The approval authority must write `ACCEPTANCE MADE` (any letter case). "Yes", "ok" or a follow-up question is recorded as a rejected approval.
- **A Dev/Test PASS is never inherited.** Promotion opens a new Production query and acceptance. Production decides from its own ledger only.
- **Decision.** PASS only with a completed run, a recorded product, and passing Repro and Provenance tests. Missing evidence = HOLD, failed evidence = FAIL.

## Commands

```
npm run ledger:test        # test suite
npm run ledger:run         # One Full Run in Dev/Test, promotion, Production up to its own approval
npm run ledger:production -- --phrase "ACCEPTANCE MADE" --evidence "<where it was written>"
npm run ledger:verify      # re-check every committed chain and product hash
```

The proof from the first run is in `docs/ledger-proof/`.
