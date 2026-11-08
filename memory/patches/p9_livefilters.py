p="/app/frontend/src/pages/BrunoCameraPage.jsx"; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, a[:60]; s=s.replace(a,b,1)

rep('import { isNativePlatform,', 'import { canComposite, startCompositor } from "@/lib/filterCompositor";\nimport { isNativePlatform,')
rep('  const mediaRecorderRef = useRef(null);', '  const mediaRecorderRef = useRef(null);\n  const compositorRef = useRef(null);')

# photo: bake color filter
rep('''    if (facingMode === "user") { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);''',
'''    if (facingMode === "user") { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    if ("filter" in ctx) ctx.filter = getFilterStyle().filter || "none";
    ctx.drawImage(v, 0, 0);
    if ("filter" in ctx) ctx.filter = "none";''')
# overlay drawn mirrored too (same transform as the video) → move setTransform after overlay
rep('''    if (overlayCanvasRef.current) ctx.drawImage(overlayCanvasRef.current, 0, 0);
    setCapturedMedia({ type: "photo", data: c.toDataURL("image/jpeg", 0.92) });''',
'''    if (overlayCanvasRef.current) ctx.drawImage(overlayCanvasRef.current, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    setCapturedMedia({ type: "photo", data: c.toDataURL("image/jpeg", 0.92) });''')

# recording: composite when filters are active
rep('''    let recStream = stream;
    if (sound?.url) {''',
'''    let recStream = stream;
    if (liveFiltersActive() && canComposite() && videoRef.current) {
      try {
        compositorRef.current?.stop();
        compositorRef.current = startCompositor({ video: videoRef.current, overlay: overlayCanvasRef.current, filter: getFilterStyle().filter || "", mirror: facingMode === "user" });
        recStream = new MediaStream([...compositorRef.current.stream.getVideoTracks(), ...stream.getAudioTracks()]);
      } catch (_) { compositorRef.current = null; recStream = stream; }
    }
    if (sound?.url) {''')
rep('''      mr = new MediaRecorder(recStream, { mimeType: supported });
    } catch (err) {
      console.error("MediaRecorder init failed:", err);''',
'''      mr = new MediaRecorder(recStream, { mimeType: supported });
    } catch (err) {
      compositorRef.current?.stop(); compositorRef.current = null;
      console.error("MediaRecorder init failed:", err);''')
rep('''    mr.onstop = () => {
      const blob = new Blob(chunks, { type: supported.split(";")[0] });''',
'''    mr.onstop = () => {
      compositorRef.current?.stop(); compositorRef.current = null;
      const blob = new Blob(chunks, { type: supported.split(";")[0] });''')

# helpers + live filter switching while recording
rep('''  const getFilterStyle = () => {''',
'''  const liveFiltersActive = () => colorFilter !== "none" || beautyLevel > 0 || arFilter !== "none";

  useEffect(() => {
    if (compositorRef.current) compositorRef.current.setFilter(getFilterStyle().filter || "");
  }, [colorFilter, beautyLevel]);

  const getFilterStyle = () => {''')

# native capture: filters need the web pipeline
rep('    if (isNativePlatform() && nativeCapture) return nativeCaptureFlow();',
    '    if (isNativePlatform() && nativeCapture && !liveFiltersActive()) return nativeCaptureFlow();')

# badge while recording with filters
rep('''                {/* Capture Button */}''',
'''                {isRecording && liveFiltersActive() && (
                  <div className="absolute -top-9 left-1/2 -translate-x-1/2 px-2.5 h-6 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-[10px] text-white whitespace-nowrap flex items-center gap-1" data-testid="camera-live-filter-badge">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    {t("Grabando con filtros")}{compositorRef.current && !compositorRef.current.filterSupported ? ` · ${t("solo AR")}` : ""}
                  </div>
                )}
                {/* Capture Button */}''')
open(p,"w").write(s); print("ok")
