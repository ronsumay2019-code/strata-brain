# Read-only formal proof capture (Steps 1-3). Writes nothing to GCP.
param([string]$Rej = "run_20261208_083825_0fbe23fb", [string]$App = "run_20261208_085134_82c47795")
$B = "gs://strata-brain-artifacts-curious-ivy-454117-i6"
$T = "curious-ivy-454117-i6.strata_brain_env1.flight_log"
$PY = "C:\Users\DELL\AppData\Local\Google\Cloud SDK\google-cloud-sdk\platform\bundledpython\python.exe"
$W = "C:\Users\DELL\Desktop\strata-env1\proof\raw"; New-Item -ItemType Directory -Force $W | Out-Null
$tok = gcloud auth print-access-token
$h = @{Authorization = "Bearer $tok"; "x-goog-user-project" = "curious-ivy-454117-i6"}
function Show-Doc($id) {
  $f = (Invoke-RestMethod -Headers $h "https://firestore.googleapis.com/v1/projects/curious-ivy-454117-i6/databases/(default)/documents/strata_runs_env1/$id").fields
  [pscustomobject][ordered]@{ run_id = $f.run_id.stringValue; wrap_id = $f.wrap_id.stringValue; job_id = $f.job_id.stringValue; event_id = $f.event_id.stringValue; status = $f.status.stringValue; gate_stage = $f.gate_stage.stringValue; brain = $f.brain.stringValue; rerun_of = $f.rerun_of.stringValue; objective = $f.objective.stringValue; payload_sha256 = $f.payload_sha256.stringValue; attestation_sig = $f.attestation_sig.stringValue; auditor_verdict = $f.auditor_verdict.stringValue; created_at = $f.created_at.stringValue; resolved_at = $f.resolved_at.stringValue } | Format-List | Out-String
}
function Show-Rows($id) { bq query --use_legacy_sql=false --format=pretty "SELECT CAST(event_ts AS STRING) AS ts, unit_id, unit_type, gate_status, auditor_verdict, latency_ms, event_id, payload_sha256, attestation_sig FROM ``$T`` WHERE run_id='$id' ORDER BY event_ts" 2>$null }
"## ENV 1 formal proofs $([DateTime]::UtcNow.ToString('o'))"
""; "################ STEP 1: REJECTED $Rej"
Show-Doc $Rej; Show-Rows $Rej
"gsutil ls $B/env1/runs/$Rej/"; gsutil ls "$B/env1/runs/$Rej/" 2>&1
"gsutil cat $B/env1/manifests/${Rej}_manifest.json"; gsutil cat "$B/env1/manifests/${Rej}_manifest.json" 2>&1
""; "################ STEP 2: APPROVED $App"
Show-Doc $App; Show-Rows $App
"gsutil ls $B/env1/runs/$App/"; gsutil ls "$B/env1/runs/$App/" 2>&1
gsutil -q cp "$B/env1/manifests/${App}_manifest.json" "$W\${App}_manifest.json"
gsutil -q cp "$B/env1/manifests/latest_committed.json" "$W\latest_committed.json"
gsutil -q cp "$B/env1/runs/$App/proof.json" "$W\${App}_proof.json"
gsutil -q cp "$B/env1/runs/$App/proposal.json" "$W\${App}_proposal.json"
"gsutil cat $B/env1/manifests/${App}_manifest.json"; gsutil cat "$B/env1/manifests/${App}_manifest.json"
""; "gsutil cat $B/env1/manifests/latest_committed.json"; gsutil cat "$B/env1/manifests/latest_committed.json"
""; "---- field checks"
& $PY -I C:\Users\DELL\Desktop\strata-env1\verify_manifest.py "$W\${App}_manifest.json" "$W\latest_committed.json" "$W\${App}_proof.json" "$W\${App}_proposal.json" $App
""; "################ STEP 3: RE-RUN of $App"
$docs = (Invoke-RestMethod -Headers $h "https://firestore.googleapis.com/v1/projects/curious-ivy-454117-i6/databases/(default)/documents/strata_runs_env1?pageSize=200").documents
$re = $docs | Where-Object { $_.fields.rerun_of.stringValue -eq $App } | ForEach-Object { $_.fields.run_id.stringValue }
if (-not $re) { "No run with rerun_of=$App yet." }
foreach ($r in $re) {
  Show-Doc $r; Show-Rows $r
  "gsutil ls $B/env1/runs/$r/"; gsutil ls "$B/env1/runs/$r/" 2>&1
}
""; "################ ALL ENV 1 runs (Firestore)"
$all = $docs | ForEach-Object { $_.fields } | Sort-Object { $_.created_at.stringValue }
$all | ForEach-Object { "{0}  {1,-18} wrap={2} job={3} brain={4} rerun_of={5}" -f $_.run_id.stringValue, $_.status.stringValue, $_.wrap_id.stringValue, $_.job_id.stringValue, $_.brain.stringValue, $_.rerun_of.stringValue }
$ids = ($all | ForEach-Object { "'$($_.run_id.stringValue)'" }) -join ","
""; "## strata_brain.flight_log (ENV 2) rows for all ENV 1 run IDs"
bq query --use_legacy_sql=false --format=csv "SELECT COUNT(*) AS env2_rows_for_env1_runs FROM ``curious-ivy-454117-i6.strata_brain.flight_log`` WHERE run_id IN ($ids)" 2>$null
""; "## ENV 2 revision check"
gcloud run services describe strata-brain-core --region asia-southeast1 --format='value(status.latestReadyRevisionName,status.traffic)'
