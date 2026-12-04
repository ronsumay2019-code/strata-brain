import hashlib, hmac, json
from google.cloud import kms
from app.config import get_settings

ALLOWED_LANES = {"COMMAND", "DATA_READ", "SYSTEM_MUTATION"}


def normalize_directive(raw_objective: str, raw_lane: str) -> tuple[str, str]:
    norm = " ".join(raw_objective.strip().split())
    if len(norm) < 3:
        raise ValueError("HOLD_U02: DIRECTIVE_TOO_SHORT")
    lane = raw_lane.strip().upper()
    if lane not in ALLOWED_LANES:
        raise ValueError(f"HOLD_U04: INVALID_ACTION_LANE ({lane})")
    return norm, lane


def canonical_sha256(payload: dict) -> str:
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def mint_gate_attestation(*, run_id: str, payload_sha256: str, actor_uid: str, decision: str) -> str:
    settings = get_settings()
    if actor_uid != settings.ron_sumay_uid:
        raise ValueError("HOLD_U09: UNAUTHORIZED_SIGNER_UID")
    msg = f"{run_id}|{payload_sha256}|{actor_uid}|{decision}".encode("utf-8")
    kc = kms.KeyManagementServiceClient()
    kv = kc.crypto_key_version_path(settings.project_id, settings.region, settings.kms_key_ring, settings.kms_crypto_key, "1")
    kms_hex = kc.mac_sign(request={"name": kv, "data": msg}).mac.hex()
    hmac_hex = hmac.new(settings.gate_hmac_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"kms:{kms_hex}|hmac:{hmac_hex}"
