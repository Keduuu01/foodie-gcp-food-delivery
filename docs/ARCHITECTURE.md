# Foodie — Target Architecture

## Design principles

- Keep the customer web experience independent from the existing e-commerce repository.
- Start with a small, testable service boundary; avoid premature microservices.
- Keep secrets out of source control and use managed identity wherever possible.
- Provision cloud infrastructure with Terraform and deploy through GitHub Actions.

## Proposed GCP architecture

```text
Customer browser
      |
 HTTPS / Cloud Load Balancing
      |
 Cloud Run (web frontend / API)
      |
      +---- Cloud SQL (PostgreSQL)
      +---- Cloud Storage (food and restaurant media)
      +---- Secret Manager (runtime secrets)
      +---- Cloud Tasks / Pub/Sub (asynchronous order events)
      +---- Cloud Logging & Monitoring

GitHub Actions
      |
 Workload Identity Federation
      |
 Artifact Registry -> Cloud Run
Terraform -> GCP infrastructure
```

This is a target design, not a deployed environment. Final service selection, region, sizing and estimated costs must be reviewed before provisioning.

## Initial domain boundaries

- Identity: registration, email OTP verification, sessions and profile
- Discovery: restaurants, categories, menus and search
- Cart: item quantities, pricing validation and delivery address
- Orders: order lifecycle, status history and notifications
- Operations: restaurant availability and menu management

## Data model (initial)

- users
- restaurants
- restaurant_hours
- menu_categories
- menu_items
- delivery_addresses
- carts / cart_items
- orders / order_items
- order_status_events

Money should be stored as integer minor units (paise) with an explicit currency. The server must calculate prices and totals; never trust totals supplied by the browser.

## Security requirements

- Email OTPs must be short-lived, single-use, rate-limited and stored as hashes.
- Enforce authorization on every user-owned resource.
- Validate prices, item availability, delivery zones and order state server-side.
- Store secrets in Secret Manager; CI should authenticate with Workload Identity Federation.
- Add audit logs for administrative actions and sensitive order state changes.
- Do not store payment-card data; use a compliant payment provider if payments are added.

## Delivery roadmap

1. Responsive customer frontend prototype (current repository milestone).
2. API contract and database migrations.
3. Identity and email OTP.
4. Restaurant/menu and cart/order APIs.
5. GCP infrastructure and deployment automation.
6. Monitoring, security review, tests and production readiness.
