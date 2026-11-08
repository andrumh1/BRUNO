import re, os, glob

B = "/app/backend/"
def rd(p): return open(B + p).read()
def wr(p, s): open(B + p, "w").write(s)
def rep(s, a, b, path):
    assert a in s, f"{path}: {a[:70]}"
    return s.replace(a, b, 1)

# ---------- bruno_service: use shared module ----------
s = rd("routers/bruno_service.py")
s = rep(s, 'RECIPIENT = "bruno@brunocard.com"\nOFFERS = {"CO": {"currency": "COP", "amount": 30000, "label": "COP $30.000"}, "US": {"currency": "USD", "amount": 30, "label": "US$30"}}\n', '', "svc")
s = rep(s, 'ALLOWED_HOSTS = {"brunocard.com", "www.brunocard.com", "localhost"}\n', '', "svc")
s = re.sub(r'\ndef _now\(\):\n    return datetime\.now\(timezone\.utc\)\n', '\n', s, count=1)
s = re.sub(r'\ndef _origin_ok\(request: Request\) -> bool:\n(?:    .*\n)+?(?=\n)', '\n', s, count=1)
s = re.sub(r'\ndef _clean\(v: Optional\[str\], n: int\) -> str:\n    .*\n', '\n', s, count=1)
s = re.sub(r'\ndef _signed_url\(f: dict, expires_s: int = 900\) -> str:\n    .*\n', '\n', s, count=1)
s = rep(s, 'STAFF_ROLES = ("admin", "superadmin", "super_admin", "produccion")\n', '', "svc")
s = re.sub(r'\ndef is_staff\(user\) -> bool:\n    .*\n', '\n', s, count=1)
s = rep(s, 'from utils.security import get_current_user, get_current_user_optional\n',
        'from utils.security import get_current_user, get_current_user_optional\nfrom services.bruno_common import OFFERS, RECIPIENT, STAFF_ROLES, ALLOWED_HOSTS, _clean, _now, _origin_ok, _signed_url, is_staff  # noqa: F401\n', "svc")
wr("routers/bruno_service.py", s)

# ---------- bruno_orders ----------
s = rd("routers/bruno_orders.py")
s = rep(s, 'from routers.bruno_service import OFFERS, RECIPIENT, STAFF_ROLES, _clean, _now, _signed_url, is_staff\n',
        'from services.bruno_common import OFFERS, RECIPIENT, STAFF_ROLES, _clean, _now, _origin_ok, _signed_url, is_staff\n', "ord")
s = rep(s, '    from routers.bruno_service import _origin_ok\n    if not _origin_ok(request):', '    if not _origin_ok(request):', "ord")
wr("routers/bruno_orders.py", s)

# ---------- series / search_sync ----------
s = rd("routers/series.py")
m = re.search(r'\ndef _index_series\(s: dict\):\n(?:    .*\n)+', s)
body = m.group(0)
s = s.replace(body, '\n', 1)
s = rep(s, 'from utils.security import', 'from utils.series_index import index_series as _index_series\nfrom utils.security import', "series")
wr("routers/series.py", s)
idx = '"""Indexación de series en el buscador (compartida por routers/series.py y utils/search_sync.py)."""\nfrom datetime import datetime, timezone\n\nfrom utils.search_sync import get_engine\nfrom utils.search_text import normalize, tokens\n\n\ndef _now():\n    return datetime.now(timezone.utc)\n\n' + body.replace("def _index_series(s: dict):", "def index_series(s: dict):").replace("    from utils.search_sync import get_engine\n", "").replace("    from utils.search_text import normalize, tokens\n", "").lstrip("\n")
wr("utils/series_index.py", idx)
s = rd("utils/search_sync.py")
s = rep(s, 'from routers.series import _index_series', 'from utils.series_index import index_series as _index_series', "sync")
wr("utils/search_sync.py", s)

