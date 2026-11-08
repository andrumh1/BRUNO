p="/app/frontend/src/pages/BrunoCameraPage.jsx"; s=open(p).read()

s=s.replace('import { t } from "@/contexts/LanguageContext";',
 'import { t } from "@/contexts/LanguageContext";\nimport { isNativePlatform, nativeCaptureEnabled, setNativeCaptureEnabled, captureNativePhoto, captureNativeVideo } from "@/lib/nativeCapture";',1)

s=s.replace('  const [mode, setMode] = useState("photo");',
 '  const [mode, setMode] = useState("photo");\n  const [nativeCapture, setNativeCapture] = useState(nativeCaptureEnabled);\n  const [nativeBusy, setNativeBusy] = useState(false);',1)

old='''  const handleCapture = () => {
    if (mode === "photo") capturePhoto();
    else isRecording ? stopRecording() : startRecording();
  };'''
new='''  const acceptNativeFile = async (file, isVideo) => {
    if (isVideo) { const lim = await getUploadLimits(token).catch(() => null); if (lim?.video_max_bytes) setVideoLimit(lim.video_max_bytes); if (videoTooLarge(file)) { const { brunoToast } = await import("@/components/bruno/BrunoToast"); brunoToast.error(t("Video demasiado grande"), { description: videoTooLargeMsg() }); return; } }
    setPreviewError(null); setUpload({ pct: 0, phase: null, error: null });
    setCapturedMedia({ type: isVideo ? "video" : "photo", data: URL.createObjectURL(file), blob: file, fileKey: `${file.size}_${file.lastModified || Date.now()}`, lastModified: file.lastModified || Date.now(), ext: fileExt(file) || (isVideo ? "mp4" : "jpg"), native: true });
  };

  const nativeCaptureFlow = async () => {
    if (nativeBusy) return;
    setNativeBusy(true);
    const isVideo = mode !== "photo";
    try {
      if (stream) { stream.getTracks().forEach((tr) => tr.stop()); setStream(null); }
      const file = isVideo ? await captureNativeVideo(facingMode) : await captureNativePhoto(facingMode);
      await acceptNativeFile(file, isVideo);
    } catch (e) {
      if (!e?.cancelled) {
        const { brunoToast } = await import("@/components/bruno/BrunoToast");
        brunoToast.error(t("No se pudo abrir la cámara nativa"), { description: t("Usaremos la cámara web mientras tanto.") });
        setNativeCapture(false); setNativeCaptureEnabled(false);
      }
      startCamera();
    } finally {
      setNativeBusy(false);
    }
  };

  const toggleNativeCapture = () => {
    const next = !nativeCapture;
    setNativeCapture(next); setNativeCaptureEnabled(next);
    if (!next && !stream) startCamera();
  };

  const handleCapture = () => {
    if (isNativePlatform() && nativeCapture) return nativeCaptureFlow();
    if (mode === "photo") capturePhoto();
    else isRecording ? stopRecording() : startRecording();
  };'''
assert old in s; s=s.replace(old,new,1)

# toggle button next to flip (bottom controls)
old2='<button onClick={flipCamera} className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center" data-testid="camera-flip-bottom-btn">'
assert old2 in s
new2='''{isNativePlatform() && (
                <button onClick={toggleNativeCapture} title={nativeCapture ? t("Captura nativa activada") : t("Captura web activada")} className={`absolute left-4 bottom-[88px] px-2.5 h-7 rounded-full text-[10px] font-semibold tracking-wide backdrop-blur-xl border ${nativeCapture ? "bg-[#FF6A00]/80 border-white/40 text-white" : "bg-white/10 border-white/30 text-white/80"}`} data-testid="camera-native-toggle">
                  {nativeCapture ? t("Nativa") : t("Web")}
                </button>
              )}
              ''' + old2
s=s.replace(old2,new2,1)
open(p,"w").write(s); print("ok")
