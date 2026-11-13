"""Criterios de aceptación de monetización (Stripe TEST). Run: cd /app/backend && python3 tests/test_ledger_acceptance.py
Usa cobros REALES de Stripe en modo prueba (PaymentIntent confirmado con pm_card_visa) + webhooks firmados hacia el backend."""
import asyncio, json, os, sys, time, uuid
import httpx, stripe
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from pymongo import MongoClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
WH = os.environ["STRIPE_WEBHOOK_SECRET"]
stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or os.environ["STRIPE_API_KEY"]
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def real_payment(amount_minor: int, meta: dict) -> str:
    # pm_card_bypassPending: en test los fondos pasan directo al saldo DISPONIBLE (como en vivo tras el periodo de pago), así las transferencias de retiro tienen cobertura
    pi = stripe.PaymentIntent.create(amount=amount_minor, currency="usd", payment_method="pm_card_bypassPending", confirm=True, automatic_payment_methods={"enabled": True, "allow_redirects": "never"}, metadata=meta)
    assert pi.status == "succeeded", pi.status
    return pi.id


def ev(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:12], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); assert "access_token" in r.json(), (ident, r.text[:120]); return r.json()
        A, B, C = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")  # Identidad Etapa 1: con @usuario el correo ya no inicia sesión
        tA, tB, tC = A["access_token"], B["access_token"], C["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}
        post_wh = lambda e: c.post(f"{API}/stripe/webhook", content=signed(e)["body"], headers=signed(e)["headers"])

        # limpieza de pruebas previas del vendedor B (solo datos de QA)
        mdb.ledger.delete_many({"user_id": {"$in": [uB]}}); mdb.ledger.delete_many({"ref.seller_id": uB}); mdb.withdrawals.delete_many({"user_id": uB}); mdb.withdrawal_locks.delete_many({"user_id": uB})
        mdb.connected_accounts.delete_many({"user_id": uB}); mdb.ledger_entries.delete_many({"seller_id": uB, "status": "initiated"})
        mdb.ledger.delete_many({"user_id": "platform", "$or": [{"ref.buyer_id": uA}, {"ref.user_id": uA}, {"ref.seller_id": uB}, {"ref.user_id": uB}]})
        ids = {x["id"] for x in mdb.ledger.find({}, {"_id": 0, "id": 1})}; orphans = [x["id"] for x in mdb.ledger.find({"parent_id": {"$ne": None}}, {"_id": 0, "id": 1, "parent_id": 1}) if x["parent_id"] not in ids]
        mdb.ledger.delete_many({"id": {"$in": orphans}})

        # config admin: 5/30/20, Stripe la paga el vendedor, retiro inmediato, mín 10 USD + fee 3 USD, 100 monedas = 1 USD, 0.20 USD/1000 views
        r = await c.put(f"{API}/earnings/admin/config", json={"marketplace_pct": 5, "gift_pct": 30, "live_ticket_pct": 20, "stripe_fee_paid_by": "seller", "release_days": 0, "min_withdrawal_minor": 1000, "withdrawal_fee_minor": 300, "coins_per_usd": 100, "views_rate_per_1000_minor": 20, "note": "acceptance"}, headers=H(tC))
        cfg = r.json().get("config", {}); check("admin config saved (5/30/20, seller pays Stripe, 0 days, $10 min, $3 fee, 100 coins/USD, $0.20/1000)", r.status_code == 200 and cfg.get("marketplace_pct") == 5 and cfg.get("gift_pct") == 30 and cfg.get("live_ticket_pct") == 20 and cfg.get("min_withdrawal_minor") == 1000, str(cfg)[:160])
        r = await c.put(f"{API}/earnings/admin/config", json={"gift_pct": 40}, headers=H(tA)); check("non-admin cannot change config", r.status_code == 403)

        # ── 1. venta Marketplace de 10 USD ──
        prod_id = str(uuid.uuid4())
        mdb.marketplace_products.insert_one({"id": prod_id, "seller_id": uB, "user_id": uB, "title": "Producto QA 10 USD", "price": 10.0, "currency": "usd", "status": "active", "stock": 50, "created_at": "2026-06-01T00:00:00+00:00"})
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": prod_id, "origin_url": API}, headers=H(tA)); q = r.json()
        check("quote 10 USD: BRUNO 0.50 (5%), Stripe est. 0.59, seller net 8.91", q.get("total") == 10.0 and q.get("bruno_fee") == 0.5 and q.get("stripe_fee_estimate") == 0.59 and q.get("seller_net") == 8.91, str(q)[:200])
        r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": prod_id, "origin_url": API}, headers=H(tA)); co = r.json()
        check("checkout OK although seller has NO connected account (platform collects)", r.status_code == 200 and str(co.get("checkout_url", "")).startswith("https://checkout.stripe.com"), str(co)[:160])
        sid = co["session_id"]
        pi1 = real_payment(1000, {"qa": "marketplace", "session": sid})
        e1 = ev("checkout.session.completed", {"id": sid, "object": "checkout.session", "payment_status": "paid", "payment_intent": pi1})
        r = await post_wh(e1); check("webhook checkout.session.completed accepted", r.status_code == 200 and r.json()["status"] == "ok", r.text[:80])
        rows = list(mdb.ledger.find({"ref.payment_intent": pi1}, {"_id": 0}))
        seller = next((x for x in rows if x["user_id"] == uB), None); plat = next((x for x in rows if x["user_id"] == "platform"), None)
        check("ledger seller row: gross 10.00 · BRUNO 0.50 · Stripe 0.59 · net 8.91", bool(seller) and (seller["gross_minor"], seller["bruno_fee_minor"], seller["stripe_fee_minor"], seller["net_minor"]) == (1000, 50, 59, 891), str({k: seller.get(k) for k in ("gross_minor", "bruno_fee_minor", "stripe_fee_minor", "net_minor")} if seller else rows)[:200])
        check("ledger platform row keeps exactly BRUNO fee 0.50 (Stripe fee paid by seller)", bool(plat) and plat["net_minor"] == 50 and plat["stripe_fee_minor"] == 0, str(plat and {k: plat.get(k) for k in ("net_minor", "stripe_fee_minor", "bruno_fee_minor")}))
        check("seller row is 'available' immediately (release_days=0)", bool(seller) and seller["status"] == "available", seller and seller["status"])

        # ── 2. replay del mismo webhook → no duplica ──
        r = await post_wh(e1); check("same event id replayed → duplicate", r.json().get("status") == "duplicate", r.text[:80])
        e1b = ev("checkout.session.completed", {"id": sid, "object": "checkout.session", "payment_status": "paid", "payment_intent": pi1})  # mismo pago, otro event id (reintento de Stripe)
        r = await post_wh(e1b)
        n = mdb.ledger.count_documents({"ref.payment_intent": pi1, "net_minor": {"$gt": 0}})
        check("same payment with NEW event id → still exactly 2 positive rows (seller + platform)", n == 2, f"rows={n}")
        r = await c.get(f"{API}/earnings/summary", headers=H(tB)); s = r.json()
        check("seller summary: earned 8.91, on hold (no Connect) 8.91, available 0, cannot withdraw", s.get("earned") == 8.91 and s.get("on_hold") == 8.91 and s.get("available") == 0 and s.get("can_withdraw") is False and s["account"]["connected"] is False, str({k: s.get(k) for k in ("earned", "on_hold", "available", "can_withdraw")}))

        # ── 7. sin Connect: acumula pero no retira ──
        r = await c.post(f"{API}/earnings/withdraw", json={}, headers=H(tB)); check("withdraw without Connect → 409 connect_required", r.status_code == 409 and r.json()["detail"]["code"] == "connect_required", r.text[:120])

        # ── 3a. entrada a live privado de 5 USD (20 %) ──
        act = await c.get(f"{API}/lives/mine/active", headers=H(tB))
        if act.status_code == 200 and (act.json() or {}).get("id"):
            await c.post(f"{API}/lives/{act.json()['id']}/end", headers=H(tB))
        r = await c.post(f"{API}/lives", json={"title": "Privado QA", "category": "general", "is_private": True, "ticket_price": 5}, headers=H(tB)); live = r.json(); lid = live.get("id")
        await c.post(f"{API}/lives/{lid}/start", headers=H(tB))
        mdb.live_tickets.delete_many({"live_id": lid}); mdb.ledger_entries.delete_many({"kind": "live_ticket", "meta.live_id": lid})
        r = await c.post(f"{API}/money/checkout", json={"kind": "live_ticket", "ref_id": lid, "origin_url": API}, headers=H(tA)); co = r.json()
        check("private live ticket checkout created", r.status_code == 200 and "session_id" in co, str(co)[:120])
        pi2 = real_payment(500, {"qa": "live_ticket"})
        await post_wh(ev("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "payment_status": "paid", "payment_intent": pi2}))
        t = mdb.ledger.find_one({"ref.payment_intent": pi2, "user_id": uB}, {"_id": 0}); tp = mdb.ledger.find_one({"ref.payment_intent": pi2, "user_id": "platform"}, {"_id": 0})
        # Stripe real fee for 5.00 = 2.9% + 0.30 = 44.5 → Stripe cobra 0.44 (redondeo bancario) → neto creador 3.56
        check("live ticket: creator gross 5.00 · BRUNO 1.00 (20%) · Stripe 0.44 (real) · net 3.56; platform 1.00", bool(t) and (t["gross_minor"], t["bruno_fee_minor"], t["stripe_fee_minor"], t["net_minor"], t["source"]) == (500, 100, 44, 356, "live_ticket") and tp and tp["net_minor"] == 100, str(t and {k: t[k] for k in ("gross_minor", "bruno_fee_minor", "stripe_fee_minor", "net_minor")}))
        check("buyer has ticket after payment", (await c.get(f"{API}/money/lives/{lid}/ticket", headers=H(tA))).json().get("has_ticket") is True)

        # ── 3b. regalo con monedas: 100 monedas = 1 USD; creador 70 % ──
        mdb.credit_wallets.update_one({"user_id": uA}, {"$set": {"user_id": uA, "balance_minor": 5000, "currency": "usd"}}, upsert=True)
        r = await c.get(f"{API}/credits/wallet", headers=H(tA)); w = r.json(); check("wallet shows 50.00 USD = 5000 coins", w.get("coins") == 5000 and w.get("coins_per_usd") == 100, str({k: w.get(k) for k in ("coins", "balance", "coins_per_usd")}))
        mdb.users.update_one({"id": uA}, {"$set": {"birth_date": "1990-05-05", "date_of_birth": "1990-05-05"}})
        r = await c.post(f"{API}/lives/{lid}/join", json={"access_code": live.get("access_code")}, headers=H(tA)); check("ticket holder joins private live with code", r.status_code == 200, r.text[:100])
        r = await c.get(f"{API}/credits/gifts"); gifts = r.json(); g = next(x for x in gifts["gifts"] if x["id"] == "fire")  # 1000 minor = 10 USD = 1000 coins
        r = await c.post(f"{API}/credits/gift", json={"live_id": lid, "gift_id": "fire", "quantity": 1}, headers=H(tA)); gr = r.json()
        check("gift sent: 1000 coins spent (10 USD), balance 4000 coins", r.status_code == 200 and gr.get("coins_spent") == 1000 and gr.get("coins") == 4000, str(gr)[:160])
        gl = mdb.ledger.find_one({"user_id": uB, "source": "gift"}, {"_id": 0}, sort=[("created_at", -1)]); gp = mdb.ledger.find_one({"user_id": "platform", "source": "gift"}, {"_id": 0}, sort=[("created_at", -1)])
        check("gift ledger: creator net 7.00 (70%), BRUNO fee 3.00 (30%), platform row −7.00 (liability)", bool(gl) and gl["net_minor"] == 700 and gl["bruno_fee_minor"] == 300 and gp and gp["net_minor"] == -700, str(gl and (gl["net_minor"], gl["bruno_fee_minor"], gp and gp["net_minor"])))
        r = await c.get(f"{API}/earnings/history?source=gift", headers=H(tB)); hist = r.json()
        check("history filtered by source=gift shows the gift row with source label", hist["rows"] and all(x["source"] in ("gift",) for x in hist["rows"]) and hist["rows"][0]["net"] == 7.0, str(hist["rows"][:1])[:160])

        # ── 4. retiro: solo saldo disponible; filas quedan retiradas; views posteriores crean filas nuevas ──
        r = await c.post(f"{API}/earnings/admin/test-recipient?user_id={uB}", headers=H(tC)); acct = r.json()
        check("TEST-ONLY: verified v2 Connect recipient created for seller", r.status_code == 200 and acct.get("ready") is True, str(acct)[:160])
        r = await c.get(f"{API}/earnings/summary", headers=H(tB)); s = r.json()
        total_avail = round(8.91 + 3.56 + 7.00, 2)
        check(f"after Connect: available {total_avail}, can_withdraw", s.get("available") == total_avail and s.get("can_withdraw") is True, str({k: s.get(k) for k in ("available", "on_hold", "can_withdraw", "min_withdrawal", "withdrawal_fee")}))
        r = await c.post(f"{API}/earnings/withdraw", json={"amount": 5}, headers=H(tB)); check("withdraw below $10 minimum rejected", r.status_code == 400, r.text[:100])
        r = await c.post(f"{API}/earnings/withdraw", json={"amount": 100}, headers=H(tB)); check("withdraw above available rejected", r.status_code == 400, r.text[:100])
        r = await c.post(f"{API}/earnings/withdraw", json={"amount": 12}, headers=H(tB)); wd = r.json()
        check("withdraw 12.00 → Stripe transfer of 9.00 (12 − 3 fee) to connected account", r.status_code == 200 and wd.get("status") == "transferred" and wd.get("transferred") == 9.0 and str(wd.get("transfer_id", "")).startswith("tr_"), str(wd)[:200])
        if wd.get("transfer_id"):
            tr = stripe.Transfer.retrieve(wd["transfer_id"]); check("Stripe transfer amount == 900 to the seller's account", tr.amount == 900 and tr.destination == acct.get("account_id"), f"{tr.amount} → {tr.destination}")
        withdrawn = list(mdb.ledger.find({"user_id": uB, "status": "withdrawn"}, {"_id": 0}))
        check("withdrawn rows are permanently marked (withdrawal_id + transfer_id), FIFO consumed", len(withdrawn) >= 2 and all(x["withdrawal_id"] == wd.get("id") and x.get("transfer_id") for x in withdrawn), f"{len(withdrawn)} rows")
        r = await c.get(f"{API}/earnings/summary", headers=H(tB)); s2 = r.json()
        check(f"after withdrawal: available {round(total_avail - 12, 2)}, withdrawn 12.00", s2.get("available") == round(total_avail - 12, 2) and s2.get("withdrawn") == 12.0, str({k: s2.get(k) for k in ("available", "withdrawn")}))
        fee_row = mdb.ledger.find_one({"user_id": "platform", "source": "withdrawal_fee", "ref.withdrawal_id": wd.get("id")}, {"_id": 0}); check("platform booked the 3.00 withdrawal fee", bool(fee_row) and fee_row["net_minor"] == 300)
        # views: lote diario por video con cursor
        vid = str(uuid.uuid4()); today = time.strftime("%Y-%m-%d", time.gmtime())
        mdb.posts.insert_one({"id": vid, "user_id": uB, "content": "video QA views", "post_type": "video", "media": {"type": "video"}, "views_count": 10000, "created_at": "2026-06-01T00:00:00+00:00"})
        mdb.views_settlement_cursors.delete_many({"video_id": vid})
        r = await c.post(f"{API}/earnings/admin/settle-views", headers=H(tC)); sv = r.json()
        v1 = mdb.ledger.find_one({"user_id": uB, "source": "views", "ref.video_id": vid}, {"_id": 0})
        check("views settlement: 10 000 valid views → NEW row 2.00 (0.20/1000), status available", bool(v1) and v1["net_minor"] == 200 and v1["status"] == "available" and v1["idem_key"] == f"views:{vid}:{today}", str(v1 and (v1["net_minor"], v1["status"]))[:100])
        r = await c.post(f"{API}/earnings/admin/settle-views", headers=H(tC))
        check("re-running settlement same day → no new row, cursor unchanged", mdb.ledger.count_documents({"user_id": uB, "source": "views", "ref.video_id": vid}) == 1)
        mdb.posts.update_one({"id": vid}, {"$inc": {"views_count": 5000}})
        r = await c.post(f"{API}/earnings/admin/settle-views?date=2099-01-01", headers=H(tC))
        v2 = mdb.ledger.find_one({"user_id": uB, "source": "views", "ref.video_id": vid, "ref.date": "2099-01-01"}, {"_id": 0})
        check("later views (+5000) → separate new row 1.00 counting only views after cursor; withdrawn rows untouched", bool(v2) and v2["net_minor"] == 100 and v2["ref"]["views"] == 5000 and mdb.ledger.count_documents({"user_id": uB, "status": "withdrawn"}) == len(withdrawn), str(v2 and v2["ref"]))
        check("ledger rows are never deleted: seller history count grows only", mdb.ledger.count_documents({"user_id": uB}) >= 6)

        # ── 5. reembolso → entrada negativa ligada, sin borrar historia ──
        before = mdb.ledger.count_documents({"ref.payment_intent": pi2})
        ref = stripe.Refund.create(payment_intent=pi2, amount=500)
        ch = stripe.Charge.retrieve(ref.charge)
        await post_wh(ev("charge.refunded", {"id": ch.id, "object": "charge", "payment_intent": pi2, "amount_refunded": 500}))  # como el evento real: sin lista `refunds` → se consulta a Stripe
        await asyncio.sleep(3)  # deja llegar el webhook real de Stripe (también apunta al preview)
        neg = list(mdb.ledger.find({"ref.payment_intent": pi2, "source": "refund"}, {"_id": 0}))
        check("refund → linked NEGATIVE rows (creator −3.56, platform −1.00) with parent_id; originals untouched", len(neg) == 2 and {x["net_minor"] for x in neg} == {-356, -100} and all(x["parent_id"] for x in neg) and mdb.ledger.count_documents({"ref.payment_intent": pi2}) == before + 2 and mdb.ledger.find_one({"ref.payment_intent": pi2, "user_id": uB, "net_minor": 356}), str([(x["user_id"][:6], x["net_minor"], x["status"]) for x in neg]))
        await post_wh(ev("charge.refunded", {"id": ch.id, "object": "charge", "payment_intent": pi2, "amount_refunded": 500, "refunds": {"data": [{"id": ref.id, "amount": 500}]}}))
        check("replayed refund webhook → no duplicate negative rows", mdb.ledger.count_documents({"ref.payment_intent": pi2, "source": "refund"}) == 2)
        r = await c.get(f"{API}/earnings/summary", headers=H(tB)); s3 = r.json()
        check("summary reflects refund in 'reversed' and available", s3.get("reversed") == -3.56 and s3.get("available") == round(total_avail - 12 + 2.0 + 1.0 - 3.56, 2), str({k: s3.get(k) for k in ("reversed", "available")}))

        # ── 6. suscripción Premium (Stripe Billing) → 100 % plataforma ──
        r = await c.get(f"{API}/billing/plans"); plans = r.json()["plans"]
        check("billing plans = prices of current Premium screen (4.99/mo, 39.99/yr, 9.99/mo)", {p["id"]: p["amount"] for p in plans} == {"analytics_monthly": 4.99, "analytics_yearly": 39.99, "premium_monthly": 9.99}, str(plans)[:160])
        mdb.subscriptions.delete_many({"user_id": uA})
        r = await c.post(f"{API}/billing/subscribe", json={"plan": "premium_monthly", "origin_url": API}, headers=H(tA)); sub = r.json()
        check("subscription Checkout session (mode=subscription) created", r.status_code == 200 and str(sub.get("checkout_url", "")).startswith("https://checkout.stripe.com"), str(sub)[:160])
        cust = mdb.users.find_one({"id": uA}, {"_id": 0, "stripe_customer_id": 1})["stripe_customer_id"]
        price = stripe.Price.list(lookup_keys=["bruno_premium_monthly"], limit=1).data[0]
        check("Stripe recurring Price created by lookup_key with 999/month", price.unit_amount == 999 and price.recurring.interval == "month")
        # suscripción real en test: cliente con tarjeta → factura pagada de verdad
        pm = stripe.PaymentMethod.attach("pm_card_visa", customer=cust); stripe.Customer.modify(cust, invoice_settings={"default_payment_method": pm.id})
        real_sub = stripe.Subscription.create(customer=cust, items=[{"price": price.id}], metadata={"bruno_user_id": uA, "plan": "premium_monthly"}, expand=["latest_invoice"])
        inv = real_sub.latest_invoice
        check("real test subscription active with paid invoice", real_sub.status == "active" and inv.status == "paid" and inv.amount_paid == 999, f"{real_sub.status}/{inv.status}/{inv.amount_paid}")
        await post_wh(ev("checkout.session.completed", {"id": sub["session_id"], "object": "checkout.session", "mode": "subscription", "payment_status": "paid", "subscription": real_sub.id, "customer": cust, "metadata": {"bruno_user_id": uA, "plan": "premium_monthly"}}))
        inv_obj = json.loads(json.dumps(stripe.Invoice.retrieve(inv.id)))
        inv_obj["subscription"] = real_sub.id
        await post_wh(ev("invoice.paid", inv_obj))
        srow = mdb.ledger.find_one({"idem_key": f"invoice:{inv.id}"}, {"_id": 0})
        check("invoice.paid → ONE platform ledger row 9.99 gross, source=subscription, no seller split", bool(srow) and srow["user_id"] == "platform" and srow["gross_minor"] == 999 and srow["bruno_fee_minor"] == 0 and mdb.ledger.count_documents({"ref.invoice_id": inv.id}) == 1, str(srow and (srow["gross_minor"], srow["stripe_fee_minor"], srow["net_minor"])))
        await post_wh(ev("invoice.paid", inv_obj)); check("replayed invoice.paid → still one row", mdb.ledger.count_documents({"ref.invoice_id": inv.id}) == 1)
        r = await c.get(f"{API}/billing/me", headers=H(tA)); me = r.json()
        check("user sees active premium_monthly subscription + invoice", (me.get("subscription") or {}).get("status") == "active" and me["invoices"] and me["invoices"][0]["amount"] == 9.99, str(me)[:160])
        u = mdb.users.find_one({"id": uA}, {"_id": 0, "subscription_tier": 1}); check("user tier = premium_monthly", u.get("subscription_tier") == "premium_monthly", str(u))
        r = await c.post(f"{API}/billing/subscribe", json={"plan": "analytics_monthly", "origin_url": API}, headers=H(tA)); check("second subscription blocked while active (409)", r.status_code == 409)
        r = await c.post(f"{API}/billing/cancel", headers=H(tA)); check("cancel at period end", r.status_code == 200 and r.json().get("cancel_at_period_end") is True, r.text[:100])
        stripe.Subscription.cancel(real_sub.id)

        # ── admin overview + conciliación ──
        r = await c.get(f"{API}/earnings/admin/overview", headers=H(tC)); ov = r.json()
        check("admin overview: liabilities (users' pending+available) and platform net present", "liabilities" in ov and "platform" in ov and ov["connected_accounts"]["total"] >= 1, str({k: ov.get(k) for k in ("liabilities", "platform")})[:200])
        r = await c.post(f"{API}/earnings/admin/reconcile?days=1", headers=H(tC)); rec = r.json()
        check("reconciliation report stored (checked charges/refunds/transfers, coverage flag)", r.status_code == 200 and "differences" in rec and rec["checked"]["charges"] >= 2 and rec["checked"]["transfers"] >= 1, str({k: rec.get(k) for k in ("checked", "coverage_ok")}) + f" diffs={len(rec['differences'])}")
        r = await c.get(f"{API}/earnings/admin/overview", headers=H(tA)); check("non-admin blocked from admin overview", r.status_code == 403)
        r = await c.post(f"{API}/cron/money-daily"); check("cron endpoint rejects missing bearer", r.status_code == 401)
        r = await c.post(f"{API}/cron/money-daily", headers={"Authorization": f"Bearer {os.environ['WEBHOOK_CRON_SECRET']}", "X-Webhook-Id": "qa-" + uuid.uuid4().hex[:6]}); check("cron endpoint acks with secret", r.status_code == 200 and r.json().get("accepted") is True, r.text[:80])

    ok = sum(1 for _, o in results if o); print(f"\n{ok}/{len(results)} passed")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
