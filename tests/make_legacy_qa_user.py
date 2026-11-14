# Creates a QA legacy-style user (no @username) for the /choose-username migration UI test.
import os, random, string, requests, subprocess, json
BASE = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0].rstrip('/')
rnd = ''.join(random.choices(string.ascii_lowercase + string.digits, k=6))
email = f"migrac.qa.{rnd}@brunoqa.com"
r = requests.post(f"{BASE}/api/auth/register", json={"name": "Migra C", "email": email, "password": "Prueba1234!", "username": f"tmpmig{rnd}", "platform": "web"}, timeout=30)
print(r.status_code)
uid = r.json()["user"]["id"]
js = f'printjson(db.users.updateOne({{id:"{uid}"}},{{$unset:{{username:"",username_lower:"",email_login_disabled:""}}}}))'
print(subprocess.run(["mongosh", "--quiet", "test_database", "--eval", js], capture_output=True, text=True).stdout)
print(json.dumps({"email": email, "id": uid}))
