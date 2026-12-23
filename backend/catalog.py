"""Restaurant and menu discovery backed by Firestore, plus public web config."""
import os
from flask import Blueprint, jsonify, request
from google.cloud import firestore
from common import DELIVERY_FEE_PAISE, FREE_DELIVERY_ABOVE_PAISE
bp = Blueprint("catalog", __name__)
db = firestore.Client(database=os.environ["FIRESTORE_DB"])

@bp.get("/api/config")
def config():
    # The web API key is meant to be public; it is restricted to the sign-in APIs.
    return jsonify(
        apiKey=os.environ.get("API_KEY", ""),
        projectId=os.environ["PROJECT_ID"],
        deliveryFeePaise=DELIVERY_FEE_PAISE,
        freeDeliveryAbovePaise=FREE_DELIVERY_ABOVE_PAISE,
    )

@bp.get("/api/restaurants")
def restaurants():
    docs = db.collection("restaurants").stream()
    rows = [dict(d.to_dict(), id=d.id) for d in docs]
    q = request.args.get("q", "").strip().lower()
    if q:
        rows = [r for r in rows if q in r.get("name", "").lower() or q in r.get("cuisine", "").lower()]
    return jsonify(items=rows)

@bp.get("/api/menu")
def menu():
    query = db.collection("menu_items")
    category = request.args.get("category")
    if category:
        query = query.where("category", "==", category)
    rows = [dict(d.to_dict(), id=d.id) for d in query.stream()]
    q = request.args.get("q", "").strip().lower()
    if q:
        rows = [r for r in rows if q in r.get("name", "").lower() or q in r.get("description", "").lower()]
    return jsonify(items=rows)
