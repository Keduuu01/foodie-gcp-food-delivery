# Foodie GCP architecture

Foodie is a separate food-delivery repository. Its infrastructure layout follows the serverless GCP pattern used by the MindForge Books repository, with Foodie-specific resources and collections.

## Architecture and request flow

1. The React + TypeScript single-page app is built into `dist/`.
2. The deploy workflow uploads the frontend bundle to a private Cloud Storage bucket. Cloud Run mounts that bucket read-only at `/srv/static` and Flask serves the SPA and API routes.
3. Public discovery endpoints read restaurant and menu records from Firestore.
4. Cart and order-history endpoints verify Firebase Identity Platform ID tokens.
5. Checkout reads the stored cart and reloads current item prices and availability from Firestore. It does not trust a browser-provided total.
6. Checkout publishes an event to Pub/Sub. The current subscriber writes the order to Firestore and sends an SMTP confirmation.
7. Cloud Monitoring sends Cloud Run 5xx alerts to the configured email channel.
8. Terraform provisions the runtime resources; GitHub Actions runs CI, Infra and Deploy.

## GCP resources

| Resource | Name / purpose |
|---|---|
| Cloud Run | `foodie` Flask web service |
| Cloud Storage | Private frontend bucket: `PROJECT_ID-foodie-frontend` |
| Firestore | Database `foodie`; collections `restaurants`, `menu_items`, `carts`, `orders` |
| Pub/Sub | Topic `foodie-checkout`, subscription `foodie-orders` |
| Artifact Registry | Docker repository `foodie` |
| Identity Platform | Email/password provider configuration and web API key |
| API Gateway | Optional public API endpoint |
| Cloud Monitoring | Email notification channel, 5xx alert policy and dashboard |
| GCS Terraform backend | Bootstrap bucket `PROJECT_ID-tfstate`, prefix `foodie` |

## CI/CD sequence

- `ci.yml`: TypeScript typecheck/build, Python compile check, Terraform fmt and validate.
- `scripts/bootstrap.sh`: enables APIs, creates long-lived bootstrap resources and configures GitHub Actions secrets/variables.
- `infra.yml`: runs Terraform apply after a push to main or manual dispatch.
- `deploy.yml`: runs only after a successful Infra workflow; builds/pushes the image, uploads frontend files, updates Cloud Run and seeds Firestore.
- `destroy.yml`: requires the exact confirmation input `destroy`; removes Terraform-managed resources. Bootstrap resources are intentionally retained.

## Authentication and secrets

The current bootstrap script follows the same service-account-key pattern as the previous repository's bootstrap script. It stores the JSON key as the repository secret `GCP_SA_KEY`. Workload Identity Federation is the preferred production pattern and should replace the long-lived key before production use.

SMTP credentials are currently passed to Cloud Run through Terraform-managed environment variables. Move them to Secret Manager and configure Cloud Run secret references before production. Never commit credentials or put secrets in Vite-prefixed frontend variables.

## Known implementation gaps (must be addressed before production)

- The customer UI is not wired to Identity Platform sign-in/email OTP or the protected backend APIs.
- The Pub/Sub subscriber currently starts as a daemon thread inside the Cloud Run web process. Cloud Run instance lifecycle and request-driven CPU allocation make this unsuitable as a reliable background worker. Move processing to a dedicated Cloud Run worker or an authenticated Pub/Sub push endpoint.
- Terraform currently provisions the API Gateway configuration but does not explicitly grant its backend service account `roles/run.invoker` on the Cloud Run service. Validate/add this binding in projects where IAM changes are permitted before enabling the gateway.
- Cloud Run runtime permissions for Firestore and Pub/Sub must be granted and tested in the target project. A deployment service account's permissions do not automatically grant the runtime service account those permissions.
- Checkout creates an order request only; no payment gateway, restaurant acceptance workflow, delivery partner dispatch, address validation or live tracking exists.
- Add idempotency at the checkout request boundary, dead-letter handling, rate limiting, structured logging, automated integration tests and security review.
- Training sandboxes may restrict IAM changes, service-account key creation, API enablement, or resource quotas. A successful Terraform plan does not guarantee that every API operation is permitted.

## Local development

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

The frontend is currently a local-state prototype. Backend API tests and full end-to-end authentication/order tests still need to be added.
