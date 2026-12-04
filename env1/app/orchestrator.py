import hashlib, json, time, urllib.error, urllib.request, uuid
from datetime import datetime, timezone
import google.auth
from google.auth.transport.requests import Request as GoogleAuthRequest
from google.cloud import firestore
from app.brain_router import BRAIN_INSTRUCTIONS, route_brain
from app.config import get_settings
from app.flight_log import publish_gcs_manifest, record_flight_event, store_gcs_artifact
from app.gate import canonical_sha256, mint_gate_attestation, normalize_directive


def _gemini_generate(prompt: str, system_instruction: str) -> str:
    settings = get_settings()
    payload = json.dumps({"systemInstruction": {"parts": [{"text": system_instruction}]}, "contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048}}).encode("utf-8")
    creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
    creds.refresh(GoogleAuthRequest())
    errors = []
    for loc, model in (("global", settings.gemini_model), ("global", "gemini-3.1-flash-lite-preview"), ("global", "gemini-3-pro-preview")):
        host = "aiplatform.googleapis.com" if loc == "global" else f"{loc}-aiplatform.googleapis.com"
        v_url = f"https://{host}/v1/projects/{settings.project_id}/locations/{loc}/publishers/google/models/{model}:generateContent"
        v_req = urllib.request.Request(v_url, data=payload, headers={"Content-Type": "application/json", "Authorization": f"Bearer {creds.token}"}, method="POST")
        try:
            with urllib.request.urlopen(v_req, timeout=45) as resp:
                cands = json.loads(resp.read().decode("utf-8")).get("candidates") or []
                if cands:
                    txt = "".join(p.get("text", "") for p in cands[0].get("content", {}).get("parts", [])).strip()
                    if txt:
                        return txt
        except urllib.error.HTTPError as exc:
            errors.append(f"Vertex:{exc.code}@{loc}/{model}: {exc.read().decode('utf-8', errors='ignore')[:160]}")
        except Exception as exc:
            errors.append(f"VertexERR@{loc}/{model}: {exc}")
    raise RuntimeError(" | ".join(errors))


def _ms(t0: float) -> int:
    return int((time.perf_counter() - t0) * 1000)


def execute_phase_one(*, actor_uid: str, objective: str, action_lane: str, wrap_id: str | None = None, rerun_of: str | None = None) -> dict:
    """U01..U08. A RE-RUN enters here too (fresh run_id/job_id/event_id, same wrap_id), always from U01."""
    t0 = time.perf_counter()
    settings = get_settings()
    db = firestore.Client(project=settings.project_id)
    runs = db.collection(settings.fs_collection)
    norm_obj, lane = normalize_directive(objective, action_lane)  # U02 + U04 lane check
    run_id = f"run_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}"
    wrap_id = wrap_id or f"wrap_{run_id[-8:]}"
    job_id, event_id = f"job_{uuid.uuid4().hex[:8]}", str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    acceptance = {"accepted_query": norm_obj, "accepted_query_sha256": hashlib.sha256(norm_obj.encode("utf-8")).hexdigest(), "signer_uid": actor_uid}
    ids = {"env": settings.env, "run_id": run_id, "wrap_id": wrap_id, "job_id": job_id, "event_id": event_id, "rerun_of": rerun_of}
    # U01: founder session accepted (UID lock enforced at the API boundary before this call).
    record_flight_event(event_id=event_id, run_id=run_id, actor_uid=actor_uid, unit_id="U01_AUTH_GUARD", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="ACCEPTED", payload_sha256=acceptance["accepted_query_sha256"], latency_ms=_ms(t0))
    prior = len(list(runs.limit(5).stream()))  # U03 context
    # U04: Domain Brain Router. Called FIRST, before any execution unit.
    route = route_brain(norm_obj)
    brain_event_id = str(uuid.uuid4())
    brain_call = {**ids, "brain": route["brain"], "brain_event_id": brain_event_id, "acceptance_contract": acceptance, "route": route}
    brain_sha = canonical_sha256(brain_call)
    if route["brain"] is None:
        record_flight_event(event_id=brain_event_id, run_id=run_id, actor_uid=actor_uid, unit_id="U04_DOMAIN_BRAIN_ROUTER", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="HOLD", payload_sha256=brain_sha, auditor_verdict="NO_BRAIN_MATCHED", latency_ms=_ms(t0))
        held = {**ids, "actor_uid": actor_uid, "action_lane": lane, "objective": norm_obj, "brain": None, "brain_call": brain_call, "acceptance_contract": acceptance, "payload_sha256": brain_sha, "status": "HOLD", "gate_stage": "HOLD", "hold_reason": "No Brain matched", "created_at": created_at}
        runs.document(run_id).set(held)  # no execution, no proposal, no proof, no manifest
        return held
    record_flight_event(event_id=brain_event_id, run_id=run_id, actor_uid=actor_uid, unit_id="U04_DOMAIN_BRAIN_ROUTER", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="BRAIN_ROUTED", payload_sha256=brain_sha, auditor_verdict=route["brain"], latency_ms=_ms(t0))
    bi = BRAIN_INSTRUCTIONS[route["brain"]]
    contract_txt = f"Wrap ID: {wrap_id}\nJob ID: {job_id}\nEvent ID: {event_id}\nAcceptance Contract: query_sha256={acceptance['accepted_query_sha256']} signer_uid={actor_uid}"
    plan = _gemini_generate(f"{contract_txt}\nLane: {lane}\nPrior runs: {prior}\nObjective: {norm_obj}", f"{bi} You are U05_PLANNER_BRAIN inside Strata Brain Build 2. Produce a concise 3-step deterministic execution plan in numbered steps. No preamble.")
    synth = _gemini_generate(f"{contract_txt}\nObjective: {norm_obj}\nApproved 3-Step Plan:\n{plan}", f"{bi} You are U06_SYNTHESIZER_BRAIN inside Strata Brain Build 2. Draft the exact proposed deliverable strictly adhering to the 3-step plan. No preamble.")
    verif = _gemini_generate(f"Objective: {norm_obj}\nDraft Deliverable:\n{synth}", f"{bi} You are U07_VERIFIER_BRAIN. Evaluate draft for hallucinations, policy risks, or missing constraints. Start strictly with 'VERIFIED:' or 'FLAGGED:' followed by one crisp sentence.")
    canon = {"run_id": run_id, "wrap_id": wrap_id, "job_id": job_id, "actor_uid": actor_uid, "action_lane": lane, "objective": norm_obj, "units": {"U05_PLANNER_BRAIN": plan, "U06_SYNTHESIZER_BRAIN": synth, "U07_VERIFIER_BRAIN": verif},
             "env": settings.env, "event_id": event_id, "rerun_of": rerun_of, "brain": route["brain"], "brain_call": brain_call, "acceptance_contract": acceptance}
    h = canonical_sha256(canon)
    bundle = {**canon, "payload_sha256": h, "status": "PENDING_APPROVAL", "gate_stage": "BUILDING", "created_at": created_at}
    bundle["artifact_uri"] = store_gcs_artifact(run_id, "proposal.json", bundle)
    runs.document(run_id).set(bundle)
    row = record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U08_GATE_CHALLENGE", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="PENDING_APPROVAL", payload_sha256=h, latency_ms=_ms(t0))
    bundle["flight_event_id"] = row["event_id"]
    return bundle


def execute_phase_two(*, actor_uid: str, run_id: str, decision: str) -> dict:
    t0 = time.perf_counter()
    settings = get_settings()
    db = firestore.Client(project=settings.project_id)
    doc_ref = db.collection(settings.fs_collection).document(run_id)
    snap = doc_ref.get()
    if not snap.exists: raise ValueError(f"HOLD_U08: RUN_NOT_FOUND ({run_id})")
    rd = snap.to_dict()
    if rd.get("status") != "PENDING_APPROVAL": raise ValueError(f"HOLD_U08: INVALID_GATE_STATE ({rd.get('status')})")
    if not rd.get("brain"): raise ValueError("HOLD_U04: No Brain matched")
    dec = decision.strip().upper()
    if dec not in ("APPROVE", "REJECT"): raise ValueError("HOLD_U09: DECISION_MUST_BE_APPROVE_OR_REJECT")
    h, lane = rd["payload_sha256"], rd["action_lane"]
    sig = mint_gate_attestation(run_id=run_id, payload_sha256=h, actor_uid=actor_uid, decision=dec)  # U09 (fresh signature, never copied)
    if dec == "REJECT":
        ts = datetime.now(timezone.utc).isoformat()
        doc_ref.update({"status": "REJECTED", "gate_stage": "HOLD", "attestation_sig": sig, "auditor_verdict": "SKIPPED_REJECTED", "resolved_at": ts})
        row = record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U09_CRYPTO_ATTESTOR", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="REJECTED", payload_sha256=h, attestation_sig=sig, auditor_verdict="SKIPPED_REJECTED", latency_ms=_ms(t0))
        return {**rd, "status": "REJECTED", "gate_stage": "HOLD", "attestation_sig": sig, "auditor_verdict": "SKIPPED_REJECTED", "resolved_at": ts, "u09_latency_ms": row["latency_ms"], "flight_event_id": row["event_id"]}
    record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U09_CRYPTO_ATTESTOR", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="APPROVED_SIGNED", payload_sha256=h, attestation_sig=sig, latency_ms=_ms(t0))
    aud = _gemini_generate(f"Run ID: {run_id}\nLane: {lane}\nBrain: {rd['brain']}\nSHA256: {h}\nSig: {sig}\nObjective: {rd['objective']}\nDeliverable:\n{rd['units']['U06_SYNTHESIZER_BRAIN']}", "You are U11_AUDITOR_BRAIN, an isolated compliance auditor. Verify deliverable alignment, zero unsafe side effects, and valid signature. Begin strictly with 'PASS:' or 'FAIL:' followed by one concise sentence.")
    verd = "PASS" if aud.upper().startswith("PASS:") else "FAIL"
    ts = datetime.now(timezone.utc).isoformat()
    row = record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U11_AUDITOR_BRAIN", unit_type="GEMINI_AUDITOR", action_lane=lane, gate_status="APPROVED_SIGNED", payload_sha256=h, attestation_sig=sig, auditor_verdict=verd, latency_ms=_ms(t0))
    if verd != "PASS":
        doc_ref.update({"status": "HALTED_BY_AUDITOR", "gate_stage": "HOLD", "attestation_sig": sig, "auditor_verdict": verd, "auditor_note": aud, "resolved_at": ts})
        return {**rd, "status": "HALTED_BY_AUDITOR", "gate_stage": "HOLD", "attestation_sig": sig, "auditor_verdict": verd, "auditor_note": aud, "resolved_at": ts, "flight_event_id": row["event_id"]}
    # U10_STATE_COMMIT: only after APPROVE + dual KMS/HMAC APPROVED_SIGNED + auditor PASS.
    if not (dec == "APPROVE" and sig.startswith("kms:") and "|hmac:" in sig and verd == "PASS"):
        raise ValueError("HOLD_U10: COMMIT_PRECONDITIONS_NOT_MET")
    proof = {"run_id": run_id, "wrap_id": rd.get("wrap_id"), "job_id": rd.get("job_id"), "event_id": rd.get("event_id"), "env": settings.env, "rerun_of": rd.get("rerun_of"), "brain": rd.get("brain"), "brain_call": rd.get("brain_call"), "acceptance_contract": rd.get("acceptance_contract"), "actor_uid": actor_uid, "action_lane": lane, "objective": rd["objective"], "payload_sha256": h, "gate_status": "APPROVED_SIGNED", "attestation_sig": sig, "auditor_verdict": verd, "auditor_note": aud, "status": "COMMITTED", "gate_stage": "DONE", "created_at": rd.get("created_at"), "committed_at": ts, "units": rd["units"], "deliverable": rd["units"]["U06_SYNTHESIZER_BRAIN"]}
    puri = store_gcs_artifact(run_id, "proof.json", proof)
    proof["proof_uri"] = puri; proof["artifact_uri"] = rd.get("artifact_uri", puri)
    manifest = {"run_id": run_id, "wrap_id": rd.get("wrap_id"), "job_id": rd.get("job_id"), "payload_sha256": h, "attestation_sig": sig, "auditor_verdict": verd, "proof_uri": puri, "committed_at": ts}
    m_uri, latest_uri = publish_gcs_manifest(manifest)
    proof["manifest_uri"] = m_uri; proof["latest_manifest_uri"] = latest_uri
    doc_ref.update({"status": "COMMITTED", "gate_stage": "DONE", "attestation_sig": sig, "auditor_verdict": verd, "auditor_note": aud, "proof_uri": puri, "manifest_uri": m_uri, "resolved_at": ts})
    record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U10_STATE_COMMIT", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="APPROVED_SIGNED", payload_sha256=h, attestation_sig=sig, auditor_verdict=verd, latency_ms=_ms(t0))
    row = record_flight_event(run_id=run_id, actor_uid=actor_uid, unit_id="U12_FLIGHT_LOG", unit_type="DETERMINISTIC_CODE", action_lane=lane, gate_status="COMMITTED", payload_sha256=h, attestation_sig=sig, auditor_verdict=verd, latency_ms=_ms(t0))
    proof["flight_event_id"] = row["event_id"]
    return proof


def execute_rerun(*, actor_uid: str, wrap_id: str, source_run_id: str) -> dict:
    """RE-RUN: reads only the source run's accepted query + lane. Never its signature, never its proof.json."""
    settings = get_settings()
    db = firestore.Client(project=settings.project_id)
    snap = db.collection(settings.fs_collection).document(source_run_id).get()
    if not snap.exists: raise ValueError(f"HOLD_RERUN: SOURCE_RUN_NOT_FOUND ({source_run_id})")
    src = snap.to_dict()
    if src.get("wrap_id") != wrap_id: raise ValueError("HOLD_RERUN: WRAP_ID_MISMATCH")
    return execute_phase_one(actor_uid=actor_uid, objective=src["objective"], action_lane=src["action_lane"], wrap_id=wrap_id, rerun_of=source_run_id)
