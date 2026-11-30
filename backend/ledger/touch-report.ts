/**
 * Back-End Touch Report: generated only from ledger files, never from memory.
 * One section per environment, each ending with its integrity check and its decision.
 */
import { existsSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { verifyLedgerFile } from './ledger';
import type { EnvironmentId, LedgerEvent } from './types';

export interface ReportSource {
  environmentId: EnvironmentId;
  file: string;
  /** Label shown in the report, e.g. "local store, not a deployed server". */
  note: string;
}

const esc = (s: unknown) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const short = (s: string | null) => (s ? (s.length > 24 ? s.slice(0, 22) + '…' : s) : '');

export function generateTouchReport(title: string, sources: ReportSource[], rootDir: string, appendix: string[] = []): string {
  const out: string[] = [];
  const summary: string[] = [];
  const sections: string[] = [];

  for (const src of sources) {
    const verify = verifyLedgerFile(src.file, src.environmentId);
    const events = readEvents(src.file);
    const decision = events.filter((e) => e.action === 'decision.recorded').at(-1);
    const query = events.find((e) => e.action === 'query.registered');
    const rel = relative(rootDir, src.file);
    summary.push(`| ${src.environmentId} | ${esc(query?.queryId)} | ${esc(decision?.acceptanceId)} | ${esc(decision?.runId ?? 'none')} | ${verify.eventCount} | ${verify.status} | **${esc(decision?.detail.decision ?? 'HOLD (no decision)')}** |`);

    const s: string[] = [];
    s.push(`## ${src.environmentId}`, '', `Store: \`${rel}\` (${src.note})`, '');
    if (query) s.push(`Query (verbatim, sha256 \`${short(query.detail.textSha256 as string)}\`):`, '', `> ${esc(query.detail.text)}`, '');

    s.push('### Every event', '', '| # | Time | Action | Actor | Resource | Result | Evidence |', '|---|---|---|---|---|---|---|');
    for (const e of events) {
      s.push(`| ${e.seq} | ${e.timestamp} | ${e.action} | ${esc(e.actorId)} | ${esc(short(e.resourceId))} | ${e.result} | ${esc(short(e.evidenceRef))} |`);
    }

    const touches = events.filter((e) => ['model.call', 'tool.call', 'backend.op', 'run.error', 'run.retry', 'run.interrupted'].includes(e.action));
    s.push('', '### What the run touched', '');
    if (touches.length === 0) s.push('No run events recorded in this environment.');
    for (const t of touches) {
      const cmd = t.detail.command ? `\`${esc(t.detail.command)}\`` : esc(t.resourceId);
      s.push(`- ${t.action} ${cmd}: **${t.result}**${t.detail.summary ? `, ${esc(t.detail.summary)}` : ''}${t.evidenceRef ? ` (evidence \`${esc(t.evidenceRef)}\`)` : ''}`);
    }
    const modelCalls = events.filter((e) => e.action === 'model.call').length;
    s.push(`- Model calls recorded: ${modelCalls}.`);

    const product = events.find((e) => e.action === 'product.recorded');
    if (product) {
      const m = product.detail.manifest as { files: { path: string; sha256: string }[]; sha256: string };
      s.push('', '### Finished Product', '', `Artifact \`${esc(product.detail.artifactId)}\`, version \`${esc(product.detail.version)}\`, location \`${esc(product.detail.location)}\`, manifest sha256 \`${m.sha256}\``, '', '| File | sha256 |', '|---|---|');
      for (const f of m.files) s.push(`| \`${f.path}\` | \`${f.sha256.slice(0, 16)}…\` |`);
    }

    const tests = events.filter((e) => e.action === 'test.repro' || e.action === 'test.provenance');
    if (tests.length) {
      s.push('', '### Tests', '');
      for (const t of tests) {
        s.push(`- **${t.action === 'test.repro' ? 'Repro' : 'Provenance'}: ${t.result === 'success' ? 'PASS' : 'FAIL'}** (evidence \`${esc(t.evidenceRef)}\`)`);
        s.push(`  - Conditions: \`${esc(JSON.stringify(t.detail.conditions))}\``);
        s.push(`  - Expected: \`${esc(JSON.stringify(t.detail.expected))}\``);
        s.push(`  - Actual: \`${esc(JSON.stringify(t.detail.actual))}\``);
      }
    }

    s.push('', '### Integrity check', '', `Recomputed from \`${rel}\`: **${verify.status}**, ${verify.eventCount} events, head \`${verify.headHash}\`.`);
    for (const err of verify.errors) s.push(`- ${esc(err)}`);
    s.push('', '### Decision', '');
    if (decision) {
      s.push(`**${decision.detail.decision}**`, '');
      for (const r of decision.detail.reasons as string[]) s.push(`- ${esc(r)}`);
    } else {
      s.push('**HOLD**: no decision event recorded.');
    }
    sections.push(s.join('\n'));
  }

  out.push(`# ${title}`, '', 'Generated from the ledger files below. Nothing in this report comes from memory.', '');
  out.push('| Environment | Query ID | Acceptance ID | Run ID | Events | Integrity | Decision |', '|---|---|---|---|---|---|---|', ...summary, '');
  out.push(...sections.flatMap((s) => [s, '']));
  out.push(...appendix);
  return out.join('\n').trimEnd() + '\n';
}

function readEvents(file: string): LedgerEvent[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as LedgerEvent);
}
