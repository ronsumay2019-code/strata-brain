// Repo-wide scan for anything that looks like a key, token, password or credential.
// Scans every file git would commit (tracked + untracked, minus .gitignore).
// Run with: npm run scan:secrets   (exits non-zero if anything is found)

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { extname } from "node:path";
import { SECRET_PATTERNS, highEntropyRuns } from "./secret-patterns";

const BINARY = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".pdf"]);
const FORBIDDEN_FILES = [/(^|\/)\.env(\..*)?$/, /\.pem$/, /\.key$/, /(^|\/)\.npmrc$/, /id_rsa/, /\.p12$/, /\.pfx$/];

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

const findings: string[] = [];
let scanned = 0;
for (const f of files) {
  if (FORBIDDEN_FILES.some((re) => re.test(f)) && !f.endsWith(".env.example")) findings.push(`${f}: forbidden file type`);
  if (BINARY.has(extname(f).toLowerCase())) continue;
  try {
    if (!statSync(f).isFile()) continue;
  } catch {
    continue; // deleted in working tree
  }
  const text = readFileSync(f, "utf8");
  scanned++;
  text.split("\n").forEach((line, i) => {
    // Skip the self-describing pattern definitions and lockfile integrity hashes.
    if (f === "scripts/secret-patterns.ts" || f === "scripts/scan-secrets.ts") return;
    if (f.endsWith("package-lock.json") && /"(integrity|resolved)":/.test(line)) return;
    for (const p of SECRET_PATTERNS) if (p.re.test(line)) findings.push(`${f}:${i + 1}: ${p.name}`);
    for (const run of highEntropyRuns(line)) findings.push(`${f}:${i + 1}: high-entropy string (${run.length} chars)`);
  });
}

console.log(`scan:secrets  files listed: ${files.length}, text files scanned: ${scanned}`);
if (findings.length) {
  console.log(`FOUND ${findings.length} possible secret(s):`);
  for (const x of findings) console.log("  - " + x);
  process.exit(1);
}
console.log("No secret-like content found.");
