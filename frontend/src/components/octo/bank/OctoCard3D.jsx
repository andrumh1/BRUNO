import React, { useEffect, useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import { fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import { CARD_THEME, cardDigits } from "./bankUtils";
import "./octoBank.css";

const Chip = () => (
  <svg viewBox="0 0 46 34" className="ob-chip" aria-hidden="true">
    <defs><linearGradient id="obchip" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3c4" /><stop offset=".45" stopColor="#d9ae4b" /><stop offset="1" stopColor="#8a6418" /></linearGradient></defs>
    <rect x="1" y="1" width="44" height="32" rx="6" fill="url(#obchip)" stroke="rgba(0,0,0,.25)" />
    <path d="M1 12h13M1 22h13M32 12h13M32 22h13M14 1v32M32 1v32M14 17h18" stroke="rgba(70,45,5,.45)" strokeWidth="1.2" fill="none" />
  </svg>
);
const Contactless = ({ color }) => (
  <svg viewBox="0 0 24 24" className="ob-nfc" aria-hidden="true" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
    <path d="M8.5 8.5a5 5 0 0 1 0 7" /><path d="M12 6a8.5 8.5 0 0 1 0 12" /><path d="M15.5 3.5a12 12 0 0 1 0 17" />
  </svg>
);
// marca BRUNO: pulpo minimalista + palabra (el toque naranja de la marca en cada tarjeta)
const BrunoMark = ({ ink }) => (
  <span className="ob-brand" style={{ color: ink }}>
    <svg viewBox="0 0 32 32" className="ob-octo" aria-hidden="true"><circle cx="16" cy="13" r="9" fill="#FF7000" /><path d="M8 19c-2 4-4 6-6 6M12 21c-1 4-2 6-4 8M16 22v8M20 21c1 4 2 6 4 8M24 19c2 4 4 6 6 6" stroke="#FF7000" strokeWidth="2.4" strokeLinecap="round" fill="none" /><circle cx="13" cy="12" r="1.8" fill="#fff" /><circle cx="19" cy="12" r="1.8" fill="#fff" /></svg>
    <b>BRUNO</b>
  </span>
);

/**
 * Tarjeta Octo en 3D: se inclina con el dedo/mouse, tiene brillo metálico que sigue la luz y se voltea al tocarla.
 * size: "lg" (billetera) · "md" · "mini" (selector de pago). interactive=false la deja quieta (impresión, listas).
 */
export default function OctoCard3D({ cur = "A", balance, username = "", size = "lg", flippable = true, interactive = true, active = false, onClick, back, className = "", testId }) {
  const th = CARD_THEME[cur];
  const ref = useRef(null);
  const [flip, setFlip] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0, gx: 50, gy: 30, on: false });
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => { setFlip(false); }, [cur]);
  const move = (e) => {
    if (!interactive || reduce) return;
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    const p = e.touches ? e.touches[0] : e;
    const px = Math.min(1, Math.max(0, (p.clientX - r.left) / r.width)); const py = Math.min(1, Math.max(0, (p.clientY - r.top) / r.height));
    const k = size === "mini" ? 10 : 16;
    setTilt({ x: (0.5 - py) * k, y: (px - 0.5) * k, gx: px * 100, gy: py * 100, on: true });
  };
  const leave = () => setTilt((t) => ({ ...t, x: 0, y: 0, on: false }));
  const click = (e) => { if (onClick) onClick(e); else if (flippable) setFlip((f) => !f); };
  const amt = balance?.amount ?? 0;
  const digits = cardDigits(username || "bruno", cur);
  const style = { "--ob-ink": th.ink, "--ob-soft": th.soft, "--ob-bg": th.bg, "--gx": `${tilt.gx}%`, "--gy": `${tilt.gy}%` };
  return (
    <div className={`ob-card-wrap ob-${size} ${active ? "is-active" : ""} ${className}`} style={style} data-testid={testId || `octo-card-${cur}`}>
      <button type="button" ref={ref} className={`ob-card ${tilt.on ? "is-tilt" : ""} ${reduce || size === "mini" || !interactive ? "" : "ob-float"}`} onMouseMove={move} onMouseLeave={leave} onTouchMove={move} onTouchEnd={leave} onClick={click}
        aria-label={`${__t(th.name)} · ${fmtOcto(amt, cur)}${flippable && !onClick ? ` · ${__t("toca para voltear")}` : ""}`}
        style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y + (flip ? 180 : 0)}deg)` }}>
        {/* frente */}
        <span className="ob-face ob-front">
          <span className="ob-metal" /><span className="ob-holo" /><span className="ob-glare" />
          <span className="ob-row ob-top"><BrunoMark ink={th.ink} /><span className="ob-tier">{th.tier}</span></span>
          {size !== "mini" ? (
            <>
              <span className="ob-row ob-mid"><Chip /><Contactless color={th.soft} /></span>
              <span className="ob-amount" data-testid={`octo-card-amount-${cur}`}>{fmtOcto(amt, cur)}{cur === "A" && <small>≈ {usdOfA(amt)}</small>}</span>
              <span className="ob-row ob-bottom">
                <span className="ob-num">•••• •••• •••• {digits}</span>
                <span className="ob-name">{__t(th.name).toUpperCase()}<small>@{username || "bruno"}</small></span>
              </span>
            </>
          ) : (
            <span className="ob-mini-info"><b>{__t(th.name)}</b><span>{fmtOcto(amt, cur)}</span></span>
          )}
        </span>
        {/* reverso */}
        {size !== "mini" && (
          <span className="ob-face ob-back">
            <span className="ob-metal" /><span className="ob-stripe" />
            <span className="ob-sign"><i>@{username || "bruno"}</i><b>{digits.slice(1)}</b></span>
            <span className="ob-back-info">{back || <><span>{__t(th.sub)}</span><span>{__t("Válida solo dentro de BRUNO")}</span></>}</span>
            <span className="ob-row ob-bottom"><BrunoMark ink={th.ink} /><span className="ob-tier">OCTO · {th.tier}</span></span>
          </span>
        )}
      </button>
    </div>
  );
}
