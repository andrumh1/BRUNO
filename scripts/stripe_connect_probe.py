import os, json, time
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
import stripe
stripe.api_key = os.environ["STRIPE_SECRET_KEY"]
client = stripe.StripeClient(stripe.api_key)

# existing v2 accounts status
for a in stripe.Account.list(limit=3).data:
    try:
        v2 = client.v2.core.accounts.retrieve(a.id, {"include": ["configuration.recipient", "requirements", "identity"]})
        rec = (v2.get("configuration") or {}).get("recipient") or {}
        st = (((rec.get("capabilities") or {}).get("stripe_balance") or {}).get("stripe_transfers") or {}).get("status")
        req = v2.get("requirements") or {}
        print(a.id, "transfers:", st, "| requirements summary:", json.dumps(req.get("summary"))[:200], "| entries:", [e.get("minimum_deadline", {}).get("status") for e in (req.get("entries") or [])][:3])
    except Exception as e:
        print(a.id, "v2 retrieve error:", str(e)[:150])

# try a $1 transfer to the first inactive one
try:
    first = stripe.Account.list(limit=1).data[0]
    tr = stripe.Transfer.create(amount=100, currency="usd", destination=first.id, idempotency_key=f"probe2-{int(time.time())}")
    print("transfer to inactive account OK:", tr.id)
except Exception as e:
    print("transfer to inactive:", str(e)[:200])

# try to create a v2 recipient with requirements collected by application + prefilled identity (test values)
try:
    acct = client.v2.core.accounts.create({
        "display_name": "Test Recipient v2", "contact_email": "probe-v2-recipient@example.com",
        "identity": {"country": "us", "entity_type": "individual",
                     "individual": {"given_name": "Test", "surname": "Recipient", "email": "probe-v2-recipient@example.com", "phone": "+15555550123",
                                    "date_of_birth": {"day": 1, "month": 1, "year": 1901}, "id_numbers": [{"type": "us_ssn", "value": "000000000"}],
                                    "address": {"line1": "address_full_match", "city": "Bozeman", "state": "MT", "postal_code": "59715", "country": "us"}},
                     "attestations": {"terms_of_service": {"account": {"date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "ip": "127.0.0.1", "user_agent": "probe"}}}},
        "dashboard": "none",
        "defaults": {"responsibilities": {"fees_collector": "application", "losses_collector": "application", "requirements_collector": "application"}},
        "configuration": {"recipient": {"capabilities": {"stripe_balance": {"stripe_transfers": {"requested": True}}}}},
        "include": ["configuration.recipient", "requirements"],
        "metadata": {"bruno_user_id": "probe-v2"},
    })
    rec = (acct.get("configuration") or {}).get("recipient") or {}
    print("v2 custom-like created:", acct.id, "transfers:", (((rec.get("capabilities") or {}).get("stripe_balance") or {}).get("stripe_transfers") or {}).get("status"), "req:", json.dumps((acct.get("requirements") or {}).get("summary"))[:300])
    print("entries:", json.dumps([{k: e.get(k) for k in ("minimum_deadline", "reference", "requested_reasons")} for e in ((acct.get("requirements") or {}).get("entries") or [])][:6], default=str)[:1200])
except Exception as e:
    print("v2 create error:", str(e)[:600])
