# Setup helper for MALL UI tests: registers two real-like users and writes a tiny PNG
import os, time, json, requests, struct, zlib
BASE = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0].rstrip('/')
ts = str(int(time.time()))
out = {}
for key, prefix in (("vit", "vitrina"), ("coc", "cocina.ui")):
    email = f"{prefix}.{ts}@brunocard.com"
    uname = f"{prefix.replace('.', '')}{ts}"
    r = requests.post(f"{BASE}/api/auth/register", json={"email": email, "password": "Prueba1234!", "name": f"{prefix.title()} Demo", "username": uname})
    print(key, r.status_code, r.text[:200])
    d = r.json()
    out[key] = {"email": email, "username": uname, "password": "Prueba1234!", "token": d.get("access_token"), "id": (d.get("user") or {}).get("id")}

def png(path, color):
    w = h = 64
    raw = b"".join(b"\x00" + bytes(color) * w for _ in range(h))
    def chunk(t, data):
        c = struct.pack(">I", len(data)) + t + data
        return c + struct.pack(">I", zlib.crc32(t + data) & 0xffffffff)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
png("/tmp/mall_a.png", (200, 30, 30)); png("/tmp/mall_b.png", (30, 160, 60))
json.dump(out, open("/tmp/mall_users.json", "w"))
print(json.dumps(out)[:600])
