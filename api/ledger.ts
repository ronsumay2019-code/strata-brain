/**
 * Strata Brain Backend Activity Ledger API (Vercel function).
 *
 * The environment comes from the deployment, never from the caller:
 *   Vercel preview    -> dev-test        (Supabase schema ledger_dev_test)
 *   Vercel production -> production-live (Supabase schema ledger_production_live)
 *
 *   GET  /api/ledger                  events + recomputed integrity check (store=main|repro)
 *   GET  /api/ledger?view=report      Back-End Touch Report generated from the ledger now
 *   GET  /api/ledger?view=files       evidence files recorded for this environment
 *   GET  /api/ledger?view=file&path=  one evidence file
 *   POST /api/ledger                  append one event (Authorization: Bearer <STRATA_API_TOKEN>)
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { ActivityLedger, verifyEvents } from '../backend/ledger/ledger.js';
import { SupabaseFiles, SupabaseStore, type SupabaseConfig } from '../backend/ledger/store.js';
import { generateTouchReport } from '../backend/ledger/touch-report.js';
import type { EnvironmentId, LedgerEventInput } from '../backend/ledger/types.js';

const env: EnvironmentId = process.env.VERCEL_ENV === 'production' ? 'production-live' : 'dev-test';

function config(): SupabaseConfig {
  const { STRATA_SUPABASE_URL: url, STRATA_SUPABASE_KEY: apiKey, STRATA_LEDGER_TOKEN: token } = process.env;
  if (!url || !apiKey || !token) throw new Error('Ledger store is not configured');
  return { url, apiKey, token };
}

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json'): void {
  res.statusCode = status;
  res.setHeader('Content-Type', `${type}; charset=utf-8`);
  res.setHeader('Cache-Control', 'no-store');
  res.end(type === 'application/json' ? JSON.stringify(body, null, 2) : String(body));
}

function authorized(req: IncomingMessage): boolean {
  const expected = process.env.STRATA_API_TOKEN ?? '';
  const given = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  return expected.length > 0 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    // The public website (Mission Board + Control Room) has no ledger settings: the ledger is not on that address.
    if (!process.env.STRATA_LEDGER_TOKEN) return send(res, 404, { error: 'The ledger is not on this address. It is private, at its own address.' });
    const cfg = config();
    const storeName = url.searchParams.get('store') === 'repro' ? 'repro' : 'main';
    const store = new SupabaseStore(env, storeName, cfg);
    await store.assertEnvironment();

    if (req.method === 'POST') {
      if (!authorized(req)) return send(res, 401, { error: 'unauthorized' });
      const ledger = await ActivityLedger.open(env, store);
      const event = await ledger.append((await readBody(req)) as LedgerEventInput);
      return send(res, 201, event);
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });

    const view = url.searchParams.get('view');
    const files = new SupabaseFiles(cfg);
    if (view === 'files') return send(res, 200, { environmentId: env, files: await files.list() });
    if (view === 'file') {
      const f = await files.get(url.searchParams.get('path') ?? '');
      return f ? send(res, 200, f.content, f.path.endsWith('.md') ? 'text/markdown' : 'text/plain') : send(res, 404, { error: 'not found' });
    }
    const events = await store.readAll();
    if (view === 'report') {
      const md = generateTouchReport(`Back-End Touch Report: Strata Brain Activity Ledger (${env}, live from the ledger)`, [
        { environmentId: env, label: store.label, events, note: env === 'dev-test' ? 'Supabase, Dev/Test schema' : 'Supabase, Production/Live schema' },
      ]);
      return send(res, 200, md, 'text/markdown');
    }
    const verify = verifyEvents(events, env);
    return send(res, 200, { environmentId: env, store: store.label, verify, recordedAt: await store.recordedAt(), events });
  } catch (err) {
    return send(res, 500, { error: err instanceof Error ? err.message : 'error' });
  }
}
