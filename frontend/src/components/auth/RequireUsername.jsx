import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

// Rutas donde una cuenta sin @usuario puede estar (auth, legal, enlaces públicos). Todo lo demás exige elegir el @ primero.
const ALLOW = [/^\/choose-username/, /^\/login/, /^\/register/, /^\/auth\/callback/, /^\/forgot-password/, /^\/reset-password/, /^\/verify-email/, /^\/logout/,
  /^\/c\//, /^\/legal/, /^\/privacy/, /^\/privacidad/, /^\/terms/, /^\/terminos/, /^\/cookies/, /^\/help/, /^\/ayuda/, /^\/contact/, /^\/landing/, /^\/website/, /^\/bruno$/, /^\/community-guidelines/, /^\/data-rights/];

/** Migración A5: con sesión iniciada y sin @usuario, BRUNO exige elegirlo antes de continuar (pantalla única, no saltable). */
export default function RequireUsername({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (!isLoading && user && !user.username && !ALLOW.some((re) => re.test(location.pathname))) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/choose-username?next=${next}`} replace />;
  }
  return children;
}
