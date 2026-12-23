# Foodie: serverless food delivery on GCP

Foodie is a food-delivery application built with React, Flask and Google Cloud. It is maintained in a separate repository; the existing MindForge Books / e-commerce repository is not changed.

## Architecture

```mermaid
flowchart LR
  U[Customer] --> GW[API Gateway optional] --> R[Cloud Run: foodie]
  U -. sign in .-> IDP[Identity Platform]
  R --> FS[(Firestore: restaurants, menu, carts, orders)]
  R --> PS[Pub/Sub checkout] --> R
  R --> SMTP[SMTP order email]
  GCS[(Private frontend bucket)] --> R
  R --> MON[Cloud Monitoring] --> ADMIN[Alert email]
  AR[(Artifact Registry)] --> R
  TF[Terraform + GitHub Actions] --> R
```

## How it works

| Step | Where it runs | What it does |
|---|---|---|
| 1. Bootstrap | **VS Code terminal** (`scripts/bootstrap.sh`) | One-time GCP setup, state bucket, Artifact Registry, Firestore and GitHub Actions configuration |
| 2. Infra | **GitHub Actions** (`infra.yml`) | Terraform creates Cloud Run, private frontend bucket, Identity Platform, Pub/Sub, API Gateway (optional) and Monitoring |
| 3. Deploy | **GitHub Actions** (`deploy.yml`) | Builds the app, pushes the container, uploads frontend assets and seeds Firestore |

Complete these steps in order. Infra checks that bootstrap has been completed. Deploy starts only after Infra succeeds.

---

## Before you start (one time on your computer)

