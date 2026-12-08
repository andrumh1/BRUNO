/* Bandeja del dueño/operador para una subtarjeta: registros (interés, cupones, sellos, referidos, pedidos, reservas, cotizaciones,
   credenciales, inclusiones) con sus acciones, validación por código y emisión de credenciales. */
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Loader2, ScanLine, UserPlus, Check, Stamp, Gift, Ban, ShieldOff, Calendar, Star, Coins, Shield, Send } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { QrScanner } from "@/components/cards/subcards/QrScanner";
import { fmtSlot } from "@/components/cards/subcards/SubcardFlows";
import { EntryBadge } from "@/components/cards/subcards/SubcardFlows";
import HandleInput from "@/components/auth/HandleInput";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ACTION = { add_points: ["Sumar puntos", Star], suspend: ["Suspender", Ban], reactivate: ["Reactivar", Check], register_sale: ["Registrar venta", Coins], approve_commission: ["Aprobar", Check], mark_paid: ["Marcar pagada", Coins], permissions: ["Rol y permisos", Shield], attend: ["Atendido", Check], close: ["Cerrar", Ban], redeem: ["Canjear", Check], cancel: ["Cancelar", Ban], stamp: ["Sumar sello", Stamp], reward: ["Entregar recompensa", Gift], release: ["Liberar premio", Gift], reject: ["Rechazar", Ban], confirm: ["Confirmar", Check], complete: ["Completada", Check], revoke: ["Retirar", ShieldOff], approve: ["Aprobar", Check] };
const DANGER = new Set(["cancel", "reject", "revoke", "close", "suspend"]);
const PERMS = [["validar", "Validar códigos"], ["avisos", "Publicar avisos"], ["reservas", "Gestionar reservas"], ["catalogo", "Gestionar catálogo"]];

const who = (e) => e.holder || e.guest?.name || __t("Visitante");
const sub = (e) => {
  const d = e.data || {};
  if (e.kind === "booking") return `${fmtSlot(d)}${d.people > 1 ? ` · ${d.people}` : ""}${d.note ? ` · ${d.note}` : ""}`;
  if (e.kind === "stamps") return `${d.stamps || 0}/${d.goal} ${__t("sellos")}${d.cycles ? ` · ${d.cycles} ${__t("canjes")}` : ""}`;
  if (e.kind === "coupon") return `${d.discount || ""}${d.redeemed_at ? ` · ${__t("canjeado")} ${new Date(d.redeemed_at).toLocaleString()}` : ""}`;
  if (e.kind === "catalog") return `${d.item?.name || ""} · ${d.mode || ""}${d.note ? ` · ${d.note}` : ""}`;
  if (e.kind === "quote") return [...(d.answers || []).filter((a) => a.a).map((a) => `${a.q}: ${a.a}`), d.message].filter(Boolean).join(" · ");
  if (e.kind === "referral_claim") return `${__t("recomendado por")} ${d.referrer || "?"} · ${d.qualifying_action || ""}`;
  if (e.kind === "referral_link") return `${d.referred || 0} ${__t("referidos")} · ${d.released || 0} ${__t("premios")}`;
  if (e.kind === "credential") return `${d.role || ""}${d.location ? ` · ${d.location}` : ""} · ${__t("hasta")} ${new Date(d.expires_at).toLocaleDateString()}`;
  if (e.kind === "inclusion") return `«${d.card_title}»${(d.answers || []).filter((a) => a.a).map((a) => ` · ${a.q}: ${a.a}`).join("")}`;
  if (e.kind === "interest") return d.note || d.benefit || "";
  if (e.kind === "membership") return `${d.tier || ""} · ${d.points || 0} ${__t("puntos")} · ${d.visits || 0} ${__t("visitas")}${d.spent ? ` · ${__t("compras")} ${Number(d.spent).toLocaleString(numberLocale())}` : ""}`;
  if (e.kind === "affiliate") return `${d.clicks || 0} ${__t("clics")} · ${d.conversions || 0} ${__t("conversiones")} · ${d.commission_type === "fixed" ? d.commission_value : `${d.commission_value}%`}`;
  if (e.kind === "commission") return `${__t("Venta")} ${Number(d.amount || 0).toLocaleString(numberLocale())} → ${__t("comisión")} ${Number(d.commission || 0).toLocaleString(numberLocale())} · ${d.affiliate_code}${d.note ? ` · ${d.note}` : ""}`;
  if (e.kind === "affiliation") return `«${d.card_title}» · ${d.role}${(d.permissions || []).length ? ` · ${d.permissions.join(", ")}` : ""}${d.note ? ` · ${d.note}` : ""}`;
  return "";
};

