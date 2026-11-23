"""Simula un pago de Stripe confirmado para un plan (A|B) y devuelve la URL del formulario. Uso: python3 tests/plan_sim_paid.py B [email] [es|en]"""
import asyncio, sys, uuid
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
FRONT = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()

async def main():
    from routers import bruno_plans as BP
    import stripe
    plan = (sys.argv[1] if len(sys.argv) > 1 else "A").upper()
    email = sys.argv[2] if len(sys.argv) > 2 else f"qa.sim.{uuid.uuid4().hex[:6]}@example.com"
    lang = sys.argv[3] if len(sys.argv) > 3 else "es"
    class FS(dict):
        def __getattr__(s, k):
            return s.get(k)
    sid = "cs_test_sim_" + uuid.uuid4().hex[:10]
    stripe.checkout.Session.retrieve = lambda *a, **k: FS(id=sid, metadata={"kind": "bruno_plan", "plan": plan, "language": lang}, payment_status="paid", amount_total=3000, currency="usd", customer_details={"email": email, "name": "QA Sim"}, customer_email=email, payment_intent="pi_sim_" + sid[-6:])
    r = await BP.claim_stripe_session(sid, by="webhook:stripe")
    print("ORDER_ID", r["order_id"])
    print("FORM_URL", f"{FRONT}/servicios/formulario/{r['order_id']}?t={r['form_token']}")

asyncio.run(main())
