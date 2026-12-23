"""Order email notification via SMTP (587 STARTTLS or 465 SSL)."""
import os, smtplib, ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

def rupees(paise):
    value = paise / 100
    return f"₹{value:,.0f}" if value == int(value) else f"₹{value:,.2f}"

def notify(event):
    recipient = event.get("email")
    if not recipient: return
    a = event.get("address", {})
    msg = EmailMessage()
    msg["Subject"] = f"Your Foodie order {event['order_id']} is confirmed"
    msg["From"] = formataddr((os.getenv("FROM_NAME", "Foodie"), os.environ["FROM_EMAIL"]))
    msg["To"] = recipient
    rows = [f"- {x['name']} x{x['qty']}  {rupees(x['price_paise'] * x['qty'])}" for x in event["items"]]
    fee = event.get("delivery_fee_paise", 0)
    text = (f"Hi {a.get('name', '')},\n\nThanks for ordering with Foodie! Your order {event['order_id']} is confirmed.\n\n"
            + "\n".join(rows)
            + f"\n\nSubtotal: {rupees(event['subtotal_paise'])}\nDelivery: {'Free' if fee == 0 else rupees(fee)}"
            + f"\nTotal: {rupees(event['total_paise'])} (pay cash on delivery)\n\n"
            + f"Delivering to: {a.get('address', '')} - {a.get('pincode', '')}\nPhone: {a.get('phone', '')}\n"
            + "Estimated delivery: about 25 minutes.\n")
    msg.set_content(text)
    items = "".join(f"<li>{escape(x['name'])} × {int(x['qty'])} — {rupees(x['price_paise'] * x['qty'])}</li>" for x in event["items"])
    msg.add_alternative(
        f"<h2>Your Foodie order is confirmed</h2><p>Order <b>{escape(event['order_id'])}</b></p><ul>{items}</ul>"
        f"<p>Subtotal: {rupees(event['subtotal_paise'])}<br>Delivery: {'Free' if fee == 0 else rupees(fee)}<br>"
        f"<b>Total: {rupees(event['total_paise'])}</b> (cash on delivery)</p>"
        f"<p>Delivering to:<br>{escape(a.get('name', ''))}<br>{escape(a.get('address', ''))} - {escape(a.get('pincode', ''))}<br>"
        f"{escape(a.get('phone', ''))}</p><p>Estimated delivery: about 25 minutes.</p>", subtype="html")
    host, port = os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    if port == 465:
        server = smtplib.SMTP_SSL(host, port, timeout=10, context=context)
    else:
        server = smtplib.SMTP(host, port, timeout=10)
    with server:
        if port != 465: server.starttls(context=context)
        server.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        server.send_message(msg)
