import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ensureCardFonts } from "@/lib/fonts";
import { CardBackground } from "./modules/CardBackground";
import { CardHeader } from "./modules/CardHeader";
import { ContactBlock, SocialBlock, CtaBlock } from "./modules/ActionBlocks";
import { GalleryBlock, LocationBlock, QRBlock, TypeFieldsBlock } from "./modules/InfoBlocks";
import { SubcardsBlock } from "./modules/SubcardsBlock";
import { AntesalaBlock } from "./modules/AntesalaBlock";
import { LinksBlock, FeaturedBlock, ProBlock, PurposeContactsBlock } from "./modules/ShowcaseBlocks";
import { SectionTitle } from "./modules/Surface";
import { InviteDecor, InviteEnvelope, INVITE_CSS } from "./modules/InvitationHeader";
import { EventFx, EVENT_CSS } from "./modules/EventHeader";
import { JobFx, JOB_CSS } from "./modules/JobHeader";
import { bodyFont, spacingPx, depthShadow, rgba, textAlignFor } from "@/lib/cardDesign";
import { CardLangContext, detectCardLang, translateCardLabel } from "@/lib/cardLabels";
import { t as __t } from "@/contexts/LanguageContext";

// ONE CARD ENGINE: every card (public, preview, builder, thumbnails) renders through this component.
const CardRenderer = ({ data = {}, design, cardId, onChat, seal = true, className = "", style, lang, thumb = false, intro = false }) => {
  ensureCardFonts();
  const ref = useRef(null);
  const cardLang = lang || (data?.is_example && data.example_lang) || detectCardLang();
  const [narrow, setNarrow] = useState(true);
  useEffect(() => { const el = ref.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 600)); ro.observe(el); return () => ro.disconnect(); }, []);
  const pad = spacingPx(design);
  const t = design.colors.text;
  const center = design.layout.align === "center";
  const on = (k) => design.components[k] !== false;
  const socialInHero = design.layout.header === "hero" && design.hero?.social;
  const invite = design.layout.header === "invite";
  const [sealed, setSealed] = useState(() => invite && intro && !thumb && design.invite?.envelope !== false);

  const modules = {
    bio: () => data.description && on("bio") && (
      <p key="bio" className={`text-sm sm:text-base leading-relaxed opacity-85 whitespace-pre-line ${textAlignFor(design)}`} data-testid="card-bio">{data.description}</p>
    ),
    contact: () => on("contact") && <ContactBlock key="contact" data={data} design={design} />,
    social: () => on("social") && !socialInHero && (data.social_links || []).length > 0 && (
      <div key="social">{(design.layout.header || "classic") === "classic" && <SectionTitle design={design}>{__t("Conecta conmigo")}</SectionTitle>}<SocialBlock data={data} design={design} /></div>
    ),
    links: () => on("links") && <LinksBlock key="links" data={data} design={design} />,
    featured: () => on("featured") && <FeaturedBlock key="featured" data={data} design={design} />,
    pro: () => on("pro") && <ProBlock key="pro" data={data} design={design} />,
    purposeContacts: () => on("purposeContacts") && <PurposeContactsBlock key="purposeContacts" data={data} design={design} />,
    gallery: () => on("gallery") && <GalleryBlock key="gallery" data={data} design={design} />,
    location: () => on("location") && <LocationBlock key="location" data={data} design={design} />,
    typeFields: () => on("typeFields") && <TypeFieldsBlock key="typeFields" data={data} design={design} />,
    subcards: () => on("subcards") && <SubcardsBlock key="subcards" cardId={cardId} data={data} design={design} />,
    qr: () => on("qr") && <QRBlock key="qr" cardId={cardId} design={design} data={data} />,
    cta: () => on("cta") && <CtaBlock key="cta" design={design} />,
  };
  const order = [...(design.componentOrder || []), ...Object.keys(modules).filter((k) => !(design.componentOrder || []).includes(k))];
  const antesala = data.card_type === "antesala" && !thumb ? [<AntesalaBlock key="antesala" cardId={cardId} data={data} design={design} />] : [];
  const body = [...antesala, ...order.map((k) => modules[k]?.()).filter(Boolean)].slice(0, thumb ? 2 : undefined); // miniatura: fondo + cabecera + 2 bloques (memoria)
  const premium = design.background?.type === "premium" ? design.premium || {} : null;
  const [pulse, setPulse] = useState(false);
  const pulseT = useRef(null);
  const tapRef = useRef(null);
  // Animación de entrada: UNA vez por entrada a la pantalla (clase retirada al terminar: ni scroll ni re-renders la repiten).
  const [entering, setEntering] = useState(true);
  useEffect(() => { setEntering(true); const t = setTimeout(() => setEntering(false), 1400); return () => clearTimeout(t); }, [data?.id]);
  // El pulso premium solo responde a un toque real (sin desplazamiento): el scroll táctil ya no lo dispara.
  const onDown = premium ? (e) => { tapRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }; } : undefined;
  const onUp = premium ? (e) => {
    const d = tapRef.current; tapRef.current = null;
    if (!d || Date.now() - d.t > 400 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
    clearTimeout(pulseT.current); setPulse(false); requestAnimationFrame(() => setPulse(true)); pulseT.current = setTimeout(() => setPulse(false), 700);
  } : undefined;

  return (
    <CardLangContext.Provider value={cardLang}>
    <div
      ref={ref}
      data-card-renderer
      data-narrow={narrow ? "1" : "0"}
      className={`relative overflow-hidden ${className} ${premium ? `premium-card ${entering ? `premium-enter-${premium.entrance || "fade"}` : "premium-entered"}` : ""} ${pulse ? "premium-pulse" : ""}`}
      onPointerDownCapture={onDown}
      onPointerUpCapture={onUp}
      data-entering={entering ? "1" : "0"}
      style={{ borderRadius: design.layout.radius, color: t, fontFamily: bodyFont(design), boxShadow: depthShadow(design), border: `1px solid ${rgba(t, 0.08)}`, ...style }}
      data-testid="card-container"
      data-premium={premium ? "1" : undefined}
      data-preset={design.preset}
      data-example={data?.is_example ? "1" : undefined}
      onClickCapture={(e) => {
        // Tarjeta de ejemplo: las acciones de contacto/compra se simulan, nunca se abren terceros
        if (!data?.is_example) return;
        const a = e.target.closest("a");
        if (!a) return;
        const h = a.getAttribute("href") || "";
        if (/^(tel:|mailto:|sms:)/.test(h) || /wa\.me|example\.com|maps\./.test(h)) {
          e.preventDefault(); e.stopPropagation();
          window.dispatchEvent(new CustomEvent("bruno:example-action", { detail: { label: a.textContent?.trim(), href: h } }));
        }
      }}
    >
      <CardBackground design={design} data={data} />
      {invite && <><style>{INVITE_CSS}</style><InviteDecor design={design} /></>}
      {design.layout.header === "event" && <><style>{EVENT_CSS}</style><EventFx design={design} /></>}
      {design.layout.header === "job" && <><style>{JOB_CSS}</style><JobFx design={design} /></>}
      {sealed && <InviteEnvelope data={data} design={design} onOpen={() => setSealed(false)} />}
      {data?.is_example && <span className="absolute top-3 left-3 z-20 rounded-full bg-black/55 text-white text-[10px] font-semibold px-2 py-0.5 backdrop-blur" data-testid="card-example-badge">{translateCardLabel("Ejemplo ficticio", cardLang)}</span>}
      {premium && (data?.premium_locked || data?.is_example) && <span className="absolute top-3 right-3 z-20 rounded-full bg-black/55 text-white text-[10px] font-semibold px-2 py-0.5 backdrop-blur inline-flex items-center gap-1" data-testid="card-premium-badge">{__t("✦ Premium")}</span>}
      <div className="relative">
        <CardHeader data={data} design={design} onChat={onChat} pad={pad} narrow={narrow} />
        <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: pad * 0.9 }}>
          {body}
        </div>
        {seal && (
          <div className="flex items-center justify-between pb-4 pt-1" style={{ paddingLeft: pad, paddingRight: pad }} data-testid="card-brand-seal">
            <span className="h-px flex-1 mr-3" style={{ background: `linear-gradient(90deg, transparent, ${rgba(t, 0.35)})` }} />
            <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold tracking-wide hover:scale-105 transition-transform" style={{ backgroundColor: rgba(t, 0.1), color: t }} title={__t("Hecho con BRUNO")}><span className="bruno-mark h-3.5" style={{ color: t }} aria-hidden />{__t("Hecho con BRUNO")}</Link>
            <span className="h-px flex-1 ml-3" style={{ background: `linear-gradient(90deg, ${rgba(t, 0.35)}, transparent)` }} />
          </div>
        )}
      </div>
    </div>
    </CardLangContext.Provider>
  );
};

export default CardRenderer;
