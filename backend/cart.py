"""User cart and checkout event publisher."""
import json, os
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from google.cloud import firestore, pubsub_v1
from common import login_required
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
    stored = (ref().get().to_dict() or {}).get("items", [])
    lines, total = [], 0
    for row in stored:
        doc = db.collection("menu_items").document(row["product_id"]).get()
        if not doc.exists: continue
        item = doc.to_dict()
        qty = int(row["qty"])
        if not item.get("available", True): continue
        lines.append({"product_id": doc.id, "name": item["name"], "price_paise": int(item["price_paise"]), "qty": qty})
        total += int(item["price_paise"]) * qty
    if not lines: return jsonify(message="Cart is empty or unavailable"), 400
    event = {"user_id": g.user_id, "email": g.email, "items": lines, "total_paise": total, "currency": "INR"}
    publisher.publish(topic, json.dumps(event).encode()).result(timeout=10)
    ref().delete()
    return jsonify(message="Order accepted", total_paise=total, currency="INR"), 202
