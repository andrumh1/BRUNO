/* Cartelera de eventos del B-Mall: eventos próximos publicados desde la tarjeta Evento, ordenados por fecha. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { CalendarDays, MapPin } from "lucide-react";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function MallEventsBoard() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  useEffect(() => { axios.get(`${API}/events/board`, { params: { where: "mall", limit: 20 } }).then((r) => setRows(r.data?.events || [])).catch(() => setRows([])); }, []);
  if (!rows.length) return null;
  const loc = (() => { try { return dateLocale(); } catch { return "es"; } })();
  return (
    <section data-testid="mall-events-board">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold flex items-center gap-2">🎟️ {__t("Cartelera de eventos")}</h2>
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {rows.map((e) => {
          const d = e.date ? new Date(`${e.date}T${e.time || "12:00"}:00`) : null;
          return (
            <button key={e.id} type="button" onClick={() => navigate(e.url)} className="shrink-0 w-56 text-left rounded-2xl overflow-hidden border bg-card hover:-translate-y-0.5 transition-transform" data-testid={`mall-event-${e.id}`}>
              <div className="relative h-28 bg-gradient-to-br from-[#FF7000] to-[#7C3AED]">
                {e.banner_url && <img src={e.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
                {d && <span className="absolute top-2 left-2 rounded-lg bg-[#FF7000] text-white px-2 py-1 text-center leading-none"><span className="block text-[9px] font-bold uppercase">{d.toLocaleDateString(loc, { month: "short" }).replace(".", "")}</span><span className="block text-lg font-black">{d.getDate()}</span></span>}
                {e.price && <span className="absolute top-2 right-2 rounded-full bg-black/60 text-white text-[10px] font-bold px-2 py-0.5">{e.price}</span>}
              </div>
              <div className="p-2.5">
                <p className="text-sm font-bold line-clamp-1">{e.title}</p>
                {d && <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5"><CalendarDays className="w-3 h-3" />{d.toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "short" })}{e.time ? ` · ${e.time}` : ""}</p>}
                {e.venue && <p className="text-[11px] text-muted-foreground flex items-center gap-1 line-clamp-1"><MapPin className="w-3 h-3" />{e.venue}</p>}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