# ---------- credits / money ----------
s = rd("routers/credits.py")
s = rep(s, 'CREDIT_PACKS = {"c5": {"usd": 500, "name": "5 USD en créditos"}, "c10": {"usd": 1000, "name": "10 USD en créditos"}, "c20": {"usd": 2000, "name": "20 USD en créditos"}, "c50": {"usd": 5000, "name": "50 USD en créditos"}}\n', '', "cred")
s = rep(s, 'now_iso = lambda: datetime.now(timezone.utc).isoformat()\n', '', "cred")
s = re.sub(r'\nasync def wallet_of\(user_id: str\) -> dict:\n(?:    .*\n)+?\n', '\n', s, count=1)
s = re.sub(r'\nasync def credit_wallet\(.*\n(?:    .*\n)+?\n', '\n', s, count=1)
s = rep(s, '    from routers.money import get_fees as _fees\n    return float((await _fees()).get("gift_pct", 20.0))', '    return float((await get_fees()).get("gift_pct", 20.0))', "cred")
s = s.replace('    from routers.money import is_admin\n', '')
s = rep(s, 'from models.user import User\n', 'from models.user import User\nfrom services.financial import CREDIT_PACKS, now_iso, is_admin, get_fees, wallet_of, credit_wallet  # noqa: F401\n', "cred")
wr("routers/credits.py", s)

s = rd("routers/money.py")
s = rep(s, 'DEFAULT_FEES = {"live_ticket_pct": 15.0, "gift_pct": 20.0, "marketplace_pct": 5.0}\n', '', "money")
s = re.sub(r'\ndef is_admin\(user: User\) -> bool:\n    .*\n', '\n', s, count=1)
s = re.sub(r'\nasync def get_fees\(\) -> dict:\n    .*\n    .*\n', '\n', s, count=1)
s = s.replace('        from routers.credits import CREDIT_PACKS\n', '').replace('        from routers.credits import credit_wallet\n', '')
s = rep(s, 'from models.user import User\n', 'from models.user import User\nfrom services.financial import DEFAULT_FEES, CREDIT_PACKS, is_admin, get_fees, credit_wallet  # noqa: F401\n', "money")
wr("routers/money.py", s)

# ---------- places dynamic import ----------
s = rd("routers/places.py")
s = rep(s, 'today = __import__("datetime").datetime.now().weekday()', 'today = datetime.now().weekday()', "places")
if not re.search(r'^from datetime import .*\bdatetime\b', s, re.M) and not re.search(r'^import datetime', s, re.M):
    s = s.replace("\nimport ", "\nfrom datetime import datetime\nimport ", 1)
wr("routers/places.py", s)

# ---------- tests: shared credentials ----------
wr("tests/_creds.py", '''import os
import re


def _from_memory() -> str:
    try:
        txt = open("/app/memory/test_credentials.md", encoding="utf-8").read()
        m = re.search(r"Password:\\s*(\\S+)", txt)
        return m.group(1) if m else ""
    except OSError:
        return ""


TEST_EMAIL = os.environ.get("TEST_USER_EMAIL", "newtest@bruno.com")
TEST_PASSWORD = os.environ.get("TEST_USER_PASSWORD") or _from_memory()
''')
n = 0
for f in glob.glob(B + "tests/*.py"):
    name = os.path.basename(f)
    if name in ("_creds.py",):
        continue
    t = open(f).read()
    if '"Test1234!"' not in t:
        continue
    t = t.replace('os.environ.get("TEST_USER_PASSWORD", "Test1234!")', "TEST_PASSWORD").replace('os.getenv("TEST_USER_PASSWORD", "Test1234!")', "TEST_PASSWORD").replace('"Test1234!"', "TEST_PASSWORD")
    if "from _creds import" not in t:
        lines = t.split("\n")
        i = 0
        if lines and lines[0].startswith('"""'):
            i = 1
            while i < len(lines) and '"""' not in lines[i]: i += 1
            i += 1
        while i < len(lines) and (lines[i].startswith("import ") or lines[i].startswith("from ") or lines[i].strip() == "" or lines[i].startswith("#")):
            i += 1
        lines.insert(i, "from _creds import TEST_PASSWORD  # noqa: E402")
        t = "\n".join(lines)
    open(f, "w").write(t); n += 1
print("tests patched:", n)
