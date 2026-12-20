"""Foodie Cloud Run entry point: API, static frontend and Pub/Sub order consumer."""
import json, os, threading
from flask import Flask, Response, request, send_from_directory
from google.cloud import pubsub_v1
import cart, catalog, orders, notifier

app = Flask(__name__)
for module in (catalog, cart, orders):
    app.register_blueprint(module.bp)

@app.get("/")
def home():
    return send_from_directory("static", "index.html")

@app.get("/<path:path>")
def static_files(path):
    # Vite assets and SPA fallback
    full = os.path.join("static", path)
    if os.path.isfile(full):
        return send_from_directory("static", path)
    return send_from_directory("static", "index.html")

@app.after_request
def cache_headers(resp):
    if request.path.startswith(("/api/cart", "/api/orders")):
        resp.headers["Cache-Control"] = "private, no-store"
    elif request.method == "GET" and resp.status_code == 200:
        resp.headers["Cache-Control"] = "public, max-age=60" if request.path == "/" else "public, max-age=300"
    return resp

def consume():
    subscriber = pubsub_v1.SubscriberClient()
    subscription = os.environ["ORDERS_SUB"]
    def callback(message):
        try:
            event = json.loads(message.data)
            if orders.save_order(message.message_id, event):
                notifier.notify(event)
            message.ack()
        except Exception as exc:
            print(f"Order event failed: {type(exc).__name__}: {exc}")
            message.nack()
    subscriber.subscribe(subscription, callback=callback)

threading.Thread(target=consume, daemon=True).start()
