"""Firebase Identity Platform token verification shared by protected APIs."""
import os
from functools import wraps
from flask import g, jsonify, request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

_http = google_requests.Request()

DELIVERY_FEE_PAISE = 2900
FREE_DELIVERY_ABOVE_PAISE = 49900

def delivery_fee(subtotal_paise):
    return 0 if subtotal_paise >= FREE_DELIVERY_ABOVE_PAISE else DELIVERY_FEE_PAISE

def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.headers.get("X-User-Token", "")
        project = os.environ["PROJECT_ID"]
        try:
            claims = id_token.verify_firebase_token(token, _http, audience=project)
            if claims.get("iss") != f"https://securetoken.google.com/{project}":
                raise ValueError("Invalid token issuer")
        except Exception:
            return jsonify(message="Please sign in again"), 401
        g.user_id = claims["sub"]
        g.email = claims.get("email", "")
        return fn(*args, **kwargs)
    return wrapper
