import os
import re


def _from_memory() -> str:
    try:
        txt = open("/app/memory/test_credentials.md", encoding="utf-8").read()
        m = re.search(r"Password:\s*(\S+)", txt)
        return m.group(1) if m else ""
    except OSError:
        return ""


TEST_EMAIL = os.environ.get("TEST_USER_EMAIL", "newtest@bruno.com")
TEST_PASSWORD = os.environ.get("TEST_USER_PASSWORD") or _from_memory()
