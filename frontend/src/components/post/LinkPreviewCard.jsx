import React from "react";
import { ExternalLink, Loader2, X } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

/** Vista previa de un enlace: en el compositor (con quitar) y dentro de la publicación (abre en pestaña nueva). */
export default function LinkPreviewCard({ preview, onRemove, compact = false }) {
  if (!preview) return null;
  const host = (() => { try { return new URL(preview.url).hostname.replace(/^www\./, ""); } catch { return preview.site || ""; } })();
  const body = (
    <div className={`flex ${compact ? "gap-3" : "flex-col"} rounded-2xl border border-border/60 bg-muted/30 overflow-hidden`} data-testid="link-preview-card">
      {preview.loading ? (
        <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" />{__t("Cargando vista previa…")}</div>
      ) : (
        <>
          {preview.image && <img src={preview.image} alt="" className={compact ? "w-24 h-24 object-cover shrink-0" : "w-full max-h-56 object-cover"} loading="lazy" data-testid="link-preview-image" />}
          <div className="p-3 min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />{preview.site || host}</p>
            {preview.title && <p className="text-sm font-semibold line-clamp-2" data-testid="link-preview-title">{preview.title}</p>}
            {preview.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{preview.description}</p>}
          </div>
        </>
      )}
    </div>
  );
  if (onRemove) {
    return (
      <div className="relative">
        {body}
        <button type="button" onClick={onRemove} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 text-white grid place-items-center" aria-label={__t("Quitar vista previa")} data-testid="link-preview-remove"><X className="w-4 h-4" /></button>
      </div>
    );
  }
  return <a href={preview.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="block mx-4 mb-3" data-testid="post-link-preview">{body}</a>;
}
