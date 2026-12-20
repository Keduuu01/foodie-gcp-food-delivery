"""Firebase Identity Platform token verification shared by protected APIs."""
import os
from functools import wraps
from flask import g, jsonify, request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

_http = google_requests.Request()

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
            return jsonify(message="Unauthorized"), 401
        g.user_id = claims["sub"]
        g.email = claims.get("email", "")
        return fn(*args, **kwargs)
    return wrapper
