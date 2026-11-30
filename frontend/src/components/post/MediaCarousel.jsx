import React, { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import FeedVideo from "@/components/FeedVideo";
import { t as __t } from "@/contexts/LanguageContext";

/** Grupo de fotos/videos de una publicación: carrusel deslizable con indicador 1/N. Tocar un video abre el modo Reels. */
export default function MediaCarousel({ media = [], onOpenVideo, aspectHint }) {
  const ref = useRef(null);
  const [idx, setIdx] = useState(0);
  const many = media.length > 1;
  useEffect(() => {
    const el = ref.current; if (!el || !many) return;
    const on = () => setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [many]);
  if (!media.length) return null;
  const first = media[0];
  const single = !many && first.type !== "video" && first.width && first.height;
  const frameStyle = single ? { aspectRatio: `${first.width} / ${Math.min(first.height, first.width * 1.25)}` } : many ? { aspectRatio: aspectHint || "4 / 5" } : undefined;
  return (
    <div className="relative bg-muted" data-testid="post-media-carousel" data-count={media.length}>
      <div ref={ref} className={`flex ${many ? "overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" : ""}`} style={frameStyle}>
        {media.map((m, i) => (
          <div key={`m-${i}`} className={`relative shrink-0 w-full snap-center ${many ? "h-full" : ""} ${!many && first.type !== "video" && !single ? "aspect-[4/5]" : ""}`} data-testid="post-media-frame" data-index={i}>
            {m.type === "video" ? (
              <div className="relative w-full h-full" onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); onOpenVideo?.(i); }} data-testid={`post-media-video-${i}`}>
                <FeedVideo media={m} fit={many ? "cover" : "natural"} />
                <span className="absolute inset-0 grid place-items-center pointer-events-none"><span className="w-14 h-14 rounded-full bg-black/45 text-white grid place-items-center backdrop-blur-sm"><Play className="w-6 h-6 ml-0.5" /></span></span>
              </div>
            ) : (
              <img src={m.url} alt="" className="w-full h-full object-cover" loading="lazy" draggable={false} />
            )}
          </div>
        ))}
      </div>
      {many && (
        <>
          <span className="absolute top-2 right-2 rounded-full bg-black/55 text-white text-[11px] font-semibold px-2 py-0.5 tabular-nums" data-testid="post-media-indicator">{idx + 1}/{media.length}</span>
          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1" aria-label={__t("Posición en el grupo")}>
            {media.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />)}
          </div>
        </>
      )}
    </div>
  );
}
