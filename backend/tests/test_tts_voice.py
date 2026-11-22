# Voz de BRUNO (TTS): voices, prefs, speak (+cache), public card speak, AI voice-note in chat
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CHAT_AB = "a29112dd-966c-4dcd-b218-974b520a65c7"
PUBLIC_CARD = "2b77bed4-0bd0-4132-b476-3fe33ece35b4"
PRIVATE_CARD = "3e09a314-fba7-447e-83f3-84861028aad3"
FOREIGN_CHAT = "066f4a8e-8e0a-42f5-8c9e-36de562b313f"
TEXT = "Hola, esto es una prueba corta de voz."


def _login(ident):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ident, "password": "Prueba1234!"})
    if r.status_code != 200:
        pytest.skip(f"login {ident} failed {r.status_code} {r.text[:200]}")
    tok = r.json().get("token") or r.json().get("access_token")
    if tok:
        s.headers["Authorization"] = f"Bearer {tok}"
    return s


@pytest.fixture(scope="module")
def a():
    return _login("testa.qa")


@pytest.fixture(scope="module")
def b():
    return _login("testb.qa")


# --- voices catalog ---
def test_voices_anonymous():
    r = requests.get(f"{API}/ai/voices")
    assert r.status_code == 200
    d = r.json()
    assert len(d["voices"]) == 9
    assert [q["id"] for q in d["qualities"]] == ["standard", "hd"]
    assert d["speeds"] == [0.75, 1.0, 1.25, 1.5]
    assert d["sample_text"]
    assert d["prefs"] == {"voice": "nova", "speed": 1.0, "quality": "standard"}


# --- prefs ---
def test_prefs_requires_auth():
    assert requests.get(f"{API}/ai/voice-prefs").status_code == 401
    assert requests.put(f"{API}/ai/voice-prefs", json={"voice": "onyx"}).status_code == 401


def test_prefs_put_get_and_invalid(a):
    orig = a.get(f"{API}/ai/voice-prefs").json()
    try:
        r = a.put(f"{API}/ai/voice-prefs", json={"voice": "onyx", "speed": 1.25, "quality": "hd"})
        assert r.status_code == 200 and r.json() == {"voice": "onyx", "speed": 1.25, "quality": "hd"}
        assert a.get(f"{API}/ai/voice-prefs").json() == {"voice": "onyx", "speed": 1.25, "quality": "hd"}
        assert a.get(f"{API}/ai/voices").json()["prefs"]["voice"] == "onyx"
        r = a.put(f"{API}/ai/voice-prefs", json={"voice": "hacker", "speed": 9, "quality": "x"})
        assert r.status_code == 200
        d = r.json()
        assert d["voice"] == "onyx" and d["quality"] == "hd"
        assert d["speed"] in (1.25, 1.5)
        print("speed after speed=9 ->", d["speed"])
        r = a.put(f"{API}/ai/voice-prefs", json={"speed": "abc"})
        print("speed=abc ->", r.status_code)
        assert r.status_code in (200, 422)
    finally:
        a.put(f"{API}/ai/voice-prefs", json=orig)


# --- speak ---
def test_speak_errors(a):
    assert requests.post(f"{API}/ai/speak", json={"text": TEXT}).status_code == 401
    r = a.post(f"{API}/ai/speak", json={"text": "   "})
    assert r.status_code == 400


def test_speak_and_cache(a):
    t0 = time.time()
    r1 = a.post(f"{API}/ai/speak", json={"text": TEXT, "voice": "nova", "speed": 1.0, "quality": "standard"}, timeout=90)
    d1 = time.time() - t0
    assert r1.status_code == 200, r1.text[:200]
    assert r1.headers["content-type"].startswith("audio/mpeg")
    assert len(r1.content) > 5000
    t0 = time.time()
    r2 = a.post(f"{API}/ai/speak", json={"text": TEXT, "voice": "nova", "speed": 1.0, "quality": "standard"}, timeout=90)
    d2 = time.time() - t0
    assert r2.status_code == 200 and r2.content == r1.content
    print(f"first {d1:.2f}s second {d2:.2f}s")
    assert d2 < max(d1, 1.5)


# --- public card ---
def test_card_speak_public_and_errors():
    r = requests.post(f"{API}/ai/speak/card/{PUBLIC_CARD}?lang=es", timeout=90)
    assert r.status_code == 200, r.text[:200]
    assert r.headers["content-type"].startswith("audio/mpeg") and len(r.content) > 5000
    assert requests.post(f"{API}/ai/speak/card/nonexistent-card-xyz").status_code == 404
    assert requests.post(f"{API}/ai/speak/card/{PRIVATE_CARD}").status_code == 403


# --- voice note ---
def test_voice_note_errors(a):
    assert requests.post(f"{API}/ai/voice-note", json={"chat_id": CHAT_AB, "text": TEXT}).status_code == 401
    assert a.post(f"{API}/ai/voice-note", json={"chat_id": CHAT_AB, "text": " "}).status_code == 400
    assert a.post(f"{API}/ai/voice-note", json={"chat_id": FOREIGN_CHAT, "text": TEXT}).status_code == 404


def test_voice_note_create_visible_to_both(a, b):
    r = a.post(f"{API}/ai/voice-note", json={"chat_id": CHAT_AB, "text": "TEST_ " + TEXT}, timeout=120)
    assert r.status_code == 200, r.text[:300]
    m = r.json()
    assert m["message_type"] == "audio"
    assert "cloudinary" in m["attachments"][0]["url"] and m["attachments"][0]["url"].endswith(".mp3")
    assert m["transcript"] == "TEST_ " + TEXT
    assert m["transcript_status"] == "done" and m["ai_voice"] is True
    for s in (a, b):
        msgs = s.get(f"{API}/chats/{CHAT_AB}/messages").json()
        lst = msgs if isinstance(msgs, list) else msgs.get("messages", [])
        assert any(x["id"] == m["id"] for x in lst)
    print("voice note id", m["id"])
