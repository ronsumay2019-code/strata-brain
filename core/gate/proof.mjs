// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: proof check. Missing proof = HOLD, not PASS.
// Each proof item names a reference, carries its content, and states the
// SHA-256 of that content. The Gate recomputes the hash; a mismatch holds.
import { sha256 } from './canonical.mjs';

/** Returns a list of reasons the proof fails. An empty list means the proof checks out. */
export function checkProof(proof) {
  if (!Array.isArray(proof) || proof.length === 0) {
    return ['Missing proof: no evidence attached. Missing proof = HOLD, not PASS.'];
  }
  const reasons = [];
  proof.forEach((item, i) => {
    if (!item || typeof item !== 'object') {
      reasons.push(`Proof #${i + 1} is not an evidence item.`);
      return;
    }
    if (typeof item.ref !== 'string' || item.ref.length === 0) {
      reasons.push(`Proof #${i + 1} has no reference.`);
    }
    if (typeof item.content !== 'string') {
      reasons.push(`Proof #${i + 1} (${item.ref ?? 'no ref'}) has no content to check.`);
      return;
    }
    if (typeof item.sha256 !== 'string' || sha256(item.content) !== item.sha256) {
      reasons.push(`Proof #${i + 1} (${item.ref ?? 'no ref'}) hash does not match its content.`);
    }
  });
  return reasons;
}

/** Helper for callers: build a proof item whose hash matches its content. */
export function makeProof(ref, content) {
  return { ref, content, sha256: sha256(content) };
}
