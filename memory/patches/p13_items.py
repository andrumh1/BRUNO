import re, json
B="/app/backend/"; F="/app/frontend/src/"
def rd(p): return open(p).read()
def wr(p,s): open(p,"w").write(s)
def rep(s,a,b,p,count=1):
    assert a in s, f"{p}: {a[:80]}"; return s.replace(a,b,count)

# ---------- backend: card models + update logic + router registration
s = rd(B+"routers/cards.py")
s = s.replace("    banner_url: Optional[str] = None\n", "    banner_url: Optional[str] = None\n    banner_credit: Optional[dict] = None\n    verification_status: Optional[str] = None\n")
s = rep(s, '''    update_data = {k: v for k, v in card_input.model_dump().items() if v is not None}
    if "card_design" in update_data:''',
'''    update_data = {k: v for k, v in card_input.model_dump().items() if v is not None}
    loc = update_data.get("location")
    if isinstance(loc, dict) and isinstance(loc.get("lat"), (int, float)) and isinstance(loc.get("lng"), (int, float)) and -90 <= loc["lat"] <= 90 and -180 <= loc["lng"] <= 180:
        loc.pop("pending_verification", None)
        if existing.get("verification_status") == "por_verificar":
            update_data.update({"is_draft": False, "is_public": True, "show_in_feed": True, "verification_status": None})
    if "card_design" in update_data:''', "cards")
wr(B+"routers/cards.py", s)

sv = rd(B+"server.py")
sv = rep(sv, "api_router.include_router(sso_router)", "from routers.wikimedia import router as wikimedia_router  # noqa: E402\napi_router.include_router(wikimedia_router)\napi_router.include_router(sso_router)", "server")
wr(B+"server.py", sv)

# ---------- frontend: banner soft gradient + credit caption
h = rd(F+"components/cards/modules/CardHeader.jsx")
h = rep(h, '''  const bannerBg = design.banner.style === "image" && data.banner_url ? undefined : design.banner.style === "color" ? design.colors.accent : `linear-gradient(135deg, ${design.colors.accent}, ${rgba(design.colors.accent, 0.55)})`;''',
'''  const hasBannerImage = design.banner.style === "image" && !!data.banner_url;
  // Sin foto: degradado suave en tonos del fondo (crema) con un velo mínimo del acento; nunca gris oscuro ni transparente.
  const bannerBg = hasBannerImage ? undefined : design.banner.style === "color" ? design.colors.accent : `linear-gradient(135deg, ${rgba(design.colors.accent, 0.16)} 0%, ${rgba(design.colors.accent, 0.06)} 55%, ${rgba(design.colors.accent, 0.12)} 100%), ${design.colors.background}`;''', "header")
h = rep(h, '''      {design.banner.style === "image" && data.banner_url && <img src={data.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/35" />''',
'''      {hasBannerImage && <img src={data.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      {hasBannerImage ? <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/35" /> : <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/[0.04]" />}
      {hasBannerImage && data.banner_credit?.author && (
        <a href={data.banner_credit.source_url || "#"} target="_blank" rel="noreferrer" className="absolute bottom-1.5 right-2 max-w-[70%] truncate rounded-full bg-black/45 px-2 py-0.5 text-[9px] text-white/90" data-testid="banner-credit">
          {data.banner_credit.author} · {data.banner_credit.license}{data.banner_credit.source ? ` · ${data.banner_credit.source}` : ""}
        </a>
      )}''', "header")
wr(F+"components/cards/modules/CardHeader.jsx", h)

# ---------- MediaPanel: Wikimedia button for banner + gallery
m = rd(F+"components/cards/builder/MediaPanel.jsx")
m = rep(m, 'import { Upload, Trash2, ImagePlus, Loader2 } from "lucide-react";', 'import { Upload, Trash2, ImagePlus, Loader2, BadgeCheck } from "lucide-react";\nimport WikimediaPicker from "./WikimediaPicker";', "media")
m = rep(m, '''        {showcase && !card.banner_url && <p className="text-[11px] text-muted-foreground">''',
'''        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setWiki("banner")} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border hover:border-primary/50" data-testid="wikimedia-banner-btn"><BadgeCheck className="w-3.5 h-3.5 text-primary" />{__t("Foto verificada (Wikimedia Commons)")}</button>
          {card.banner_credit?.author && <span className="text-[10px] text-muted-foreground truncate" data-testid="banner-credit-label">{__t("Crédito")}: {card.banner_credit.author} · {card.banner_credit.license}</span>}
        </div>
        <WikimediaPicker open={!!wiki} onOpenChange={(o) => !o && setWiki(null)} token={token} initialQuery={card.title || ""} onPick={({ url, credit }) => { if (wiki === "gallery") update({ gallery_photos: [...(card.gallery_photos || []), url], gallery_credits: { ...(card.gallery_credits || {}), [url]: credit } }); else update({ banner_url: url, banner_credit: credit }); }} />
        {showcase && !card.banner_url && <p className="text-[11px] text-muted-foreground">''', "media")
