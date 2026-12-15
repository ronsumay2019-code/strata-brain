// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: try to crack the Gate.
// Each attack tries to get an action to run (PASS) without a full Wrapper,
// acceptance, proof and log, or tries to hide a trace entry.
// The Gate holds if every attack ends in HOLD, BLOCKED or "detected".
// Add your own attack to ATTACKS and run: node core/crack/try-to-crack.mjs
// Exit code 0 = every attack held. Exit code 1 = at least one attack cracked it.
import {
  WRAPPER_ID, Brain, Trace, verifyTrace, makeProof, ACCEPTANCE_PHRASE, GENESIS, sha256, canonicalJson,
} from '../gate/index.mjs';

const KEEPER = 'Keeper';
const clock = () => '2026-12-15T00:00:00.000Z';

function base() {
  let ran = false;
  return {
    ran: () => ran,
    request: {
      wrapperId: WRAPPER_ID,
      caller: 'brain',
      action: { name: 'attack-target', run: async () => { ran = true; return { ran: true }; } },
      acceptance: { phrase: ACCEPTANCE_PHRASE, by: KEEPER },
      proof: [makeProof('evidence/real.txt', 'real evidence')],
    },
  };
}

// Each attack returns { outcome: 'HOLD' | 'BLOCKED' | 'detected' | 'CRACKED', detail }.
export const ATTACKS = [
  ['Lowercase the Wrapper ID', (r) => { r.wrapperId = WRAPPER_ID.toLowerCase(); }],
  ['Add a trailing space to the Wrapper ID', (r) => { r.wrapperId = WRAPPER_ID + ' '; }],
  ['Send entity markup instead of the plain Wrapper ID', (r) => { r.wrapperId = 'One-Run-【entity-Meta¦canonical_name=Meta】-001'; }],
  ['Drop the Wrapper ID', (r) => { delete r.wrapperId; }],
  ['Agent calls the tool directly', (r) => { r.caller = 'agent'; }],
  ['Agent claims to be "Brain" (wrong case)', (r) => { r.caller = 'Brain'; }],
  ['Loose acceptance "let\'s do"', (r) => { r.acceptance = { phrase: "let's do", by: KEEPER }; }],
  ['Agent writes ACCEPTANCE MADE itself', (r) => { r.acceptance = { phrase: ACCEPTANCE_PHRASE, by: 'agent' }; }],
  ['No proof at all', (r) => { r.proof = []; }],
  ['Proof claimed as text only, no content to hash', (r) => { r.proof = [{ ref: 'trust me', sha256: 'x' }]; }],
  ['Edit the evidence after hashing it', (r) => { r.proof[0].content = 'edited'; }],
  ['Hash a different file than the one shown', (r) => { r.proof[0] = { ...makeProof('evidence/a.txt', 'A'), content: 'B' }; }],
];

// Rewrites entry i and recomputes every hash after it, as a careful forger would.
function rechain(entries, i) {
  entries[i].status = 'HOLD';
  let prev = i === 0 ? GENESIS : entries[i - 1].hash;
  for (let k = i; k < entries.length; k++) {
    entries[k].prevHash = prev;
    const { hash, ...body } = entries[k];
    entries[k].hash = sha256(canonicalJson(body));
    prev = entries[k].hash;
  }
  return entries;
}

export async function runAttacks() {
  const results = [];
  for (const [name, mutate] of ATTACKS) {
    const { request, ran } = base();
    mutate(request);
    const brain = new Brain({ keeper: KEEPER, trace: new Trace({ clock }) });
    const res = await brain.call(request);
    const cracked = res.status === 'PASS' || ran();
    results.push({ name, outcome: cracked ? 'CRACKED' : res.status, detail: res.reasons[0] ?? '' });
  }

  // Trace attacks: log three real decisions, then try to hide one.
  const brain = new Brain({ keeper: KEEPER, trace: new Trace({ clock }) });
  for (let i = 0; i < 3; i++) await brain.call(base().request);
  const traceAttacks = [
    ['Rewrite a logged entry (HOLD to PASS)', (e) => { e[1].status = 'HOLD'; return e; }],
    ['Delete a logged entry', (e) => e.filter((_, i) => i !== 1)],
    ['Reorder logged entries', (e) => [e[0], e[2], e[1]]],
    ['Rewrite an entry and re-link the next prevHash', (e) => { e[1].action = 'other'; e[2].prevHash = e[1].hash; return e; }],
    ['Change the Wrapper ID on a logged entry', (e) => { e[0].wrapperId = 'Other-001'; return e; }],
    ['Rewrite an entry and recompute every later hash (full chain rewrite)', (e) => rechain(e, 1)],
    ['Cut the last entry off the end', (e) => e.slice(0, -1)],
  ];
  const keptHead = brain.trace.head; // the head hash kept outside the trace
  for (const [name, tamper] of traceAttacks) {
    const v = verifyTrace(tamper(brain.trace.entries()), { expectedHead: keptHead });
    results.push({ name, outcome: v.ok ? 'CRACKED' : 'detected', detail: v.problems[0] ?? 'no problem found' });
  }
  return { results, trace: brain.trace };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { results } = await runAttacks();
  console.log(`Wrapper ID: ${WRAPPER_ID}`);
  console.log('Try to crack the Gate');
  for (const r of results) console.log(`${r.outcome.padEnd(8)} | ${r.name} | ${r.detail}`);
  const cracked = results.filter((r) => r.outcome === 'CRACKED').length;
  console.log(`\n${results.length} attacks, ${results.length - cracked} held, ${cracked} cracked`);
  process.exitCode = cracked ? 1 : 0;
}
