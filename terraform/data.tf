locals {
  name = "foodie"
}
resource "random_id" "suffix" {
  byte_length = 3
}
resource "google_firestore_field" "cart_ttl" {
  database   = local.name
  collection = "carts"
  field      = "expire_at"
  ttl_config {}
}
