import re, json
R="/app/frontend/src/"
def edit(path, pairs, add_import=None):
    s=open(R+path).read()
    for a,b in pairs:
        if a not in s: print("MISS", path, a[:50]); continue
        s=s.replace(a,b)
    if add_import and add_import not in s:
        s=s.replace('import { t as __t } from "@/contexts/LanguageContext";', add_import,1)
    open(R+path,"w").write(s)

LOC='const dateLocale = () => (getLanguage() === "en" ? "en-US" : "es-ES");'
edit("pages/MyProfilePage.jsx", [
 ("Se unió en {new Date(user.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}",
  "{__t(\"Se unió en\")} {new Date(user.created_at).toLocaleDateString(getLanguage() === \"en\" ? \"en-US\" : \"es-ES\", { month: 'long', year: 'numeric' })}"),
], 'import { t as __t, getLanguage } from "@/contexts/LanguageContext";')
edit("pages/UserProfilePage.jsx", [
 ('return new Date(dateString).toLocaleDateString("es-ES", { month: "long", year: "numeric" });',
  'return new Date(dateString).toLocaleDateString(getLanguage() === "en" ? "en-US" : "es-ES", { month: "long", year: "numeric" });'),
], 'import { t as __t, getLanguage } from "@/contexts/LanguageContext";')
edit("pages/HashtagPage.jsx", [
 ('{posts.length} publicaciones</p>','{posts.length} {__t("publicaciones")}</p>'),
 ('No hay publicaciones con #{tag}</p>','{__t("No hay publicaciones con")} #{tag}</p>'),
])
s=open(R+"pages/HashtagPage.jsx").read()
if "LanguageContext" not in s:
    s=s.replace('import React','import { t as __t } from "@/contexts/LanguageContext";\nimport React',1); open(R+"pages/HashtagPage.jsx","w").write(s)
# search result item: publicaciones / me gusta · comentarios
s=open(R+"components/search/SearchResultItem.jsx").read()
s=re.sub(r'\{([^{}]*?)\} publicaciones', r'{\1} {__t("publicaciones")}', s)
s=s.replace("me gusta ·","{__t(\"me gusta\")} ·").replace("· comentarios","· {__t(\"comentarios\")}") if "me gusta ·" in s else s
if "LanguageContext" not in s: s=s.replace('import React','import { t as __t } from "@/contexts/LanguageContext";\nimport React',1)
open(R+"components/search/SearchResultItem.jsx","w").write(s)
# reels "Ver completo"
edit("components/reels/ReelItem.jsx", [("<Clapperboard className=\"w-3.5 h-3.5\" />Ver completo ·","<Clapperboard className=\"w-3.5 h-3.5\" />{__t(\"Ver completo\")} ·")])
# camera drafts
edit("pages/BrunoCameraPage.jsx", [(">Borradores ({draftCount})<",">{__t(\"Borradores\")} ({draftCount})<")])
# bottom nav aria
edit("components/MobileBottomNav.jsx", [("aria-label={item.isCreate ? 'Crear' : item.label}","aria-label={__t(item.isCreate ? 'Crear' : item.label)}")])
d=json.load(open(R+"i18n/en.json"))
d.update({"No hay publicaciones con":"No posts with","me gusta":"likes","comentarios":"comments","Ver completo":"Watch full","Borradores":"Drafts","Crear":"Create","Tienda":"Store","Mapa":"Map","Buscar":"Search","Notificaciones":"Notifications","Perfil":"Profile","guardadas":"saved","Bloquear con Face ID o huella":"Lock with Face ID or fingerprint","Disponible en la app de BRUNO para iPhone y Android":"Available in the BRUNO app for iPhone and Android","Oscuro":"Dark","Claro":"Light","Recortar":"Trim","Pie de foto...":"Caption...","CONEXIONES":"CONNECTIONS"})
json.dump(d, open(R+"i18n/en.json","w"), ensure_ascii=False, indent=2); open(R+"i18n/en.json","a").write("\n")
print("ok")
