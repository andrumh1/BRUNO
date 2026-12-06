import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

/** /u/:username y /@usuario → /profile/:id (identidad OVC, menciones en reels y comentarios). */
export default function UsernameRedirect({ handle }) {
  const params = useParams();
  const username = (handle || params.username || "").replace(/^@/, "");
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    axios.get(`${API}/users/by-username/${encodeURIComponent(username)}`)
      .then((r) => navigate(`/profile/${r.data.id}`, { replace: true }))
      .catch(() => setFailed(true));
  }, [username]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!failed) return <BrunoLoader />;
  return (
    <div className="min-h-screen grid place-items-center p-6" data-testid="username-not-found">
      <div className="text-center space-y-3 max-w-xs">
        <p className="text-4xl font-black text-primary">@{username}</p>
        <p className="text-sm text-muted-foreground">{__t("Usuario no encontrado. Puede que haya cambiado o que el enlace esté mal escrito.")}</p>
        <Link to="/reels"><Button className="rounded-full mt-2" data-testid="username-not-found-home">{__t("Ir a BRUNO")}</Button></Link>
      </div>
    </div>
  );
}

/** Último segmento comodín: solo resuelve si empieza por "@"; el resto cae al fallback (/reels). */
export function AtHandleRoute() {
  const { atHandle } = useParams();
  if (!atHandle || !atHandle.startsWith("@")) return <Navigate to="/reels" replace />;
  return <UsernameRedirect handle={atHandle} />;
}

/** /l/:code → /c/:id (enlace corto de tarjeta impreso en imágenes y QR). */
export function ShortLinkRoute() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    axios.get(`${API}/cards/l/${encodeURIComponent(code || "")}`)
      .then((r) => navigate(`${r.data.path || `/c/${r.data.card_id}`}${window.location.search || ""}`, { replace: true }))
      .catch(() => setFailed(true));
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!failed) return <BrunoLoader />;
  return (
    <div className="min-h-screen grid place-items-center p-6" data-testid="shortlink-not-found">
      <div className="text-center space-y-3 max-w-xs">
        <p className="text-4xl font-black text-primary">/l/{code}</p>
        <p className="text-sm text-muted-foreground">{__t("Este enlace corto no existe o la tarjeta ya no es pública.")}</p>
        <Link to="/"><Button className="rounded-full mt-2" data-testid="shortlink-not-found-home">{__t("Ir a BRUNO")}</Button></Link>
      </div>
    </div>
  );
}
