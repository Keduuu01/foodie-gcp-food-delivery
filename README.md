# Foodie — GCP food delivery platform

Foodie is a separate food-delivery application. The existing MindForge Books / e-commerce repository is not modified.

## Architecture

This follows the same serverless GCP pattern as the existing e-commerce project:

- Cloud Run: one Python Flask service serves the React customer app and JSON APIs.
- Firestore: restaurants, menu items, carts and orders.
- Identity Platform: Firebase-compatible ID tokens for protected customer APIs.
- Pub/Sub: asynchronous checkout and order processing.
- SMTP: order confirmation email from the Pub/Sub consumer.
- Private Cloud Storage bucket: frontend files mounted read-only into Cloud Run.
- Artifact Registry: container images.
- Optional API Gateway: public API endpoint.
- Cloud Monitoring: Cloud Run error alerts and dashboard.
- Terraform + GitHub Actions: infrastructure and application deployment.

## Repository layout

- src/: React + TypeScript customer web UI
- backend/: Flask API, token verification, Firestore, Pub/Sub and SMTP
- data/: starter restaurants and menu catalogue
- scripts/seed_firestore.py: starter-data loader
- terraform/: GCP infrastructure
- .github/workflows/: CI, Infra, Deploy and Destroy

## Current status

- Responsive Foodie customer UI: prototype with local browser state.
- Flask API foundation: restaurant/menu discovery, protected cart, checkout event publishing and order history.
- Firestore seed data: starter restaurants and menu items.
- Terraform and GitHub Actions: committed; require GCP bootstrap credentials and an accessible GCP project before deployment.
- Real customer sign-in UI, email OTP, payment gateway, live delivery tracking and restaurant admin portal are not complete.

## Required GitHub Actions configuration

Before running Infra, configure these repository Actions secrets: GCP_PROJECT_ID, GCP_SA_KEY, ALARM_EMAIL, SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD and SMTP_FROM_EMAIL. Configure repository variables BOOTSTRAP_DONE=true and GCP_REGION=us-central1. GCP_SA_KEY must be a service-account JSON key authorized to provision the Terraform resources and deploy Cloud Run. Do not commit this key or any other credentials.

The one-time GCP prerequisites mirror the existing project: enable the required APIs, create a GCS Terraform state bucket named PROJECT_ID-tfstate, create an Artifact Registry Docker repository named foodie, and create a Firestore database named foodie. Then run Infra; Deploy follows a successful Infra run.

## Workflows

1. CI runs TypeScript typecheck and frontend build.
2. Infra runs Terraform after bootstrap configuration is present.
3. Deploy builds the frontend and backend container, uploads frontend files to the private bucket, deploys Cloud Run and seeds Firestore.
4. Destroy requires the exact confirmation word destroy and removes Terraform-managed resources. Bootstrap resources remain.

## Local frontend

Requires Node.js 20+:

    npm install
    npm run dev

## Important limitations

Checkout currently publishes an order event and can send an email. It does not charge a payment method or dispatch a delivery partner. The customer UI is not yet connected to the APIs or Identity Platform. Complete authentication/OTP UI, payment integration, delivery workflows, security review and end-to-end tests before accepting real orders.
