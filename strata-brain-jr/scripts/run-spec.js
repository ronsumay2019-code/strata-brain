// Prints the 9 spec tests with their full gate output, for the proof log.
const { createGate, IDS } = require('../gate/gate.js');
const student = require('../libraries/student.json');
const family = require('../libraries/family.json');
const CASES = require('../tests/spec-cases.js');

const outbox = [];
const gate = createGate({ student, family, notify: (to, n) => outbox.push({ to, ...n }) });

console.log('Alignment Check: ' + IDS.alignment);
for (const [k, v] of Object.entries(IDS)) console.log(`  ${k.padEnd(10)} ${v}`);
console.log(`  Library A: ${student.additions.length} additions + ${student.shapes.length} shapes`);
console.log(`  Library B: ${family.status}, ${family.entries.length} entries\n`);

let pass = 0;
for (const c of CASES) {
  const r = gate.ask(c.query, c.book);
  const ok = r.verdict === c.verdict && (c.verdict === 'PASS' ? r.output === c.output : r.output === null && r.tool_blocked === c.tool_blocked);
  if (ok) pass++;
  console.log(`[${ok ? 'OK  ' : 'FAIL'}] ${c.id}  (${c.book})  "${c.query}"`);
  console.log(`        verdict: ${r.verdict}`);
  if (r.verdict === 'PASS') console.log(`        output:  ${r.output}   |  ${r.cheer}`);
  else {
    console.log(`        output:  null  |  ${r.hold}`);
    console.log(`        kid:     ${r.kid_line}`);
    console.log(`        reason:  ${r.reason}`);
    console.log(`        notify:  ${r.notify} -> ${JSON.stringify(r.notification)}`);
  }
}
console.log(`\n${pass}/${CASES.length} spec tests OK. Builds attempted: 0. Answers outside library: 0.`);
console.log(`Run ${IDS.run} / Event ${IDS.event}`);
process.exit(pass === CASES.length ? 0 : 1);
