/* Envíos de la Invitación: invitados ilimitados, cada uno con su enlace personal (lo saluda por su nombre y confirma sin cuenta).
   Envío por WhatsApp, correo, SMS, compartir del teléfono o copiando el enlace. Resumen de quién abrió y quién confirmó. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Copy, Mail, MessageCircle, Send, Share2, Trash2, UserPlus, Users, Loader2, Eye, Check, X, Clock, Infinity as InfinityIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const STATUS = {
  yes: { label: "Confirmó", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", Icon: Check },
  no: { label: "No asistirá", cls: "bg-red-500/15 text-red-700 dark:text-red-300", Icon: X },
  opened: { label: "Abrió", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300", Icon: Eye },
  pending: { label: "Sin abrir", cls: "bg-muted text-muted-foreground", Icon: Clock },
};
const statusOf = (g) => (g.rsvp === "yes" ? "yes" : g.rsvp === "no" ? "no" : g.opens ? "opened" : "pending");

export default function CardInvitesPage() {
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const [card, setCard] = useState(null);
  const [data, setData] = useState(null);
  const [needsActivation, setNeedsActivation] = useState(false);
  const [name, setName] = useState("");
  const [seats, setSeats] = useState(1);
  const [contact, setContact] = useState("");
  const [bulk, setBulk] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");

  const load = () => axios.get(`${API}/card-invites/${cardId}/guests`, { headers }).then((r) => setData(r.data)).catch((e) => brunoToast.error(e?.response?.data?.detail || __t("No se pudo cargar la lista")));
  useEffect(() => {
    axios.get(`${API}/cards/${cardId}`, { headers }).then((r) => setCard(r.data)).catch(() => {});
    load();
  }, [cardId]); // eslint-disable-line react-hooks/exhaustive-deps

  const message = (g) => `${__t("Hola")} ${g.name} 💌 ${card?.title ? `${__t("Te invitamos a")} «${card.title}»${card.subtitle ? ` · ${card.subtitle}` : ""}.` : __t("Tienes una invitación.")} ${__t("Ábrela y confirma aquí")}: ${g.url}`;
  const add = async (guests) => {
    setBusy(true);
    try {
      await axios.post(`${API}/card-invites/${cardId}/guests`, { guests }, { headers });
      brunoToast.success(guests.length > 1 ? `${guests.length} ${__t("invitados agregados")}` : __t("Invitado agregado"));
      setName(""); setSeats(1); setContact(""); setBulk(""); setShowBulk(false); load();
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.code === "activation_required") setNeedsActivation(true);
      else brunoToast.error((typeof d === "string" ? d : d?.message) || __t("No se pudo agregar"));
    }
    setBusy(false);
  };
  const addOne = () => name.trim() && add([{ name: name.trim(), seats: Number(seats) || 1, contact: contact.trim() || null }]);
  const addBulk = () => {
    const rows = bulk.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [n, s, c] = l.split(/[,;\t]/).map((x) => x.trim()); return { name: n.slice(0, 80), seats: Math.max(1, Math.min(20, parseInt(s, 10) || 1)), contact: c || null }; }).filter((g) => g.name);
    if (rows.length) add(rows);
  };
  const markSent = (g) => axios.patch(`${API}/card-invites/${cardId}/guests/${g.id}`, { sent: true }, { headers }).then(load).catch(() => {});
  const remove = (g) => axios.delete(`${API}/card-invites/${cardId}/guests/${g.id}`, { headers }).then(load).catch(() => {});
  const phone = (g) => (g.contact || "").replace(/[^\d+]/g, "");
  const email = (g) => (/@/.test(g.contact || "") ? g.contact : "");
  const share = (g, how) => {
    const txt = message(g);
    if (how === "copy") { navigator.clipboard?.writeText(g.url).then(() => brunoToast.success(__t("Enlace copiado"))).catch(() => {}); }
    else if (how === "wa") window.open(`https://wa.me/${phone(g).replace("+", "")}?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
    else if (how === "mail") window.location.href = `mailto:${email(g)}?subject=${encodeURIComponent(card?.title || __t("Invitación"))}&body=${encodeURIComponent(txt)}`;
    else if (how === "sms") window.location.href = `sms:${phone(g)}?&body=${encodeURIComponent(txt)}`;
    else if (how === "native" && navigator.share) navigator.share({ title: card?.title || __t("Invitación"), text: txt, url: g.url }).catch(() => {});
    markSent(g);
  };
  const st = data?.stats;
  const rows = (data?.guests || []).filter((g) => filter === "all" || statusOf(g) === filter);

  return (
    <div className="min-h-screen bg-background" data-testid="card-invites-page" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }}>
      <div className="sticky top-0 z-20 bg-background/90 backdrop-blur border-b">
        <div className="max-w-2xl mx-auto h-14 px-3 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <div className="min-w-0"><h1 className="font-bold text-base truncate">{__t("Enviar invitación")}</h1><p className="text-[11px] text-muted-foreground truncate">{card?.title || ""}</p></div>
          <span className="ml-auto h-7 px-2.5 rounded-full bg-[#FF7000]/12 text-[#FF7000] text-[11px] font-bold inline-flex items-center gap-1" data-testid="invites-unlimited"><InfinityIcon className="w-3.5 h-3.5" />{__t("Envíos ilimitados")}</span>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {needsActivation && (
          <div className="rounded-2xl bg-[#FF7000]/10 border border-[#FF7000]/30 p-3 text-sm" data-testid="invites-activation">
            <b>{__t("Activa tu Invitación")}</b>
            <p className="text-xs text-muted-foreground mt-0.5">{__t("Un solo pago y la envías a todos los invitados que quieras, cada uno con su enlace personal.")}</p>
            <button type="button" onClick={() => navigate(`/cards/${cardId}/edit?activate=1`)} className="mt-2 h-9 px-4 rounded-full bg-[#FF7000] text-white text-xs font-bold">{__t("Activar invitación")}</button>
          </div>
        )}
        {st && (
          <div className="grid grid-cols-4 gap-2" data-testid="invites-stats">
            {[["Invitados", st.total, Users], ["Abrieron", st.opened, Eye], ["Confirmaron", st.yes, Check], ["Lugares", `${st.seats_confirmed}/${st.seats_invited}`, UserPlus]].map(([l, v, I]) => (
              <div key={l} className="rounded-2xl border p-2.5 text-center"><I className="w-4 h-4 mx-auto text-[#FF7000]" /><p className="text-lg font-bold tabular-nums mt-0.5">{v}</p><p className="text-[10px] text-muted-foreground">{__t(l)}</p></div>
            ))}
          </div>
        )}
        <section className="rounded-3xl border p-4 space-y-3" data-testid="invites-add">
          <div className="flex items-center justify-between"><h2 className="font-bold text-sm">{__t("Agregar invitado")}</h2><button type="button" onClick={() => setShowBulk((v) => !v)} className="text-xs font-semibold text-[#FF7000]" data-testid="invites-bulk-toggle">{showBulk ? __t("Uno por uno") : __t("Pegar una lista")}</button></div>
          {showBulk ? (
            <>
              <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={6} placeholder={__t("Un invitado por línea: Nombre, lugares, teléfono o correo\nFamilia Pérez, 4, +57 300 000 0000\nLaura Gómez, 1, laura@correo.com")} className="w-full rounded-xl border bg-background p-3 text-sm" data-testid="invites-bulk-input" />
              <button type="button" disabled={busy || !bulk.trim()} onClick={addBulk} className="h-10 w-full rounded-full bg-[#FF7000] text-white text-sm font-bold disabled:opacity-50" data-testid="invites-bulk-add">{busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : __t("Agregar lista")}</button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_84px] gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={__t("Nombre o familia")} className="h-10 rounded-xl border bg-background px-3 text-sm" data-testid="invites-name" />
                <select value={seats} onChange={(e) => setSeats(e.target.value)} className="h-10 rounded-xl border bg-background px-2 text-sm" data-testid="invites-seats">{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i ? __t("lugares") : __t("lugar")}</option>)}</select>
              </div>
              <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={__t("Teléfono o correo (opcional, para enviarle)")} className="h-10 w-full rounded-xl border bg-background px-3 text-sm" data-testid="invites-contact" />
              <button type="button" disabled={busy || !name.trim()} onClick={addOne} className="h-10 w-full rounded-full bg-[#FF7000] text-white text-sm font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5" data-testid="invites-add-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UserPlus className="w-4 h-4" />{__t("Agregar y crear su enlace")}</>}</button>
            </>
          )}
        </section>
        {data?.guests?.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar" data-testid="invites-filters">
            {[["all", "Todos"], ["yes", "Confirmaron"], ["no", "No asistirán"], ["opened", "Abrieron"], ["pending", "Sin abrir"]].map(([id, l]) => <button key={id} type="button" onClick={() => setFilter(id)} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold ${filter === id ? "bg-foreground text-background" : "bg-muted"}`}>{__t(l)}</button>)}
          </div>
        )}
        <ul className="space-y-2" data-testid="invites-list">
          {data === null ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">{__t("Agrega a tus invitados: cada uno recibe su propio enlace y puede confirmar sin crear cuenta.")}</p> : rows.map((g) => {
            const S = STATUS[statusOf(g)];
            return (
              <li key={g.id} className="rounded-2xl border p-3" data-testid={`invite-row-${g.id}`}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{g.name} <span className="text-[11px] font-normal text-muted-foreground">· {g.seats} {g.seats > 1 ? __t("lugares") : __t("lugar")}</span></p>{g.contact && <p className="text-[11px] text-muted-foreground truncate">{g.contact}</p>}</div>
                  <span className={`h-6 px-2 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${S.cls}`}><S.Icon className="w-3 h-3" />{__t(S.label)}{g.rsvp === "yes" && g.rsvp_seats > 1 ? ` (${g.rsvp_seats})` : ""}</span>
                </div>
                {g.note && <p className="mt-1.5 text-xs italic text-muted-foreground">“{g.note}”</p>}
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  <button type="button" onClick={() => share(g, "wa")} className="h-8 px-3 rounded-full bg-[#25D366]/15 text-[#128C4B] dark:text-[#4ADE80] text-xs font-semibold inline-flex items-center gap-1" data-testid={`invite-wa-${g.id}`}><MessageCircle className="w-3.5 h-3.5" />WhatsApp</button>
                  <button type="button" onClick={() => share(g, "mail")} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{__t("Correo")}</button>
                  <button type="button" onClick={() => share(g, "sms")} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold inline-flex items-center gap-1"><Send className="w-3.5 h-3.5" />SMS</button>
                  {typeof navigator !== "undefined" && navigator.share && <button type="button" onClick={() => share(g, "native")} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold inline-flex items-center gap-1"><Share2 className="w-3.5 h-3.5" />{__t("Compartir")}</button>}
                  <button type="button" onClick={() => share(g, "copy")} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold inline-flex items-center gap-1" data-testid={`invite-copy-${g.id}`}><Copy className="w-3.5 h-3.5" />{__t("Copiar enlace")}</button>
                  <button type="button" onClick={() => remove(g)} className="ml-auto h-8 w-8 rounded-full hover:bg-red-500/10 text-destructive grid place-items-center" aria-label={__t("Eliminar")}><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
                {g.sent_at && <p className="mt-1 text-[10px] text-muted-foreground">{__t("Enviada")} · {new Date(g.sent_at).toLocaleDateString()}</p>}
              </li>
            );
          })}
        </ul>
        {data?.card_url && (
          <div className="rounded-2xl bg-muted/50 p-3 text-xs">
            <p className="font-semibold">{__t("Enlace general")}</p>
            <p className="text-muted-foreground">{__t("Para publicarla en redes o grupos (sin nombre del invitado).")}</p>
            <button type="button" onClick={() => navigator.clipboard?.writeText(data.card_url).then(() => brunoToast.success(__t("Enlace copiado")))} className="mt-2 h-8 px-3 rounded-full bg-background border text-xs font-semibold inline-flex items-center gap-1" data-testid="invites-general-link"><Copy className="w-3.5 h-3.5" />{data.card_url.replace(/^https?:\/\//, "")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
