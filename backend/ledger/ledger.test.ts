import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ActivityLedger, verifyLedgerFile } from './ledger';
import { StrataBackend } from './lifecycle';
import { provenanceTest, reproTest, runShape, productHash } from './proofs';
import { generateTouchReport } from './touch-report';
import type { AcceptanceSpec, EnvironmentId } from './types';

const tmp = () => mkdtempSync(join(tmpdir(), 'strata-ledger-'));
const SPEC: AcceptanceSpec = {
  version: '1',
  functionalSpecs: ['records events'],
  nonfunctionalSpecs: ['append-only'],
  deliverable: 'demo product',
  testMethod: 'repro + provenance',
  expectedOutcomes: ['PASS'],
  approvalAuthority: 'ron',
};

function fixtureRoot(): string {
  const root = tmp();
  mkdirSync(join(root, 'product'));
  writeFileSync(join(root, 'product', 'a.txt'), 'alpha');
  writeFileSync(join(root, 'product', 'b.txt'), 'beta');
  return root;
}

/** One complete lifecycle in one environment, with simulated approval. */
function fullRun(env: EnvironmentId, dir: string, root: string) {
  const b = new StrataBackend(new ActivityLedger(env, dir), { runPermissions: ['backend'] });
  const q = b.registerQuery('Build the thing', 'ron');
  const a = b.createAcceptance(q, SPEC, 'backend');
  assert.equal(a.status, 'PENDING_APPROVAL');
  assert.ok(b.approveAcceptance(a.acceptanceId, 'ron', 'ACCEPTANCE MADE', 'test:approval'));
  const auth = b.authorizeExecution(a.acceptanceId, 'backend', '1');
  assert.ok(auth.authorized);
  const runId = auth.runId;
  b.startRun(runId, 'backend');
  b.toolCall(runId, 'backend', 'tests', 'success', { detail: { command: 'npm test' } });
  b.completeRun(runId, 'backend');
  b.recordProduct(runId, 'backend', { artifactId: 'demo', version: '1', location: 'product', files: ['product/a.txt', 'product/b.txt'], rootDir: root });
  return { b, q, a, runId };
}

