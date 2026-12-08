"""Read-only: verify ENV 1 manifest vs proof.json vs proposal.json canonical hash.
Usage: python verify_manifest.py <manifest.json> <latest.json> <proof.json> <proposal.json> <run_id>"""
import hashlib, json, sys

man_p, lat_p, proof_p, prop_p, run_id = sys.argv[1:6]
raw_m, raw_l = open(man_p, "rb").read(), open(lat_p, "rb").read()
m, proof, prop = json.loads(raw_m), json.load(open(proof_p, encoding="utf-8")), json.load(open(prop_p, encoding="utf-8"))
keys = ["run_id", "wrap_id", "job_id", "payload_sha256", "attestation_sig", "auditor_verdict", "proof_uri", "committed_at"]
print("manifest keys:", list(m.keys()))
print("exactly the 8 fields, in order:", list(m.keys()) == keys)
print("immutable manifest bytes == latest_committed.json bytes:", raw_m == raw_l, f"(sha256 {hashlib.sha256(raw_m).hexdigest()} vs {hashlib.sha256(raw_l).hexdigest()})")
print("manifest.run_id == run:", m["run_id"] == run_id)
print("manifest.payload_sha256 == proof.json payload_sha256:", m["payload_sha256"] == proof["payload_sha256"])
canon_keys = ["run_id", "wrap_id", "job_id", "actor_uid", "action_lane", "objective", "units", "env", "event_id", "rerun_of", "brain", "brain_call", "acceptance_contract"]
canon = {k: prop[k] for k in canon_keys}
recomputed = hashlib.sha256(json.dumps(canon, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()
print("recomputed canonical sha256 from proposal.json:", recomputed)
print("recomputed == manifest.payload_sha256:", recomputed == m["payload_sha256"])
print("proof_uri points to this run's proof.json:", m["proof_uri"] == f"gs://strata-brain-artifacts-curious-ivy-454117-i6/env1/runs/{run_id}/proof.json")
print("attestation_sig has kms: and |hmac: :", m["attestation_sig"].startswith("kms:") and "|hmac:" in m["attestation_sig"])
print("manifest.attestation_sig == proof.json attestation_sig:", m["attestation_sig"] == proof["attestation_sig"])
print("auditor_verdict PASS:", m["auditor_verdict"] == "PASS", "| proof.json brain:", proof.get("brain"))
print("sha256 of proof.json file bytes:", hashlib.sha256(open(proof_p, "rb").read()).hexdigest(), "(file hash; payload_sha256 is the canonical proposal hash, by design)")
