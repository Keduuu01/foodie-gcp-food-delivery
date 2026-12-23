"""User cart, checkout and order creation."""
import json, os, uuid
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from google.cloud import firestore, pubsub_v1
from common import delivery_fee, login_required
from customer import clean_details
bp = Blueprint("cart", __name__)
db = firestore.Client(database=os.environ["FIRESTORE_DB"])
publisher = pubsub_v1.PublisherClient()
topic = os.environ["CHECKOUT_TOPIC"]
def ref():
    return db.collection("carts").document(g.user_id)

@bp.get("/api/cart")
@login_required
def get_cart():
    return jsonify(items=(ref().get().to_dict() or {}).get("items", []))

@bp.put("/api/cart")
@login_required
def put_cart():
    items = (request.get_json(silent=True) or {}).get("items", [])
    if not isinstance(items, list) or len(items) > 50:
        return jsonify(message="Invalid cart"), 400
    clean = []
    for row in items:
        try:
            product_id, qty = str(row["product_id"]), int(row["qty"])
            if qty < 1 or qty > 20: raise ValueError()
            clean.append({"product_id": product_id, "qty": qty})
        except (KeyError, TypeError, ValueError):
            return jsonify(message="Invalid cart item"), 400
    ref().set({"items": clean, "expire_at": datetime.now(timezone.utc) + timedelta(days=7)})
    return jsonify(items=clean)

@bp.post("/api/cart/checkout")
@login_required
def checkout():
    details, error = clean_details(request.get_json(silent=True) or {})
    if error: return jsonify(message=error), 400
    stored = (ref().get().to_dict() or {}).get("items", [])
    lines, subtotal, restaurant_ids = [], 0, set()
    for row in stored:
        doc = db.collection("menu_items").document(row["product_id"]).get()
        if not doc.exists: continue
        item = doc.to_dict()
        if not item.get("available", True): continue
        restaurant = db.collection("restaurants").document(item.get("restaurant_id", "")).get()
        if restaurant.exists and not restaurant.to_dict().get("is_open", True):
            return jsonify(message=f"{restaurant.to_dict()['name']} is closed right now. Remove its items to continue."), 409
        qty = int(row["qty"])
        if qty < 1 or qty > 20:
            return jsonify(message="Cart quantities must be between 1 and 20"), 400
        restaurant_ids.add(item.get("restaurant_id", ""))
        lines.append({"product_id": doc.id, "name": item["name"], "price_paise": int(item["price_paise"]),
                      "qty": qty, "image": item.get("image", "")})
        subtotal += int(item["price_paise"]) * qty
    if not lines: return jsonify(message="Your cart is empty or its items are no longer available"), 400
    if len(restaurant_ids) > 1:
        return jsonify(message="Please order from one restaurant at a time. Remove items from other restaurants to continue."), 409
    fee = delivery_fee(subtotal)
    order_id = "FD" + uuid.uuid4().hex[:8].upper()
    order = {"user_id": g.user_id, "email": g.email, "items": lines, "subtotal_paise": subtotal,
             "delivery_fee_paise": fee, "total_paise": subtotal + fee, "currency": "INR",
             "payment": "CASH_ON_DELIVERY", "address": details, "status": "PLACED",
             "email_sent": False, "email_attempts": 0, "created_at": datetime.now(timezone.utc)}
    db.collection("orders").document(order_id).set(order)
    db.collection("users").document(g.user_id).set(dict(details, email=g.email), merge=True)
    ref().delete()
    event = dict(order, order_id=order_id)
    event.pop("created_at"); event.pop("user_id")
    try:
        publisher.publish(topic, json.dumps(event).encode()).result(timeout=10)
    except Exception as exc:  # the order is already saved; only the email is affected
        print(f"Publish failed for {order_id}: {type(exc).__name__}: {exc}")
    return jsonify(order_id=order_id, subtotal_paise=subtotal, delivery_fee_paise=fee,
                   total_paise=subtotal + fee, currency="INR", email=g.email, eta_minutes=25), 201
