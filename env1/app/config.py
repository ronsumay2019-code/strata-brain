import json, os
from functools import lru_cache
from pydantic import BaseModel
from google.cloud import secretmanager

# ENV 1: isolated twin of ENV 2. Every storage target below is ENV 1 only.
ENV_LABEL = "ENV1"
ENV2_LOCKED_DATASET = "strata_brain"
ENV2_LOCKED_COLLECTION = "strata_runs"

class Settings(BaseModel):
    env: str; project_id: str; region: str; gcs_bucket: str; gcs_prefix: str; bq_dataset: str; bq_table: str
    fs_collection: str; kms_key_ring: str; kms_crypto_key: str; gemini_model: str; allowed_origins: list[str]
    ron_sumay_uid: str; gate_hmac_key: str; firebase_web_config: dict

def _sec(sm, pid: str, sid: str) -> str:
    return sm.access_secret_version(request={"name": f"projects/{pid}/secrets/{sid}/versions/latest"}).payload.data.decode("utf-8").strip()

@lru_cache(maxsize=1)
def get_settings() -> Settings:
    pid = os.getenv("GCP_PROJECT_ID", "curious-ivy-454117-i6")
    reg = os.getenv("GCP_REGION", "asia-southeast1")
    origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:8080").split(",") if o.strip()]
    sm = secretmanager.SecretManagerServiceClient()
    s = Settings(
        env=os.getenv("ENV", ENV_LABEL), project_id=pid, region=reg,
        gcs_bucket=os.getenv("GCS_BUCKET", f"strata-brain-artifacts-{pid}"), gcs_prefix=os.getenv("GCS_PREFIX", "env1/"),
        bq_dataset=os.getenv("BQ_DATASET", "strata_brain_env1"), bq_table=os.getenv("BQ_TABLE", "flight_log"),
        fs_collection=os.getenv("FS_COLLECTION", "strata_runs_env1"),
        kms_key_ring=os.getenv("KMS_KEY_RING", "strata-brain-ring"), kms_crypto_key=os.getenv("KMS_CRYPTO_KEY", "strata-gate-hmac"),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3-flash-preview"), allowed_origins=origins,
        ron_sumay_uid=_sec(sm, pid, "RON_SUMAY_UID"), gate_hmac_key=_sec(sm, pid, "GATE_HMAC_KEY"),
        firebase_web_config=json.loads(_sec(sm, pid, "FIREBASE_WEB_CONFIG")),
    )
    # Isolation guard: ENV 1 refuses to start if any target points at ENV 2.
    if s.env != ENV_LABEL or s.gcs_prefix != "env1/" or s.bq_dataset == ENV2_LOCKED_DATASET or s.fs_collection == ENV2_LOCKED_COLLECTION:
        raise RuntimeError("HOLD_ENV1: ISOLATION_GUARD_TRIPPED (config points outside ENV 1)")
    return s
