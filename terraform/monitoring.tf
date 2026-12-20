resource "google_monitoring_notification_channel" "email" {
  display_name = "Foodie alerts"
  type         = "email"
  labels       = { email_address = var.alarm_email }
}
resource "google_monitoring_alert_policy" "errors" {
  display_name          = "Foodie - Cloud Run 5xx errors"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = "Cloud Run 5xx errors"
    condition_threshold {
      filter          = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_count\" AND metric.labels.response_code_class=\"5xx\""
      comparison      = "COMPARISON_GT"
      threshold_value = 4
      duration        = "0s"
      aggregations {
        alignment_period   = "300s"
        per_series_aligner = "ALIGN_DELTA"
      }
    }
  }
}
resource "google_monitoring_dashboard" "main" {
  dashboard_json = jsonencode({
    displayName = "Foodie"
    gridLayout = {
      columns = "1"
      widgets = [{
        title = "Cloud Run requests"
        xyChart = {
          dataSets = [{
            timeSeriesQuery = {
              timeSeriesFilter = {
                filter = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_count\""
                aggregation = {
                  alignmentPeriod  = "300s"
                  perSeriesAligner = "ALIGN_DELTA"
                }
              }
            }
          }]
        }
      }]
    }
  })
}
