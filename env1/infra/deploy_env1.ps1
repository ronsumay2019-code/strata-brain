# ENV 1 deploy (strata-brain-env1). Every write below targets ENV 1 only.
# ENV 2 (strata-brain-core, strata_brain.flight_log, manifests/, runs/) is never written.
$ErrorActionPreference = "Stop"
$PROJECT_ID = "curious-ivy-454117-i6"
$REGION     = "asia-southeast1"
$SERVICE    = "strata-brain-env1"
$SA_NAME    = "strata-brain-env1"
$SA         = "$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"
$BUCKET     = "strata-brain-artifacts-$PROJECT_ID"
$BQ_DATASET = "strata_brain_env1"
$BQ_TABLE   = "flight_log"
$IMAGE      = "$REGION-docker.pkg.dev/$PROJECT_ID/strata-brain/strata-brain-env1:$($args[0])"
$SERVICE_URL = "https://strata-brain-env1-806063630635.asia-southeast1.run.app"

# 1. Service account
gcloud iam service-accounts create $SA_NAME --display-name "Strata Brain ENV1 runtime" --project $PROJECT_ID

# 2. BigQuery dataset + 13-field DAY-partitioned table (schema exported from ENV 2, read-only)
bq --project_id=$PROJECT_ID --location=$REGION mk --dataset --description "Strata Brain ENV1 flight log (append-only)" "${PROJECT_ID}:$BQ_DATASET"
bq --project_id=$PROJECT_ID mk --table --time_partitioning_field=event_date --time_partitioning_type=DAY "${PROJECT_ID}:$BQ_DATASET.$BQ_TABLE" infra/bq_schema.json

# 3. Least-privilege IAM for the ENV 1 service account (additive bindings only)
foreach ($s in "RON_SUMAY_UID","GATE_HMAC_KEY","FIREBASE_WEB_CONFIG") {
  gcloud secrets add-iam-policy-binding $s --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor --project $PROJECT_ID
}
gcloud kms keys add-iam-policy-binding strata-gate-hmac --keyring strata-brain-ring --location $REGION --member "serviceAccount:$SA" --role roles/cloudkms.signer --project $PROJECT_ID
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$SA" --role roles/storage.objectUser --condition "expression=resource.name.startsWith('projects/_/buckets/$BUCKET/objects/env1/'),title=env1-prefix-only"
# dataset-level WRITER on strata_brain_env1 only (see infra notes), plus project-level job + Firestore + Vertex
gcloud projects add-iam-policy-binding $PROJECT_ID --member "serviceAccount:$SA" --role roles/bigquery.jobUser --condition None
gcloud projects add-iam-policy-binding $PROJECT_ID --member "serviceAccount:$SA" --role roles/datastore.user --condition None
gcloud projects add-iam-policy-binding $PROJECT_ID --member "serviceAccount:$SA" --role roles/aiplatform.user --condition None

# 4. Build (own image name; ENV 2's strata-brain-core tags are never touched)
gcloud builds submit --tag $IMAGE --project $PROJECT_ID .

# 5. Deploy NEW service strata-brain-env1
gcloud run deploy $SERVICE --image $IMAGE --region $REGION --platform managed --service-account $SA --allow-unauthenticated --min-instances 0 --max-instances 2 --memory 512Mi --cpu 1 --labels env=env1 `
  --set-env-vars "ENV=ENV1,GCP_PROJECT_ID=$PROJECT_ID,GCP_REGION=$REGION,GCS_BUCKET=$BUCKET,GCS_PREFIX=env1/,BQ_DATASET=$BQ_DATASET,BQ_TABLE=$BQ_TABLE,FS_COLLECTION=strata_runs_env1,KMS_KEY_RING=strata-brain-ring,KMS_CRYPTO_KEY=strata-gate-hmac,GEMINI_MODEL=gemini-3-flash-preview,ALLOWED_ORIGINS=$SERVICE_URL" --project $PROJECT_ID

# 6. ENV 2 lock check (read-only)
gcloud run services describe strata-brain-core --region $REGION --format='value(status.latestReadyRevisionName,status.traffic)'
