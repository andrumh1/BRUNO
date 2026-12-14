import React, { useState } from "react";
import { Edit3, Share2, Trash2, Loader2, Send, Megaphone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { t as __t } from "@/contexts/LanguageContext";

/* Acciones de una fila/tarjeta en «Mis tarjetas». Detienen también los eventos pointer: el contenedor navega con
 * onPointerUp y, sin esto, tocar la papelera abría el editor en vez de borrar. */
const stopAll = { onPointerDown: (e) => e.stopPropagation(), onPointerUp: (e) => e.stopPropagation(), onClick: (e) => e.stopPropagation() };

export const CardRowActions = ({ card, size = "sm", onEdit, onShare, onDelete }) => {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const icon = size === "xs" ? "w-2.5 h-2.5" : "w-3 h-3";
  const pad = size === "xs" ? "p-0.5 rounded" : size === "lg" ? "p-1.5 rounded-lg" : "p-1 rounded";
  const run = async () => { setBusy(true); try { await onDelete(card); } finally { setBusy(false); setConfirm(false); } };
  return (
    <div className={`flex ${size === "xs" ? "gap-0.5" : "gap-1"} flex-shrink-0`} {...stopAll} data-testid={`card-actions-${card.id}`}>
      <button type="button" onClick={(e) => { e.stopPropagation(); onEdit(card); }} className={`${pad} hover:bg-muted`} aria-label={__t("Editar")} title={__t("Editar")} data-testid={`edit-card-${card.id}`}><Edit3 className={icon} /></button>
      {card.card_type === "evento" && <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/cards/${card.id}/publish`); }} className={`${pad} hover:bg-muted text-[#FF7000]`} aria-label={__t("Publicar evento")} title={__t("Publicar evento")} data-testid={`publish-card-${card.id}`}><Megaphone className={icon} /></button>}
      {card.card_type === "invitacion" && <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/cards/${card.id}/invites`); }} className={`${pad} hover:bg-muted text-[#FF7000]`} aria-label={__t("Enviar invitación")} title={__t("Enviar invitación")} data-testid={`invites-card-${card.id}`}><Send className={icon} /></button>}
      <button type="button" onClick={(e) => { e.stopPropagation(); onShare(card); }} className={`${pad} hover:bg-muted`} aria-label={__t("Compartir")} title={__t("Compartir")} data-testid={`share-card-${card.id}`}><Share2 className={icon} /></button>
      <button type="button" onClick={(e) => { e.stopPropagation(); setConfirm(true); }} className={`${pad} hover:bg-red-50 text-destructive`} aria-label={__t("Eliminar")} title={__t("Eliminar")} data-testid={`delete-card-${card.id}`}><Trash2 className={icon} /></button>
      <AlertDialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)}>
        <AlertDialogContent data-testid="delete-card-dialog" onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{__t("¿Eliminar esta tarjeta?")}</AlertDialogTitle>
            <AlertDialogDescription>«{card.title || __t("Sin título")}» {__t("se borrará de forma permanente, junto con su QR y sus enlaces. Esta acción no se puede deshacer.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} data-testid="delete-card-cancel">{__t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); run(); }} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="delete-card-confirm">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Eliminar")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CardRowActions;
