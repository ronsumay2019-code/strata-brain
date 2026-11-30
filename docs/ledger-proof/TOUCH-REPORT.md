# Back-End Touch Report: Strata Brain Activity Ledger

Generated from the ledger files below. Nothing in this report comes from memory.

| Environment | Query ID | Acceptance ID | Run ID | Events | Integrity | Decision |
|---|---|---|---|---|---|---|
| dev-test | Q-DEV-a31dad47 | A-DEV-7ba1ed9f-v1 | R-DEV-99fd2253 | 14 | PASS | **PASS** |
| production-live | Q-PROD-dae75e6a | A-PROD-e8d2314a-v1 | R-PROD-0af83337 | 16 | PASS | **PASS** |

## dev-test

Store: `docs/ledger-proof/stores/dev-test/dev-test.ledger.jsonl` (Dev/Test store)

Query (verbatim, sha256 `114bbc1b1270739a4f022e…`):

> Your part: Backend Activity Ledger. Event logging, audit trail, provenance records, with Environment ID on every event. Append-only, backend-controlled, integrity checks. Deliverable: 1 Finished Product + 1 Back-End Touch Report, proven by Repro + Provenance.

### Every event

| # | Time | Action | Actor | Resource | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | 2026-11-30T11:36:18.914Z | query.registered | ron | Q-DEV-a31dad47 | success |  |
| 2 | 2026-11-30T11:36:18.915Z | acceptance.created | strata-backend | A-DEV-7ba1ed9f-v1 | success |  |
| 3 | 2026-11-30T11:36:18.915Z | acceptance.approved | ron | A-DEV-7ba1ed9f-v1 | success | project-thread 2026-11… |
| 4 | 2026-11-30T11:36:18.916Z | run.authorized | strata-backend | R-DEV-99fd2253 | success |  |
| 5 | 2026-11-30T11:36:18.917Z | run.started | strata-backend | R-DEV-99fd2253 | success |  |
| 6 | 2026-11-30T11:36:21.544Z | tool.call | strata-backend | typecheck | success | docs/ledger-proof/evid… |
| 7 | 2026-11-30T11:36:21.786Z | tool.call | strata-backend | ledger-tests | success | docs/ledger-proof/evid… |
| 8 | 2026-11-30T11:36:21.787Z | backend.op | strata-backend | ledger.verify | success |  |
| 9 | 2026-11-30T11:36:21.787Z | run.completed | strata-backend | R-DEV-99fd2253 | success |  |
| 10 | 2026-11-30T11:36:21.791Z | product.recorded | strata-backend | strata-backend-activit… | success | manifest:backend/ledger |
| 11 | 2026-11-30T11:36:24.659Z | test.repro | strata-backend | repro:R-DEV-99fd2253 | success | docs/ledger-proof/stor… |
| 12 | 2026-11-30T11:36:24.660Z | test.provenance | strata-backend | provenance:R-DEV-99fd2… | success | docs/ledger-proof/stor… |
| 13 | 2026-11-30T11:36:24.660Z | decision.recorded | strata-backend | R-DEV-99fd2253 | success | ledger-head:964e391c36… |
| 14 | 2026-11-30T11:36:24.661Z | promotion.requested | strata-backend | R-DEV-99fd2253 | success | evt_2dc16498-0c92-421a… |

### What the run touched

- tool.call `npx tsc --noEmit -p tsconfig.json`: **success**, exit 0 (evidence `docs/ledger-proof/evidence/dev-test-R-DEV-99fd2253-typecheck.log#sha256:30d7f52107b4c74f36568e225ebb1ddaef67c40656c9984715e11c3c455f0452`)
- tool.call `node --import tsx --test backend/ledger/ledger.test.ts`: **success**, 14 pass, 0 fail (evidence `docs/ledger-proof/evidence/dev-test-R-DEV-99fd2253-ledger-tests.log#sha256:147cbdefd0cd4222aaee4c1df4eb756684f5fe61bf49fb445c4d18c867baab91`)
- backend.op ledger.verify: **success**, PASS, 7 events
- Model calls recorded: 0.

### Finished Product

Artifact `strata-backend-activity-ledger`, version `0.1.0+68c21174dc06`, location `backend/ledger`, manifest sha256 `f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e`

| File | sha256 |
|---|---|
| `backend/ledger/README.md` | `b9f9c5545083d981…` |
| `backend/ledger/canonical.ts` | `8897c051e49fbbc4…` |
| `backend/ledger/ledger.test.ts` | `391ea40cb3f99773…` |
| `backend/ledger/ledger.ts` | `e1f9e4f013ea688c…` |
| `backend/ledger/lifecycle.ts` | `01209d5bd65b940e…` |
| `backend/ledger/proofs.ts` | `f6eb9c3584fb0434…` |
| `backend/ledger/touch-report.ts` | `0a2d19de90184645…` |
| `backend/ledger/types.ts` | `bae992ee51613bef…` |

