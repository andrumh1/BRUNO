import { Link } from "react-router-dom";
import React, { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import axios from "axios";
import PointsHub from "@/components/points/PointsHub";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { 
  Trophy, 
  Flame, 
  Star, 
  Gift, 
  ChevronRight,
  Crown,
  Zap,
  Medal
} from "lucide-react";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";

/* Textos generados por el servidor de puntos (español) → idioma de la interfaz */
export const pointsText = (txt) => {
  if (!txt) return txt;
  let m = txt.match(/^Check-in diario \(día (\d+)\)(?: - (.*))?$/);
  if (m) return __t("Check-in diario (día {n})", { n: m[1] }) + (m[2] ? ` - ${pointsText(m[2])}` : "");
  m = txt.match(/^¡Racha de (\d+) días! \+(\d+) puntos bonus$/);
  if (m) return __t("¡Racha de {n} días! +{b} puntos bonus", { n: m[1], b: m[2] });
  m = txt.match(/^Puntos por: (.*)$/);
  if (m) return __t("Puntos por: {what}", { what: m[1] });
  return __t(txt);
};
const API = process.env.REACT_APP_BACKEND_URL + '/api';

// Points Widget - Compact version for header/sidebar
export const PointsWidget = ({ className = "", variant }) => {
  const { token, user } = useAuth();
  const [points, setPoints] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    
    const fetchPoints = async () => {
      try {
        const response = await axios.get(`${API}/points/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setPoints(response.data);
      } catch (error) {
        // error handled
      } finally {
        setLoading(false);
      }
    };
    
    fetchPoints();
  }, [token]);

  if (!user || loading) return null;
  if (!points) return null;

  const rawProgress = points.next_level
    ? ((points.total_points - points.level.min_points) / Math.max(1, points.next_level.min_points - points.level.min_points)) * 100
    : 100;
  const progress = Math.min(100, Math.max(0, Number.isFinite(rawProgress) ? rawProgress : 0));

  // Botón redondo (fila de iconos del perfil): insignia del nivel + puntos en una pastilla; abre la página de puntos.
  if (variant === "icon") return (
    <Link to="/points" className={`relative inline-flex items-center justify-center w-10 h-10 rounded-full border border-primary/40 bg-primary/10 text-lg shrink-0 ${className}`} title={`${points.total_points} ${__t("puntos")} · ${__t(points.level.name)}`} aria-label={`${points.total_points} ${__t("puntos")}`} data-testid="profile-points-btn">
      <span aria-hidden>{points.level.badge}</span>
      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-1 text-[9px] font-bold leading-[14px] text-white tabular-nums">{points.total_points > 999 ? `${Math.floor(points.total_points / 1000)}k` : points.total_points}</span>
      {points.streak_days > 0 && <span className="absolute -top-1 -right-1 inline-flex items-center rounded-full bg-orange-500 px-1 text-[9px] font-bold leading-[14px] text-white"><Flame className="w-2.5 h-2.5" />{points.streak_days}</span>}
    </Link>
  );

  return (
    <div className={`bg-gradient-to-r from-primary/10 to-primary/5 rounded-xl p-3 ${className}`}>
      <div className="flex items-center gap-3">
        <div className="text-2xl">{points.level.badge}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">{points.total_points}</span>
            <Zap className="w-3 h-3 text-yellow-500" />
          </div>
          <Progress value={progress} className="h-1.5 mt-1" />
        </div>
        {points.streak_days > 0 && (
          <div className="flex items-center gap-1 text-orange-500">
            <Flame className="w-4 h-4" />
            <span className="text-xs font-medium">{points.streak_days}</span>
          </div>
        )}
      </div>
    </div>
  );
};

// Daily Check-in Button
export const DailyCheckIn = ({ onCheckIn }) => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleCheckIn = async () => {
    if (!token || loading) return;
    
    setLoading(true);
    try {
      const response = await axios.post(`${API}/points/daily-check-in`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setResult(response.data);
      if (onCheckIn) onCheckIn(response.data);
    } catch (error) {
      // error handled
    } finally {
      setLoading(false);
    }
  };

  if (result?.already_checked_in) {
    return (
      <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-center">
        <div className="text-green-500 text-2xl mb-2">✓</div>
        <p className="text-sm text-green-600 font-medium">{__t("¡Ya hiciste check-in hoy!")}</p>
        <p className="text-xs text-muted-foreground mt-1">
          {__t("Racha: {n} días 🔥", { n: result.streak_days })}
        </p>
      </div>
    );
  }

  if (result?.points_earned) {
    return (
      <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 text-center animate-in zoom-in">
        <div className="text-4xl mb-2">🎉</div>
        <p className="text-lg font-bold text-primary">{__t("+{n} puntos", { n: result.points_earned })}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {__t("Racha: {n} días 🔥", { n: result.streak_days })}
        </p>
        {result.bonus_message && (
          <p className="text-xs text-yellow-600 mt-2 font-medium">
            {pointsText(result.bonus_message)}
          </p>
        )}
      </div>
    );
  }

  return (
    <Button
      onClick={handleCheckIn}
      disabled={loading}
      className="w-full bg-gradient-to-r from-orange-500 to-yellow-500 hover:from-orange-600 hover:to-yellow-600 text-white"
    >
      {loading ? (
        "Registrando..."
      ) : (
        <>
          <Gift className="w-4 h-4 mr-2" />
          {__t("Check-in Diario (+5 pts)")}
        </>
      )}
    </Button>
  );
};

// Full Points Page Component — ahora conectado con los Octo (rangos, medallas, posiciones y premios)
export const PointsPage = () => <PointsHub CheckIn={DailyCheckIn} fmtText={pointsText} />;

export default PointsPage;
