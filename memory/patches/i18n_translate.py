"""Traduce en lote las cadenas de UI faltantes (ES→EN) con la clave universal y las añade a en.json."""
import asyncio, json, os, sys
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from emergentintegrations.llm.chat import LlmChat, UserMessage

MISSING = "/app/memory/patches/i18n_missing.json"
EN = "/app/frontend/src/i18n/en.json"
SYS = ("You translate Spanish UI strings of a social app (BRUNO) into natural, concise US English. "
       "Return ONLY a JSON object mapping each original string to its translation. Keep placeholders, punctuation, emojis, "
       "#hashtags, @mentions, brand names (BRUNO, OVC, Reels, Lives, PiP) unchanged. Strings already in English stay identical.")

async def main():
    missing = json.load(open(MISSING)); en = json.load(open(EN))
    todo = [k for k in missing if k not in en]
    print("to translate:", len(todo))
    key = os.environ["EMERGENT_LLM_KEY"]
    B = 60
    for i in range(0, len(todo), B):
        batch = todo[i:i+B]
        chat = LlmChat(api_key=key, session_id=f"i18n-{i}", system_message=SYS).with_model("openai", "gpt-5.4-mini")
        for attempt in range(3):
            try:
                out = await chat.send_message(UserMessage(text=json.dumps(batch, ensure_ascii=False)))
                out = out.strip()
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
        json.dump(en, open(EN, "w"), ensure_ascii=False, indent=2); open(EN, "a").write("\n")
        print(f"{i+len(batch)}/{len(todo)} done; keys={len(en)}", flush=True)

asyncio.run(main())
