#!/usr/bin/env bash
# Foodie one-command setup + deploy.
#   bash scripts/bootstrap.sh            (asks only for Gmail address + app password)
# Optional: PROJECT_ID=... SMTP_USER=... SMTP_PASSWORD=... ALARM_EMAIL=... REGION=...
# It sets up GCP, configures GitHub Actions, runs Infra + Deploy, and prints the live URL.
set -euo pipefail
cd "$(dirname "$0")/.."

REGION="${REGION:-us-central1}"
SA_NAME="foodie-github-deployer"
AR_REPO="foodie"
SERVICE="foodie"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

# MobaXterm/Cygwin runs Unix-style gcloud, which breaks on Windows paths. Use the .cmd launcher.
case "$(uname -s)" in
  CYGWIN*)
    if command -v gcloud.cmd >/dev/null 2>&1; then
      gcloud() {
        local args=() a
        for a in "$@"; do
          case "$a" in /tmp/*|/drives/*|/home/*) a="$(cygpath -w "$a")";; esac
          args+=("$a")
        done
        gcloud.cmd "${args[@]}" | tr -d '\r'
        return "${PIPESTATUS[0]}"
      }
    fi;;
esac

for tool in git gh gcloud curl; do
  command -v "$tool" >/dev/null 2>&1 || die "Install '$tool' first, then run this again."
done

say "Checking logins"
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web
[ -n "$(gcloud auth list --filter=status:ACTIVE --format='value(account)' 2>/dev/null)" ] || gcloud auth login

REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || true)"
[ -n "$REPO" ] || REPO="Keduuu01/foodie-gcp-food-delivery"
echo "GitHub repository: $REPO"

say "Choosing the GCP project"
if [ -z "${PROJECT_ID:-}" ]; then
  mapfile -t PROJECTS < <(gcloud projects list --format='value(projectId)' 2>/dev/null | tr -d '\r' | sed '/^$/d')
  if [ "${#PROJECTS[@]}" -eq 1 ]; then
    PROJECT_ID="${PROJECTS[0]}"
  elif [ "${#PROJECTS[@]}" -gt 1 ]; then
    printf 'Projects you can use:\n'; printf '  %s\n' "${PROJECTS[@]}"
    read -rp "Project ID: " PROJECT_ID
  else
    read -rp "Project ID (copy it from your sandbox page): " PROJECT_ID
  fi
fi
PROJECT_ID="$(printf %s "$PROJECT_ID" | tr -d '[:space:]')"
[ -n "$PROJECT_ID" ] || die "Project ID is required."
gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1 || \
  die "Cannot find project '$PROJECT_ID'. Copy the exact ID from your sandbox page (run: gcloud projects list)."
gcloud config set project "$PROJECT_ID" >/dev/null 2>&1
echo "Using project: $PROJECT_ID"

if [ -z "${SMTP_USER:-}" ]; then read -rp "Gmail address (sends order emails and receives alerts): " SMTP_USER; fi
ALARM_EMAIL="${ALARM_EMAIL:-$SMTP_USER}"
if [ -z "${SMTP_PASSWORD:-}" ]; then read -rsp "Gmail App Password (hidden): " SMTP_PASSWORD; echo; fi
SMTP_PASSWORD="$(printf %s "$SMTP_PASSWORD" | tr -d '[:space:]')"
[ -n "$SMTP_USER" ] && [ -n "$SMTP_PASSWORD" ] || die "Gmail address and app password are required."

say "Enabling Google Cloud APIs"
gcloud services enable \
  iam.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com \
  run.googleapis.com firestore.googleapis.com pubsub.googleapis.com \
  artifactregistry.googleapis.com identitytoolkit.googleapis.com securetoken.googleapis.com \
  apikeys.googleapis.com monitoring.googleapis.com logging.googleapis.com \
  apigateway.googleapis.com servicemanagement.googleapis.com servicecontrol.googleapis.com \
  storage.googleapis.com --project "$PROJECT_ID"

say "Creating state bucket, image repository and database"
STATE_BUCKET="$PROJECT_ID-tfstate"
gcloud storage buckets describe "gs://$STATE_BUCKET" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://$STATE_BUCKET" --project "$PROJECT_ID" \
    --location="$REGION" --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update "gs://$STATE_BUCKET" --versioning >/dev/null

gcloud artifacts repositories describe "$AR_REPO" --location="$REGION" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "$AR_REPO" --repository-format=docker \
    --location="$REGION" --project "$PROJECT_ID"

gcloud firestore databases describe --database=foodie --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud firestore databases create --database=foodie --location="$REGION" --project "$PROJECT_ID" >/dev/null

say "Preparing the deployer account"
SA_EMAIL="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA_EMAIL" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --display-name="Foodie GitHub Actions deployer" --project "$PROJECT_ID" >/dev/null

if gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA_EMAIL" --role="roles/editor" --quiet >/dev/null 2>&1; then
  echo "Granted project Editor to $SA_EMAIL"
else
  echo "IAM binding denied; using the default Compute Engine service account."
  gcloud iam service-accounts delete "$SA_EMAIL" --project "$PROJECT_ID" --quiet >/dev/null 2>&1 || true
  PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)' | tr -d '\r')"
  SA_EMAIL="$PROJECT_NUMBER-compute@developer.gserviceaccount.com"
  gcloud iam service-accounts describe "$SA_EMAIL" --project "$PROJECT_ID" >/dev/null 2>&1 || \
    die "Default Compute Engine service account is unavailable in this project."
fi

KEY_FILE="$(mktemp)"
trap 'rm -f "$KEY_FILE"; unset SMTP_PASSWORD' EXIT
gcloud iam service-accounts keys create "$KEY_FILE" --iam-account="$SA_EMAIL" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  die "This project does not allow service-account keys, so GitHub Actions cannot deploy here."

say "Saving secrets and settings to GitHub"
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
rm -f "$KEY_FILE"

say "Pushing code"
gh auth setup-git >/dev/null 2>&1 || true
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
git add . >/dev/null 2>&1
COMMITTED=0
if ! git diff --cached --quiet; then
  git commit -q -m "Configure Foodie GCP bootstrap"
  COMMITTED=1
fi
git push -u origin main
HEAD_SHA="$(git rev-parse HEAD)"

# Wait for a workflow run to finish. $1 = run id. Prints a dot every poll.
wait_run() {
  local id="$1" status conclusion
  while true; do
    read -r status conclusion < <(gh run view "$id" -R "$REPO" --json status,conclusion -q '.status + " " + (.conclusion // "-")')
    [ "$status" = "completed" ] && break
    printf '.'; sleep 15
  done
  echo
  [ "$conclusion" = "success" ]
}

# Find a run of workflow $1 created for commit $HEAD_SHA (any trigger), waiting up to ~$2 seconds.
find_run() {
  local wf="$1" wait="${2:-60}" id="" t=0
  while [ "$t" -lt "$wait" ]; do
    id="$(gh run list -R "$REPO" --workflow "$wf" --limit 10 --json databaseId,headSha -q ".[] | select(.headSha==\"$HEAD_SHA\") | .databaseId" | head -1)"
    [ -n "$id" ] && { echo "$id"; return 0; }
    sleep 5; t=$((t+5))
  done
  return 1
}

# Start a workflow by hand and return the id of the new run.
dispatch() {
  local wf="$1" before id="" t=0
  before="$(gh run list -R "$REPO" --workflow "$wf" --limit 1 --json databaseId -q '.[0].databaseId' 2>/dev/null || true)"
  gh workflow run "$wf" -R "$REPO" --ref main >/dev/null
  while [ "$t" -lt 60 ]; do
    id="$(gh run list -R "$REPO" --workflow "$wf" --limit 1 --json databaseId -q '.[0].databaseId' 2>/dev/null || true)"
    [ -n "$id" ] && [ "$id" != "$before" ] && { echo "$id"; return 0; }
    sleep 3; t=$((t+3))
  done
  die "Could not start $wf."
}

say "Step 1/2: building cloud infrastructure (about 10 minutes, please wait)"
INFRA_ID=""
[ "$COMMITTED" = "1" ] && INFRA_ID="$(find_run infra.yml 45 || true)"
if [ -z "$INFRA_ID" ]; then INFRA_ID="$(dispatch infra.yml)"; fi
echo "Infra run: https://github.com/$REPO/actions/runs/$INFRA_ID"
if ! wait_run "$INFRA_ID"; then
  echo "---- last lines of the failed step ----"
  gh run view "$INFRA_ID" -R "$REPO" --log-failed 2>/dev/null | tail -40 || true
  die "Infra failed. Fix the error above and run this script again."
fi

say "Step 2/2: building and deploying the app"
# Deploy starts by itself when Infra succeeds; look for a run created after Infra finished.
INFRA_DONE="$(date -u +%s)"
DEPLOY_ID=""; t=0
while [ "$t" -lt 90 ] && [ -z "$DEPLOY_ID" ]; do
  while read -r rid created; do
    ep="$(date -u -d "$created" +%s 2>/dev/null || echo 0)"
    if [ "$ep" -ge $((INFRA_DONE - 300)) ]; then DEPLOY_ID="$rid"; break; fi
  done < <(gh run list -R "$REPO" --workflow deploy.yml --limit 5 --json databaseId,createdAt,event \
            -q '.[] | select(.event=="workflow_run") | "\(.databaseId) \(.createdAt)"' 2>/dev/null || true)
  [ -n "$DEPLOY_ID" ] || { sleep 5; t=$((t+5)); }
done
[ -n "$DEPLOY_ID" ] || DEPLOY_ID="$(dispatch deploy.yml)"
echo "Deploy run: https://github.com/$REPO/actions/runs/$DEPLOY_ID"
if ! wait_run "$DEPLOY_ID"; then
  echo "---- last lines of the failed step ----"
  gh run view "$DEPLOY_ID" -R "$REPO" --log-failed 2>/dev/null | tail -40 || true
  die "Deploy failed. Fix the error above and run this script again."
fi

say "Making the website public"
URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --project "$PROJECT_ID" --format='value(status.url)' | tr -d '\r')"
gcloud run services add-iam-policy-binding "$SERVICE" --region "$REGION" --project "$PROJECT_ID" \
  --member=allUsers --role=roles/run.invoker --quiet >/dev/null 2>&1 || \
gcloud run services update "$SERVICE" --region "$REGION" --project "$PROJECT_ID" \
  --no-invoker-iam-check --quiet >/dev/null 2>&1 || \
echo "Could not make the service public (your project may forbid it)."

CODE=000
for _ in 1 2 3 4 5 6 7 8; do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/restaurants" || true)"
  [ "$CODE" = "200" ] && break
  sleep 10
done

echo
if [ "$CODE" = "200" ]; then
  printf '\033[1;32mFoodie is live!\033[0m\n'
  echo "  Website : $URL"
  echo "  API test: $URL/api/restaurants"
else
  printf '\033[1;33mDeployed, but the URL is not publicly reachable (HTTP %s).\033[0m\n' "$CODE"
  echo "  URL     : $URL"
  echo "  View it : gcloud run services proxy $SERVICE --region $REGION --port 8080"
  echo "            then open http://localhost:8080"
fi
echo "  Actions : https://github.com/$REPO/actions"
