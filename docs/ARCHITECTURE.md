# Foodie GCP architecture

Foodie mirrors the serverless deployment pattern in the existing MindForge Books project, adapted to food delivery and isolated in this repository.

## Request and event flow

1. The browser loads the React single-page app from a private Cloud Storage bucket mounted read-only in Cloud Run at /srv/static.
2. A single Flask Cloud Run service serves the UI and JSON APIs.
3. Public discovery APIs read restaurants and menu items from Firestore.
4. Cart and order-history APIs verify Firebase Identity Platform ID tokens.
5. Checkout reloads names, availability and prices from Firestore; browser-supplied totals are not trusted.
6. Checkout publishes an event to Pub/Sub. The subscriber writes the order idempotently to Firestore and sends an SMTP confirmation email.

## Resources

- Cloud Run service: foodie
- Firestore database: foodie; collections restaurants, menu_items, carts and orders
- Pub/Sub topic/subscription: foodie-checkout and foodie-orders
- Private frontend bucket: PROJECT_ID-foodie-frontend
- Artifact Registry repository: foodie
- Identity Platform email/password provider and restricted web API key
- Cloud Monitoring email alert channel and dashboard
- Optional API Gateway

## CI/CD

- ci.yml: frontend TypeScript typecheck and production build
- infra.yml: Terraform apply
- deploy.yml: build/push container, upload frontend assets, update Cloud Run and seed Firestore
- destroy.yml: explicitly confirmed Terraform destroy; bootstrap resources remain

## Production gaps

- Customer-facing sign-in and email OTP flow are not connected to the UI yet.
- No payment gateway is integrated; checkout only accepts an order request.
- SMTP credentials are currently passed through Terraform to Cloud Run. Move runtime secrets to Secret Manager before production.
- Cloud Run service IAM and Pub/Sub subscriber permissions must be validated in the target project; training sandboxes may restrict IAM changes.
- Add address validation, restaurant hours, order state transitions, rate limits, audit logging, dead-letter handling and end-to-end tests.
