/**
 * Re-verify every committed ledger store: recompute each hash chain and each recorded
 * product manifest against the files on disk. Exit 1 on any FAIL.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLedgerFile } from '../backend/ledger/ledger';
import { productManifest } from '../backend/ledger/lifecycle';
import type { EnvironmentId, LedgerEvent } from '../backend/ledger/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STORES = join(ROOT, 'docs', 'ledger-proof', 'stores');
let failed = false;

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
    let now = 'missing files';
    try { now = productManifest(ROOT, m.files.map((f) => f.path)).sha256; } catch { /* reported below */ }
    const same = now === m.sha256;
    console.log(`  product ${p.detail.version} (run ${p.runId}): ${same ? 'MATCHES files on disk' : 'CHANGED since recorded'}`);
    if (!same) failed = true;
  }
}
console.log(failed ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(failed ? 1 : 0);
