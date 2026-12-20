# Foodie — Food Delivery Platform

A new, independent food-ordering application inspired by the supplied mobile UI reference. This repository is separate from `serverless-ecommerce-gcp-sandbox`; that project is not modified.

## Product scope

- Mobile-first customer experience with Foodie branding
- Restaurant discovery, category filters and food search
- Menu cards, favourites, cart and checkout foundation
- Authentication UI foundation (email/password and OTP-ready flow)
- GCP-oriented architecture planned for a later implementation phase

## Current implementation

The first milestone is a responsive frontend prototype built with React, TypeScript and Vite. It uses local sample data and browser state only. No real orders, payments, OTP delivery, or cloud resources are created by this frontend yet.

## Run locally

Requirements: Node.js 20+

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Quality checks

```bash
npm run typecheck
npm run build
```

## Repository layout

```text
src/
  components/       Reusable UI components
  data/             Local demo catalogue
  App.tsx           Customer app composition and interactions
  main.tsx          React entry point
  styles.css        Responsive design system
docs/
  ARCHITECTURE.md   Target GCP architecture and delivery phases
.github/workflows/
  ci.yml            Pull-request and push validation
```

## Planned delivery phases

1. Customer UI and local interactions
2. Identity: email OTP, sessions and account recovery
3. Restaurant, catalogue, cart and order APIs
4. GCP deployment, managed database, object storage and secrets
5. Terraform, CI/CD, observability and security hardening

See [Architecture](docs/ARCHITECTURE.md) for the proposed cloud design.

## Security

Never commit credentials, service-account keys, API tokens, real customer data or production environment files. Use GitHub Actions secrets and Google Cloud Workload Identity Federation for CI/CD; avoid long-lived service-account keys.
