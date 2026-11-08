/**
 * FeedVideo — autoplay-on-visible video player for the main feed.
 *
 *  • Auto-plays WITH sound when ≥60% visible (muted only if the user chose silence this session)
 *  • If the browser blocks unmuted autoplay → plays muted and unmutes on the user's first gesture
 *  • Pauses + rewinds when scrolled out of view
 *  • Tap toggles play; speaker button toggles sound
 *  • Multi-source: MP4 derivative → f_auto → original (cross-platform)
 *  • Honors `prefers-reduced-motion` (no autoplay)
 */
import React, { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import { getMutedPref, setMutedPref, onSoundUnlock } from "@/lib/soundPref";
import { t as __t } from "@/contexts/LanguageContext";

export default function FeedVideo({ media }) {
  const videoRef = useRef(null);
  const wrapperRef = useRef(null);
  const [muted, setMutedState] = useState(getMutedPref);
  const [blocked, setBlocked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const retries = useRef(0);
  const setMuted = (fn) => setMutedState((m) => { const v = typeof fn === "function" ? fn(m) : fn; setMutedPref(v); return v; });

  // Fresh uploads return 423 while Cloudinary transcodes → retry with backoff.
  const onVideoError = (e) => {
    const v = e.currentTarget;
    if (!(v?.networkState === 3 && v.readyState === 0) || retries.current >= 5) return;
    retries.current += 1;
    setTimeout(() => setRetryKey((k) => k + 1), 2500 * retries.current);
  };

  // Auto-play / pause based on visibility
  useEffect(() => {
    const v = videoRef.current;
    const w = wrapperRef.current;
    if (!v || !w) return undefined;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return undefined;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.intersectionRatio >= 0.6) {
          v.muted = muted;
          const p = v.play();
          if (p && typeof p.then === "function") {
            p.then(() => { setPlaying(true); setBlocked(false); }).catch(() => {
              // Browser blocked unmuted autoplay → play muted, unmute on first user gesture
              if (!v.muted) { v.muted = true; setBlocked(true); v.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
              else setPlaying(false);
            });
          }
        } else {
          try { v.pause(); v.currentTime = 0; } catch (_e) { /* ignore */ }
          setPlaying(false);
        }
      });
    }, { threshold: [0.25, 0.6, 0.9] });
    observer.observe(w);
    return () => observer.disconnect();
  }, [muted, retryKey]);

  useEffect(() => onSoundUnlock(() => {
    const v = videoRef.current;
    if (!v || !blocked || muted) return;
    v.muted = false; setBlocked(false);
    if (v.paused && !v.ended) v.play().then(() => setPlaying(true)).catch(() => {});
  }), [blocked, muted]);

  const handleTap = (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (blocked && !muted) { v.muted = false; setBlocked(false); if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {}); return; }
    if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {});
    else { v.pause(); setPlaying(false); }
  };

  const showMutedIcon = muted || blocked;
  return (
    <div ref={wrapperRef} className="relative w-full h-full" onClick={handleTap} data-testid="feed-video">
      <video
        key={retryKey}
        ref={videoRef}
        className="w-full h-full object-cover"
        loop
        muted={muted}
        playsInline
        preload="metadata"
        poster={media.poster_url || undefined}
        onError={onVideoError}
      >
        {media.mp4_url && <source src={media.mp4_url} type="video/mp4" />}
        {media.f_auto_url && <source src={media.f_auto_url} type="video/mp4" />}
        {media.original_url && media.original_url !== media.url && <source src={media.original_url} />}
        <source src={media.url} type={`video/${(media.url || "").split(".").pop()?.split("?")[0] || "mp4"}`} />
      </video>

      {!playing && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-14 h-14 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <Play className="w-7 h-7 text-white fill-white ml-1" />
          </div>
        </div>
      )}

      <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
        {blocked && !muted && <span className="h-8 px-2.5 rounded-full bg-black/60 text-white text-[11px] font-semibold grid place-items-center" data-testid="feed-video-sound-hint">{__t("Toca para activar el sonido")}</span>}
        <button
          onClick={(e) => { e.stopPropagation(); if (blocked && !muted) { handleTap(e); return; } setMuted((m) => !m); }}
          className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-sm grid place-items-center"
          data-testid="feed-video-mute"
          aria-label={showMutedIcon ? __t("Activar sonido") : __t("Silenciar")} aria-pressed={muted}
        >
          {showMutedIcon ? <VolumeX className="w-4 h-4 text-white" /> : <Volume2 className="w-4 h-4 text-white" />}
        </button>
      </div>
    </div>
  );
}
