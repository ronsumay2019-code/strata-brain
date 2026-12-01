/**
 * Where a ledger lives. The ledger logic never changes; only the store does.
 *  - FileStore: a local JSONL file, stamped with its environment (tests, local runs).
 *  - SupabaseStore: Supabase Postgres, one schema per environment, reached only through
 *    token-checked RPC functions. The database itself refuses UPDATE, DELETE and TRUNCATE,
 *    refuses an event for the other environment, and refuses a seq or prevHash that does
 *    not follow the chain head.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EnvironmentId, LedgerEvent } from './types.js';

export interface LedgerStore {
  readonly environmentId: EnvironmentId;
  /** Human-readable location, used as evidence in reports. */
  readonly label: string;
  readAll(): Promise<LedgerEvent[]>;
  /** Append exactly one event. Must fail rather than overwrite. */
  insert(event: LedgerEvent): Promise<void>;
}

export function ledgerFile(dir: string, env: EnvironmentId): string {
  return join(dir, `${env}.ledger.jsonl`);
}

export function parseJsonl(text: string): LedgerEvent[] {
  return text.split('\n').filter((l) => l.length > 0).map((l) => JSON.parse(l) as LedgerEvent);
}

export class FileStore implements LedgerStore {
  readonly file: string;
  readonly label: string;

  constructor(readonly environmentId: EnvironmentId, dir: string, label?: string) {
    mkdirSync(dir, { recursive: true });
    const marker = join(dir, 'ENVIRONMENT');
    if (existsSync(marker)) {
      const stamped = readFileSync(marker, 'utf8').trim();
      if (stamped !== environmentId) {
        throw new Error(`Environment separation: store at ${dir} belongs to ${stamped}, not ${environmentId}`);
      }
    } else {
      writeFileSync(marker, environmentId + '\n', { flag: 'wx' });
    }
    this.file = ledgerFile(dir, environmentId);
    this.label = label ?? this.file;
  }

  async readAll(): Promise<LedgerEvent[]> {
    return existsSync(this.file) ? parseJsonl(readFileSync(this.file, 'utf8')) : [];
  }

  async insert(event: LedgerEvent): Promise<void> {
    appendFileSync(this.file, JSON.stringify(event) + '\n', { flag: 'a' });
  }
}

export interface SupabaseConfig {
  url: string;
  /** Supabase publishable (anon) key. It grants nothing without the environment token. */
  apiKey: string;
  /** Per-environment ledger token. The database maps it to exactly one environment. */
  token: string;
}

export async function supabaseRpc<T>(cfg: SupabaseConfig, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${cfg.url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: cfg.apiKey,
      // Legacy JWT anon keys also go in Authorization; sb_publishable_ keys go in apikey only.
      ...(cfg.apiKey.startsWith('eyJ') ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_token: cfg.token, ...args }),
  });
  const text = await res.text();
  if (!res.ok) {
    let message = text;
    try { message = (JSON.parse(text) as { message?: string }).message ?? text; } catch { /* keep raw */ }
    throw new Error(`Supabase ${fn} failed (${res.status}): ${message}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

export class SupabaseStore implements LedgerStore {
  readonly label: string;

  constructor(readonly environmentId: EnvironmentId, private readonly store: 'main' | 'repro', private readonly cfg: SupabaseConfig) {
    const ref = /https:\/\/([^.]+)\./.exec(cfg.url)?.[1] ?? 'supabase';
    this.label = `supabase:${ref}/${environmentId === 'dev-test' ? 'ledger_dev_test' : 'ledger_production_live'}.events[store=${store}]`;
  }

  /** Confirms the token belongs to this environment before anything is written. */
  async assertEnvironment(): Promise<void> {
    const env = await supabaseRpc<string>(this.cfg, 'strata_whoami', {});
    if (env !== this.environmentId) throw new Error(`Environment separation: token belongs to ${env}, not ${this.environmentId}`);
  }

  async readAll(): Promise<LedgerEvent[]> {
    const rows = await supabaseRpc<(LedgerEvent & { _recordedAt?: string })[]>(this.cfg, 'strata_read', { p_store: this.store });
    // _recordedAt is the database's own clock, kept apart from the chained event body.
    return rows.map(({ _recordedAt, ...event }) => { void _recordedAt; return event as LedgerEvent; });
  }

  async recordedAt(): Promise<Record<string, string>> {
    const rows = await supabaseRpc<(LedgerEvent & { _recordedAt: string })[]>(this.cfg, 'strata_read', { p_store: this.store });
    return Object.fromEntries(rows.map((r) => [r.eventId, r._recordedAt]));
  }

  async insert(event: LedgerEvent): Promise<void> {
    await supabaseRpc(this.cfg, 'strata_append', { p_store: this.store, p_event: event });
  }
}

/** Append-only evidence files (logs, reports) kept next to the environment's ledger. */
export class SupabaseFiles {
  constructor(private readonly cfg: SupabaseConfig) {}
  put(path: string, sha256: string, content: string): Promise<unknown> {
    return supabaseRpc(this.cfg, 'strata_put_file', { p_path: path, p_sha256: sha256, p_content: content });
  }
  get(path: string): Promise<{ path: string; sha256: string; content: string; recordedAt: string } | null> {
    return supabaseRpc(this.cfg, 'strata_get_file', { p_path: path });
  }
  list(): Promise<{ path: string; sha256: string; recordedAt: string }[]> {
    return supabaseRpc(this.cfg, 'strata_list_files', {});
  }
}
