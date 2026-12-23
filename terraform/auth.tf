resource "google_identity_platform_config" "main" {
  sign_in {
    email {
      enabled           = true
      password_required = true
    }
    phone_number {
      enabled = true
    }
  }
}
resource "google_apikeys_key" "web" {
  name         = "${local.name}-web-${random_id.suffix.hex}"
  display_name = "Foodie web"
  restrictions {
    api_targets {
      service = "identitytoolkit.googleapis.com"
    }
    api_targets {
      service = "securetoken.googleapis.com"
    }
  }
}

# Restrict SMS delivery to India and authorize the production Cloud Run host.
sms_region_config {
  allowlist_only {
    allowed_regions = ["IN"]
  }
}
authorized_domains = [
  "localhost",
  "${var.project_id}.firebaseapp.com",
  "foodie-94786227161.us-central1.run.app",
]
