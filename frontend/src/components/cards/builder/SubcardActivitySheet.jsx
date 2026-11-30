/* Bandeja del dueño/operador para una subtarjeta: registros (interés, cupones, sellos, referidos, pedidos, reservas, cotizaciones,
   credenciales, inclusiones) con sus acciones, validación por código y emisión de credenciales. */
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Loader2, X, ScanLine, UserPlus, Check, Stamp, Gift, Ban, ShieldOff, Calendar } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";
import { EntryBadge } from "@/components/cards/subcards/SubcardFlows";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ACTION = { attend: ["Atendido", Check], close: ["Cerrar", Ban], redeem: ["Canjear", Check], cancel: ["Cancelar", Ban], stamp: ["Sumar sello", Stamp], reward: ["Entregar recompensa", Gift], release: ["Liberar premio", Gift], reject: ["Rechazar", Ban], confirm: ["Confirmar", Check], complete: ["Completada", Check], revoke: ["Retirar", ShieldOff], approve: ["Aprobar", Check] };
const DANGER = new Set(["cancel", "reject", "revoke", "close"]);

const who = (e) => e.holder || e.guest?.name || __t("Visitante");
const sub = (e) => {
  const d = e.data || {};
  if (e.kind === "booking") return `${new Date(d.starts_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}${d.people > 1 ? ` · ${d.people}` : ""}${d.note ? ` · ${d.note}` : ""}`;
  if (e.kind === "stamps") return `${d.stamps || 0}/${d.goal} ${__t("sellos")}${d.cycles ? ` · ${d.cycles} ${__t("canjes")}` : ""}`;
  if (e.kind === "coupon") return `${d.discount || ""}${d.redeemed_at ? ` · ${__t("canjeado")} ${new Date(d.redeemed_at).toLocaleString()}` : ""}`;
  if (e.kind === "catalog") return `${d.item?.name || ""} · ${d.mode || ""}${d.note ? ` · ${d.note}` : ""}`;
  if (e.kind === "quote") return [...(d.answers || []).filter((a) => a.a).map((a) => `${a.q}: ${a.a}`), d.message].filter(Boolean).join(" · ");
  if (e.kind === "referral_claim") return `${__t("recomendado por")} ${d.referrer || "?"} · ${d.qualifying_action || ""}`;
  if (e.kind === "referral_link") return `${d.referred || 0} ${__t("referidos")} · ${d.released || 0} ${__t("premios")}`;
  if (e.kind === "credential") return `${d.role || ""}${d.location ? ` · ${d.location}` : ""} · ${__t("hasta")} ${new Date(d.expires_at).toLocaleDateString()}`;
  if (e.kind === "inclusion") return `«${d.card_title}»${(d.answers || []).filter((a) => a.a).map((a) => ` · ${a.q}: ${a.a}`).join("")}`;
  if (e.kind === "interest") return d.note || d.benefit || "";
  return "";
};

/** Fila de un registro con sus acciones */
export const EntryRow = ({ e, actions, onAction, busy }) => {
  const [amount, setAmount] = useState("");
  const needsAmount = e.kind === "stamps" && e.data?.mode === "compra" && actions.includes("stamp");
  return (
    <li className="rounded-2xl border border-border/70 bg-background/60 p-3" data-testid={`entry-row-${e.kind}`} data-entry-status={e.status}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold text-sm truncate">{who(e)}</span><EntryBadge status={e.status} />{e.guest && <span className="text-[10px] text-muted-foreground">{__t("invitado")} · {e.guest.phone}</span>}</div>
          <p className="text-[11px] text-muted-foreground mt-0.5 break-words">{sub(e)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">{e.code} · {new Date(e.created_at).toLocaleString()}</p>
          {e.data?.photos?.length > 0 && <div className="flex gap-1 mt-1">{e.data.photos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="w-10 h-10 rounded-lg object-cover" /></a>)}</div>}
        </div>
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          {needsAmount && <Input type="number" value={amount} onChange={(ev) => setAmount(ev.target.value)} placeholder={__t("Monto de la compra")} className="h-8 w-36 rounded-full bg-background/60 text-xs" data-testid="entry-amount" />}
          {actions.map((a) => { const [label, Icon] = ACTION[a] || [a, Check]; return <Button key={a} size="sm" variant={DANGER.has(a) ? "ghost" : a === "stamp" || a === "redeem" || a === "confirm" || a === "approve" || a === "release" || a === "reward" ? "default" : "secondary"} className={`h-8 rounded-full ${DANGER.has(a) ? "text-destructive" : ""}`} disabled={busy} onClick={() => onAction(e, a, needsAmount ? { amount } : {})} data-testid={`entry-action-${a}`}><Icon className="w-3.5 h-3.5 mr-1" />{__t(label)}</Button>; })}
        </div>
      )}
    </li>
  );
};

const allowed = (e) => ({ interest: { interested: ["attend", "close"] }, catalog: { requested: ["attend", "close"] }, quote: { received: ["attend", "close"] }, coupon: { issued: ["redeem", "cancel"] }, stamps: { active: ["stamp"], reward_ready: ["reward"] }, referral_claim: { pending: ["release", "reject"] }, booking: { pending: ["confirm", "cancel"], confirmed: ["complete", "cancel"] }, credential: { active: ["revoke"] }, inclusion: { pending: ["approve", "reject"] } }[e.kind]?.[e.status] || []);

