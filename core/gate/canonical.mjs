// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: canonical JSON (sorted keys) and SHA-256 helpers,
// so the same content always gives the same hash.
import { createHash } from 'node:crypto';

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

export function sha256(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex');
}