/** Fila de un registro con sus acciones */
export const EntryRow = ({ e, actions, onAction, busy }) => {
  const [amount, setAmount] = useState("");
  const [perm, setPerm] = useState(null); // editor de rol/permisos (afiliaciones)
  const needsAmount = (e.kind === "stamps" && e.data?.mode === "compra" && actions.includes("stamp")) || (e.kind === "membership" && actions.includes("add_points")) || (e.kind === "affiliate" && actions.includes("register_sale"));
  const amountLabel = e.kind === "affiliate" ? __t("Monto de la venta") : e.kind === "membership" ? __t("Monto de la compra (opcional)") : __t("Monto de la compra");
  const togglePerm = (k) => setPerm((p) => ({ ...p, permissions: p.permissions.includes(k) ? p.permissions.filter((x) => x !== k) : [...p.permissions, k] }));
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
          {needsAmount && <Input type="number" value={amount} onChange={(ev) => setAmount(ev.target.value)} placeholder={amountLabel} className="h-8 w-40 rounded-full bg-background/60 text-xs" data-testid="entry-amount" />}
          {actions.map((a) => { const [label, Icon] = ACTION[a] || [a, Check]; const primary = ["stamp", "redeem", "confirm", "approve", "release", "reward", "add_points", "register_sale", "mark_paid", "reactivate"].includes(a); const onClick = () => (a === "permissions" || (a === "approve" && e.kind === "affiliation")) ? setPerm({ role: e.data?.role || "", permissions: e.data?.permissions || [], action: a }) : onAction(e, a, { amount: amount ? Number(amount) : undefined }); return <Button key={a} size="sm" variant={DANGER.has(a) ? "ghost" : primary ? "default" : "secondary"} className={`h-8 rounded-full text-xs ${DANGER.has(a) ? "text-destructive" : ""}`} disabled={busy} onClick={onClick} data-testid={`entry-action-${a}`}><Icon className="w-3.5 h-3.5 mr-1" />{__t(label)}</Button>; })}
        </div>
      )}
      {perm && (
        <div className="mt-2 rounded-xl border border-border p-2 space-y-2" data-testid="perm-editor">
          <Input value={perm.role} onChange={(ev) => setPerm({ ...perm, role: ev.target.value })} placeholder={__t("Rol (Empleado, Sede, Aliado…)")} className="h-8 rounded-full bg-background/60 text-xs" data-testid="perm-role" />
          <div className="flex flex-wrap gap-1">{PERMS.map(([k, l]) => <button key={k} type="button" onClick={() => togglePerm(k)} className={`px-2.5 h-7 rounded-full text-[11px] font-semibold border ${perm.permissions.includes(k) ? "bg-primary text-primary-foreground border-primary" : "border-border"}`} data-testid={`perm-${k}`}>{__t(l)}</button>)}</div>
          <div className="flex gap-2"><Button size="sm" className="h-8 rounded-full flex-1" disabled={busy} onClick={() => { onAction(e, perm.action, { role: perm.role, permissions: perm.permissions }); setPerm(null); }} data-testid="perm-save">{__t(perm.action === "approve" ? "Aprobar con estos permisos" : "Guardar")}</Button><Button size="sm" variant="ghost" className="h-8 rounded-full" onClick={() => setPerm(null)} data-testid="perm-cancel">{__t("Cancelar")}</Button></div>
        </div>
      )}
    </li>
  );
};

/** Invitar a una tarjeta o @usuario como afiliado de la empresa */
const InviteForm = ({ sid, auth, onDone }) => {
  const [ref, setRef] = useState(""); const [role, setRole] = useState("Empleado"); const [perms, setPerms] = useState([]); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await axios.post(`${API}/subcard-flows/${sid}/affiliations`, { ...(ref.trim().startsWith("@") ? { username: ref.trim() } : { card: ref.trim() }), role, permissions: perms }, auth); brunoToast.success(__t("Invitación enviada")); setRef(""); setPerms([]); onDone?.(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo invitar")); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-dashed border-border p-3 space-y-2" data-testid="invite-form">
      <p className="text-xs font-semibold inline-flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" />{__t("Invitar afiliado")}</p>
      <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={__t("Enlace /c/… de la tarjeta o @usuario")} className="rounded-xl bg-background/60" data-testid="invite-ref" />
      <div className="flex gap-2"><Input value={role} onChange={(e) => setRole(e.target.value)} placeholder={__t("Rol")} className="rounded-xl bg-background/60 w-40" data-testid="invite-role" /><div className="flex flex-wrap gap-1 flex-1">{PERMS.map(([k, l]) => <button key={k} type="button" onClick={() => setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))} className={`px-2.5 h-7 rounded-full text-[11px] font-semibold border ${perms.includes(k) ? "bg-primary text-primary-foreground border-primary" : "border-border"}`} data-testid={`invite-perm-${k}`}>{__t(l)}</button>)}</div></div>
      <Button className="w-full rounded-full" onClick={go} disabled={busy || !ref.trim()} data-testid="invite-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}{__t("Enviar invitación")}</Button>
    </div>
  );
};

