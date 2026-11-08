import re, json
# 1) hashtag page: match hashtags array OR content, escape regex
p="/app/backend/routers/social.py"; s=open(p).read()
old='{"hashtags": {"$regex": f"^{tag}$", "$options": "i"}, "is_deleted": {"$ne": True}}'
assert old in s
s=s.replace(old,'{"$or": [{"hashtags": {"$regex": f"^#?{re.escape(tag.lstrip(\'#\'))}$", "$options": "i"}}, {"content": {"$regex": f"#{re.escape(tag.lstrip(\'#\'))}(?![\\\\w])", "$options": "i"}}], "is_deleted": {"$ne": True}}')
if not re.search(r"^import re$", s, re.M):
    s=s.replace("import uuid","import re\nimport uuid",1) if "import uuid" in s else "import re\n"+s
open(p,"w").write(s)

# 2) translate: strip triple quotes BEFORE caching; cached path returns same_language
p="/app/backend/routers/chat_ai.py"; s=open(p).read()
s=s.replace('    translated = lines[1].strip() if detected else out\n','    translated = (lines[1].strip() if detected else out).strip().strip(\'"\').strip()\n    translated = re.sub(r\'^"""|"""$\', "", translated).strip()\n',1)
s=s.replace('        return {"translated": cached["translated"], "detected": cached.get("detected"), "target": target, "cached": True}',
 '        tr = re.sub(r\'^"""|"""$\', "", (cached["translated"] or "").strip()).strip()\n        det = cached.get("detected")\n        return {"translated": tr, "detected": det, "target": target, "cached": True, "same_language": bool(det and det[:2] == target[:2])}')
open(p,"w").write(s)

# 3) search UI: suggestions visible while typing (keep "typing" until the user submits); labels via i18n
p="/app/frontend/src/components/search/useSearch.js"; s=open(p).read()
s=s.replace('      try { const r = await axios.get(`${API}/search/suggest`, { params: { q: text }, headers }); setSuggestions(r.data || []); } catch { setSuggestions([]); }\n      run(text, type, sort, 0);',
 '      try { const r = await axios.get(`${API}/search/suggest`, { params: { q: text }, headers }); setSuggestions(r.data || []); } catch { setSuggestions([]); }\n      run(text, type, sort, 0, false, true);')
s=s.replace('  const run = useCallback(async (query, t = type, s = sort, pg = 0, append = false) => {','  const run = useCallback(async (query, t = type, s = sort, pg = 0, append = false, keepTyping = false) => {')
s=s.replace('      setStatus(empty ? "empty" : "results");','      setStatus(empty ? "empty" : keepTyping ? "typing" : "results");')
open(p,"w").write(s)
p="/app/frontend/src/pages/SearchPage.jsx"; s=open(p).read()
s=s.replace('{GROUP_LABEL[g.kind] || g.kind}','{__t(GROUP_LABEL[g.kind] || g.kind)}')
s=s.replace('data-testid={`search-filter-${k}`}>{label}</button>','data-testid={`search-filter-${k}`}>{__t(label)}</button>')
open(p,"w").write(s)

# 4) camera gallery sheet above bottom nav + fits viewport
p="/app/frontend/src/components/camera/CameraGallerySheet.jsx"; s=open(p).read()
s=s.replace('z-[135]','z-[10000]')
s=s.replace('style={{ paddingBottom: "calc(var(--safe-bottom, 0px) + 16px)", maxHeight: "70vh" }}','style={{ paddingBottom: "calc(max(var(--nav-reserve, 0px), var(--safe-bottom, 0px)) + 16px)", maxHeight: "80vh", overflowY: "auto" }}')
open(p,"w").write(s)

# 5) camera image preview testid
p="/app/frontend/src/pages/BrunoCameraPage.jsx"; s=open(p).read()
s=s.replace('<img src={capturedMedia.data} alt="Captured" className="w-full h-full object-cover" style={getFilterStyle()} />','<img src={capturedMedia.data} alt="Captured" className="w-full h-full object-cover" style={getFilterStyle()} data-testid="camera-preview-image" />')
open(p,"w").write(s)

# 6) translated caption contrast in reels (tone own → readable on video) + i18n extra keys
p="/app/frontend/src/components/TranslateButton.jsx"; s=open(p).read()
s=s.replace('${tone === "own" ? "bg-white/10" : "bg-primary/5"}','${tone === "own" ? "bg-black/55 text-white" : "bg-primary/5"}')
open(p,"w").write(s)
d=json.load(open("/app/frontend/src/i18n/en.json"))
d.update({"Personas":"People","Empresas":"Businesses","Publicaciones":"Posts","Tarjetas":"Cards","Tienda":"Store","Comentarios":"Comments","Todo":"All","Respuestas públicas de BRUNO IA":"Public BRUNO AI answers","Mis conversaciones con BRUNO IA":"My BRUNO AI conversations","Configuracion":"Settings","Cambiar contrasena":"Change password","Publico":"Public"})
json.dump(d, open("/app/frontend/src/i18n/en.json","w"), ensure_ascii=False, indent=2); open("/app/frontend/src/i18n/en.json","a").write("\n")
print("ok")
