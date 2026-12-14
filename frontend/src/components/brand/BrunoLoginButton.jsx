/* Botón oficial «Iniciar sesión con BRUNO» — burbuja ultra transparente de BRUNO. Mismo aspecto en todas las apps cliente OVC.
   Uso: <BrunoLoginButton href={authorizeUrl} />  ·  CSS/HTML embebible en docs/OVC_IDENTITY_ETAPA1.md */
import React from "react";

export const BRUNO_LOGIN_BUTTON_CSS = `
.bruno-login-btn{display:inline-flex;align-items:center;gap:.6rem;padding:.7rem 1.25rem;border-radius:9999px;font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2B2B2B;text-decoration:none;cursor:pointer;
  background:rgba(250,248,243,.28);border:1px solid rgba(255,255,255,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 10px 30px -14px rgba(43,43,43,.45);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);
  transition:transform .18s ease,box-shadow .18s ease,background-color .18s ease}
.bruno-login-btn:hover{transform:translateY(-1px);background:rgba(250,248,243,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.75),0 14px 34px -14px rgba(43,43,43,.5)}
.bruno-login-btn:active{transform:translateY(1px) scale(.98)}
.bruno-login-btn:focus-visible{outline:2px solid #333333;outline-offset:3px}
.bruno-login-btn__mark{width:22px;height:22px;border-radius:9999px;background:radial-gradient(circle at 30% 30%,#fff 0,#FAF8F3 35%,#E8E2D6 100%);box-shadow:inset 0 0 0 1px rgba(71,71,71,.35);display:grid;place-items:center;font-size:12px;font-weight:800;color:#333333}
.bruno-login-btn--dark{color:#FAF8F3;background:rgba(43,43,43,.32);border-color:rgba(255,255,255,.22)}
.bruno-login-btn--dark:hover{background:rgba(43,43,43,.46)}
`;

export default function BrunoLoginButton({ href, onClick, label = "Iniciar sesión con BRUNO", dark = false, className = "", ...rest }) {
  const Tag = href ? "a" : "button";
  return (
    <>
      <style>{BRUNO_LOGIN_BUTTON_CSS}</style>
      <Tag href={href} onClick={onClick} className={`bruno-login-btn ${dark ? "bruno-login-btn--dark" : ""} ${className}`} data-testid="bruno-login-button" {...(href ? {} : { type: "button" })} {...rest}>
        <span className="bruno-login-btn__mark" aria-hidden="true">B</span>
        <span>{label}</span>
      </Tag>
    </>
  );
}
