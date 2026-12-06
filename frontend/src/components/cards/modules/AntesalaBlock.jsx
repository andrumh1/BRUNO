/* Bloque público de una Antesala: tarjetas incluidas resueltas por el servidor (acceso público / PIN / invitados), destacada primero. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Lock, Star, Loader2 } from "lucide-react";
import { Surface, SectionTitle } from "./Surface";
import { rgba } from "@/lib/cardDesign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const TYPE_LABEL = { personal: "Personal", negocio: "Negocio", empresarial: "Empresa", evento: "Evento", invitacion: "Invitación", oferta_trabajo: "Oferta laboral", busqueda_personal: "Búsqueda de personal", solicitud_servicio: "Solicitud de servicio", servicios: "Servicios", lugares: "Lugares", curriculum: "Currículum", guardian: "Guardián", mascotas: "Mascotas", antesala: "Antesala" };

const MiniCard = ({ c, featured, tx, reason }) => (
  <Link to={c.url} className={`block rounded-2xl overflow-hidden border transition-transform hover:scale-[1.02] active:scale-[0.98] ${featured ? "col-span-2" : ""}`} style={{ borderColor: rgba(tx, 0.12), background: rgba(tx, 0.04) }} data-testid={`antesala-card-${c.id}`} data-featured={featured ? "1" : undefined}>
    <div className={`${featured ? "h-28" : "h-16"} relative`} style={{ background: c.banner_url ? undefined : `linear-gradient(135deg, ${c.color || "#f97316"}, ${c.color || "#ea580c"}cc)` }}>
      {c.banner_url && <img src={c.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
      {featured && <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/55 text-white text-[10px] font-bold px-2 py-0.5"><Star className="w-3 h-3" />{__t("Destacada")}{reason ? ` · ${reason}` : ""}</span>}
      {c.avatar_url && <img src={c.avatar_url} alt="" className={`absolute ${featured ? "w-14 h-14 -bottom-6 left-3" : "w-10 h-10 -bottom-4 left-2"} rounded-full object-cover border-2 border-white shadow`} loading="lazy" />}
    </div>
    <div className={`${c.avatar_url ? (featured ? "pt-7" : "pt-5") : "pt-2"} px-3 pb-2.5`}>
      <p className={`font-bold truncate ${featured ? "text-base" : "text-sm"}`}>{c.title}</p>
      <p className="text-[11px] opacity-70 truncate">{__t(TYPE_LABEL[c.card_type] || c.card_type)}{c.subtitle ? ` · ${c.subtitle}` : ""}</p>
    </div>
  </Link>
);

export const AntesalaBlock = ({ cardId, data, design }) => {
  const { token } = useAuth();
  const [res, setRes] = useState(null);
  const [pin, setPin] = useState("");
  const [sent, setSent] = useState(null);
  const tx = design.colors.text;
  useEffect(() => {
    if (!cardId || data?.is_example) { if (data?.example_antesala) setRes(data.example_antesala); return; }
    let alive = true;
    axios.get(`${API}/subcard-flows/antesala/${cardId}`, { params: sent ? { pin: sent } : {}, headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => alive && setRes(r.data)).catch(() => alive && setRes({ enabled: false, cards: [] }));
    return () => { alive = false; };
  }, [cardId, token, sent, data?.is_example, data?.example_antesala]);
  if (data?.is_example && !data?.example_antesala) return null;
  if (!res) return <div className="py-6 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin opacity-60" /></div>;
  if (!res.enabled) return null;
  if (res.locked) return (
    <Surface design={design} className="p-4 text-center space-y-2" data-testid="antesala-locked" data-access={res.access}>
      <Lock className="w-6 h-6 mx-auto opacity-70" />
      {res.access === "pin" ? <>
        <p className="text-sm font-semibold">{__t("Esta antesala pide un PIN")}</p>
        <div className="flex gap-2 max-w-xs mx-auto"><Input value={pin} onChange={(e) => setPin(e.target.value)} inputMode="numeric" placeholder="PIN" className="rounded-xl bg-background/60 text-center font-mono" data-testid="antesala-pin-input" /><Button className="rounded-full" onClick={() => setSent(pin)} data-testid="antesala-pin-btn">{__t("Entrar")}</Button></div>
        {sent && <p className="text-xs text-destructive" data-testid="antesala-pin-error">{__t("PIN incorrecto")}</p>}
      </> : <p className="text-sm" data-testid="antesala-invited-only">{__t("Esta antesala es solo para @usuarios invitados.")} {!token && __t("Inicia sesión para comprobar tu acceso.")}</p>}
    </Surface>
  );
  if (!res.cards?.length) return <Surface design={design} className="p-4 text-center text-sm opacity-70" data-testid="antesala-empty">{__t("Esta antesala aún no tiene tarjetas incluidas.")}</Surface>;
  const feat = res.cards.find((c) => c.id === res.featured);
  const rest = res.cards.filter((c) => c.id !== res.featured);
  const layout = design?.antesala?.layout || res.layout;
  return (
    <div data-testid="antesala-block" data-layout={layout}>
      <SectionTitle design={design}>{__t("Tarjetas en esta antesala")} · {res.cards.length}</SectionTitle>
      <div className={layout === "list" ? "grid gap-2" : "grid grid-cols-2 gap-2"}>
        {feat && <MiniCard c={feat} featured tx={tx} reason={res.featured_reason} />}
        {rest.map((c) => <MiniCard key={c.id} c={c} tx={tx} />)}
      </div>
    </div>
  );
};

export default AntesalaBlock;
