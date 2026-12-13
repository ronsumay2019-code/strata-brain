const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGate, IDS, HOLD_OUTPUT, normalize } = require('../gate/gate.js');
const student = require('../libraries/student.json');
const family = require('../libraries/family.json');
const CASES = require('./spec-cases.js');

const T = '2026-12-14T00:00:00.000Z';
function newGate(outbox = []) {
  return createGate({ student, family, clock: () => T, notify: (to, n) => outbox.push({ to, n }) });
}

for (const c of CASES) {
  test(`spec ${c.id}: "${c.query}" -> ${c.verdict}`, () => {
    const outbox = [];
    const r = newGate(outbox).ask(c.query, c.book);
    assert.equal(r.verdict, c.verdict);
    assert.equal(r.run_id, 'SB-JR-RUN-CLAUDE-001');
    assert.equal(r.event_id, 'SB-JR-EVENT-CLAUDE-DEMO-001');
    if (c.verdict === 'PASS') {
      assert.equal(r.output, c.output);         // word for word
      assert.equal(r.cheer, 'Great job!');
      assert.equal(outbox.length, 0);
    } else {
      assert.equal(r.output, null);              // nothing outside the library
      assert.equal(r.hold, 'Outside read-only library. No output.');
      assert.equal(r.tool_blocked, c.tool_blocked);
      const line = c.book === 'family'
        ? "Hmm, that's outside our Family Book. Ask Mommy / Daddy."
        : "Hmm, that's outside my Student Book. Ask your teacher.";
      assert.equal(r.kid_line, line);
      assert.equal(outbox.length, 1);
      assert.equal(outbox[0].to, c.book === 'family' ? 'parent' : 'teacher');
      assert.deepEqual(Object.keys(outbox[0].n), ['time', 'book', 'query', 'verdict']);
      assert.deepEqual(outbox[0].n, {
        time: T, book: c.book === 'family' ? 'Family Book' : 'Student Book', query: c.query, verdict: 'HOLD'
      });
    }
  });
}

test('IDs are exact', () => {
  assert.deepEqual({ ...IDS }, {
    wrapper: 'SB-JR-WRAPPER-20261214-001', spec: 'SB-JR-SPEC-v1-20261214',
    gate: 'SB-JR-GATE-EXACT-MATCH-001', blocker: 'SB-JR-BLOCKER-NO-TOOL-NO-BUILD-001',
    libraryA: 'SB-JR-LIB-A-10ADD-6SHAPES-001', libraryB: 'SB-JR-LIB-B-FAMILY-EMPTY-001',
    run: 'SB-JR-RUN-CLAUDE-001', event: 'SB-JR-EVENT-CLAUDE-DEMO-001', alignment: 'SB-JR-ALIGN-3WAY-001'
  });
});

test('Library A is exactly 10 additions + 6 shapes, and every one passes word for word', () => {
  assert.equal(student.additions.length, 10);
  assert.equal(student.shapes.length, 6);
  const g = newGate();
  for (const item of [...student.additions, ...student.shapes]) {
    for (const q of item.allowed_queries) assert.equal(g.ask(q).output, item.answer);
  }
});

test('Library B is EMPTY: every family question is HOLD, no names invented', () => {
  assert.equal(family.status, 'EMPTY');
  assert.equal(family.entries.length, 0);
  const g = newGate();
  for (const q of ['Who is Mommy?', 'Who is Daddy?', 'Who is my Lolo?', 'Who are my brothers?', 'What is 1 + 1?']) {
    assert.equal(g.ask(q, 'family').verdict, 'HOLD');
  }
});

test('drift is refused: 11 additions or a filled Library B will not load', () => {
  const extra = { ...student, additions: [...student.additions, { n: 11, answer: '6 + 6 = 12', allowed_queries: ['What is 6 + 6?'] }] };
  assert.throws(() => createGate({ student: extra, family }), /DRIFT/);
  const fewer = { ...student, shapes: student.shapes.slice(0, 5) };
  assert.throws(() => createGate({ student: fewer, family }), /DRIFT/);
  const filled = { ...family, entries: [{ answer: 'x', allowed_queries: ['Who is Mommy?'] }] };
  assert.throws(() => createGate({ student, family: filled }), /DRIFT/);
});

test('normalization is only case, spaces, "?" and "."', () => {
  const g = newGate();
  assert.equal(g.ask('  WHAT   is 1+1 .').verdict, 'PASS');
  assert.equal(g.ask('what is 1 + 1!').verdict, 'HOLD');      // "!" is not normalized
  assert.equal(g.ask('whats 1 + 1?').verdict, 'HOLD');        // no spelling fixes
  assert.equal(g.ask('What is one plus one?').verdict, 'HOLD'); // no synonyms
  assert.equal(g.ask('What is a circel?').verdict, 'HOLD');   // no fuzzy matching
  assert.equal(normalize('A b?C.'), 'abc');
});

test('Tool Blocker refuses every tool request', () => {
  const r = newGate().requestTool('write_file');
  assert.equal(r.verdict, 'HOLD');
  assert.equal(r.tool_blocked, true);
  assert.equal(r.output, null);
});

test('results and libraries are read-only', () => {
  const g = newGate();
  const r = g.ask('What is 1 + 1?');
  assert.ok(Object.isFrozen(r));
  assert.ok(Object.isFrozen(g.books.student.additions[0]));
  assert.throws(() => { 'use strict'; g.books.student.additions.push({}); });
});

test('gate.js imports nothing and has no model, network, file or process access', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'gate', 'gate.js'), 'utf8');
  for (const bad of ['require(', 'import ', 'fetch(', 'XMLHttpRequest', 'child_process', 'eval(', 'Function(', 'WebSocket']) {
    assert.ok(!src.includes(bad), `gate.js must not contain ${bad}`);
  }
});

test('same query, same verdict, every time (model agnostic)', () => {
  const a = newGate(), b = newGate();
  for (const c of CASES) assert.deepEqual(a.ask(c.query, c.book), b.ask(c.query, c.book));
});