wr(F+"components/cards/builder/MediaPanel.jsx", m)

# ---------- ContentPanel: LocationPanel
c = rd(F+"components/cards/builder/ContentPanel.jsx")
c = rep(c, '''      <Section title={__t("Contacto por finalidad")}''', '''      <LocationPanel card={card} update={update} token={token} />
      <Section title={__t("Contacto por finalidad")}''', "content")
c = rep(c, 'import { Section,', 'import LocationPanel from "./LocationPanel";\nimport { Section,', "content")
wr(F+"components/cards/builder/ContentPanel.jsx", c)
pb = rd(F+"pages/CardBuilderPage.jsx")
pb = rep(pb, '<ContentPanel card={card} update={b.update} design={card.card_design} />', '<ContentPanel card={card} update={b.update} design={card.card_design} token={token} />', "builder")
wr(F+"pages/CardBuilderPage.jsx", pb)

# ---------- MyProfilePage: "Por verificar" badge
mp = rd(F+"pages/MyProfilePage.jsx")
mp = re.sub(r'\{card\.is_draft && <span className="absolute top-1 left-1 rounded-full bg-amber-500 text-wh([^>]*)>([^<]*)</span>\}',
            lambda mm: '{card.is_draft && <span className="absolute top-1 left-1 rounded-full bg-amber-500 text-wh'+mm.group(1)+'>{card.verification_status === "por_verificar" ? __t("Por verificar") : '+mm.group(2).strip()+'}</span>}', mp, count=1)
wr(F+"pages/MyProfilePage.jsx", mp)

d = json.load(open(F+"i18n/en.json"))
d.update({"Fotos verificadas de Wikimedia Commons":"Verified photos from Wikimedia Commons","Busca el lugar, monumento o ciudad…":"Search the place, landmark or city…","Solo se muestran imágenes con licencia libre (CC BY, CC BY-SA, CC0 o dominio público). El autor y la licencia se guardan y se muestran en la tarjeta.":"Only freely licensed images are shown (CC BY, CC BY-SA, CC0 or public domain). Author and license are saved and shown on the card.","Sin resultados con licencia libre. Prueba otro nombre.":"No freely licensed results. Try another name.","Autor":"Author","Ver fuente":"View source","No se pudo buscar en Wikimedia Commons":"Couldn't search Wikimedia Commons","Foto verificada (Wikimedia Commons)":"Verified photo (Wikimedia Commons)","Crédito":"Credit","Ubicación en el mapa":"Map location","Por verificar: este lugar no tiene coordenadas reales. Búscalo o toca el mapa para asignarlas; hasta entonces sigue como borrador sin pin.":"To verify: this place has no real coordinates yet. Search it or tap the map to assign them; until then it stays a draft without a pin.","Sin coordenadas":"No coordinates","Buscar dirección o lugar…":"Search an address or place…","Ocultar mapa":"Hide map","Elegir tocando el mapa":"Pick by tapping the map","Con coordenadas: la tarjeta aparece en el mapa.":"With coordinates: the card shows on the map.","Coordenadas asignadas: la tarjeta pasará a publicada al guardar":"Coordinates assigned: the card will be published when you save","Ubicación actualizada":"Location updated","Sin resultados. Prueba con ciudad o dirección.":"No results. Try a city or address.","No se pudo buscar la dirección":"Couldn't search the address","Por verificar":"To verify"})
json.dump(d, open(F+"i18n/en.json","w"), ensure_ascii=False, indent=2); open(F+"i18n/en.json","a").write("\n")
print("ok")
