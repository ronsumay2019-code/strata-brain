# Read-only U11 FAIL analysis. Writes nothing to GCP.
$B = "gs://strata-brain-artifacts-curious-ivy-454117-i6"
$tok = gcloud auth print-access-token
$h = @{Authorization = "Bearer $tok"; "x-goog-user-project" = "curious-ivy-454117-i6"}
function Get-Run($id) { (Invoke-RestMethod -Headers $h "https://firestore.googleapis.com/v1/projects/curious-ivy-454117-i6/databases/(default)/documents/strata_runs_env1/$id").fields }
"## U11 FAIL analysis $([DateTime]::UtcNow.ToString('o'))"
foreach ($id in "run_20261208_084103_7f35bd08", "run_20261207_043118_306da31a") {
  $f = Get-Run $id
  $u = $f.units.mapValue.fields
  $u6 = $u.U06_SYNTHESIZER_BRAIN.stringValue
  ""; "==================== $id"
  "status: $($f.status.stringValue)   brain: $($f.brain.stringValue)   auditor_verdict: $($f.auditor_verdict.stringValue)"
  "payload_sha256: $($f.payload_sha256.stringValue)"
  "objective: $($f.objective.stringValue)"
  "auditor_note (full): $($f.auditor_note.stringValue)"
  "U06 length (chars): $($u6.Length)"
  "U06 contains </html>: $($u6.Contains('</html>'))   ends with: [$($u6.Substring([Math]::Max(0,$u6.Length-20)))]"
  "---- U06 first 300 chars ----"; $u6.Substring(0, [Math]::Min(300, $u6.Length))
  "---- U06 last 400 chars ----"; $u6.Substring([Math]::Max(0, $u6.Length - 400))
  "---- U07_VERIFIER_BRAIN (full) ----"; $u.U07_VERIFIER_BRAIN.stringValue
  "---- U05 length: $($u.U05_PLANNER_BRAIN.stringValue.Length)"
  "---- gsutil ls env1/runs/$id/"; gsutil ls "$B/env1/runs/$id/" 2>&1
  "---- gsutil cat env1/manifests/${id}_manifest.json"; gsutil cat "$B/env1/manifests/${id}_manifest.json" 2>&1
}
""; "---- gsutil ls env1/manifests/"; gsutil ls "$B/env1/manifests/" 2>&1
""; "## ENV 2 revision check"
gcloud run services describe strata-brain-core --region asia-southeast1 --format='value(status.latestReadyRevisionName,status.traffic)'
