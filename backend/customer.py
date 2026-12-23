"""Saved delivery details for the signed-in customer."""
import os, re
from flask import Blueprint, g, jsonify, request
from google.cloud import firestore
from common import login_required
bp = Blueprint("customer", __name__)
db = firestore.Client(database=os.environ["FIRESTORE_DB"])
FIELDS = ("name", "phone", "address", "pincode")

def clean_details(data):
    """Validate delivery details. Returns (details, error_message)."""
    d = {k: str(data.get(k, "")).strip() for k in FIELDS}
    d["phone"] = re.sub(r"[\s-]", "", d["phone"]).removeprefix("+91")
    if not 2 <= len(d["name"]) <= 60: return None, "Enter your name (2-60 characters)"
    if not re.fullmatch(r"[6-9]\d{9}", d["phone"]): return None, "Enter a valid 10-digit mobile number"
    if not 10 <= len(d["address"]) <= 200: return None, "Enter your full delivery address (house, street, area)"
    if not re.fullmatch(r"\d{6}", d["pincode"]): return None, "Enter a valid 6-digit pincode"
    return d, None

@bp.get("/api/profile")
@login_required
def get_profile():
    data = db.collection("users").document(g.user_id).get().to_dict() or {}
    return jsonify(profile={k: data.get(k, "") for k in FIELDS})

@bp.put("/api/profile")
@login_required
def put_profile():
    details, error = clean_details(request.get_json(silent=True) or {})
    if error: return jsonify(message=error), 400
    db.collection("users").document(g.user_id).set(dict(details, email=g.email, updated_at=firestore.SERVER_TIMESTAMP), merge=True)
    return jsonify(profile=details)