const OWNER_ONLY = new Set(["affiliation:permissions", "affiliation:revoke", "affiliation:approve", "affiliation:reject", "commission:approve", "commission:reject", "commission:mark_paid", "credential:revoke", "inclusion:approve", "inclusion:reject"]);
const allowed = (e, isOwner = true) => ({ membership: { active: ["add_points", "suspend"], suspended: ["reactivate"] }, affiliate: { active: ["register_sale", "suspend"], suspended: ["reactivate"] }, commission: { pending: ["approve", "reject"], approved: ["mark_paid"] }, affiliation: { invited: ["revoke"], requested: ["approve", "reject"], active: ["permissions", "revoke"] }, interest: { interested: ["attend", "close"] }, catalog: { requested: ["attend", "close"] }, quote: { received: ["attend", "close"] }, coupon: { issued: ["redeem", "cancel"] }, stamps: { active: ["stamp"], reward_ready: ["reward"] }, referral_claim: { pending: ["release", "reject"] }, booking: { pending: ["confirm", "cancel"], confirmed: ["complete", "cancel"] }, credential: { active: ["revoke"] }, inclusion: { pending: ["approve", "reject"] } }[e.kind]?.[e.status] || []).filter((a) => isOwner || !OWNER_ONLY.has(`${e.kind}:${a}`));

/** Validación por código (punto de venta) */
export const CodeValidator = ({ token, onDone }) => {
  const [code, setCode] = useState(""); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const look = async (c = code) => { if (!String(c).trim()) return; setBusy(true); try { const { data } = await axios.post(`${API}/subcard-flows/validate`, { code: String(c).trim() }, auth); setRes(data); } catch (e) { setRes(null); brunoToast.error(detailMsg(e) || __t("Código no encontrado")); } finally { setBusy(false); } };
  const act = async (e, a, payload) => { setBusy(true); try { const { data } = await axios.post(`${API}/subcard-flows/entries/${e.id}/action`, { action: a, payload }, auth); setRes((r) => ({ ...r, entry: data.entry, actions: data.actions })); brunoToast.success(__t("Hecho")); onDone?.(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo aplicar")); } finally { setBusy(false); } };
  return (
    <div className="space-y-2" data-testid="code-validator">
      <QrScanner onCode={(c) => { setCode(c.toUpperCase()); look(c); }} />
      <div className="flex gap-2"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && look()} placeholder="CUP-… · SEL-… · CRED-…" className="rounded-xl bg-background/60 font-mono" data-testid="validate-code-input" /><Button className="rounded-full" onClick={() => look()} disabled={busy} data-testid="validate-code-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4 mr-1" />}{__t("Validar")}</Button></div>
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
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-2xl mx-auto max-h-[92vh] overflow-y-auto" data-testid="subcard-activity-sheet" closeTestId="activity-close">
        <p className="font-bold pr-8">{__t("Actividad")} · {item.config?.title}</p>
        <p className="text-xs text-muted-foreground">{data ? <>{data.items.length} {__t("registros")}{data.limit ? ` · ${data.used}/${data.limit} ${__t("cupos")}` : ""}{summary.map(([k, n]) => <span key={k} className="ml-2">{__t(k)}: {n}</span>)}</> : "…"}</p>
        <div className="mt-3 space-y-4">
          {item.kind === "afiliaciones" && data?.is_owner !== false && <InviteForm sid={item.id} auth={auth} onDone={() => { load(); onChanged?.(); }} />}
          {item.kind === "credencial_empleado" && data?.is_owner !== false && (
            <div className="rounded-2xl border border-border p-3 space-y-2" data-testid="credential-issue">
              <p className="text-sm font-semibold inline-flex items-center gap-1.5"><UserPlus className="w-4 h-4" />{__t("Emitir credencial a un @usuario")}</p>
              <div className="grid sm:grid-cols-3 gap-2">
                <HandleInput value={cred.username} onChange={(v) => setCred((c) => ({ ...c, username: v }))} placeholder="usuario" className="rounded-xl bg-background/60" prefixTestId="cred-username-prefix" data-testid="cred-username" />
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
                : <ul className="space-y-2" data-testid="activity-list">{data.items.map((e) => <EntryRow key={e.id} e={e} actions={allowed(e, data.is_owner !== false)} onAction={act} busy={busy} />)}</ul>}
          {item.kind === "reservas" && <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{__t("Confirma o cancela cada reserva; el visitante recibe el aviso.")}</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