### Tests

- **Repro: PASS** (evidence `docs/ledger-proof/stores/dev-test-repro/dev-test.ledger.jsonl#head:f999c3def0512e613d936245c45605eb15c76b071b5caab47f7bc04577d6a5bd`)
  - Conditions: `{"environment":"dev-test","original":"R-DEV-99fd2253","replayStore":"docs/ledger-proof/stores/dev-test-repro","sameQueryText":true,"sameAcceptanceSpec":true}`
  - Expected: `{"shape":["run.authorized:success","run.started:success","tool.call:success","tool.call:success","backend.op:success","run.completed:success","product.recorded:success"],"productHash":"sha256:f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","testsPassed":14,"testsFailed":0}`
  - Actual: `{"shape":["run.authorized:success","run.started:success","tool.call:success","tool.call:success","backend.op:success","run.completed:success","product.recorded:success"],"productHash":"sha256:f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","testsPassed":14,"testsFailed":0}`
- **Provenance: PASS** (evidence `docs/ledger-proof/stores/dev-test/dev-test.ledger.jsonl#run:R-DEV-99fd2253`)
  - Conditions: `{"environment":"dev-test","runId":"R-DEV-99fd2253","ledgerFile":"docs/ledger-proof/stores/dev-test/dev-test.ledger.jsonl","eventCount":11}`
  - Expected: `{"chainIntegrity":true,"everyRunEventCarriesIds":true,"lifecycleInOrder":true,"queryVerbatim":true,"productMatchesFiles":true}`
  - Actual: `{"chainIntegrity":true,"everyRunEventCarriesIds":true,"lifecycleInOrder":true,"queryVerbatim":true,"productMatchesFiles":true,"recomputedProductSha256":"f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","verifyErrors":[]}`

### Integrity check

Recomputed from `docs/ledger-proof/stores/dev-test/dev-test.ledger.jsonl`: **PASS**, 14 events, head `d201de67a139e5e6e1b1f720d018779697e25638fc94f816d9aacb95331ad136`.

### Decision

**PASS**

- all evidence present and passing in this environment

## production-live

Store: `docs/ledger-proof/stores/production-live/production-live.ledger.jsonl` (Production/Live store, local, separate from Dev/Test)

Query (verbatim, sha256 `114bbc1b1270739a4f022e…`):

> Your part: Backend Activity Ledger. Event logging, audit trail, provenance records, with Environment ID on every event. Append-only, backend-controlled, integrity checks. Deliverable: 1 Finished Product + 1 Back-End Touch Report, proven by Repro + Provenance.

### Every event

| # | Time | Action | Actor | Resource | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | 2026-11-30T11:36:24.661Z | query.registered | ron | Q-PROD-dae75e6a | success |  |
| 2 | 2026-11-30T11:36:24.661Z | promotion.received | strata-backend | Q-PROD-dae75e6a | success | dev-test:evt_2dc16498-… |
| 3 | 2026-11-30T11:36:24.661Z | acceptance.created | strata-backend | A-PROD-e8d2314a-v1 | success |  |
| 4 | 2026-11-30T11:36:24.661Z | run.denied | strata-backend | A-PROD-e8d2314a-v1 | denied |  |
| 5 | 2026-11-30T11:36:24.662Z | decision.recorded | strata-backend | A-PROD-e8d2314a-v1 | denied | ledger-head:b6202e2669… |
| 6 | 2026-11-30T12:05:23.143Z | acceptance.approved | ron | A-PROD-e8d2314a-v1 | success | project-thread 2026-11… |
| 7 | 2026-11-30T12:05:23.144Z | run.authorized | strata-backend | R-PROD-0af83337 | success |  |
| 8 | 2026-11-30T12:05:23.144Z | run.started | strata-backend | R-PROD-0af83337 | success |  |
| 9 | 2026-11-30T12:05:27.013Z | tool.call | strata-backend | typecheck | success | docs/ledger-proof/evid… |
| 10 | 2026-11-30T12:05:27.295Z | tool.call | strata-backend | ledger-tests | success | docs/ledger-proof/evid… |
| 11 | 2026-11-30T12:05:27.296Z | backend.op | strata-backend | ledger.verify | success |  |
| 12 | 2026-11-30T12:05:27.296Z | run.completed | strata-backend | R-PROD-0af83337 | success |  |
| 13 | 2026-11-30T12:05:27.302Z | product.recorded | strata-backend | strata-backend-activit… | success | manifest:backend/ledger |
| 14 | 2026-11-30T12:05:30.443Z | test.repro | strata-backend | repro:R-PROD-0af83337 | success | docs/ledger-proof/stor… |
| 15 | 2026-11-30T12:05:30.443Z | test.provenance | strata-backend | provenance:R-PROD-0af8… | success | docs/ledger-proof/stor… |
| 16 | 2026-11-30T12:05:30.444Z | decision.recorded | strata-backend | R-PROD-0af83337 | success | ledger-head:8d58898c7a… |

