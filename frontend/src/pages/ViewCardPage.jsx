import CardPlacesBar from "@/components/cards/CardPlacesBar";
import React, { useState, useEffect, useCallback } from "react";
import { useShareHit } from "@/lib/shareStats";
import { saveToDevice } from "@/native/files";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import BrunoLogo from "@/components/bruno/BrunoLogo";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import axios from "axios";
import { Share2, QrCode, Globe, ArrowLeft, Pencil, Copy, ExternalLink, Minimize2, Nfc, Sun, Moon, ImageDown, MessageCircle } from "lucide-react";
import { CommentThread } from "@/components/community/CommentThread";
import { ListenButton } from "@/components/tts/ListenButton";
import { useTheme } from "@/contexts/ThemeProvider";
import { renderCardImage } from "@/lib/cardShareImage";
import ShareImageSheet, { CARD_SHARE_FORMATS } from "@/components/bruno/ShareImageSheet";
import { brunoToast } from "@/components/bruno/BrunoToast";
import CardRenderer from "@/components/cards/CardRenderer";
import { CardConnections } from "@/components/bruno/CardConnections";
import { CARD_LANGS, CARD_LANG_KEY, detectCardLang, translateCardLabel } from "@/lib/cardLabels";
import { resolveDesign, deepMerge, luminance } from "@/lib/cardDesign";
import { accentStyleFromHex } from "@/lib/accentScope";
import { useNavScroll } from "@/contexts/NavScrollContext";
import { t as __t } from "@/contexts/LanguageContext";
import { VisitorLanguageHint } from "@/components/cards/VisitorLanguageHint";
import { CardStoreLink } from "@/components/mall/CardStoreLink";
import { PremiumGiftButton } from "@/components/cards/PremiumGiftSheet";
import { shareContent, shareUrlFor } from "@/lib/share";
import { AntesalaDestination, isAntesala } from "@/components/cards/AntesalaDestination";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ViewCardPage = () => {
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const { addMinimizedCard } = useNavScroll();
  const { resolved: resolvedTheme, setTheme } = useTheme();
  useShareHit("card");
  const isDark = resolvedTheme === "dark";
  const [cardLang, setCardLang] = useState(() => detectCardLang());
  const [langOpen, setLangOpen] = useState(false);
  const [card, setCard] = useState(null);
  // Invitación con enlace personal (?inv=…): saludo con el nombre del invitado y confirmación sin cuenta
  const [inviteGuest, setInviteGuest] = useState(null);
  useEffect(() => {
    const tok = new URLSearchParams(window.location.search).get("inv");
    if (!tok) return;
    axios.get(`${process.env.REACT_APP_BACKEND_URL}/api/card-invites/open/${encodeURIComponent(tok)}`).then((r) => setInviteGuest({ ...r.data.guest, token: tok })).catch(() => {});
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showQR, setShowQR] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [qrDest, setQrDest] = useState("card"); // "card" = esta tarjeta · id de una Antesala del dueño = el QR lleva a la Antesala
  const [myCards, setMyCards] = useState([]);
  const [copied, setCopied] = useState(false);
  const [shareSheet, setShareSheet] = useState(false);

  const isOwner = user && card && user.id === card.user_id && !card.is_example;
  const [demo, setDemo] = useState(null);
  // Tope de carga: el loader nunca tapa la pantalla indefinidamente; a los 8 s se muestra error con Reintentar.
  useEffect(() => {
    if (!loading) return undefined;
    const tm = setTimeout(() => { setError(__t("La tarjeta tardó demasiado en cargar. Revisa tu conexión e inténtalo de nuevo.")); setLoading(false); }, 8000);
    return () => clearTimeout(tm);
  }, [loading]);
  useEffect(() => { const on = (e) => setDemo(e.detail); window.addEventListener("bruno:example-action", on); return () => window.removeEventListener("bruno:example-action", on); }, []);
  const [giftDone] = useState(() => new URLSearchParams(window.location.search).get("gift") === "1");

  const fetchCard = useCallback(async () => {
    setLoading(true); setError(""); setCard(null); setShowQR(false); setQrData(null); setShareSheet(false);
    try {
      const invTok = new URLSearchParams(window.location.search).get("inv");
      const qs = cardId.startsWith("example-") ? window.location.search : (invTok ? `?inv=${encodeURIComponent(invTok)}` : "");
      const response = await axios.get(`${API}/cards/${cardId}${qs}`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
      setCard(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Tarjeta no encontrada");
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, token]);

  const handleStartChat = async () => {
    if (!token || !user) { navigate("/login"); return; }
    if (!card?.user_id || card.user_id === user.id) return;
    try {
      const response = await axios.post(`${API}/chats?participant_id=${card.user_id}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      navigate(`/chat/${response.data.id}`);
    } catch (e) {
      console.warn("ViewCardPage: could not start chat", e);
    }
  };

  useEffect(() => { fetchCard(); }, [fetchCard]);

  // Track card view for analytics
  useEffect(() => {
    if (!cardId) return;
    axios.post(`${API}/analytics/cards/${cardId}/view`, null, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      params: { source_url: document.referrer || undefined }
    }).catch(() => {});
  }, [cardId, token]);

  const shortRef = React.useRef({});
  const shortLinkFor = async () => {
    if (card.is_example) return `${window.location.origin}/c/${cardId}`;
    if (shortRef.current[cardId]) return shortRef.current[cardId];
    try {
      const r = await axios.get(`${API}/cards/${cardId}/short`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
      const u = `${window.location.origin}${r.data.path}`; shortRef.current[cardId] = u; return u;
    } catch { return `${window.location.origin}/c/${cardId}`; }
  };
  const renderShareImage = async ({ format = "story", bgColor, phrase, withRef } = {}) => {
    const base = await shortLinkFor();
    const link = withRef ? withRef(base) : base;
    const blob = await renderCardImage(card, { url: link, dark: isDark, format, bgColor, phrase, design, handle: card.owner_username });
    return { blob, name: `bruno-${(card.title || "tarjeta").replace(/[^\w-]+/g, "_")}-${format}.png`, text: `${card.title} · Mi tarjeta BRUNO`, link, label: card.title, targetId: cardId };
  };

  const fetchQRCode = async (dest = qrDest) => {
    try {
      const target = dest && dest !== "card" ? dest : cardId;
      const response = await axios.get(`${API}/cards/${target}/qr`);
      setQrData({ ...response.data, dest });
      setQrDest(dest);
      setShowQR(true);
    } catch (e) {
      console.warn("ViewCardPage: could not fetch QR", e);
      brunoToast.error(__t("No se pudo generar el QR"));
    }
  };
  // Dueño: sus Antesalas (destino alternativo del QR y de las etiquetas NFC)
  useEffect(() => {
    if (!isOwner || !token || isAntesala(card)) { setMyCards([]); return; }
    axios.get(`${API}/cards`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setMyCards(Array.isArray(r.data) ? r.data : [])).catch(() => setMyCards([]));
  }, [isOwner, token, card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Un solo flujo de compartir (icono superior y botón inferior): nativo si existe; si no, la hoja web con WhatsApp · Facebook · X · Telegram · HIVE · Copiar · Imagen.
  const handleShare = async () => {
    const url = shareUrlFor.card(card.id);
    await shareContent({ title: card.title, text: card.subtitle || "", url, kind: "card", onImage: () => setShareSheet(true), onQr: () => fetchQRCode("card") });
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <BrunoLoader />
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="text-center py-16">
            <Globe className="w-16 h-16 text-destructive mx-auto mb-4 opacity-50" />
            <h2 className="text-2xl font-bold mb-2">{__t("Tarjeta no encontrada")}</h2>
            <p className="text-muted-foreground mb-6" data-testid="card-error-text">{error}</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={() => window.location.reload()} data-testid="card-error-retry">{__t("Reintentar")}</Button>
              <Link to="/"><Button>{__t("Volver al inicio")}</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Modo oscuro: fondos claros (crema/blanco) o inválidos/transparentes pasan a gris corporativo con texto crema. Nunca negro sobre negro.
  const baseDesign = resolveDesign(card);
  const lightCard = ["color", "gradient"].includes(baseDesign.background.type) && luminance(baseDesign.background.color) > 0.6;
  const darkOnDark = !lightCard && ["color", "gradient"].includes(baseDesign.background.type) && luminance(baseDesign.colors?.text) < 0.4;
  const design = isDark && lightCard
    ? deepMerge(baseDesign, { background: { color: "#333333", color2: "#2f2f2f" }, colors: { text: "#F9F1EA" } })
    : darkOnDark ? deepMerge(baseDesign, { colors: { text: "#F9F1EA" } }) : baseDesign;
  const bg = design.background.color;
  // Acento propio de la tarjeta (solo en esta página; el acento global de la app no cambia)
  const cardAccent = design.colors?.accent;
  const accentStyle = cardAccent ? accentStyleFromHex(cardAccent, isDark) : {};

  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 72px)", ...accentStyle }} data-testid="view-card-page" data-card-theme={isDark ? "dark" : "light"} data-card-accent={cardAccent || ""}>
      {/* Subtle background glow — decorative only, never above controls nor interactive */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden>
        <div className="absolute top-1/3 left-1/3 w-[500px] h-[500px] rounded-full blur-[140px] opacity-10" style={{ backgroundColor: bg }} />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full blur-[120px] opacity-8" style={{ backgroundColor: bg }} />
      </div>

      {/* Top bar - sticky under the status bar/notch, solid glass so controls stay readable over any card */}
      <div className="sticky top-0 z-40 w-full isolate" data-testid="card-top-bar" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="absolute inset-0 bg-background/90 backdrop-blur-xl border-b border-border/40 pointer-events-none" aria-hidden />
        <div className="relative px-3 sm:px-6 lg:px-10 py-2 flex items-center justify-between gap-2">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)} data-testid="card-back-btn" aria-label={__t("Volver")} className="h-11 w-11 rounded-full bg-card shadow-sm shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
            <Button variant="outline" size="icon" className="h-11 w-11 rounded-full bg-card shadow-sm shrink-0" onClick={() => {
              addMinimizedCard({
                id: cardId,
                title: card?.title || card?.name || '',
                card_type: card?.card_type || '',
                thumbnail: card?.avatar_url || card?.banner_url || null,
              });
              navigate(-1);
            }} data-testid="card-minimize-btn" title={__t("Minimizar")} aria-label={__t("Minimizar")}>
              <Minimize2 className="w-4 h-4" />
            </Button>
            {isOwner && (
              <Button size="sm" onClick={() => navigate(`/cards/${cardId}/edit`)} data-testid="card-edit-btn" className="h-11 rounded-full px-4 shadow-sm shrink-0">
                <Pencil className="w-4 h-4 mr-1.5" /> {__t("Editar")}
              </Button>
            )}
            {isOwner && card.card_type === "evento" && (
              <Button size="sm" onClick={() => navigate(`/cards/${cardId}/publish`)} data-testid="card-publish-event-btn" className="h-11 rounded-full px-4 shadow-sm shrink-0 bg-[#FF7000] hover:bg-[#FF7000]/90 text-white">
                {__t("Publicar")}
              </Button>
            )}
            {isOwner && card.card_type === "invitacion" && (
              <Button size="sm" onClick={() => navigate(`/cards/${cardId}/invites`)} data-testid="card-invites-btn" className="h-11 rounded-full px-4 shadow-sm shrink-0 bg-[#FF7000] hover:bg-[#FF7000]/90 text-white">
                {__t("Enviar")}
              </Button>
            )}
            {isOwner && (
              <Button variant="outline" size="icon" onClick={() => navigate(`/cards/${cardId}/transfer`)} data-testid="card-nfc-transfer-btn" title={__t("Transferir por NFC")} aria-label={__t("Transferir por NFC")} className="h-11 w-11 rounded-full bg-card shadow-sm text-primary shrink-0">
                <Nfc className="w-4 h-4" />
              </Button>
            )}
            <Button variant="outline" size="icon" onClick={() => setTheme(isDark ? "light" : "dark")} data-testid="card-theme-toggle" title={isDark ? __t("Modo claro") : __t("Modo oscuro")} aria-pressed={isDark} className="h-11 w-11 rounded-full bg-card shadow-sm shrink-0">
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="outline" size="icon" onClick={handleShare} data-testid="card-share-btn" aria-label={__t("Compartir")} className="h-11 w-11 rounded-full bg-card shadow-sm shrink-0">
              <Share2 className="w-4 h-4" />
            </Button>
            <ListenButton variant="icon" path={`/ai/speak/card/${cardId}`} query={`?lang=${cardLang === "en" ? "en" : "es"}`} label={__t("Escuchar tarjeta")} testId="card-listen-btn" />
            <Button variant="outline" size="icon" onClick={fetchQRCode} data-testid="card-qr-btn" aria-label={__t("Código QR")} className="h-11 w-11 rounded-full bg-card shadow-sm shrink-0">
              <QrCode className="w-4 h-4" />
            </Button>
            {!card.is_example && (
              <div className="relative shrink-0">
                <button type="button" onClick={() => setLangOpen((v) => !v)} aria-label={translateCardLabel("Idioma de la tarjeta", cardLang)} aria-expanded={langOpen} className="h-11 min-w-11 px-3 rounded-full bg-card shadow-sm border border-input text-xs font-semibold" data-testid="card-lang-select">{cardLang.toUpperCase()}</button>
                {langOpen && (
                  <div className="absolute right-0 top-12 z-40 w-40 rounded-xl border bg-card shadow-lg p-1" role="listbox" data-testid="card-lang-menu">
                    {CARD_LANGS.map((l) => (
                      <button key={l.id} type="button" role="option" aria-selected={l.id === cardLang} onClick={() => { setCardLang(l.id); setLangOpen(false); try { localStorage.setItem(CARD_LANG_KEY, l.id); } catch { /* ignore */ } }} className={`w-full text-left px-3 h-9 rounded-lg text-sm flex items-center justify-between ${l.id === cardLang ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"}`} data-testid={`card-lang-${l.id}`}>{l.label}<span className="text-[10px] opacity-60">{l.short}</span></button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-width card container */}
      <div className="relative z-10 w-full px-3 sm:px-6 lg:px-10 xl:px-16">
        {/* ===== ONE CARD ENGINE ===== */}
        {isOwner && card.premium_locked && (
          <div className="mb-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs flex items-center gap-2" data-testid="premium-locked-owner-notice">
            <span className="flex-1">{__t("Tu plantilla premium aún no está pagada para esta tarjeta: el público ve tu última plantilla gratuita.")}</span>
            <Button size="sm" className="rounded-full h-8" onClick={() => navigate(`/cards/${cardId}/edit`)} data-testid="premium-locked-owner-buy">{__t("Comprar")}</Button>
          </div>
        )}
        {!isOwner && !card.is_example && <VisitorLanguageHint />}
        <CardRenderer intro lang={card.is_example ? undefined : cardLang} data={inviteGuest ? { ...card, __guest: inviteGuest } : card} design={design} cardId={cardId} onChat={card.is_example ? () => window.dispatchEvent(new CustomEvent("bruno:example-action", { detail: { label: __t("Chat"), href: "chat" } })) : card.user_id && (!user || card.user_id !== user.id) ? handleStartChat : null} className="lg:rounded-3xl" />
        {!card.is_example && <CardPlacesBar cardId={cardId} card={card} />}
        {!card.is_example && card.is_public !== false && (
          <section className="mt-6 rounded-2xl border border-border/60 bg-card/70 p-4" data-testid="card-comments-section">
            <h3 className="font-semibold mb-3 inline-flex items-center gap-2"><MessageCircle className="w-4 h-4 text-primary" /> {__t("Comentarios")}</h3>
            <CommentThread targetType="card" targetId={cardId} ownerId={card.user_id} highlightId={new URLSearchParams(window.location.search).get("comment")} composer="top" scroll={false} testid="card-comments" emptyText={__t("Deja un saludo o una recomendación en esta B-Card")} />
          </section>
        )}
        {demo && (
          <div className="fixed inset-0 z-[120] bg-black/60 grid place-items-center p-6" onClick={() => setDemo(null)} role="dialog" aria-modal="true" data-testid="example-demo-modal">
            <div className="w-full max-w-sm rounded-2xl bg-background p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <p className="font-bold">{card.example_lang === "en" ? __t("This is a sample card") : __t("Esta es una tarjeta de ejemplo")}</p>
              <p className="text-sm text-muted-foreground">{card.example_lang === "en" ? `On a real card, "${demo.label}" would contact the owner or open their real link.` : `En una tarjeta real, «${demo.label}» contactaría al titular o abriría su enlace real.`}</p>
              <div className="flex gap-2"><button onClick={() => setDemo(null)} className="flex-1 h-10 rounded-full bg-foreground/[0.06] text-sm font-semibold" data-testid="example-demo-close">{card.example_lang === "en" ? "Close" : __t("Cerrar")}</button><button onClick={() => navigate(`/cards/examples/${card.card_type}?template=${card.example_preset}`)} className="flex-1 h-10 rounded-full bg-primary text-white text-sm font-semibold">{card.example_lang === "en" ? "Create my card" : __t("Crear mi tarjeta")}</button></div>
            </div>
          </div>
        )}
        {card.is_example && (
          <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/[0.06] p-3 flex items-center gap-3" data-testid="example-public-cta">
            <p className="text-xs flex-1">{card.example_lang === "en" ? __t("Fictional sample card. Like this design?") : __t("Tarjeta de ejemplo ficticia. ¿Te gusta este diseño?")}</p>
            <button onClick={() => navigate(`/cards/examples/${card.card_type}?template=${card.example_preset}`)} className="h-9 px-3 rounded-full bg-primary text-white text-xs font-semibold shrink-0" data-testid="example-public-use">{card.example_lang === "en" ? __t("Use this template") : __t("Usar esta plantilla")}</button>
          </div>
        )}
        {!card.is_example && card.user_id && <CardStoreLink userId={card.user_id} preferredStoreId={card.store_id} className="mt-4" />}
        {giftDone && <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm" data-testid="premium-gift-done">✦ {__t("Regalo enviado: la plantilla premium ya está disponible para el dueño de esta tarjeta.")}</div>}
        {!card.is_example && user && !isOwner && card.is_public && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3 py-2" data-testid="premium-gift-box">
            <p className="text-xs text-muted-foreground min-w-0">{__t("¿Te gusta esta tarjeta? Regálale una plantilla premium animada.")}</p>
            <PremiumGiftButton card={card} />
          </div>
        )}
        {/* Share bar */}
        <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
          <Button variant="outline" size="sm" onClick={copyLink} data-testid="card-copy-link">
            {copied ? "Copiado!" : <><Copy className="w-3.5 h-3.5 mr-1.5" /> {__t("Copiar enlace")}</>}
          </Button>
          <Button variant="outline" size="sm" onClick={handleShare} data-testid="card-share-bottom-btn">
            <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> {__t("Compartir")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShareSheet(true)} data-testid="card-share-image-btn" className="border-primary/40 text-primary hover:bg-primary/10" title={__t("Historia 9:16 o cuadrada 1:1 · Instagram, WhatsApp, Facebook, TikTok, LinkedIn")}>
            <ImageDown className="w-3.5 h-3.5 mr-1.5" /> {__t("Imagen para redes")}
          </Button>
          <ShareImageSheet open={shareSheet} onClose={() => setShareSheet(false)} title={__t("Imagen de tu tarjeta")} defaultColor={card.background_color || "#FF7000"} defaultPhrase={card.description || ""} render={renderShareImage} kind="card" formats={CARD_SHARE_FORMATS} />
          {isOwner && (
            <Button size="sm" onClick={() => navigate(`/cards/${cardId}/transfer`)} className="rounded-full" data-testid="card-transfer-nfc-cta">
              <Nfc className="w-3.5 h-3.5 mr-1.5" /> {__t("Transferir por contacto")}
            </Button>
          )}
        </div>

        {/* Conexiones: eventos que organiza/respalda, invitaciones autorizadas y más tarjetas del mismo perfil */}
        {!card.is_example && <div className="px-1"><CardConnections cardId={cardId} current={card.title} /></div>}

        {/* CTA */}
        <div className="text-center mt-8">
          <Link to="/register">
            <Button size="lg" className="shadow-xl">{__t("Crear mi tarjeta BRUNO")}</Button>
          </Link>
          <Link to="/" className="mt-4 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground" data-testid="card-footer-brand">
            <BrunoLogo variant="wordmark" tone="orange" className="h-4" /> {__t("· Tarjetas digitales del futuro")}
          </Link>
        </div>
      </div>

      {/* QR Modal */}
      {showQR && qrData && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowQR(false)}>
          <Card className="w-full max-w-md" onClick={e => e.stopPropagation()}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">{__t("Codigo QR")}</h3>
                <button onClick={() => setShowQR(false)} className="text-muted-foreground hover:text-foreground text-lg">&times;</button>
              </div>
              {isOwner && myCards.length > 0 && (
                <div className="mb-3 space-y-2" data-testid="qr-destination">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{__t("Destino del QR")}</p>
                  <button type="button" onClick={() => fetchQRCode("card")} className={`w-full flex items-center gap-3 rounded-xl border-2 p-2.5 text-left ${qrDest === "card" ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`} data-testid="qr-dest-card" aria-pressed={qrDest === "card"}>
                    <span className="w-9 h-9 rounded-lg grid place-items-center text-white font-bold overflow-hidden shrink-0" style={{ backgroundColor: card.background_color || "#FF7000" }}>{card.avatar_url ? <img src={card.avatar_url} alt="" className="w-full h-full object-cover" /> : (card.title?.charAt(0) || "B")}</span>
                    <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{__t("Esta tarjeta")} · {card.title}</span></span>
                  </button>
                  <AntesalaDestination cards={myCards} selected={qrDest !== "card" ? qrDest : null} onSelect={(id) => fetchQRCode(id)} compact testid="qr-dest-antesala" />
                </div>
              )}
              <div className="p-6 bg-white rounded-xl mb-4 flex items-center justify-center">
                <img src={qrData.qr_code} alt={__t("QR Code")} className="w-56 h-56" data-testid="qr-image" />
              </div>
              <div className="p-2.5 bg-muted rounded-lg mb-3">
                <p className="text-xs text-muted-foreground break-all text-center" data-testid="qr-url">{qrData.card_url}</p>
              </div>
              <Button
                onClick={() => saveToDevice(qrData.qr_code, `bruno-qr-${qrDest !== "card" ? qrDest : cardId}.png`, { title: __t("Mi QR de BRUNO") }).catch(() => {})}
                className="w-full"
                data-testid="qr-download-btn"
              >
                {__t("Descargar QR")}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default ViewCardPage;
