import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, MoreHorizontal, Pin, PinOff, Star, Eye, EyeOff, Pencil, Trash2, Flag, Ban, Clock, User, CornerDownRight } from "lucide-react";
import TranslateButton from "@/components/TranslateButton";
import { MentionText, resolverFor } from "@/components/mentions/Mentions";
import { CommunityBadges } from "./CommunityBadge";
import ReactionBubble, { useReactionTrigger, BRUNO_REACTIONS } from "@/components/bruno/ReactionBubble";

const EMOJI = Object.fromEntries(BRUNO_REACTIONS.map((r) => [r.key, r.emoji]));
EMOJI.fire = "🔥";

function ReactionSummary({ reactions, testid }) {
  const entries = Object.entries(reactions || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  const total = entries.reduce((a, [, n]) => a + n, 0);
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.06] pl-1 pr-1.5 h-[18px] text-[10px] font-semibold" data-testid={testid}>
      {entries.slice(0, 3).map(([k]) => <span key={k} className="text-[11px] leading-none">{EMOJI[k] || "❤️"}</span>)} {total}
    </span>
  );
}
import { t as __t } from "@/contexts/LanguageContext";

export const ago = (iso) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return __t("ahora");
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString();
};

function Menu({ c, viewerId, onAction, onClose }) {
  const items = [];
  if (c.can_moderate) {
    items.push([c.pinned ? "unpin" : "pin", c.pinned ? __t("Desfijar") : __t("Fijar comentario"), c.pinned ? PinOff : Pin]);
    items.push(["feature", c.featured ? __t("Quitar destacado") : __t("Destacar"), Star]);
    if (c.status === "visible" || c.status === "hidden") items.push([c.status === "hidden" ? "unhide" : "hide", c.status === "hidden" ? __t("Mostrar") : __t("Ocultar en mi espacio"), c.status === "hidden" ? Eye : EyeOff]);
  }
  if (c.can_edit) items.push(["edit", __t("Editar"), Pencil]);
  if (c.can_delete) items.push(["delete", __t("Eliminar"), Trash2]);
  if (viewerId && c.user_id !== viewerId) { items.push(["report", __t("Reportar"), Flag]); items.push(["block", __t("Bloquear a este usuario"), Ban]); }
  if (c.can_moderate && c.user_id !== viewerId) items.push(["block", __t("Bloquear en mi espacio"), Ban]);
  const seen = new Set();
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute right-0 top-7 z-50 min-w-[200px] rounded-2xl border border-border/60 bg-card shadow-xl py-1 animate-in fade-in zoom-in-95" data-testid={`comment-menu-${c.id}`}>
        {items.filter(([k]) => !seen.has(k) && seen.add(k)).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => { onClose(); onAction(k, c); }} className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-muted ${k === "delete" || k === "block" ? "text-destructive" : ""}`} data-testid={`comment-menu-${k}-${c.id}`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>
    </>
  );
}

export function CommentItem({ c, viewerId, token, mentionPool, highlight, isReply = false, onAction, onReply, onToggleLike, onReact, children }) {
  const [menu, setMenu] = useState(false);
  const trigger = useReactionTrigger({ onReact: (r) => onReact?.(c, r.key), disabled: !token || c.status === "held" });
  const held = c.status === "held";
  const hidden = c.status === "hidden";
  return (
    <div id={`comment-${c.id}`} className={`relative flex gap-2.5 rounded-2xl transition-colors ${highlight ? "bg-primary/10 ring-2 ring-primary/40 p-2 -mx-1" : ""} ${held || hidden ? "opacity-80" : ""}`} data-testid={`comment-${c.id}`} data-status={c.status}>
      {isReply && <CornerDownRight className="w-3.5 h-3.5 text-muted-foreground/60 mt-2 shrink-0" />}
      <Link to={c.user?.id ? `/profile/${c.user.id}` : "#"} className={`${isReply ? "w-7 h-7" : "w-8 h-8"} rounded-full bg-foreground/10 overflow-hidden shrink-0 grid place-items-center`}>
        {c.user?.avatar_url ? <img src={c.user.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-4 h-4 text-foreground/60" />}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Link to={c.user?.id ? `/profile/${c.user.id}` : "#"} className="text-xs font-semibold text-foreground/85 hover:underline">{c.user?.display_name || c.user?.username || "Usuario"}</Link>
          {c.user?.handle && <span className="text-[11px] text-muted-foreground">@{c.user.handle}</span>}
          <CommunityBadges badges={c.badges} owner={c.is_owner_comment} testid={`comment-badges-${c.id}`} />
          {c.pinned && <span className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.07] px-1.5 h-[18px] text-[10px] font-semibold" data-testid={`comment-pinned-${c.id}`}><Pin className="w-2.5 h-2.5" /> {__t("Fijado")}</span>}
          {c.featured && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-1.5 h-[18px] text-[10px] font-semibold" data-testid={`comment-featured-${c.id}`}><Star className="w-2.5 h-2.5" /> {__t("Destacado")}</span>}
          {held && <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 text-orange-600 px-1.5 h-[18px] text-[10px] font-semibold" data-testid={`comment-held-${c.id}`}><Clock className="w-2.5 h-2.5" /> {__t("En revisión")}</span>}
          {hidden && <span className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.07] text-muted-foreground px-1.5 h-[18px] text-[10px] font-semibold" data-testid={`comment-hidden-${c.id}`}><EyeOff className="w-2.5 h-2.5" /> {__t("Oculto")}</span>}
        </div>
        <p className="text-sm leading-snug break-words whitespace-pre-wrap" data-testid={`comment-content-${c.id}`}><MentionText text={c.content} resolve={resolverFor(c.mentions_map, mentionPool)} /></p>
        {held && <p className="text-[11px] text-orange-600 mt-0.5" data-testid={`comment-held-hint-${c.id}`}>{__t("Solo tú lo ves hasta que moderación lo revise.")}</p>}
        <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
          <span>{ago(c.created_at)}{c.is_edited ? ` · ${__t("editado")}` : ""}</span>
          <ReactionSummary reactions={c.reactions} testid={`comment-reactions-${c.id}`} />
          {!held && token && <button type="button" onClick={() => onReply(c)} className="font-semibold hover:text-foreground" data-testid={`comment-reply-${c.id}`}>{__t("Responder")}</button>}
          {c.author_heart && <span className="inline-flex items-center gap-0.5 text-rose-500" title={__t("Al autor le encantó")} data-testid={`comment-author-heart-${c.id}`}><Heart className="w-3 h-3 fill-current" /> {__t("Autor")}</span>}
          <TranslateButton text={c.content} compact testId={`translate-comment-${c.id}`} />
        </div>
        {children}
      </div>
      <div className="flex flex-col items-center gap-1 shrink-0">
        <ReactionBubble bubble={trigger.bubble} hover={trigger.hover} onPick={(r) => trigger.close(r)} testId={`comment-reaction-bubble-${c.id}`} />
        <button type="button" ref={trigger.triggerRef} {...trigger.handlers}
          onClick={() => { if (trigger.longPressFired?.current) { trigger.longPressFired.current = false; return; } if (token) onToggleLike(c); }}
          disabled={!token || held} title={__t("Toca: corazón · Mantén pulsado: más reacciones")}
          className={`flex flex-col items-center text-[10px] select-none ${c.liked ? "text-rose-500" : "text-muted-foreground"} disabled:opacity-40`} aria-pressed={!!c.liked} data-reaction={c.my_reaction || ""} data-testid={`comment-like-${c.id}`}>
          {c.my_reaction && c.my_reaction !== "love" ? <span className="text-[15px] leading-4">{EMOJI[c.my_reaction]}</span> : <Heart className={`w-4 h-4 ${c.liked ? "fill-current" : ""}`} />} {c.likes_count > 0 ? c.likes_count : ""}
        </button>
        {c.can_moderate && !held && (
          <button type="button" onClick={() => onAction("heart", c)} className={`text-[10px] ${c.author_heart ? "text-rose-500" : "text-muted-foreground/70"}`} title={__t("Corazón del autor")} aria-pressed={!!c.author_heart} data-testid={`comment-heart-${c.id}`}>
            <Heart className={`w-3.5 h-3.5 ${c.author_heart ? "fill-current" : ""}`} strokeWidth={2.5} />
          </button>
        )}
        {token && (
          <div className="relative">
            <button type="button" onClick={() => setMenu((v) => !v)} className="w-6 h-6 rounded-full grid place-items-center text-muted-foreground hover:bg-foreground/[0.06]" aria-label={__t("Opciones")} data-testid={`comment-menu-btn-${c.id}`}><MoreHorizontal className="w-4 h-4" /></button>
            {menu && <Menu c={c} viewerId={viewerId} onAction={onAction} onClose={() => setMenu(false)} />}
          </div>
        )}
      </div>
    </div>
  );
}

export default CommentItem;
