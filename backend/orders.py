"""Order history, live status and idempotent order-confirmation email claims."""
import os
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify
from google.cloud import firestore
from common import login_required
bp = Blueprint("orders", __name__)
db = firestore.Client(database=os.environ["FIRESTORE_DB"])
orders_ref = db.collection("orders")
MAX_EMAIL_ATTEMPTS = 5

# (minutes since order, status). The kitchen and rider steps are simulated until real partners exist.
STAGES = [(0, "PLACED"), (1, "CONFIRMED"), (3, "PREPARING"), (12, "OUT_FOR_DELIVERY"), (25, "DELIVERED")]

def live_status(created_at, now=None):
    now = now or datetime.now(timezone.utc)
    minutes = max(0.0, (now - created_at).total_seconds() / 60)
    step = max(i for i, (start, _) in enumerate(STAGES) if minutes >= start)
    return STAGES[step][1], step, max(0, round(STAGES[-1][0] - minutes))

def public_order(doc):
    row = doc.to_dict()
    status, step, eta = live_status(row["created_at"])
    row.update(id=doc.id, status=status, status_step=step, eta_minutes=eta,
               created_at=row["created_at"].isoformat())
    row.pop("user_id", None)
    return row

@bp.get("/api/orders")
@login_required
def list_orders():
    docs = orders_ref.where("user_id", "==", g.user_id).stream()
    docs = sorted(docs, key=lambda d: d.to_dict()["created_at"], reverse=True)[:50]
    return jsonify(items=[public_order(d) for d in docs])

@firestore.transactional
def _claim(txn, ref):
    row = ref.get(transaction=txn).to_dict() or {}
    attempts = int(row.get("email_attempts", 0))
    if not row or row.get("email_sent") or attempts >= MAX_EMAIL_ATTEMPTS:
        return False
    txn.update(ref, {"email_attempts": attempts + 1})
    return True

def claim_email(order_id):
    """True when this worker should send the confirmation email for the order."""
    return _claim(db.transaction(), orders_ref.document(order_id))

def mark_email_sent(order_id):
    orders_ref.document(order_id).update({"email_sent": True})
