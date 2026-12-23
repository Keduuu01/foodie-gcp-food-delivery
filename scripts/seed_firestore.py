"""Seed restaurants and menu items into the Foodie Firestore database."""
import json, os
from pathlib import Path
from google.cloud import firestore

db = firestore.Client(project=os.environ["PROJECT_ID"], database=os.getenv("FIRESTORE_DB", "foodie"))
root = Path(__file__).resolve().parent.parent / "data"
for filename, collection, key in [
    ("restaurants.json", "restaurants", "restaurant_id"),
    ("menu_items.json", "menu_items", "item_id"),
]:
    rows = json.loads((root / filename).read_text(encoding="utf-8"))
    batch = db.batch()
    for row in rows:
        batch.set(db.collection(collection).document(row[key]), row)
    batch.commit()
    print(f"Seeded {len(rows)} {collection}")
