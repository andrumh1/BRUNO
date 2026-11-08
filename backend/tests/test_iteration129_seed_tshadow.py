"""Iteration 129 — guard against the "t is not a function" family + seed-places endpoint."""
import glob
import os
import re

import pytest
import requests

from _creds import TEST_PASSWORD  # noqa: E402

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
SRC = "/app/frontend/src"
CALL = re.compile(r'(?<![\w.$])t\("(?:[^"\\]|\\.)*"\)')
LOCAL_T = re.compile(r"(?m)^\s*(?:const|let|var)\s+t\s*=|\bconst\s*\{[^}]*\bt\b[^}]*\}\s*=(?!\s*useLanguage)")


def test_no_literal_t_calls_in_files_with_local_t():
    """Any t("literal") call in a file that also defines a local `t` must use the aliased global __t instead."""
    offenders = []
    for f in glob.glob(f"{SRC}/**/*.js*", recursive=True):
        if "/ui/" in f or "/i18n/" in f or "/contexts/" in f:
            continue
        s = open(f, encoding="utf-8").read()
        if CALL.search(s) and LOCAL_T.search(s):
            offenders.append(os.path.relpath(f, SRC))
    assert not offenders, f"t(...) literal calls shadowed by a local t in: {offenders}"


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": "testc@brunoqa.com", "password": os.environ.get("TEST_ADMIN_PASSWORD", "Prueba1234!")})
    if r.status_code != 200:
        pytest.skip("no admin account")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_seed_places_requires_admin():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": "newtest@bruno.com", "password": TEST_PASSWORD})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert requests.post(f"{BASE}/api/admin/cards/seed-places", headers=h, json={"dry_run": True}).status_code == 403


def test_seed_places_dry_run_and_idempotent(admin_h):
    d = requests.post(f"{BASE}/api/admin/cards/seed-places", headers=admin_h, json={"owner_email": "newtest@bruno.com", "dry_run": True}).json()
    assert d["created"] + d["existing"] == 1000 and d["failed"] == 0
    assert d["per_country"]["USA"]["created"] + d["per_country"]["USA"]["existing"] == 500
    assert d["per_country"]["Colombia"]["created"] + d["per_country"]["Colombia"]["existing"] == 500
    second = requests.post(f"{BASE}/api/admin/cards/seed-places", headers=admin_h, json={"owner_email": "newtest@bruno.com"}).json()
    assert second["created"] == 0 and second["existing"] == 1000, second
    missing = requests.post(f"{BASE}/api/admin/cards/seed-places", headers=admin_h, json={"owner_email": "nadie@brunocard.com", "dry_run": True})
    assert missing.status_code == 404
