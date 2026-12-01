/**
 * Re-verify every committed local ledger store:
 *  - recompute each hash chain;
 *  - recompute each recorded product manifest from the files at the git commit named in the
 *    product version (so later edits to backend/ledger do not erase older proofs), and say
 *    whether the files on disk today still match.
 * Exit 1 on any chain FAIL or any product that does not match its own commit.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256 } from '../backend/ledger/canonical.js';
import { verifyLedgerFile } from '../backend/ledger/ledger.js';
import { productManifest } from '../backend/ledger/lifecycle.js';
import type { EnvironmentId, LedgerEvent } from '../backend/ledger/types.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STORES = join(ROOT, 'docs', 'ledger-proof', 'stores');
let failed = false;

function manifestAtCommit(commit: string, paths: string[]): string | null {
  try {
    const files = [...paths].sort().map((path) => ({
      path, sha256: sha256(execFileSync('git', ['show', `${commit}:${path}`], { cwd: ROOT, maxBuffer: 1 << 26 })),
    }));
    return sha256(canonicalJson(files));
  } catch {
    return null;
  }
}

if (!existsSync(STORES)) {
  console.log('No stores yet. Run npm run ledger:run first.');
  process.exit(1);
}
for (const name of readdirSync(STORES).sort()) {
  const dir = join(STORES, name);
  const env = readFileSync(join(dir, 'ENVIRONMENT'), 'utf8').trim() as EnvironmentId;
  const file = join(dir, `${env}.ledger.jsonl`);
  const v = verifyLedgerFile(file, env);
  console.log(`${name} (${env}): chain ${v.status}, ${v.eventCount} events, head ${v.headHash.slice(0, 16)}…`);
  for (const e of v.errors) console.log(`  - ${e}`);
  if (v.status !== 'PASS') failed = true;

  const events = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as LedgerEvent);
  for (const p of events.filter((e) => e.action === 'product.recorded')) {
    const m = p.detail.manifest as { files: { path: string }[]; sha256: string };
    const paths = m.files.map((f) => f.path);
    const commit = String(p.detail.version).split('+')[1];
    const atCommit = commit ? manifestAtCommit(commit, paths) : null;
    let today = 'missing files';
    try { today = productManifest(ROOT, paths).sha256; } catch { /* reported below */ }
    const ok = atCommit === m.sha256;
    console.log(`  product ${p.detail.version} (run ${p.runId}): ${ok ? `MATCHES commit ${commit}` : `DOES NOT MATCH commit ${commit}`}; files on disk today ${today === m.sha256 ? 'unchanged' : 'have changed since'}`);
    if (!ok) failed = true;
  }
}
console.log(failed ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(failed ? 1 : 0);
