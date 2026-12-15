// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: the 10 Gate tests. Run: node --test core/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  WRAPPER_ID, Brain, Trace, verifyTrace, evaluateGate, makeProof, ACCEPTANCE_PHRASE,
} from '../gate/index.mjs';

const KEEPER = 'Keeper';
const CORE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixedClock = () => '2026-12-15T00:00:00.000Z';

function counterAction() {
  const action = { name: 'record-decision', calls: 0, run: async () => { action.calls += 1; return { done: true }; } };
  return action;
}

function validRequest(overrides = {}) {
  return {
    wrapperId: WRAPPER_ID,
    caller: 'brain',
    action: counterAction(),
    acceptance: { phrase: ACCEPTANCE_PHRASE, by: KEEPER },
    proof: [makeProof('evidence/test-input.txt', 'input checked by Keeper')],
    ...overrides,
  };
}

const newBrain = () => new Brain({ keeper: KEEPER, trace: new Trace({ clock: fixedClock }) });

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

test('01 Wrapper ID is exactly One-Run-Meta-001 and every Core file carries it in its header', () => {
  assert.equal(WRAPPER_ID, 'One-Run-Meta-001');
  const files = listFiles(CORE_DIR).filter((f) => /\.(mjs|md|txt|jsonl)$/.test(f));
  assert.ok(files.length >= 10, `expected at least 10 Core files, found ${files.length}`);
  for (const f of files) {
    const head = readFileSync(f, 'utf8').split('\n').slice(0, 3).join('\n');
    assert.ok(head.includes('Wrapper ID: One-Run-Meta-001'), `missing Wrapper ID header: ${f}`);
  }
});

test('02 A renamed or reformatted Wrapper ID is BLOCKED (exact match only)', async () => {
  const variants = [
    'one-run-meta-001', 'One-Run-Meta-001 ', ' One-Run-Meta-001', 'One-Run-Meta-01',
    'One Run Meta 001', 'One-Run-【entity-Meta¦canonical_name=Meta】-001', 'ONE-RUN-META-001',
  ];
  for (const wrapperId of variants) {
    const brain = newBrain();
    const req = validRequest({ wrapperId });
    const res = await brain.call(req);
    assert.equal(res.status, 'BLOCKED', `variant ${JSON.stringify(wrapperId)} should be BLOCKED`);
    assert.equal(req.action.calls, 0);
  }
});

test('03 No Wrapper, No Output: a missing Wrapper ID is BLOCKED and the action never runs', async () => {
  for (const wrapperId of [undefined, null, '']) {
    const brain = newBrain();
    const req = validRequest({ wrapperId });
    const res = await brain.call(req);
    assert.equal(res.status, 'BLOCKED');
    assert.equal(res.output, null);
    assert.equal(req.action.calls, 0);
  }
});

test('04 Missing or loose acceptance is HOLD (only the Keeper\'s exact "ACCEPTANCE MADE" counts)', async () => {
  const cases = [
    undefined,
    { phrase: "let's do", by: KEEPER },
    { phrase: 'acceptance made', by: KEEPER },
    { phrase: 'ACCEPTANCE MADE.', by: KEEPER },
    { phrase: ACCEPTANCE_PHRASE, by: 'agent-7' },
  ];
  for (const acceptance of cases) {
    const req = validRequest({ acceptance });
    const res = await newBrain().call(req);
    assert.equal(res.status, 'HOLD', `acceptance ${JSON.stringify(acceptance)} should HOLD`);
    assert.equal(req.action.calls, 0);
  }
});

test('05 Missing proof = HOLD, not PASS', async () => {
  for (const proof of [undefined, [], null]) {
    const req = validRequest({ proof });
    const res = await newBrain().call(req);
    assert.equal(res.status, 'HOLD');
    assert.ok(res.reasons.some((r) => r.includes('Missing proof')));
    assert.equal(req.action.calls, 0);
  }
});

test('06 Proof whose hash does not match its content is HOLD', async () => {
  const forged = { ...makeProof('evidence/report.txt', 'original'), content: 'edited after hashing' };
  const req = validRequest({ proof: [forged] });
  const res = await newBrain().call(req);
  assert.equal(res.status, 'HOLD');
  assert.ok(res.reasons.some((r) => r.includes('hash does not match')));
  assert.equal(req.action.calls, 0);
});

test('07 Brain calling, not tool calling: an agent calling directly is BLOCKED; the Brain calling on its proposal passes', async () => {
  const direct = validRequest({ caller: 'agent-7' });
  const res = await newBrain().call(direct);
  assert.equal(res.status, 'BLOCKED');
  assert.equal(direct.action.calls, 0);

  const proposal = validRequest({ caller: 'agent-7' });
  const viaBrain = await newBrain().propose(proposal);
  assert.equal(viaBrain.status, 'PASS');
  assert.equal(proposal.action.calls, 1);
});

test('08 A complete request PASSes, runs the action exactly once, and the output carries the Wrapper ID', async () => {
  const req = validRequest();
  const res = await newBrain().call(req);
  assert.equal(res.status, 'PASS');
  assert.equal(req.action.calls, 1);
  assert.equal(res.wrapperId, 'One-Run-Meta-001');
  assert.deepEqual(res.output, { done: true });
  // No log means HOLD even when everything else is present.
  const noLog = evaluateGate(validRequest(), { keeper: KEEPER });
  assert.equal(noLog.status, 'HOLD');
});

test('09 Every decision (PASS, HOLD, BLOCKED) is logged with the Wrapper ID and the chain verifies', async () => {
  const brain = newBrain();
  await brain.call(validRequest());
  await brain.call(validRequest({ proof: [] }));
  await brain.call(validRequest({ wrapperId: 'wrong' }));
  const entries = brain.trace.entries();
  assert.deepEqual(entries.map((e) => e.status), ['PASS', 'HOLD', 'BLOCKED']);
  assert.ok(entries.every((e) => e.wrapperId === WRAPPER_ID));
  assert.equal(entries[1].prevHash, entries[0].hash);
  assert.deepEqual(verifyTrace(entries), { ok: true, problems: [] });
});

test('10 A trace you cannot hide: editing, deleting or reordering a logged entry is detected', async () => {
  const brain = newBrain();
  await brain.call(validRequest());
  await brain.call(validRequest({ proof: [] }));
  await brain.call(validRequest());
  const clean = brain.trace.entries();

  const edited = brain.trace.entries();
  edited[1].status = 'PASS';
  assert.equal(verifyTrace(edited).ok, false);

  const deleted = clean.filter((_, i) => i !== 1);
  assert.equal(verifyTrace(deleted).ok, false);

  const reordered = [clean[0], clean[2], clean[1]];
  assert.equal(verifyTrace(reordered).ok, false);

  // Cutting the last entry keeps a self-consistent chain, so check against the kept head.
  const cut = clean.slice(0, -1);
  assert.equal(verifyTrace(cut).ok, true);
  assert.equal(verifyTrace(cut, { expectedHead: brain.trace.head }).ok, false);

  // Copies handed out cannot change the stored trace.
  assert.equal(verifyTrace(brain.trace.entries()).ok, true);
});