test('backend sets Event ID, Environment ID and Timestamp; caller cannot', () => {
  const l = new ActivityLedger('dev-test', tmp());
  const e = l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success' });
  assert.match(e.eventId, /^evt_/);
  assert.equal(e.environmentId, 'dev-test');
  assert.match(e.timestamp, /Z$|[+-]\d\d:\d\d$/);
  assert.equal(e.seq, 1);
  for (const field of ['eventId', 'environmentId', 'timestamp', 'integrityRef']) {
    assert.throws(() => l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success', [field]: 'forged' } as never), /Backend-controlled/);
  }
});

test('every event carries all 13 Draft v0.1 fields', () => {
  const l = new ActivityLedger('dev-test', tmp());
  const e = l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success' });
  for (const f of ['eventId', 'queryId', 'acceptanceId', 'runId', 'environmentId', 'timestamp', 'actorId', 'action', 'resourceId', 'beforeRef', 'afterRef', 'result', 'evidenceRef', 'integrityRef']) {
    assert.ok(f in e, `missing ${f}`);
  }
});

test('ledger has no update or delete path', () => {
  const proto = Object.getOwnPropertyNames(ActivityLedger.prototype);
  for (const name of proto) assert.doesNotMatch(name, /update|delete|remove|edit|set|truncate|clear/i);
});

test('tamper: an edited, removed or reordered line makes verify FAIL', () => {
  for (const mutate of [
    (lines: string[]) => { lines[1] = lines[1].replace('"success"', '"failure"'); },
    (lines: string[]) => { lines.splice(1, 1); },
    (lines: string[]) => { [lines[0], lines[1]] = [lines[1], lines[0]]; },
  ]) {
    const dir = tmp();
    const l = new ActivityLedger('dev-test', dir);
    for (let i = 0; i < 3; i++) l.append({ queryId: 'Q1', actorId: 'x', action: 'backend.op', resourceId: `r${i}`, result: 'success' });
    assert.equal(l.verify().status, 'PASS');
    const lines = readFileSync(l.file, 'utf8').trim().split('\n');
    mutate(lines);
    writeFileSync(l.file, lines.join('\n') + '\n');
    assert.equal(verifyLedgerFile(l.file, 'dev-test').status, 'FAIL');
    assert.throws(() => new ActivityLedger('dev-test', dir), /broken chain/);
  }
});

test('environment separation: a store cannot be opened as the other environment', () => {
  const dir = tmp();
  new ActivityLedger('dev-test', dir);
  assert.throws(() => new ActivityLedger('production-live', dir), /Environment separation/);
});

test('missing acceptance specs = HOLD, and a HOLD cannot be run', () => {
  const b = new StrataBackend(new ActivityLedger('dev-test', tmp()), { runPermissions: ['backend'] });
  const q = b.registerQuery('Build it', 'ron');
  const a = b.createAcceptance(q, { ...SPEC, testMethod: '', expectedOutcomes: [] }, 'backend');
  assert.equal(a.status, 'HOLD');
  assert.deepEqual(a.missing, ['testMethod', 'expectedOutcomes']);
  const auth = b.authorizeExecution(a.acceptanceId, 'backend', '1');
  assert.equal(auth.authorized, false);
});

test('clarification or "yes" is not acceptance; only the authority with the phrase counts', () => {
  const b = new StrataBackend(new ActivityLedger('dev-test', tmp()), { runPermissions: ['backend'] });
  const q = b.registerQuery('Build it', 'ron');
  const a = b.createAcceptance(q, SPEC, 'backend');
  assert.equal(b.approveAcceptance(a.acceptanceId, 'ron', 'yes sounds good', 'e'), false);
  assert.equal(b.approveAcceptance(a.acceptanceId, 'someone-else', 'ACCEPTANCE MADE', 'e'), false);
  assert.equal(b.authorizeExecution(a.acceptanceId, 'backend', '1').authorized, false);
  assert.equal(b.approveAcceptance(a.acceptanceId, 'ron', 'Acceptance made', 'e'), true);
});

test('authorization denied for wrong version or actor without permission', () => {
  const b = new StrataBackend(new ActivityLedger('dev-test', tmp()), { runPermissions: ['backend'] });
  const q = b.registerQuery('Build it', 'ron');
  const a = b.createAcceptance(q, SPEC, 'backend');
  b.approveAcceptance(a.acceptanceId, 'ron', 'ACCEPTANCE MADE', 'e');
  assert.equal(b.authorizeExecution(a.acceptanceId, 'backend', '2').authorized, false);
  assert.equal(b.authorizeExecution(a.acceptanceId, 'intruder', '1').authorized, false);
  const denied = b.ledger.readAll().filter((e) => e.action === 'run.denied');
  assert.equal(denied.length, 2);
});

test('decision: HOLD without tests, FAIL on failed test, PASS with all evidence', () => {
  const root = fixtureRoot();
  const { b, q, a, runId } = fullRun('dev-test', tmp(), root);
  const target = { queryId: q, acceptanceId: a.acceptanceId, runId };
  assert.equal(b.decide(target, 'backend').decision, 'HOLD');

  b.recordTest(runId, 'backend', 'provenance', provenanceTest(b.ledger, runId, root, 'test'));
  const obs = { shape: runShape(b.ledger.readAll(), runId), productHash: productHash(b.ledger.readAll(), runId), testsPassed: 1, testsFailed: 0 };
  b.recordTest(runId, 'backend', 'repro', reproTest(obs, { ...obs, productHash: 'sha256:other' }, {}, 'test'));
  assert.equal(b.decide(target, 'backend').decision, 'FAIL');

  b.recordTest(runId, 'backend', 'repro', reproTest(obs, obs, {}, 'test'));
  assert.equal(b.decide(target, 'backend').decision, 'PASS');
});

test('Dev/Test PASS is never inherited by Production/Live', () => {
  const root = fixtureRoot();
  const { b: dev, q, a, runId } = fullRun('dev-test', tmp(), root);
  dev.recordTest(runId, 'backend', 'provenance', provenanceTest(dev.ledger, runId, root, 't'));
  const obs = { shape: runShape(dev.ledger.readAll(), runId), productHash: productHash(dev.ledger.readAll(), runId), testsPassed: 1, testsFailed: 0 };
  dev.recordTest(runId, 'backend', 'repro', reproTest(obs, obs, {}, 't'));
  assert.equal(dev.decide({ queryId: q, acceptanceId: a.acceptanceId, runId }, 'backend').decision, 'PASS');
  const ticket = dev.requestPromotion(runId, 'backend');

  const prod = new StrataBackend(new ActivityLedger('production-live', tmp()), { runPermissions: ['backend'] });
  // The Dev acceptance ID means nothing in Production.
  assert.equal(prod.authorizeExecution(a.acceptanceId, 'backend', '1').authorized, false);
  const pq = prod.receivePromotion(ticket, 'Build the thing', 'ron', 'backend');
  const pa = prod.createAcceptance(pq, SPEC, 'backend');
  // Without a new Production approval: denied, decision HOLD.
  assert.equal(prod.authorizeExecution(pa.acceptanceId, 'backend', '1').authorized, false);
  assert.equal(prod.decide({ queryId: pq, acceptanceId: pa.acceptanceId, runId: null }, 'backend').decision, 'HOLD');
  // A Dev run ID cannot be used in Production either.
  assert.throws(() => prod.startRun(runId, 'backend'), /not authorized in production-live/);
});

test('repro across environments: same accepted query gives the same ledger shape and product', () => {
  const root = fixtureRoot();
  const dev = fullRun('dev-test', tmp(), root);
  const prod = fullRun('production-live', tmp(), root);
  assert.deepEqual(runShape(dev.b.ledger.readAll(), dev.runId), runShape(prod.b.ledger.readAll(), prod.runId));
  assert.equal(productHash(dev.b.ledger.readAll(), dev.runId), productHash(prod.b.ledger.readAll(), prod.runId));
});

test('provenance FAILs when the product changes after it was recorded', () => {
  const root = fixtureRoot();
  const { b, runId } = fullRun('dev-test', tmp(), root);
  assert.equal(provenanceTest(b.ledger, runId, root, 't').passed, true);
  writeFileSync(join(root, 'product', 'a.txt'), 'changed');
  assert.equal(provenanceTest(b.ledger, runId, root, 't').passed, false);
});

test('a correction is a new event pointing to the old one', () => {
  const b = new StrataBackend(new ActivityLedger('dev-test', tmp()), { runPermissions: [] });
  const q = b.registerQuery('Build it', 'ron');
  const first = b.ledger.readAll()[0];
  const c = b.correct(first.eventId, 'ron', 'typo in requester note');
  assert.equal(c.beforeRef, `event:${first.eventId}`);
  assert.equal(b.ledger.readAll().length, 2);
  assert.equal(b.queryText(q), 'Build it');
});

test('touch report is generated from the ledger and ends with integrity and decision', () => {
  const root = fixtureRoot();
  const dir = tmp();
  const { b, q, a, runId } = fullRun('dev-test', dir, root);
  b.decide({ queryId: q, acceptanceId: a.acceptanceId, runId }, 'backend');
  const md = generateTouchReport('Report', [{ environmentId: 'dev-test', file: b.ledger.file, note: 'test' }], dir);
  assert.match(md, /### Integrity check[\s\S]*\*\*PASS\*\*/);
  assert.match(md, /### Decision\n\n\*\*HOLD\*\*/);
  assert.match(md, /tool.call `npm test`/);
});
