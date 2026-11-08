import json, re
# backend prompt: never translate hashtags / usernames / brands
p="/app/backend/routers/chat_ai.py"; s=open(p).read()
s=s.replace('Conserva emojis, menciones (@nombre), enlaces y saltos de línea. "',
 'Conserva emojis, menciones (@nombre), enlaces y saltos de línea. NUNCA traduzcas ni alteres los hashtags (#palabra), nombres de usuario ni marcas: cópialos exactamente igual. "')
# post-process: restore any hashtag the model altered (compare sets)
s=s.replace('    translated = lines[1].strip() if detected else out\n',
 '    translated = lines[1].strip() if detected else out\n    src_tags = re.findall(r"#[\\w\\u00C0-\\u024F]+", text)\n    out_tags = re.findall(r"#[\\w\\u00C0-\\u024F]+", translated)\n    if src_tags and src_tags != out_tags:\n        for i, tag in enumerate(out_tags):\n            if i < len(src_tags) and tag != src_tags[i]:\n                translated = translated.replace(tag, src_tags[i], 1)\n        missing = [t for t in src_tags if t not in translated]\n        if missing:\n            translated = translated.rstrip() + " " + " ".join(missing)\n')
if not re.search(r"^import re$", s, re.M):
    s = "import re\n" + s
open(p,"w").write(s)

# TranslateButton labels via i18n
p="/app/frontend/src/components/TranslateButton.jsx"; s=open(p).read()
s=s.replace('{state === "loading" ? "Traduciendo…" : state === "shown" ? "Ver original" : state === "error" ? "Reintentar traducción" : compact ? "Traducir" : `Traducir${result?.detected ? ` (${result.detected})` : ""}`}',
 '{state === "loading" ? __t("Traduciendo…") : state === "shown" ? __t("Ver original") : state === "error" ? __t("Reintentar traducción") : compact ? __t("Traducir") : `${__t("Traducir")}${result?.detected ? ` (${result.detected})` : ""}`}')
open(p,"w").write(s)

# ReelItem: translate button under caption
p="/app/frontend/src/components/reels/ReelItem.jsx"; s=open(p).read()
if "TranslateButton" not in s:
    s=s.replace('import ReelMinimizeMenu from "@/components/reels/ReelMinimizeMenu";','import ReelMinimizeMenu from "@/components/reels/ReelMinimizeMenu";\nimport TranslateButton from "@/components/TranslateButton";')
    anchor='                {renderCaption(caption)}{!expanded && caption.length > 90 && <span className="text-white/70 font-semibold"> … más</span>}\n              </p>\n            )}'
    assert anchor in s
    s=s.replace(anchor, anchor.replace('</p>\n            )}','</p>\n            )}\n            {caption && reel.kind !== "text" && <TranslateButton text={caption} compact tone="own" className="pointer-events-auto" testId={`translate-reel-${reel.id}`} />}'))
open(p,"w").write(s)

d=json.load(open("/app/frontend/src/i18n/en.json"))
d.update({"Traduciendo…":"Translating…","Ver original":"See original","Reintentar traducción":"Retry translation","Traducir":"Translate","Ya está en tu idioma":"Already in your language"})
json.dump(d, open("/app/frontend/src/i18n/en.json","w"), ensure_ascii=False, indent=2); open("/app/frontend/src/i18n/en.json","a").write("\n")
print("ok")
