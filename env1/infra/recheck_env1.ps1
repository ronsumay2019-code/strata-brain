# Read-only live re-check of ENV 1 (and ENV 2 revision). Writes nothing to GCP.
$ErrorActionPreference = "Continue"
$B = "gs://strata-brain-artifacts-curious-ivy-454117-i6"
$T = "curious-ivy-454117-i6.strata_brain_env1.flight_log"
"## ENV 1 live re-check $([DateTime]::UtcNow.ToString('o'))"
$tok = gcloud auth print-access-token
$h = @{Authorization = "Bearer $tok"; "x-goog-user-project" = "curious-ivy-454117-i6"}
""; "## 1. Firebase authorized domains (GET)"
(Invoke-RestMethod -Headers $h https://identitytoolkit.googleapis.com/admin/v2/projects/curious-ivy-454117-i6/config).authorizedDomains
""; "## 2. BigQuery $T"
bq query --use_legacy_sql=false --format=csv "SELECT COUNT(*) AS rows_total, COUNT(DISTINCT run_id) AS runs_distinct FROM ``$T``" 2>$null
bq query --use_legacy_sql=false --format=pretty --max_rows=500 "SELECT CAST(event_ts AS STRING) AS ts, run_id, unit_id, unit_type, gate_status, auditor_verdict, latency_ms, event_id, payload_sha256, attestation_sig FROM ``$T`` ORDER BY event_ts" 2>$null
""; "## 3. GCS $B/env1/"
$objs = gsutil ls -r "$B/env1/**" 2>&1
$objs
"runs/ objects: $(@($objs | Where-Object { $_ -like '*/env1/runs/*' }).Count)   manifests/ objects: $(@($objs | Where-Object { $_ -like '*/env1/manifests/*' }).Count)"
""; "## 4. Firestore strata_runs_env1"
$docs = (Invoke-RestMethod -Headers $h "https://firestore.googleapis.com/v1/projects/curious-ivy-454117-i6/databases/(default)/documents/strata_runs_env1?pageSize=100").documents
"documents: $(@($docs).Count)"
$runs = @()
foreach ($d in $docs) {
  $f = $d.fields
  $r = [ordered]@{ run_id = $f.run_id.stringValue; wrap_id = $f.wrap_id.stringValue; job_id = $f.job_id.stringValue; event_id = $f.event_id.stringValue; status = $f.status.stringValue; gate_stage = $f.gate_stage.stringValue; brain = $f.brain.stringValue; rerun_of = $f.rerun_of.stringValue; auditor_verdict = $f.auditor_verdict.stringValue; created_at = $f.created_at.stringValue; payload_sha256 = $f.payload_sha256.stringValue; auditor_note = $f.auditor_note.stringValue; hold_reason = $f.hold_reason.stringValue }
  $runs += [pscustomobject]$r
}
$runs = $runs | Sort-Object created_at
foreach ($r in $runs) { ""; ($r | Format-List | Out-String).Trim() }
""; "## 5. Per-run artifact checks"
foreach ($r in $runs) {
  ""; "### $($r.run_id)  [$($r.status)]"
  "gsutil ls $B/env1/runs/$($r.run_id)/"; gsutil ls "$B/env1/runs/$($r.run_id)/" 2>&1
  "gsutil cat $B/env1/manifests/$($r.run_id)_manifest.json"; gsutil cat "$B/env1/manifests/$($r.run_id)_manifest.json" 2>&1
  if ($r.status -eq "COMMITTED") {
    $proof = (gsutil cat "$B/env1/runs/$($r.run_id)/proof.json") -join "`n" | ConvertFrom-Json
    $m = (gsutil cat "$B/env1/manifests/$($r.run_id)_manifest.json") -join "`n" | ConvertFrom-Json
    "proof.json payload_sha256 == manifest payload_sha256: $($proof.payload_sha256 -eq $m.payload_sha256)"
    "manifest proof_uri == this run's proof.json: $($m.proof_uri -eq "$B/env1/runs/$($r.run_id)/proof.json")"
    "attestation_sig has kms: and hmac: : $($m.attestation_sig -like 'kms:*|hmac:*')"
  }
}
""; "## 5b. latest_committed.json"
gsutil cat "$B/env1/manifests/latest_committed.json" 2>&1
""; "## 7. ENV 2 isolation: rows in strata_brain.flight_log for ENV 1 run IDs"
$ids = ($runs | ForEach-Object { "'$($_.run_id)'" }) -join ","
if ($ids) { bq query --use_legacy_sql=false --format=csv "SELECT COUNT(*) AS env2_rows_for_env1_runs FROM ``curious-ivy-454117-i6.strata_brain.flight_log`` WHERE run_id IN ($ids)" 2>$null } else { "(no ENV 1 run IDs)" }
""; "## ENV 2 revision check"
gcloud run services describe strata-brain-core --region asia-southeast1 --format='value(status.latestReadyRevisionName,status.traffic)'
"## ENV 1 revision"
gcloud run services describe strata-brain-env1 --region asia-southeast1 --format='value(status.latestReadyRevisionName,status.traffic)'
