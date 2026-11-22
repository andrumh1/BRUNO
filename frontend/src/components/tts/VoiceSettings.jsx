import React, { useEffect, useState } from "react";
import axios from "axios";
import { AudioLines, Loader2, Play, Square, Check } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import useSpeaker from "@/components/tts/useSpeaker";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

/** VoiceSettings — voz, velocidad y calidad de la voz de BRUNO; se guarda en el perfil del usuario. */
export const VoiceSettings = () => {
  const { token } = useAuth();
  const { speak, stop, state } = useSpeaker();
  const [meta, setMeta] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [previewing, setPreviewing] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { axios.get(`${API}/ai/voices`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { setMeta(r.data); setPrefs(r.data.prefs); }).catch(() => {}); }, [token]);
  useEffect(() => { if (state === "idle") setPreviewing(null); }, [state]);

  const save = async (update) => {
    const next = { ...prefs, ...update };
    setPrefs(next); setSaving(true);
    try { const r = await axios.put(`${API}/ai/voice-prefs`, update, { headers: { Authorization: `Bearer ${token}` } }); setPrefs(r.data); }
    catch { brunoToast.error(__t("No se pudo guardar la voz")); }
    finally { setSaving(false); }
  };
  const preview = async (voiceId) => {
    if (previewing === voiceId && state !== "idle") { stop(); setPreviewing(null); return; }
    setPreviewing(voiceId);
    try { await speak({ body: { text: meta.sample_text, voice: voiceId, speed: prefs.speed, quality: prefs.quality } }); }
    catch { setPreviewing(null); brunoToast.error(__t("No se pudo reproducir la voz")); }
  };

  if (!meta || !prefs) return <div className="py-3 text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> {__t("Cargando voces…")}</div>;
  return (
    <div className="py-3 space-y-3" data-testid="voice-settings">
      <div className="flex items-center justify-between">
        <span className="text-sm flex items-center gap-2"><AudioLines className="w-4 h-4 text-primary" /> {__t("Voz de BRUNO")}</span>
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
      </div>
      <p className="text-[11px] text-muted-foreground">{__t("Se usa en BRUNO IA, al escuchar publicaciones y productos, en tu tarjeta y en las notas de voz generadas. Lee el texto en el idioma en que esté escrito.")}</p>
      <div className="grid grid-cols-3 gap-2" data-testid="voice-grid">
        {meta.voices.map((v) => { const active = prefs.voice === v.id; const busy = previewing === v.id; return (
          <div key={v.id} className={`relative rounded-xl border p-2.5 text-left transition-colors ${active ? "border-primary bg-primary/5" : "border-border bg-muted/40"}`} data-testid={`voice-option-${v.id}`}>
            <button type="button" onClick={() => save({ voice: v.id })} className="block w-full text-left" aria-pressed={active}>
              <p className="text-xs font-bold flex items-center gap-1">{v.label}{active && <Check className="w-3 h-3 text-primary" />}</p>
              <p className="text-[10px] text-muted-foreground leading-tight">{v.desc}</p>
            </button>
            <button type="button" onClick={() => preview(v.id)} aria-label={`${__t("Escuchar")} ${v.label}`} className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full grid place-items-center ${busy ? "bg-primary text-primary-foreground" : "bg-background border"}`} data-testid={`voice-preview-${v.id}`}>
              {busy && state === "loading" ? <Loader2 className="w-3 h-3 animate-spin" /> : busy ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>
        ); })}
      </div>
      <div>
        <span className="text-xs text-muted-foreground block mb-1.5">{__t("Velocidad")}</span>
        <div className="flex gap-2">
          {meta.speeds.map((s) => (
            <button key={s} type="button" onClick={() => save({ speed: s })} aria-pressed={prefs.speed === s} className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${prefs.speed === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`} data-testid={`voice-speed-${String(s).replace(".", "-")}`}>{s}×</button>
          ))}
        </div>
      </div>
      <div>
        <span className="text-xs text-muted-foreground block mb-1.5">{__t("Calidad")}</span>
        <div className="flex gap-2">
          {meta.qualities.map((q) => (
            <button key={q.id} type="button" onClick={() => save({ quality: q.id })} aria-pressed={prefs.quality === q.id} className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${prefs.quality === q.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`} data-testid={`voice-quality-${q.id}`}>{q.label} <span className="opacity-70 font-normal">· {q.desc}</span></button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default VoiceSettings;
