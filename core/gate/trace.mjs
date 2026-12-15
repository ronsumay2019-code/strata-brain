// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: the trace. Append-only and hash-chained.
// Every entry carries the hash of the entry before it, so an edit, a
// deletion or a reordering breaks the chain and verifyTrace() reports it.
// A trace you cannot hide.
import { canonicalJson, sha256 } from './canonical.mjs';
import { WRAPPER_ID } from './wrapper.mjs';

export const GENESIS = '0'.repeat(64);

function hashEntry(entry) {
  const { hash, ...body } = entry;
  return sha256(canonicalJson(body));
}

export class Trace {
  #entries = [];
  #clock;

  constructor({ clock = () => new Date().toISOString() } = {}) {
    this.#clock = clock;
  }

  /** Append one record. There is no update or delete method. */
  append(record) {
    const prevHash = this.#entries.length ? this.#entries[this.#entries.length - 1].hash : GENESIS;
    const entry = {
      seq: this.#entries.length + 1,
      at: this.#clock(),
      wrapperId: WRAPPER_ID,
      ...structuredClone(record),
      prevHash,
    };
    entry.hash = hashEntry(entry);
    this.#entries.push(Object.freeze(entry));
    return structuredClone(entry);
  }

  /** Copies of the entries; changing them never changes the trace itself. */
  entries() {
    return this.#entries.map((e) => structuredClone(e));
  }

  get length() {
    return this.#entries.length;
  }

  get head() {
    return this.#entries.length ? this.#entries[this.#entries.length - 1].hash : GENESIS;
  }

  toJsonl() {
    return this.#entries.map((e) => canonicalJson(e)).join('\n') + (this.#entries.length ? '\n' : '');
  }
}

/**
 * Check a list of trace entries. Returns { ok, problems }.
 * Limit: someone who rewrites an entry AND recomputes every later hash makes
 * a chain that is consistent with itself. To catch that, pass expectedHead:
 * the head hash you kept somewhere else (for example in release notes).
 */
export function verifyTrace(entries, { expectedHead } = {}) {
  const problems = [];
  let prev = GENESIS;
  entries.forEach((e, i) => {
    const n = i + 1;
    if (e.seq !== n) problems.push(`Entry ${n}: sequence is ${e.seq}, expected ${n} (deleted or reordered).`);
    if (e.wrapperId !== WRAPPER_ID) problems.push(`Entry ${n}: Wrapper ID is not ${WRAPPER_ID}.`);
    if (e.prevHash !== prev) problems.push(`Entry ${n}: chain broken (prevHash does not match entry ${n - 1}).`);
    if (hashEntry(e) !== e.hash) problems.push(`Entry ${n}: content was changed after it was logged.`);
    prev = e.hash;
  });
  if (expectedHead !== undefined && prev !== expectedHead) {
    problems.push(`Head hash ${prev} does not match the kept head ${expectedHead} (the chain was rewritten or cut).`);
  }
  return { ok: problems.length === 0, problems };
}
