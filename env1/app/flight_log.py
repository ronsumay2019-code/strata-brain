import json, uuid
from datetime import datetime, timezone
from google.cloud import bigquery, storage
from app.config import get_settings


def record_flight_event(*, run_id: str, actor_uid: str, unit_id: str, unit_type: str, action_lane: str, gate_status: str, payload_sha256: str, latency_ms: int, attestation_sig: str | None = None, auditor_verdict: str | None = None, event_id: str | None = None) -> dict:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    row = {"event_id": event_id or str(uuid.uuid4()), "event_date": now.strftime("%Y-%m-%d"), "event_ts": now.isoformat(), "run_id": run_id, "actor_uid": actor_uid, "unit_id": unit_id, "unit_type": unit_type, "action_lane": action_lane, "gate_status": gate_status, "payload_sha256": payload_sha256, "attestation_sig": attestation_sig, "auditor_verdict": auditor_verdict, "latency_ms": max(0, int(latency_ms))}
    bq = bigquery.Client(project=settings.project_id)
    errors = bq.insert_rows_json(f"{settings.project_id}.{settings.bq_dataset}.{settings.bq_table}", [row])
    if errors:
        raise RuntimeError(f"BigQuery flight_log insert failed: {errors}")
    return row


def store_gcs_artifact(run_id: str, filename: str, content: dict) -> str:
    settings = get_settings()
    bucket = storage.Client(project=settings.project_id).bucket(settings.gcs_bucket)
    blob_path = f"{settings.gcs_prefix}runs/{run_id}/{filename}"
    # Immutable: each run's proposal.json / proof.json is written once and never overwritten.
    bucket.blob(blob_path).upload_from_string(json.dumps(content, indent=2, ensure_ascii=False), content_type="application/json", if_generation_match=0)
    return f"gs://{settings.gcs_bucket}/{blob_path}"


def publish_gcs_manifest(manifest: dict) -> tuple[str, str]:
    settings = get_settings()
    bucket = storage.Client(project=settings.project_id).bucket(settings.gcs_bucket)
    body = json.dumps(manifest, indent=2, ensure_ascii=False)
    imm_path = f"{settings.gcs_prefix}manifests/{manifest['run_id']}_manifest.json"
    lat_path = f"{settings.gcs_prefix}manifests/latest_committed.json"
    bucket.blob(imm_path).upload_from_string(body, content_type="application/json", if_generation_match=0)
    bucket.blob(lat_path).upload_from_string(body, content_type="application/json")
    return f"gs://{settings.gcs_bucket}/{imm_path}", f"gs://{settings.gcs_bucket}/{lat_path}"


def fetch_flight_logs(limit: int = 25, run_id: str | None = None) -> list[dict]:
    settings = get_settings()
    bq = bigquery.Client(project=settings.project_id)
    where = "WHERE run_id = @run_id" if run_id else ""
    query = f"SELECT event_id, CAST(event_date AS STRING) AS event_date, CAST(event_ts AS STRING) AS event_ts, run_id, actor_uid, unit_id, unit_type, action_lane, gate_status, payload_sha256, attestation_sig, auditor_verdict, latency_ms FROM `{settings.project_id}.{settings.bq_dataset}.{settings.bq_table}` {where} ORDER BY event_ts DESC LIMIT @limit"
    params = [bigquery.ScalarQueryParameter("limit", "INT64", limit)]
    if run_id:
        params.append(bigquery.ScalarQueryParameter("run_id", "STRING", run_id))
    return [dict(r.items()) for r in bq.query(query, job_config=bigquery.QueryJobConfig(query_parameters=params)).result()]
