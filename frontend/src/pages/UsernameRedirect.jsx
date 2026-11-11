import React, { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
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
      .catch(() => { setFailed(true); brunoToast.error(`No encontramos a @${username}`); setTimeout(() => navigate(-1), 900); });
  }, [username]); // eslint-disable-line react-hooks/exhaustive-deps
  return failed ? <div className="min-h-screen grid place-items-center text-sm text-muted-foreground" data-testid="username-not-found">{__t("Usuario no encontrado")}</div> : <BrunoLoader />;
}

/** Último segmento comodín: solo resuelve si empieza por "@"; el resto cae al fallback (/reels). */
export function AtHandleRoute() {
  const { atHandle } = useParams();
  if (!atHandle || !atHandle.startsWith("@")) return <Navigate to="/reels" replace />;
  return <UsernameRedirect handle={atHandle} />;
}
