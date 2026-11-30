# Ledger in the cloud: Supabase stores, Vercel API

Approved by Ron on 2026-11-30 ("ACCEPTANCE MADE for number two, Build 1 server: Supabase plus Vercel. Move Build 1 Dev/Test first. Files to Supabase, API to Vercel.").

| Piece | Dev/Test | Production/Live |
|---|---|---|
| Vercel deployment | Preview | Production |
| Supabase schema | `ledger_dev_test` | `ledger_production_live` |
| Ledger token | Dev/Test token (Preview env vars only) | Production token (Production env vars only) |
| Evidence files | `ledger_dev_test.files` | `ledger_production_live.files` |

## How separation is enforced

- Each environment's token is stored in Supabase only as a sha256 and maps to exactly one schema. A Preview deployment never holds the Production token, and the other way round.
- The tables are not reachable with the public API key. Everything goes through `strata_*` functions that check the token first.
- The database refuses UPDATE, DELETE and TRUNCATE on events and files, refuses an event whose Environment ID is not the token's environment, and refuses any seq or prevHash that does not follow the chain head.
- The backend code still computes every hash, and `verifyEvents` recomputes the chain on every read through the API.

Schema: `supabase/migrations/20261130120000_strata_ledger_stores.sql`.

## How a run happens

The One Full Run executes inside the Vercel build (`npm run ledger:cloud`). It records query, acceptance, approval, authorization, typecheck, ledger tests, ledger verify, product manifest, Repro (into the `repro` store), Provenance and the decision. A decision other than PASS fails the build, so a failing run never becomes a live deployment.

Production only runs from a Dev/Test promotion (`STRATA_PROMOTION`) and its own approval (`STRATA_APPROVAL_PHRASE` and `STRATA_APPROVAL_EVIDENCE` on the Production target). A Dev/Test PASS is never inherited.

## Reading it

- `GET /api/ledger`: every event plus the integrity check, recomputed now
- `GET /api/ledger?view=report`: the Back-End Touch Report, generated from the ledger now
- `GET /api/ledger?view=files`, `?view=file&path=...`: evidence logs and stored reports

Deployments are behind Vercel Authentication.
