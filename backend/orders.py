"""Idempotent Pub/Sub order persistence and customer order history."""
import os
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify
from google.api_core.exceptions import AlreadyExists
from google.cloud import firestore
from common import login_required
bp = Blueprint("orders", __name__)
orders_ref = firestore.Client(database=os.environ["FIRESTORE_DB"]).collection("orders")

def save_order(event_id, event):
    try:
        orders_ref.document(event_id).create({
            "user_id": event["user_id"], "items": event["items"],
            "total_paise": event["total_paise"], "currency": event["currency"],
            "status": "PLACED", "created_at": datetime.now(timezone.utc)
        })
        return True
    except AlreadyExists:
        return False

@bp.get("/api/orders")
@login_required
def list_orders():
    docs = orders_ref.where("user_id", "==", g.user_id).stream()
    rows = []
    for doc in sorted(docs, key=lambda d: d.to_dict()["created_at"], reverse=True)[:50]:
        row = doc.to_dict()
        row["id"] = doc.id
        row["created_at"] = row["created_at"].isoformat()
        rows.append(row)
    return jsonify(items=rows)
