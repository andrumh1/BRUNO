/* Formatos de imagen para compartir (módulo liviano: no carga el generador de imágenes). */
export const SHARE_FORMATS = {
  story: { W: 1080, H: 1920, label: "Historia 9:16", hint: "1080×1920 · Instagram, WhatsApp, TikTok" },
  square: { W: 1080, H: 1080, label: "Post 1:1", hint: "1080×1080 · feed Instagram, Facebook, LinkedIn" },
  portrait: { W: 1080, H: 1350, label: "Post 4:5", hint: "1080×1350 · post vertical Instagram / Facebook" },
  profile: { W: 1080, H: 1080, label: "Perfil 1:1", hint: "1080×1080 · foto de perfil, zona segura circular", circle: true },
  landscape: { W: 1920, H: 1080, label: "Horizontal 16:9", hint: "1920×1080 · portadas y publicaciones horizontales", wide: true },
};
