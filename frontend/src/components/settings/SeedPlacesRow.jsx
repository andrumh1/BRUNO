/* Equipo BRUNO › Sembrar lugares (1.000 tarjetas desde los CSV del proyecto). Solo admin; idempotente. */
import React, { useState } from "react";
import axios from "axios";
import { MapPinned, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function SeedPlacesRow({ token }) {
  const [owner, setOwner] = useState("bruno@brunocard.com");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);

  const run = async (dryRun) => {
    setBusy(true);
    try {
      const { data } = await axios.post(`${API}/admin/cards/seed-places`, { owner_email: owner.trim(), dry_run: dryRun }, { headers: { Authorization: `Bearer ${token}` } });
      setReport(data);
      brunoToast.success(dryRun ? __t("Simulación completada") : __t("Siembra completada"));
    } catch (e) {
      brunoToast.error(e?.response?.data?.detail || __t("No se pudo ejecutar la siembra"));
    } finally { setBusy(false); }
  };

  return (
    <div className="py-3 space-y-2" data-testid="seed-places-row">
      <div className="flex items-center gap-2 text-sm font-medium"><MapPinned className="w-4 h-4 text-primary" />{__t("Sembrar lugares (500 USA + 500 Colombia)")}</div>
      <p className="text-[11px] text-muted-foreground">{__t("Crea una tarjeta cream glass por fila de los CSV del proyecto en la cuenta indicada. Idempotente: las que ya existen se saltan.")}</p>
      <input value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full h-9 rounded-full border border-border bg-background px-3 text-xs" placeholder="bruno@brunocard.com" data-testid="seed-owner-input" />
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => run(true)} data-testid="seed-dry-run-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Simular")}</Button>
        <Button size="sm" className="rounded-full" disabled={busy} onClick={() => { if (window.confirm(__t("¿Crear las tarjetas en esta cuenta? Las existentes no se duplican."))) run(false); }} data-testid="seed-run-btn">{__t("Sembrar ahora")}</Button>
      </div>
      {report && (
        <div className="rounded-xl bg-muted/50 p-3 text-xs space-y-1" data-testid="seed-report">
          <p><b>{report.dry_run ? __t("Simulación") : __t("Resultado")}</b> · {report.owner}</p>
          <p>{__t("Creadas")}: <b>{report.created}</b> · {__t("Ya existían")}: <b>{report.existing}</b> · {__t("Borradores")}: <b>{report.drafts}</b> · {__t("Fallidas")}: <b>{report.failed}</b></p>
          {Object.entries(report.per_country || {}).map(([k, v]) => <p key={k} className="text-muted-foreground">{k}: {v.created} / {v.existing} / {v.drafts} / {v.failed}</p>)}
          {report.failures?.length > 0 && <ul className="text-destructive">{report.failures.slice(0, 10).map((f, i) => <li key={i}>{f.name || f.country}: {f.reason}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