### What the run touched

- tool.call `npx tsc --noEmit -p tsconfig.json`: **success**, exit 0 (evidence `docs/ledger-proof/evidence/production-live-R-PROD-0af83337-typecheck.log#sha256:30d7f52107b4c74f36568e225ebb1ddaef67c40656c9984715e11c3c455f0452`)
- tool.call `node --import tsx --test backend/ledger/ledger.test.ts`: **success**, 14 pass, 0 fail (evidence `docs/ledger-proof/evidence/production-live-R-PROD-0af83337-ledger-tests.log#sha256:46a7c550e404d776e452593440f1a0f1b273f0d626dfccafffafd0902861501c`)
- backend.op ledger.verify: **success**, PASS, 10 events
- Model calls recorded: 0.

### Finished Product

Artifact `strata-backend-activity-ledger`, version `0.1.0+b8a8e51023d8`, location `backend/ledger`, manifest sha256 `f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e`

| File | sha256 |
|---|---|
| `backend/ledger/README.md` | `b9f9c5545083d981…` |
| `backend/ledger/canonical.ts` | `8897c051e49fbbc4…` |
| `backend/ledger/ledger.test.ts` | `391ea40cb3f99773…` |
| `backend/ledger/ledger.ts` | `e1f9e4f013ea688c…` |
| `backend/ledger/lifecycle.ts` | `01209d5bd65b940e…` |
| `backend/ledger/proofs.ts` | `f6eb9c3584fb0434…` |
| `backend/ledger/touch-report.ts` | `0a2d19de90184645…` |
| `backend/ledger/types.ts` | `bae992ee51613bef…` |

### Tests

- **Repro: PASS** (evidence `docs/ledger-proof/stores/production-live-repro/production-live.ledger.jsonl#head:459f16552df6291a7cfea238540bd48d56aef828e50ac6f769d0eb20581f7284`)
  - Conditions: `{"environment":"production-live","original":"R-PROD-0af83337","replayStore":"docs/ledger-proof/stores/production-live-repro","sameQueryText":true,"sameAcceptanceSpec":true,"crossEnvironmentShapeMatchesDevTest":true}`
  - Expected: `{"shape":["run.authorized:success","run.started:success","tool.call:success","tool.call:success","backend.op:success","run.completed:success","product.recorded:success"],"productHash":"sha256:f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","testsPassed":14,"testsFailed":0}`
  - Actual: `{"shape":["run.authorized:success","run.started:success","tool.call:success","tool.call:success","backend.op:success","run.completed:success","product.recorded:success"],"productHash":"sha256:f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","testsPassed":14,"testsFailed":0}`
- **Provenance: PASS** (evidence `docs/ledger-proof/stores/production-live/production-live.ledger.jsonl#run:R-PROD-0af83337`)
  - Conditions: `{"environment":"production-live","runId":"R-PROD-0af83337","ledgerFile":"docs/ledger-proof/stores/production-live/production-live.ledger.jsonl","eventCount":14}`
  - Expected: `{"chainIntegrity":true,"everyRunEventCarriesIds":true,"lifecycleInOrder":true,"queryVerbatim":true,"productMatchesFiles":true}`
  - Actual: `{"chainIntegrity":true,"everyRunEventCarriesIds":true,"lifecycleInOrder":true,"queryVerbatim":true,"productMatchesFiles":true,"recomputedProductSha256":"f7752935aa43d4be43381555eff2f2a6b5a665a150b46d4f64881fb6347a513e","verifyErrors":[]}`

### Integrity check

Recomputed from `docs/ledger-proof/stores/production-live/production-live.ledger.jsonl`: **PASS**, 16 events, head `17b38d5a4497d59366d22c8b601e8cc8055b1871ba8af7b848c010bbdaf314b9`.

### Decision

**PASS**

- all evidence present and passing in this environment

## Instrumentation boundary

- Inside: every lifecycle step and every tool call the run script makes (typecheck, ledger test suite, ledger verify), with its output log hashed as evidence.
- Outside: the writing of this code in the project thread (model calls) happened before the run. Its evidence is the git commit named in the product version, not a ledger event. Model calls recorded: 0, and that is stated, not hidden.
- "production-live" is a second local store with its own marker, chain and authorization. It is not a deployed server. A real deployment target is a separate decision.
- Repro proves the run is repeatable. It does not prove the product is correct. Provenance proves where the product came from. It does not prove quality.

## Re-check it yourself

```
npm ci
npm run ledger:verify   # recomputes every chain and every product hash
npm run ledger:test     # the ledger test suite (tamper, separation, HOLD rules)
```
