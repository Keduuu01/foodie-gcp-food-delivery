#!/usr/bin/env bash
# Foodie one-time bootstrap. Run from the repository root in WSL/Linux/macOS.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="Keduuu01/foodie-gcp-food-delivery"
REGION="${REGION:-us-central1}"
SA_NAME="foodie-github-deployer"
AR_REPO="foodie"
for tool in git gh gcloud; do
  command -v "$tool" >/dev/null || { echo "Install $tool first"; exit 1; }
done
gh auth status >/dev/null
read -rp "GCP project ID: " PROJECT_ID
[ -n "$PROJECT_ID" ] || { echo "Project ID is required"; exit 1; }
gcloud config set project "$PROJECT_ID" >/dev/null

read -rp "Monitoring alert email: " ALARM_EMAIL
read -rp "SMTP sender email: " SMTP_USER
read -rsp "SMTP app password: " SMTP_PASSWORD; echo
[ -n "$ALARM_EMAIL" ] && [ -n "$SMTP_USER" ] && [ -n "$SMTP_PASSWORD" ] || {
  echo "Alert email, SMTP sender and app password are required"; exit 1;
}

echo "Enabling Google Cloud APIs..."
gcloud services enable \
  iam.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com \
  run.googleapis.com firestore.googleapis.com pubsub.googleapis.com \
  artifactregistry.googleapis.com identitytoolkit.googleapis.com securetoken.googleapis.com \
  apikeys.googleapis.com monitoring.googleapis.com logging.googleapis.com \
  apigateway.googleapis.com servicemanagement.googleapis.com servicecontrol.googleapis.com \
  storage.googleapis.com --project "$PROJECT_ID"

STATE_BUCKET="$PROJECT_ID-tfstate"
gcloud storage buckets describe "gs://$STATE_BUCKET" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://$STATE_BUCKET" --project "$PROJECT_ID" \
    --location="$REGION" --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update "gs://$STATE_BUCKET" --versioning

gcloud artifacts repositories describe "$AR_REPO" --location="$REGION" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "$AR_REPO" --repository-format=docker \
    --location="$REGION" --project "$PROJECT_ID"

gcloud firestore databases describe --database=foodie --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud firestore databases create --database=foodie --location="$REGION" --project "$PROJECT_ID"

SA_EMAIL="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA_EMAIL" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --display-name="Foodie GitHub Actions deployer" --project "$PROJECT_ID"

if gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA_EMAIL" --role="roles/editor" --quiet >/dev/null 2>&1; then
  echo "Granted project Editor to $SA_EMAIL"
else
  echo "IAM binding denied; checking default Compute Engine service account."
  gcloud iam service-accounts delete "$SA_EMAIL" --project "$PROJECT_ID" --quiet >/dev/null 2>&1 || true
  PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
  SA_EMAIL="$PROJECT_NUMBER-compute@developer.gserviceaccount.com"
  gcloud iam service-accounts describe "$SA_EMAIL" --project "$PROJECT_ID" >/dev/null || {
    echo "Default Compute Engine service account is unavailable."; exit 1;
  }
fi

KEY_FILE="$(mktemp)"
trap 'rm -f "$KEY_FILE"; unset SMTP_PASSWORD' EXIT
gcloud iam service-accounts keys create "$KEY_FILE" --iam-account="$SA_EMAIL" --project "$PROJECT_ID"

# Configure Actions for this existing repository; never print secret values.
gh secret set GCP_PROJECT_ID -R "$REPO" --body "$PROJECT_ID"
gh secret set GCP_SA_KEY -R "$REPO" < "$KEY_FILE"
printf %s "$ALARM_EMAIL" | gh secret set ALARM_EMAIL -R "$REPO"
printf %s smtp.gmail.com | gh secret set SMTP_HOST -R "$REPO"
printf %s 587 | gh secret set SMTP_PORT -R "$REPO"
printf %s "$SMTP_USER" | gh secret set SMTP_USERNAME -R "$REPO"
printf %s "$SMTP_USER" | gh secret set SMTP_FROM_EMAIL -R "$REPO"
printf %s "$SMTP_PASSWORD" | gh secret set SMTP_PASSWORD -R "$REPO"
gh variable set GCP_REGION -R "$REPO" --body "$REGION"
gh variable set ENABLE_API_GATEWAY -R "$REPO" --body "false"
gh variable set BOOTSTRAP_DONE -R "$REPO" --body "true"

git add .
if ! git diff --cached --quiet; then
  git commit -m "Configure Foodie GCP bootstrap"
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
gh auth setup-git
git push -u origin main
echo "Bootstrap complete. Monitor: https://github.com/$REPO/actions"
