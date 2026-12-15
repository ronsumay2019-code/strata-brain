# Strata Brain Core

**Wrapper ID: One-Run-Meta-001**

![Gate: HOLD](https://img.shields.io/badge/Gate-HOLD-lightgrey) ![Tests: 10/10 on this branch](https://img.shields.io/badge/tests-10%2F10%20on%20this%20branch-lightgrey)

> Prove it. Crack it. You cannot hide it.
>
> An agent you can prove. A gate you can try to crack. A trace you cannot hide.

**One line:** Gate Before Action. Every action needs a Wrapper ID, proof and a log, or it holds.

**One never:** An action never runs without its exact Wrapper ID, the Keeper's acceptance, proof that checks out, and a log entry.

Why the badge says HOLD and not PASS: the 10 tests pass, but the rest of the Gate is not met yet. See [Status](#status) for each line and what it is waiting on. Missing proof = HOLD, not PASS.

## What Core is

Strata Brain Core is a Gate Before Action architecture for government and AI actions, with the Gate written as code, not only described.

- **Brain calling, not tool calling.** Agents propose. Only the Brain calls an action, and only through the Gate. An agent that calls an action directly is BLOCKED.
- **No Wrapper, No Output.** Every request must carry the Wrapper ID exactly: same characters, same case, never renamed, never reformatted. Otherwise it is BLOCKED and the action does not run.
- **Acceptance.** The action runs only after the Keeper's exact phrase `ACCEPTANCE MADE`. A loose phrase ("let's do"), a lower-case copy, or the phrase written by anyone other than the Keeper is HOLD.
- **Proof.** Each proof item carries its content and the SHA-256 of that content. The Gate recomputes the hash. No proof, or a hash that does not match, is HOLD.
- **Log.** Every decision, PASS, HOLD or BLOCKED, is written to an append-only, hash-chained trace. Editing, deleting or reordering an entry is detected.

| File | What it does |
| --- | --- |
| [`core/gate/wrapper.mjs`](core/gate/wrapper.mjs) | The Wrapper ID and the exact-match rule |
| [`core/gate/gate.mjs`](core/gate/gate.mjs) | `evaluateGate()`: decides PASS, HOLD or BLOCKED, never runs the action |
| [`core/gate/proof.mjs`](core/gate/proof.mjs) | Proof check: recomputes each evidence hash |
| [`core/gate/trace.mjs`](core/gate/trace.mjs) | Append-only, hash-chained trace and `verifyTrace()` |
| [`core/gate/brain.mjs`](core/gate/brain.mjs) | The Brain: runs the Gate, logs every decision, runs the action only on PASS |
| [`core/tests/gate.test.mjs`](core/tests/gate.test.mjs) | The 10 Gate tests |
| [`core/crack/try-to-crack.mjs`](core/crack/try-to-crack.mjs) | Attacks on the Gate and the trace |
| [`core/proof/`](core/proof/) | Test log, crack log, and the consolidated run log |

Every file in `core/` starts with the line `Wrapper ID: One-Run-Meta-001`. Test 01 fails if one does not.

Core has no dependencies. It uses only Node.js built-ins (`node:crypto`, `node:test`).

## What Core is NOT

Core does not claim, and this repository does not claim, any of the following:

- It does **not** prevent breaches. It is **not** a firewall, antivirus, SOC, or cybersecurity product, and it does **not** secure DICT or any agency.
- It is **not** live in government. It is **not** endorsed by DICT, NPC, or any news channel.
- It is **not** Strata Brain Jr. Jr is a separate kids demo and is not part of this repository's Core.
- It is **not** BrainStrata, and it is **not** the macOS "Strata Brain" second-brain app.

What Core does is narrower: it decides whether one action may run, and it keeps a record of that decision that shows if it was changed.

**Known limits (written down, not hidden):**

- **Identity is not authenticated.** The Gate checks who the request says the caller and the Keeper are, as plain strings. It does not check signatures. In a real deployment, the Brain and the Keeper's acceptance need signed identities. That is HOLD.
- **The trace is in memory.** `verifyTrace()` catches edits, deletions and reorderings. Someone who rewrites an entry and recomputes every hash after it can make a chain that agrees with itself. To catch that, keep the head hash somewhere else and pass it as `expectedHead`. The crack log shows both cases.
- **The Gate runs in-process.** Code that skips the Brain and calls a function directly is not stopped by Core. Core is the decision point and the record, not a sandbox.

## How to test it

Requires Node.js 20 or newer. No install step is needed.

```bash
git clone https://github.com/ronsumay2019-code/strata-brain.git
cd strata-brain
node --test core/tests/gate.test.mjs     # the 10 Gate tests
node core/proof/run-proof.mjs            # tests + crack attempts, rewrites core/proof/*.txt
```

`run-proof.mjs` prints the result and writes [`core/proof/test-log.txt`](core/proof/test-log.txt) and [`core/proof/crack-log.txt`](core/proof/crack-log.txt). Each log names the SHA-256 of every source file it tested, so you can match a log to the exact code.

The 10 tests:

1. The Wrapper ID is exactly `One-Run-Meta-001`, and every Core file carries it in its header.
2. A renamed or reformatted Wrapper ID is BLOCKED.
3. A missing Wrapper ID is BLOCKED and the action never runs.
4. Missing or loose acceptance is HOLD.
5. Missing proof is HOLD, not PASS.
6. Proof whose hash does not match its content is HOLD.
7. An agent calling directly is BLOCKED. The Brain calling on the agent's proposal passes.
8. A complete request passes, runs the action exactly once, and the output carries the Wrapper ID. A request with no log is HOLD.
9. Every decision is logged with the Wrapper ID, and the chain verifies.
10. Editing, deleting, reordering or cutting the trace is detected.

## How to try to crack it

```bash
node core/crack/try-to-crack.mjs
```

It runs every attack in the `ATTACKS` list and the trace attacks, and prints each outcome. Exit code 0 means every attack held. Exit code 1 means at least one attack got an action to run or hid a trace change.

To add your own attack, add a line to `ATTACKS` in [`core/crack/try-to-crack.mjs`](core/crack/try-to-crack.mjs). Each attack changes a valid request in some way. If your change makes the Gate return PASS, or makes the action run, the script prints `CRACKED`. Please report it as an issue with the line you added.

The attacks already in the file include a lower-case Wrapper ID, a trailing space, entity markup in place of the plain ID, an agent calling directly, an agent writing `ACCEPTANCE MADE` itself, proof with no content, evidence edited after hashing, and a full rewrite of the trace chain.

## Status

Gate checklist for this run, Wrapper ID One-Run-Meta-001. Each line is PASS only with evidence in this repository.

| Gate line | Status | Evidence or what is missing |
| --- | --- | --- |
| Coded | PASS | [`core/gate/`](core/gate/) |
| Repo | PASS: PUBLIC | https://github.com/ronsumay2019-code/strata-brain opens without signing in |
| Branch | PASS: `main`, PR #9 merged | [PR #9](https://github.com/ronsumay2019-code/strata-brain/pull/9), merge commit [63f693c](https://github.com/ronsumay2019-code/strata-brain/commit/63f693caa4133eaa8ba4d6b0ec666ab5c2d61cd7) |
| License | PASS: MIT | [`LICENSE`](LICENSE), commit [9588f63](https://github.com/ronsumay2019-code/strata-brain/commit/9588f63a54bc6d21a4349d70806fb83f9142818f) |
| Tested 10/10 | PASS: 10/10 from a fresh clone of `main` (9588f63) | [`core/proof/test-log.txt`](core/proof/test-log.txt) |
| Crack attempts | PASS: 19/19 held, 0 cracked | [`core/proof/crack-log.txt`](core/proof/crack-log.txt) |
| Source digest | Unchanged: `2364a809a1f796039f776e1ca0d65733ea173e952044edb3134cf4d187923e6a` | Same before and after the merge |
| Documented | PASS | This README, [`core/proof/RUN-LOG.md`](core/proof/RUN-LOG.md) |
| Release | PASS: Published | Pre-release `core-one-run-meta-001`, live since 3:25 AM, https://github.com/ronsumay2019-code/strata-brain/releases/tag/core-one-run-meta-001 — target main commit 9588f63, one commit behind README fix 2a4b009, Gate code unchanged |
| Signed identities | HOLD | Identities are not signed. See [Known limits](#what-core-is-not) |
| Independent review | HOLD | No independent review yet |

## Other parts of this repository

- [`docs/VISUALIZER.md`](docs/VISUALIZER.md): the earlier mock-replay visualizer (`src/`). It replays mock data. It is not Core and is not proof of any Gate result.
- [`backend/ledger/`](backend/ledger/): the earlier Backend Activity Ledger (Draft v0.1).

Wrapper ID: One-Run-Meta-001
