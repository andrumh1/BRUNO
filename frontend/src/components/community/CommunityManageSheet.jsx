/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Loader2, Star, Ban, User, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

function Row({ u, right }) {
  return (
    <div className="flex items-center gap-3 py-2" data-testid={`community-row-${u.id}`}>
      <Link to={`/profile/${u.id}`} className="w-10 h-10 rounded-full overflow-hidden bg-muted grid place-items-center shrink-0">{u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-4 h-4 text-muted-foreground" />}</Link>
      <Link to={`/profile/${u.id}`} className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">{u.display_name || u.name || u.username}</p>{u.username && <p className="text-xs text-muted-foreground truncate">@{u.username}</p>}</Link>
      {right}
    </div>
  );
}

/** Mis amigos cercanos (marcar/quitar entre mis seguidores) y mis bloqueados (desbloquear). */
export function CommunityManageSheet({ open, onClose, tab: initialTab = "close" }) {
  const { user, token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [tab, setTab] = useState(initialTab);
  const [close, setClose] = useState(null);
  const [followers, setFollowers] = useState([]);
  const [blocked, setBlocked] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setTab(initialTab); }, [open, initialTab]);
  useEffect(() => {
    if (!open || !token) return;
    axios.get(`${API}/community/close-friends`, { headers }).then((r) => setClose(r.data.items || [])).catch(() => setClose([]));
    axios.get(`${API}/users/${user.id}/followers`, { params: { limit: 200 } }).then((r) => setFollowers(Array.isArray(r.data) ? r.data : [])).catch(() => setFollowers([]));
    axios.get(`${API}/community/blocked`, { headers }).then((r) => setBlocked(r.data.items || [])).catch(() => setBlocked([]));
  }, [open, token]);
  const closeIds = new Set((close || []).map((c) => c.id));
  const toggle = async (u) => {
    const on = !closeIds.has(u.id);
    try { await axios.post(`${API}/community/close-friends`, { user_id: u.id, on }, { headers }); setClose((prev) => (on ? [...(prev || []), u] : (prev || []).filter((x) => x.id !== u.id))); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo actualizar")); }
  };
  const unblock = async (u) => {
    try { await axios.post(`${API}/users/${u.id}/block`, {}, { headers }); setBlocked((prev) => prev.filter((x) => x.id !== u.id)); brunoToast.success(__t("Usuario desbloqueado")); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo desbloquear")); }
  };
  const candidates = [...(close || []), ...followers.filter((f) => !closeIds.has(f.id))].filter((u) => !q || `${u.name || ""} ${u.username || ""} ${u.display_name || ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <BottomSheet open={open} onClose={onClose} title={__t("Mi comunidad")} testid="community-manage-sheet" height="78vh">
      <div className="px-4 pb-2 flex gap-1.5">
        {[["close", __t("Amigos cercanos"), Star], ["blocked", __t("Bloqueados"), Ban]].map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${tab === id ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid={`community-manage-tab-${id}`}><Icon className="w-3.5 h-3.5" /> {label}{id === "close" && close ? ` · ${close.length}` : ""}{id === "blocked" && blocked ? ` · ${blocked.length}` : ""}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {tab === "close" ? (
          <>
            <p className="text-[11px] text-muted-foreground mb-2">{__t("Tus amigos cercanos llevan la insignia «Cercano» en tus comentarios y perfil.")}</p>
            <div className="relative mb-2"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar entre tus seguidores")} className="w-full h-9 rounded-full pl-9 pr-3 text-sm bg-foreground/[0.06] outline-none" data-testid="community-close-search" /></div>
            {close === null ? <div className="grid place-items-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              : candidates.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8" data-testid="community-close-empty">{__t("Aún no tienes seguidores para marcar como cercanos.")}</p>
              : candidates.map((u) => <Row key={u.id} u={u} right={<button type="button" onClick={() => toggle(u)} className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${closeIds.has(u.id) ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} aria-pressed={closeIds.has(u.id)} data-testid={`community-close-toggle-${u.id}`}><Star className={`w-3 h-3 ${closeIds.has(u.id) ? "fill-current" : ""}`} /> {closeIds.has(u.id) ? __t("Cercano") : __t("Marcar")}</button>} />)}
          </>
        ) : (
          blocked === null ? <div className="grid place-items-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            : blocked.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8" data-testid="community-blocked-empty">{__t("No has bloqueado a nadie.")}</p>
            : blocked.map((u) => <Row key={u.id} u={u} right={<button type="button" onClick={() => unblock(u)} className="h-8 px-3 rounded-full text-xs font-semibold bg-foreground/[0.06]" data-testid={`community-unblock-${u.id}`}>{__t("Desbloquear")}</button>} />)
        )}
      </div>
    </BottomSheet>
  );
}

export default CommunityManageSheet;