1. Open this repository in VS Code. On Windows, use a **WSL Ubuntu** terminal to avoid shell line-ending issues.
2. Install `git`, [GitHub CLI `gh`](https://cli.github.com/) and [Google Cloud CLI `gcloud`](https://cloud.google.com/sdk/docs/install).
3. Authenticate:
   ```bash
   gh auth login
   gcloud auth login
   ```
4. Make sure your Google Cloud project has billing enabled and that your account can enable APIs, create service accounts/keys, and grant IAM roles. Some Pluralsight training sandboxes restrict these operations.
5. Have your GCP **project ID**, monitoring alert email, and SMTP sender email plus app password ready. For Gmail, use a Google App Password; do not use your normal account password.
6. Open a terminal at the repository root.

## Step 1: Bootstrap (VS Code terminal)

Run:

```bash
bash scripts/bootstrap.sh
```

The script asks for:
- GCP project ID
- Alert recipient email
- SMTP sender email
- SMTP app password (hidden while typing)

It then:
1. Enables the required Google Cloud APIs.
2. Creates the Terraform state bucket (`PROJECT_ID-tfstate`), Artifact Registry repository (`foodie`) and Firestore database (`foodie`) if missing.
3. Creates a GitHub Actions deployer service account and grants project Editor where permitted; if IAM changes are blocked, it tries the default Compute Engine service account.
4. Creates a service-account JSON key and stores it as the GitHub Actions secret `GCP_SA_KEY`.
5. Configures GitHub Actions secrets and variables for this repository.
6. Pushes the bootstrap commit to `main`, starting Infra.

**Credential warning:** the bootstrap flow uses a long-lived service-account key because that is the credential pattern used in the previous repository's bootstrap workflow. Workload Identity Federation is preferable for production because it avoids storing a service-account key. Protect the GitHub repository and rotate/delete the key if it is exposed.

If the script reports that IAM changes are restricted, the fallback service account must already have the permissions required by Terraform and deployment. A successful key creation alone does not prove that it has sufficient permissions.

## Step 2: Infra (GitHub Actions)

No manual command is required after Bootstrap.

1. Open [Foodie Actions](https://github.com/Keduuu01/foodie-gcp-food-delivery/actions).
2. Open the **Infra** run and wait for it to finish.
3. Review the workflow summary for the Cloud Run service, frontend bucket and optional API Gateway URL.

If Infra fails, open the failed step and resolve that error before deploying. You can rerun Infra from Actions after correcting the configuration.

## Step 3: Deploy (GitHub Actions)

After Infra succeeds, **Deploy** runs automatically. It:
1. Installs frontend dependencies and builds the React application.
2. Builds the backend container and pushes it to Artifact Registry.
3. Uploads the built frontend to the private Cloud Storage bucket.
4. Updates the Cloud Run service to the new container image.
5. Seeds restaurants and menu items into Firestore.

Check the Deploy workflow summary for the Cloud Run URL.

## Open Foodie

If API Gateway is enabled, use the public URL shown in the Infra workflow summary.

Without API Gateway, Cloud Run is IAM-protected. From an authenticated terminal:

```bash
gcloud run services proxy foodie --region us-central1 --port 8080
```

Then open [http://localhost:8080](http://localhost:8080).

## Repository layout

| Path | Purpose |
|---|---|
| `src/` | React + TypeScript customer interface |
| `backend/` | Flask API, token verification, Firestore, Pub/Sub and SMTP |
| `data/` | Starter restaurants and menu (13 dishes, 4 kitchens) |
| `scripts/` | Firestore seed and bootstrap scripts |
| `terraform/` | GCP infrastructure as code |
| `.github/workflows/` | CI, Infra, Deploy and Destroy workflows |
| `docs/ARCHITECTURE.md` | Architecture notes and known production gaps |

## Local frontend development

Requires Node.js 20 or newer:

```bash
npm install
npm run dev
```

Run validation:

```bash
npm run typecheck
npm run build
```

The local UI currently uses sample browser-side state. It is not yet an end-to-end connected customer application.

## What works today

- **Accounts:** customers create an account or sign in with email and password (Identity Platform). Password reset by email is included.
- **Menu:** restaurants and dishes load live from Firestore, with search, category, kitchen and sort filters.
- **Bag:** works for guests and is saved to the customer's account after sign-in.
- **Checkout:** delivery details are validated and saved for next time; prices are recalculated on the server; delivery is Rs 29 (free above Rs 499); payment is cash on delivery.
- **Orders:** each order is stored in Firestore, shows live status (placed, confirmed, preparing, on the way, delivered) and sends a confirmation email by SMTP through Pub/Sub.

## Known limitations

- Kitchen and rider steps are simulated by elapsed time; there is no restaurant portal or real dispatch yet.
- No online payment yet (cash on delivery only), and no email verification step.
- The Pub/Sub consumer runs as a background thread in the Cloud Run web process. Move it to a dedicated worker before production traffic.
- SMTP credentials are passed to Cloud Run as environment variables. Move them to Secret Manager before production.
- Training sandboxes may block some IAM bindings.

## Change something later

| You changed | What to do |
|---|---|
| Frontend, backend or seed data | Commit and push to `main`; CI validates changes. Run Infra, then Deploy, to release. |
| Terraform | Commit and push to `main`, then run **Infra**. Deploy follows a successful Infra run. |
| SMTP credentials | Update the matching GitHub Actions secrets under Settings → Secrets and variables → Actions, then rerun Infra and Deploy. |
| GCP region | Update the `GCP_REGION` repository variable and ensure bootstrap resources exist in that region. |

## Remove Foodie infrastructure

Open Actions → **Destroy** → Run workflow. Enter exactly `destroy` when prompted. This removes Terraform-managed resources. The bootstrap state bucket, Artifact Registry repository, Firestore database and bootstrap service account are intentionally outside the Terraform stack and remain.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Install git/gh/gcloud first` | Install the missing CLI and reopen the terminal. |
| `gh auth status` fails | Run `gh auth login`. |
| Bootstrap cannot enable APIs | Check project billing and API enablement permissions. |
| Bootstrap cannot create a service-account key | The sandbox may block key creation; this current key-based workflow cannot proceed without an approved alternative such as WIF. |
| Infra says bootstrap is incomplete | Check `BOOTSTRAP_DONE`, `GCP_PROJECT_ID` and `GCP_SA_KEY` in repository Actions settings. |
| Infra cannot find the state bucket | Rerun bootstrap with the correct project ID and region. |
| Artifact Registry or Firestore database missing | Rerun bootstrap and verify the selected project. |
| Deploy did not start | Infra must complete successfully on `main`; inspect the Infra run first. |
| Cloud Run returns permission errors | Verify the deployer and Cloud Run runtime service-account IAM permissions. |
| Windows shell reports `\\r` errors | Use WSL Ubuntu and LF line endings. |
