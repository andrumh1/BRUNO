"""Extrae textos literales del servidor (detail="...", "message": "...", títulos de notificación) y los traduce ES→EN en backend/i18n/en.json."""
import asyncio, json, os, re, sys, glob
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

OUT = "/app/backend/i18n/en.json"
PATTERNS = [
    re.compile(r'detail\s*=\s*(?P<q>["\'])(?P<s>(?:(?!(?P=q)).)+?)(?P=q)'),
    re.compile(r'"message"\s*:\s*(?P<q>["\'])(?P<s>(?:(?!(?P=q)).)+?)(?P=q)'),
    re.compile(r'"hint"\s*:\s*(?P<q>["\'])(?P<s>(?:(?!(?P=q)).)+?)(?P=q)'),
    re.compile(r'"title"\s*:\s*(?P<q>["\'])(?P<s>(?:(?!(?P=q)).)+?)(?P=q)'),
    re.compile(r'(?:notify_user|_notify)\([^)]*?(?P<q>["\'])(?P<s>[A-ZÁÉÍÓÚÑ¡¿][^"\']{3,90}?)(?P=q)'),
]
SPANISH = re.compile(r"[áéíóúñ¿¡]|\b(el|la|los|las|de|del|no|se|tu|su|un|una|para|con|por|que|ya|sin|al)\b", re.I)


def extract():
    found = set()
    for f in glob.glob("/app/backend/routers/*.py") + glob.glob("/app/backend/utils/*.py"):
        src = open(f, encoding="utf-8").read()
        for pat in PATTERNS:
            for m in pat.finditer(src):
                s = m.group("s").strip()
                if "{" in s or "}" in s or len(s) < 3 or len(s) > 240:
                    continue
                if not SPANISH.search(s):
                    continue
                found.add(s)
    return sorted(found)


SYS = ("You translate Spanish server messages (API errors, validation hints, notification titles) of a social app (BRUNO) into natural, concise US English. "
       "Return ONLY a JSON object mapping each original string to its translation. Keep punctuation, «quotes», @mentions, brand names (BRUNO, MALL, Octo, PIUP, Reels, Lives) unchanged. "
       "Strings already in English stay identical.")


async def main():
    strings = extract()
    en = json.load(open(OUT)) if os.path.exists(OUT) else {}
    todo = [s for s in strings if s not in en]
    print("literals:", len(strings), "to translate:", len(todo))
    if "--dry" in sys.argv:
        print("\n".join(todo[:40])); return
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    key = os.environ["EMERGENT_LLM_KEY"]
    B = 60
    for i in range(0, len(todo), B):
        batch = todo[i:i + B]
        chat = LlmChat(api_key=key, session_id=f"srv-i18n-{i}", system_message=SYS).with_model("openai", "gpt-5.4-mini")
        for attempt in range(3):
            try:
                out = (await chat.send_message(UserMessage(text=json.dumps(batch, ensure_ascii=False)))).strip()
                if out.startswith("```"):
                    out = out.split("\n", 1)[1].rsplit("```", 1)[0]
                data = json.loads(out)
                for k in batch:
                    v = data.get(k)
                    if isinstance(v, str) and v.strip():
                        en[k] = v.strip()
                break
            except Exception as e:  # noqa: BLE001
                print("retry", i, attempt, str(e)[:120])
        json.dump(en, open(OUT, "w"), ensure_ascii=False, indent=2, sort_keys=True); open(OUT, "a").write("\n")
        print(f"{i + len(batch)}/{len(todo)} keys={len(en)}", flush=True)

asyncio.run(main())
