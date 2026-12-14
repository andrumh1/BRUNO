/* Agregar al grupo por @: escribe o pega uno o varios @usuarios («@ana @luis»), elige de los resultados y agrégalos de una vez.
   Los que ya están en el grupo aparecen marcados. La hoja sigue el dedo y se cierra deslizando hacia abajo. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AtSign, Check, Loader2, UserPlus, X } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const handleOf = (u) => u.handle || u.username_handle || (u.username && !/\s/.test(u.username) ? u.username : "");

export default function AddByHandleSheet({ open, onClose, chat, token, memberIds = [], onAdded }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const members = useMemo(() => new Set(memberIds), [memberIds]);
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => { if (open) { setQ("@"); setResults([]); setPicked([]); } }, [open]);
  // la última palabra que se está escribiendo es la búsqueda; las anteriores (@ana @luis) se resuelven solas
  const words = q.split(/[\s,;]+/).filter(Boolean);
  const term = (words[words.length - 1] || "").replace(/^@/, "");
  useEffect(() => {
    if (!open) return undefined;
    if (term.length < 2) { setResults([]); return undefined; }
    setLoading(true);
    const t = setTimeout(async () => {
      try { const r = await axios.get(`${API}/users/search`, { headers, params: { q: `@${term}`, limit: 20 } }); setResults(r.data || []); } catch { setResults([]); }
      setLoading(false);
    }, 220);
    return () => clearTimeout(t);
  }, [term, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // pegar varios @: resolver coincidencias exactas
  const resolvePasted = async (text) => {
    const handles = [...new Set((text.match(/@[\w.]{2,30}/g) || []).map((h) => h.slice(1).toLowerCase()))];
    if (handles.length < 2) return;
    const found = [];
    for (const h of handles.slice(0, 20)) {
      try { const r = await axios.get(`${API}/users/search`, { headers, params: { q: `@${h}`, limit: 5 } }); const u = (r.data || []).find((x) => handleOf(x).toLowerCase() === h); if (u && !members.has(u.id)) found.push(u); } catch { /* sigue */ }
    }
    if (found.length) { setPicked((p) => [...p, ...found.filter((u) => !p.some((x) => x.id === u.id))]); brunoToast.success(`${found.length} ${__t("encontrados")}`); setQ("@"); }
  };

  const toggle = (u) => setPicked((p) => (p.some((x) => x.id === u.id) ? p.filter((x) => x.id !== u.id) : [...p, u]));
  const add = async () => {
    if (!picked.length) return;
    setBusy(true);
    try {
      const r = await axios.post(`${API}/chats/${chat.id}/members`, { user_ids: picked.map((p) => p.id) }, { headers });
      const n = (r.data?.added || picked).length;
      brunoToast.success(`${n} ${__t(n === 1 ? "persona agregada al grupo" : "personas agregadas al grupo")}`);
      onAdded?.(r.data?.added || picked);
      onClose();
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo añadir")); }
    setBusy(false);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={__t("Agregar al grupo por @")} testid="add-by-handle-sheet" height="72vh">
      <div className="flex flex-col h-full min-h-0 gap-3">
        <div className="flex items-center gap-2 h-12 rounded-2xl bg-foreground/[0.06] border border-border px-3">
          <AtSign className="w-5 h-5 text-[#FF7000] shrink-0" />
          <input value={q} autoFocus onChange={(e) => setQ(e.target.value.startsWith("@") || !e.target.value ? e.target.value : `@${e.target.value}`)}
            onPaste={(e) => { const t = e.clipboardData.getData("text"); if ((t.match(/@/g) || []).length > 1) { e.preventDefault(); resolvePasted(t); } }}
            placeholder="@usuario" className="flex-1 bg-transparent outline-none text-[15px]" data-testid="add-by-handle-input" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          {loading && <Loader2 className="w-4 h-4 animate-spin opacity-60" />}
        </div>
        <p className="text-[11.5px] text-muted-foreground -mt-1">{__t("Escribe el @ de cada persona. También puedes pegar varios: @ana @luis @sofi")}</p>

        {picked.length > 0 && (
          <div className="flex flex-wrap gap-1.5" data-testid="add-by-handle-picked">
            {picked.map((u) => (
              <button key={u.id} type="button" onClick={() => toggle(u)} className="h-8 pl-1 pr-2 rounded-full bg-[#FF7000]/15 text-[12px] font-semibold inline-flex items-center gap-1.5">
                {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" /> : <span className="w-6 h-6 rounded-full bg-[#FF7000] text-white grid place-items-center text-[11px]">{(u.display_name || "?")[0]}</span>}
                @{handleOf(u) || u.display_name}<X className="w-3.5 h-3.5 opacity-70" />
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1" data-no-swipe="">
          {term.length >= 2 && !loading && results.length === 0 && <p className="text-sm text-muted-foreground py-6 text-center">{__t("No encontramos ese @")}</p>}
          {results.map((u) => {
            const inGroup = members.has(u.id);
            const on = picked.some((x) => x.id === u.id);
            return (
              <button key={u.id} type="button" disabled={inGroup} onClick={() => toggle(u)} className="w-full flex items-center gap-3 py-2.5 border-b border-border/50 text-left disabled:opacity-55" data-testid="add-by-handle-result">
                {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-11 h-11 rounded-full object-cover" /> : <span className="w-11 h-11 rounded-full bg-gradient-to-br from-[#FF7000] to-[#FFB27A] text-white grid place-items-center font-bold">{(u.display_name || "?")[0]}</span>}
                <span className="flex-1 min-w-0"><b className="block text-[14px] truncate">{u.display_name || u.username}</b><span className="text-[12.5px] text-[#FF7000] truncate block">@{handleOf(u)}</span></span>
                {inGroup ? <span className="text-[11px] text-muted-foreground">{__t("Ya está en el grupo")}</span>
                  : <span className={`w-7 h-7 rounded-full grid place-items-center border-2 ${on ? "bg-[#FF7000] border-[#FF7000] text-white" : "border-border"}`}>{on && <Check className="w-4 h-4" />}</span>}
              </button>
            );
          })}
        </div>

        <button type="button" disabled={!picked.length || busy} onClick={add} className="h-12 rounded-2xl bg-[#FF7000] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45" data-testid="add-by-handle-submit">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
          {picked.length ? `${__t("Agregar al grupo")} (${picked.length})` : __t("Elige a quién agregar")}
        </button>
      </div>
    </BottomSheet>
  );
}
