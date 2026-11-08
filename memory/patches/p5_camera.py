p="/app/frontend/src/pages/BrunoCameraPage.jsx"; s=open(p).read()

# 1) import + state
s=s.replace('import { useAuth } from "@/contexts/AuthContext";','import { useAuth } from "@/contexts/AuthContext";\nimport CameraGallerySheet from "@/components/camera/CameraGallerySheet";',1)
s=s.replace('  // Swipe-up handler over the whole viewfinder → opens gallery (when not capturing)\n  const swipeRef',
 '  // Deslizar hacia arriba dentro de la cámara → hoja con dos galerías (teléfono y BRUNO)\n  const [gallerySheet, setGallerySheet] = useState(false);\n  const pickFromBruno = async (it) => {\n    setGallerySheet(false);\n    try {\n      const blob = await fetch(it.url).then((r) => r.blob());\n      const file = new File([blob], `bruno-${Date.now()}.${it.type === "video" ? "mp4" : "jpg"}`, { type: blob.type || (it.type === "video" ? "video/mp4" : "image/jpeg") });\n      setPreviewError(null); setUpload({ pct: 0, phase: null, error: null });\n      setCapturedMedia({ type: it.type, data: URL.createObjectURL(file), blob: file, fileKey: `bruno_${it.id}`, lastModified: Date.now(), ext: it.type === "video" ? "mp4" : "jpg" });\n      if (it.type === "video" && mode !== "video15" && mode !== "video60") setMode("video15");\n    } catch { const { brunoToast } = await import("@/components/bruno/BrunoToast"); brunoToast.error(__t("No se pudo cargar ese archivo")); }\n  };\n  // Swipe-up handler over the whole viewfinder → opens gallery (when not capturing)\n  const swipeRef')
s=s.replace('      } else {\n        // Default: swipe up anywhere on the viewfinder opens the in-app gallery\n        openGallery();\n      }',
 '      } else {\n        // Deslizar hacia arriba en el visor: dos galerías (teléfono y BRUNO)\n        setGallerySheet(true);\n      }')

# 2) layout: full-bleed viewfinder, controls overlaid on a gradient (no black bands)
s=s.replace('<div className="fixed inset-0 bg-black flex flex-col" style={{ zIndex: 50, paddingBottom: "calc(3.5rem + var(--safe-bottom))" }} data-testid="camera-page" data-no-safe-top>',
 '<div className="fixed inset-0 bg-black flex flex-col" style={{ zIndex: 50 }} data-testid="camera-page" data-no-safe-top>')
s=s.replace('      <div\n        className="relative flex-1 overflow-hidden rounded-b-3xl"\n        onTouchStart={handleTouchStart}',
 '      <div\n        className="absolute inset-0 overflow-hidden"\n        onTouchStart={handleTouchStart}')
s=s.replace('      {/* ====== BOTTOM CONTROLS ====== */}\n      <div className="bg-black shrink-0">',
 '      {/* ====== BOTTOM CONTROLS (sobre el visor, sin bandas negras) ====== */}\n      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 via-black/35 to-transparent pt-6" style={{ paddingBottom: "calc(var(--safe-bottom, 0px) + 8px)" }} data-testid="camera-bottom-controls">')

# 3) glass bubbles for side controls
s=s.replace('<div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all backdrop-blur-sm ${active ? "bg-white text-black shadow-lg shadow-white/20" : "bg-black/30 text-white"} group-active:scale-90`}>',
 '<div className={`w-11 h-11 rounded-full flex items-center justify-center transition-all backdrop-blur-xl border ${active ? "bg-white text-black border-white shadow-lg shadow-white/20" : "bg-white/[0.08] text-white border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.35)]"} group-active:scale-90`}>')
s=s.replace('className="w-9 h-9 flex items-center justify-center rounded-full bg-black/30 backdrop-blur-sm" data-testid="camera-close-btn"','className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.08] border border-white/35 backdrop-blur-xl text-white" data-testid="camera-close-btn"')
s=s.replace('className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/30 backdrop-blur-sm" data-testid="camera-music-btn"','className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/35 backdrop-blur-xl" data-testid="camera-music-btn"')

# 4) render sheet before the InternalGalleryPicker
s=s.replace('        {/* Internal animated gallery picker */}\n        <InternalGalleryPicker',
 '        <CameraGallerySheet open={gallerySheet} onClose={() => setGallerySheet(false)} onPhone={openGallery} onPickBruno={pickFromBruno} token={token} userId={user?.id} />\n        {/* Internal animated gallery picker */}\n        <InternalGalleryPicker')
open(p,"w").write(s)

# 5) gallery picker: single selection confirms immediately (the extra step was where Android users got stuck)
p="/app/frontend/src/components/bruno/InternalGalleryPicker.jsx"; s=open(p).read()
s=s.replace('    setItems((prev) => [...prev, ...next]);\n  };','    if (!multiple && next.length === 1) { onConfirm?.([next[0].file]); onClose?.(); return; }\n    setItems((prev) => [...prev, ...next]);\n  };')
open(p,"w").write(s)
print("ok")
