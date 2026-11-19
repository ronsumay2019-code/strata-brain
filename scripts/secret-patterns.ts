// Patterns for things that look like keys, tokens, passwords or credentials.
// Shared by scripts/validate-data.ts (payload check) and scripts/scan-secrets.ts (repo-wide scan).

export interface SecretPattern {
  name: string;
  re: RegExp;
}

export const SECRET_PATTERNS: SecretPattern[] = [
  { name: "AWS access key id", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { name: "GitHub fine-grained token", re: /\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { name: "sk- style API key", re: /\bsk-[A-Za-z0-9_-]{16,}/ },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: "Bearer token", re: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}/ },
  { name: "Credentials in URL", re: /[a-z][a-z0-9+.-]*:\/\/[^\s:@/'"]+:[^\s@/'"]+@/i },
  {
    name: "Secret assignment",
    re: /\b(api[_-]?key|secret|token|passw(or)?d|pwd|client[_-]?secret|access[_-]?key)["']?\s*[:=]\s*["'][^"'\s]{6,}["']/i,
  },
  { name: "npm auth token", re: /_authToken\s*=/ },
];

/** Shannon entropy in bits per character. */
export function entropy(s: string): number {
  const freq = new Map<string, number>();
  for (const ch of s) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of freq.values()) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

/** Long random-looking strings (likely keys) that do not match a named pattern. */
export function highEntropyRuns(line: string): string[] {
  const runs = line.match(/[A-Za-z0-9+/_=-]{32,}/g) ?? [];
  return runs.filter((r) => {
    if (/^[a-z-]+$/.test(r) || /^[A-Z_]+$/.test(r)) return false; // plain words / constants
    // Paths and slugs ("evidence://Q-1042/verifier-3/outbound-log") are made of short
    // segments; keys are long unbroken runs. Only flag runs with a segment of 24+ chars.
    const longestSegment = Math.max(...r.split(/[/_.-]/).map((s) => s.length));
    if (longestSegment < 24) return false;
    const hasDigit = /\d/.test(r);
    const hasUpper = /[A-Z]/.test(r);
    const hasLower = /[a-z]/.test(r);
    return hasDigit && hasUpper && hasLower && entropy(r) > 4.2;
  });
}

/** Returns the names of every secret-like pattern found in the text. */
export function findSecrets(text: string): string[] {
  const hits: string[] = [];
  for (const p of SECRET_PATTERNS) if (p.re.test(text)) hits.push(p.name);
  if (highEntropyRuns(text).length > 0) hits.push("High-entropy string");
  return hits;
}
