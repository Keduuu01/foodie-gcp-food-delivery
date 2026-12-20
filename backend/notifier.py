"""Order email notification via SMTP (587 STARTTLS or 465 SSL)."""
import os, smtplib, ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

def notify(event):
    recipient = event.get("email")
    if not recipient: return
    msg = EmailMessage()
    msg["Subject"] = "Your Foodie order is confirmed"
    msg["From"] = formataddr((os.getenv("FROM_NAME", "Foodie"), os.environ["FROM_EMAIL"]))
    msg["To"] = recipient
    rows = [f"- {x['name']} x{x['qty']}" for x in event["items"]]
    total = event["total_paise"] / 100
    msg.set_content("Thanks for ordering with Foodie!\n\n" + "\n".join(rows) + f"\n\nTotal: ₹{total:.2f}")
    html = "".join(f"<li>{escape(x['name'])} × {int(x['qty'])}</li>" for x in event["items"])
    msg.add_alternative(f"<h2>Your Foodie order is confirmed</h2><ul>{html}</ul><b>Total: ₹{total:.2f}</b>", subtype="html")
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
