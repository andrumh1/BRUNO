# Helper: keeps a TEST_ gamers live alive (host testa.qa) for UI testing, ends it after DURATION seconds
import os, sys, time, requests
B = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
DURATION = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
tok = requests.post(f"{B}/api/auth/login", json={"identifier": "testa.qa", "password": "Prueba1234!"}).json()["access_token"]
H = {"Authorization": f"Bearer {tok}"}
r = requests.post(f"{B}/api/lives", json={"title": "TEST_Gameplay QA Gamers iter162", "category": "gamers", "hashtags": ["gamers"]}, headers=H)
print("create", r.status_code, r.text[:300], flush=True)
lid = r.json()["id"]
open("/tmp/test_live_id", "w").write(lid)
print("start", requests.post(f"{B}/api/lives/{lid}/start", headers=H).status_code, flush=True)
t0 = time.time()
while time.time() - t0 < DURATION:
    print("hb", requests.post(f"{B}/api/lives/{lid}/heartbeat", headers=H).json(), flush=True)
    time.sleep(20)
print("end", requests.post(f"{B}/api/lives/{lid}/end", headers=H).status_code, flush=True)
