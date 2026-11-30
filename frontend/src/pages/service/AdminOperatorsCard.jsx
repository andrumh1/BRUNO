/* Panel admin · Operadores: cuentas BRUNO normales a las que el administrador asigna el rol «operador» por correo (solo ven el área de pedidos). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { UserCog, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { API, auth } from "./serviceApi";
import { t as __t } from "@/contexts/LanguageContext";

const ROLE_LABEL = { operador: "Operador", produccion: __t("Producción") };
const errMsg = (e, fb) => { const d = e.response?.data?.detail ?? e.response?.data; return typeof d === "string" ? d : d?.error || fb; };

export const AdminOperatorsCard = ({ token, admin }) => {
  const [rows, setRows] = useState(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const load = () => axios.get(`${API}/plans/staff`, auth(token)).then((r) => setRows(r.data.staff)).catch(() => setRows([]));
  useEffect(() => { if (token && admin) load(); }, [token, admin]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!admin) return null;
  const setRole = async (mail, role) => {
    setBusy(true);
    try { await axios.post(`${API}/plans/staff`, { email: mail, role }, auth(token)); brunoToast.success(role === "personal" ? __t("Rol retirado") : __t("Rol «operador» asignado")); setEmail(""); await load(); }
    catch (e) { brunoToast.error(errMsg(e, __t("No se pudo cambiar el rol"))); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4 mb-4" data-testid="admin-operators-card">
      <button type="button" className="w-full flex items-center gap-2 text-left" onClick={() => setOpen((o) => !o)} data-testid="admin-operators-toggle">
        <UserCog className="w-4 h-4 text-primary" /><h2 className="text-sm font-bold flex-1">{__t("Operadores · acceso al área de pedidos")}</h2>
        {rows && <span className="text-[11px] text-muted-foreground" data-testid="admin-operators-count">{rows.length}</span>}
        <span className="text-xs text-muted-foreground">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-muted-foreground">{__t("El operador crea su cuenta BRUNO normal; aquí le asignas el rol por su correo. Solo ve órdenes y herramientas de creación: nunca finanzas ni la configuración de Stripe.")}</p>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (email.includes("@")) setRole(email, "operador"); }}>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@dominio.com" type="email" className="flex-1 min-w-[200px] h-9" data-testid="admin-operators-email" />
            <Button size="sm" type="submit" className="rounded-full" disabled={busy || !email.includes("@")} data-testid="admin-operators-add"><UserPlus className="w-4 h-4 mr-1" />{__t("Asignar operador")}</Button>
          </form>
          <div className="space-y-1" data-testid="admin-operators-list">
            {rows && rows.length === 0 && <p className="text-xs text-muted-foreground" data-testid="admin-operators-empty">{__t("Aún no hay operadores.")}</p>}
            {(rows || []).map((u) => (
              <div key={u.id} className="flex items-center gap-2 text-sm rounded-xl bg-muted/40 px-3 py-2" data-testid={`admin-operator-${u.id}`}>
                <span className="font-semibold">{u.username ? `@${u.username}` : u.name}</span><span className="text-muted-foreground text-xs truncate">{u.email}</span>
                <span className="ml-auto text-[11px] rounded-full border px-2 py-0.5">{__t(ROLE_LABEL[u.role] || u.role)}</span>
                <button type="button" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => window.confirm(__t("¿Retirar el acceso de operador a esta cuenta?")) && setRole(u.email, "personal")} aria-label="Quitar" data-testid={`admin-operator-remove-${u.id}`}><X className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
