// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: one command that produces the proof files.
// Runs the 10 Gate tests and the crack attempts, then writes:
//   core/proof/test-log.txt   (full test output + result line)
//   core/proof/crack-log.txt  (every attack and its outcome + a sample trace)
// Run from the repo root: node core/proof/run-proof.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WRAPPER_ID, sha256 } from '../gate/index.mjs';
import { runAttacks } from '../crack/try-to-crack.mjs';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(CORE, '..');
const now = new Date().toISOString();

// Digest of the code under test, so the log can be matched to the exact files.
function list(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? list(p) : [p];
  });
}
const sources = ['gate', 'tests', 'crack'].flatMap((d) => list(join(CORE, d))).sort();
const sourceLines = sources.map((f) => `${sha256(readFileSync(f, 'utf8'))}  ${relative(ROOT, f)}`);
const sourceDigest = sha256(sourceLines.join('\n'));

// 1. Tests.
const t = spawnSync(process.execPath, ['--test', '--test-reporter=spec', join(CORE, 'tests', 'gate.test.mjs')], {
  cwd: ROOT, encoding: 'utf8',
});
const testOut = (t.stdout + t.stderr).replace(/\x1b\[[0-9;]*m/g, '');
const pass = Number(/ℹ pass (\d+)/.exec(testOut)?.[1] ?? 0);
const fail = Number(/ℹ fail (\d+)/.exec(testOut)?.[1] ?? 0);
const total = Number(/ℹ tests (\d+)/.exec(testOut)?.[1] ?? 0);
const testResult = t.status === 0 && pass === 10 && fail === 0 && total === 10 ? 'PASS 10/10' : `HOLD ${pass}/${total} (exit ${t.status})`;

writeFileSync(join(CORE, 'proof', 'test-log.txt'), [
  `Wrapper ID: ${WRAPPER_ID}`,
  'Strata Brain Core: Gate test log',
  `Run at (UTC): ${now}`,
  `Node: ${process.version}`,
  `Command: node --test --test-reporter=spec core/tests/gate.test.mjs`,
  `Source digest (sha256 of the file list below): ${sourceDigest}`,
  ...sourceLines.map((l) => `  ${l}`),
  '',
  testOut.trimEnd(),
  '',
  `RESULT: ${testResult}`,
  '',
].join('\n'));

// 2. Crack attempts.
const { results, trace } = await runAttacks();
const cracked = results.filter((r) => r.outcome === 'CRACKED').length;
const crackResult = cracked === 0 ? `HELD ${results.length}/${results.length}` : `CRACKED ${cracked}/${results.length}`;
writeFileSync(join(CORE, 'proof', 'crack-log.txt'), [
  `Wrapper ID: ${WRAPPER_ID}`,
  'Strata Brain Core: crack attempt log',
  `Run at (UTC): ${now}`,
  `Node: ${process.version}`,
  'Command: node core/proof/run-proof.mjs (same attacks as node core/crack/try-to-crack.mjs)',
  `Source digest: ${sourceDigest}`,
  '',
  'OUTCOME  | ATTACK | FIRST REASON',
  ...results.map((r) => `${r.outcome.padEnd(8)} | ${r.name} | ${r.detail}`),
  '',
  `RESULT: ${crackResult}`,
  '',
  `Sample trace from the trace attacks (3 PASS decisions, head ${trace.head}):`,
  trace.toJsonl().trimEnd(),
  '',
].join('\n'));

console.log(`Wrapper ID: ${WRAPPER_ID}`);
console.log(`Tests: ${testResult}`);
console.log(`Crack attempts: ${crackResult}`);
console.log(`Source digest: ${sourceDigest}`);
process.exitCode = testResult.startsWith('PASS') && cracked === 0 ? 0 : 1;