/** Validación por código (punto de venta) */
export const CodeValidator = ({ token, onDone }) => {
  const [code, setCode] = useState(""); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const look = async () => { if (!code.trim()) return; setBusy(true); try { const { data } = await axios.post(`${API}/subcard-flows/validate`, { code: code.trim() }, auth); setRes(data); } catch (e) { setRes(null); brunoToast.error(detailMsg(e) || __t("Código no encontrado")); } finally { setBusy(false); } };
  const act = async (e, a, payload) => { setBusy(true); try { const { data } = await axios.post(`${API}/subcard-flows/entries/${e.id}/action`, { action: a, payload }, auth); setRes((r) => ({ ...r, entry: data.entry, actions: data.actions })); brunoToast.success(__t("Hecho")); onDone?.(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo aplicar")); } finally { setBusy(false); } };
  return (
    <div className="space-y-2" data-testid="code-validator">
      <div className="flex gap-2"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && look()} placeholder="CUP-… · SEL-… · CRED-…" className="rounded-xl bg-background/60 font-mono" data-testid="validate-code-input" /><Button className="rounded-full" onClick={look} disabled={busy} data-testid="validate-code-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4 mr-1" />}{__t("Validar")}</Button></div>
      {res && <div className="space-y-1.5"><p className="text-xs text-muted-foreground">{res.subcard?.title} · {__t(res.subcard?.kind || "")}{res.subcard?.config?.min_amount ? ` · ${__t("compra mínima")} ${res.subcard.config.min_amount}` : ""}{res.subcard?.config?.interval_hours ? ` · ${res.subcard.config.interval_hours} h ${__t("entre visitas")}` : ""}</p><ul><EntryRow e={res.entry} actions={res.actions} onAction={act} busy={busy} /></ul></div>}
    </div>
  );
};

export default function SubcardActivitySheet({ item, token, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cred, setCred] = useState({ username: "", role: "", location: "" });
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const load = useCallback(() => { if (!item) return; axios.get(`${API}/subcard-flows/${item.id}/entries`, auth).then((r) => setData(r.data)).catch((e) => setData({ error: detailMsg(e) || true, items: [] })); }, [item?.id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  const act = async (e, a, payload) => { setBusy(true); try { await axios.post(`${API}/subcard-flows/entries/${e.id}/action`, { action: a, payload }, auth); brunoToast.success(__t("Hecho")); load(); onChanged?.(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo aplicar")); } finally { setBusy(false); } };
  const addCred = async () => { if (!cred.username.trim()) return; setBusy(true); try { await axios.post(`${API}/subcard-flows/${item.id}/credentials`, cred, auth); brunoToast.success(__t("Credencial emitida")); setCred({ username: "", role: "", location: "" }); load(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo emitir")); } finally { setBusy(false); } };
  if (!item) return null;
  const summary = Object.entries(data?.summary || {});
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-2xl mx-auto max-h-[92vh] overflow-y-auto" data-testid="subcard-activity-sheet">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")} data-testid="activity-close"><X className="w-4 h-4" /></button>
        <p className="font-bold pr-8">{__t("Actividad")} · {item.config?.title}</p>
        <p className="text-xs text-muted-foreground">{data ? <>{data.items.length} {__t("registros")}{data.limit ? ` · ${data.used}/${data.limit} ${__t("cupos")}` : ""}{summary.map(([k, n]) => <span key={k} className="ml-2">{__t(k)}: {n}</span>)}</> : "…"}</p>
        <div className="mt-3 space-y-4">
          {item.kind === "credencial_empleado" && data?.is_owner !== false && (
            <div className="rounded-2xl border border-border p-3 space-y-2" data-testid="credential-issue">
              <p className="text-sm font-semibold inline-flex items-center gap-1.5"><UserPlus className="w-4 h-4" />{__t("Emitir credencial a un @usuario")}</p>
              <div className="grid sm:grid-cols-3 gap-2">
                <Input value={cred.username} onChange={(e) => setCred((c) => ({ ...c, username: e.target.value }))} placeholder="@usuario" className="rounded-xl bg-background/60" data-testid="cred-username" />
                <Input value={cred.role} onChange={(e) => setCred((c) => ({ ...c, role: e.target.value }))} placeholder={__t("Cargo")} className="rounded-xl bg-background/60" data-testid="cred-role" />
                <Input value={cred.location} onChange={(e) => setCred((c) => ({ ...c, location: e.target.value }))} placeholder={__t("Sede")} className="rounded-xl bg-background/60" data-testid="cred-location" />
              </div>
              <Button size="sm" className="rounded-full" onClick={addCred} disabled={busy || !cred.username.trim()} data-testid="cred-issue-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4 mr-1" />}{__t("Emitir")}</Button>
              <p className="text-[11px] text-muted-foreground">{__t("Quien tenga credencial vigente puede validar cupones y sellos de esta tarjeta desde «Mis subtarjetas» o /validar.")}</p>
            </div>
          )}
          {["cupon", "sellos_compra", "sellos_visita"].includes(item.kind) && <div className="rounded-2xl border border-border p-3"><p className="text-sm font-semibold mb-2 inline-flex items-center gap-1.5"><ScanLine className="w-4 h-4" />{__t("Validar código del cliente")}</p><CodeValidator token={token} onDone={load} /></div>}
          {!data ? <div className="py-8 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            : data.error ? <p className="text-sm text-muted-foreground">{typeof data.error === "string" ? data.error : __t("No se pudo cargar")}</p>
              : data.items.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-4 text-center" data-testid="activity-empty">{__t("Aún no hay actividad en esta subtarjeta.")}</p>
                : <ul className="space-y-2" data-testid="activity-list">{data.items.map((e) => <EntryRow key={e.id} e={e} actions={allowed(e)} onAction={act} busy={busy} />)}</ul>}
          {item.kind === "reservas" && <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{__t("Confirma o cancela cada reserva; el visitante recibe el aviso.")}</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
