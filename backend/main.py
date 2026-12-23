"""Foodie Cloud Run entry point: API, static frontend and Pub/Sub order consumer."""
import json, os, threading
from flask import Flask, jsonify, request, send_from_directory
from google.cloud import pubsub_v1
import cart, catalog, customer, orders, notifier

app = Flask(__name__)
for module in (catalog, customer, cart, orders):
    app.register_blueprint(module.bp)

@app.get("/")
def home():
    return send_from_directory("static", "index.html")

@app.get("/<path:path>")
def static_files(path):
    if path.startswith("api/"):
        return jsonify(message="Not found"), 404
    # Vite assets and SPA fallback
    full = os.path.join("static", path)
    if os.path.isfile(full):
        return send_from_directory("static", path)
    return send_from_directory("static", "index.html")

@app.after_request
def headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    if request.path.startswith(("/api/cart", "/api/orders", "/api/profile")):
        resp.headers["Cache-Control"] = "private, no-store"
    elif request.method == "GET" and resp.status_code == 200:
        resp.headers["Cache-Control"] = "no-cache" if request.path == "/" else "public, max-age=60"
    return resp

def consume():
    subscriber = pubsub_v1.SubscriberClient()
    subscription = os.environ["ORDERS_SUB"]
    def callback(message):
        try:
            event = json.loads(message.data)
            order_id = event.get("order_id")
            if order_id and orders.claim_email(order_id):
                notifier.notify(event)
                orders.mark_email_sent(order_id)
            message.ack()
        except Exception as exc:
            print(f"Order email failed: {type(exc).__name__}: {exc}")
            message.nack()
    streaming = subscriber.subscribe(subscription, callback=callback)
    try:
        # Keep the StreamingPullFuture alive for the lifetime of this worker thread.
        streaming.result()
    except Exception as exc:
        print(f"Pub/Sub subscriber stopped: {type(exc).__name__}: {exc}")
    finally:
        subscriber.close()

threading.Thread(target=consume, daemon=True).start()
