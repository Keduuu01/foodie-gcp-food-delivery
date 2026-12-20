resource "google_cloud_run_v2_service" "app" {
  name                = local.name
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,
      client,
      client_version,
    ]
  }

  template {
    execution_environment = "EXECUTION_ENVIRONMENT_GEN2"

    scaling {
      min_instance_count = 1
      max_instance_count = 2
    }

    containers {
      image = var.image

      resources {
        limits   = { cpu = "1", memory = "512Mi" }
        cpu_idle = false
      }

      volume_mounts {
        name       = "frontend"
        mount_path = "/srv/static"
      }

      dynamic "env" {
        for_each = {
          FIRESTORE_DB   = local.name
          PROJECT_ID     = var.project_id
          CHECKOUT_TOPIC = google_pubsub_topic.checkout.id
          ORDERS_SUB     = google_pubsub_subscription.orders.id
          API_KEY        = google_apikeys_key.web.key_string
          SMTP_HOST      = var.smtp_host
          SMTP_PORT      = tostring(var.smtp_port)
          SMTP_USERNAME  = var.smtp_username
          SMTP_PASSWORD  = var.smtp_password
          FROM_EMAIL     = var.smtp_from_email
          FROM_NAME      = "Foodie"
        }
        content {
          name  = env.key
          value = env.value
        }
      }
    }

    volumes {
      name = "frontend"
      gcs {
        bucket    = google_storage_bucket.frontend.name
        read_only = true
      }
    }
  }
}
