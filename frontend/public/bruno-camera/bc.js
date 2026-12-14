var BrunoCam = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ../bruno-camera/frontend/src/features/camera/core/camera.js
  var camera_exports = {};
  __export(camera_exports, {
    createBrunoCamera: () => createBrunoCamera
  });


  // BRUNO: portugués y guaraní (añadido al integrar la cámara en la app)
  var BC_TR = { pt: {"Texto": "Texto", "Música": "Música", "Diseño": "Layout", "Galería": "Galeria", "Seleccionar varios": "Selecionar vários", "Abrir cámara": "Abrir câmera", "Creado por BRUNO": "Criado pelo BRUNO", "Quitar sonido": "Remover som", "Capturar": "Capturar", "Guardar efecto": "Salvar efeito", "Efectos": "Efeitos", "Todos los efectos": "Todos os efeitos", "Quitar efecto": "Remover efeito", "Sin efecto": "Sem efeito", "Creado por": "Criado por", "Patrocinado": "Patrocinado", "Elige una foto de fondo": "Escolha uma foto de fundo", "Fondo": "Fundo", "Tamaño": "Tamanho", "Retocar": "Retocar", "Más": "Mais", "Abrir galería": "Abrir galeria", "Siguiente": "Próximo", "Toca para escribir": "Toque para escrever", "Este dispositivo no permite grabar video aquí": "Este dispositivo não permite gravar vídeo aqui", "No disponible aquí": "Indisponível aqui", "Creando tu Boomerang…": "Criando seu Boomerang…", "Agregar sonido": "Adicionar som", "Ninguno": "Nenhum", "Buscar": "Buscar", "Recientes": "Recentes", "Favoritos": "Favoritos", "Buscar efectos": "Buscar efeitos", "Aquí aparecen los efectos que guardes": "Aqui aparecem os efeitos que você salvar", "Aquí aparecen los efectos que uses": "Aqui aparecem os efeitos que você usar", "Sin resultados": "Sem resultados", "Activado": "Ativado", "Apagado": "Desligado", "Blanco": "Branco", "Naranja": "Laranja", "Etiqueta": "Etiqueta", "Guardado en tus efectos": "Salvo nos seus efeitos", "Original": "Original", "Naranja BRUNO": "Laranja BRUNO", "Crema": "Creme", "Grafito": "Grafite", "Atardecer": "Pôr do sol", "Película": "Filme", "Vintage": "Vintage", "Fresco": "Fresco", "Neón Octo": "Neon Octo", "Brillo": "Brilho", "Noche": "Noite", "B/N suave": "P/B suave", "Glossy": "Glossy", "4K": "4K", "Claridad HD": "Clareza HD", "Dorado": "Dourado", "Rosa": "Rosa", "Lavanda": "Lavanda", "Menta": "Menta", "Océano": "Oceano", "Bosque": "Floresta", "Desierto": "Deserto", "Mate": "Fosco", "Drama": "Drama", "Instantánea": "Instantânea", "Retro 70": "Retrô 70", "Cine": "Cinema", "Noir": "Noir", "Sepia": "Sépia", "Ciudad": "Cidade", "Primavera": "Primavera", "Otoño": "Outono", "Invierno": "Inverno", "Duotono BRUNO": "Duotone BRUNO", "Cómic": "Quadrinhos", "Boceto": "Esboço", "Para ti": "Para você", "Navidad": "Natal", "Estéticos": "Estéticos", "Apariencia": "Aparência", "Belleza": "Beleza", "BRUNO": "BRUNO", "Juegos": "Jogos", "Divertidos": "Divertidos", "Luz y brillos": "Luz e brilhos", "Arte": "Arte", "Retro y glitch": "Retrô e glitch", "Fondos": "Fundos", "Patrocinados": "Patrocinados", "Nuevo": "Novo", "Natural": "Natural", "Maquillaje": "Maquiagem", "Piel perfecta": "Pele perfeita", "Retrato": "Retrato", "Modo BRUNO": "Modo BRUNO", "Gafas BRUNO": "Óculos BRUNO", "Orejas": "Orelhas", "Capucha": "Capuz", "Hocico": "Focinho", "Pines del mapa": "Pins do mapa", "Octo Coins": "Octo Coins", "Ojos gigantes": "Olhos gigantes", "Pestañas mágicas": "Cílios mágicos", "Cabezón": "Cabeção", "Cara mini": "Rosto mini", "Bocota": "Bocão", "Alien": "Alien", "Desenfoque": "Desfoque", "Pantalla verde": "Tela verde", "Fondo naranja": "Fundo laranja", "Fondo crema": "Fundo creme", "Estudio grafito": "Estúdio grafite", "Mapa BRUNO": "Mapa BRUNO", "Gorro navideño": "Gorro de Natal", "Nieve": "Neve", "Reno": "Rena", "Navidad BRUNO": "Natal BRUNO", "Luces navideñas": "Luzes de Natal", "Año nuevo": "Ano novo", "Destellos": "Brilhos", "Lluvia de estrellas": "Chuva de estrelas", "Bokeh": "Bokeh", "Luz cálida": "Luz quente", "Hora dorada": "Hora dourada", "Marco neón": "Moldura neon", "Resplandor": "Resplendor", "Gatito": "Gatinho", "Conejito": "Coelhinho", "Realeza": "Realeza", "Diablito": "Diabinho", "Angelito": "Anjinho", "Fiesta": "Festa", "Enamorado": "Apaixonado", "Lentes de sol": "Óculos de sol", "Bigotón": "Bigodão", "Pecas": "Sardas", "Kawaii": "Kawaii", "Peinado mágico": "Penteado mágico", "Corona de flores": "Coroa de flores", "Burbujas": "Bolhas", "Trama pop": "Trama pop", "Cámara térmica": "Câmera térmica", "Negativo": "Negativo", "Bordes neón": "Bordas neon", "Miniatura": "Miniatura", "Píxel": "Pixel", "Arcoíris": "Arco-íris", "Glitch": "Glitch", "VHS": "VHS", "Prisma": "Prisma", "Película 8 mm": "Filme 8 mm", "Espejo": "Espelho", "Caleidoscopio": "Caleidoscópio", "Ojo de pez": "Olho de peixe", "Glam": "Glam", "Ojos ahumados": "Olhos esfumados", "Contorno": "Contorno", "Ojos azules": "Olhos azuis", "Ojos verdes": "Olhos verdes", "Ojos miel": "Olhos mel", "Cabello rojo": "Cabelo ruivo", "Cabello rubio": "Cabelo loiro", "Cabello rosa": "Cabelo rosa", "Cabello azul": "Cabelo azul", "Cabello BRUNO": "Cabelo BRUNO", "Luz de estudio": "Luz de estúdio", "Cámara desechable": "Câmera descartável", "Ensueño": "Sonho", "Y2K": "Y2K", "Retrato en círculo": "Retrato em círculo", "Película suave": "Filme suave", "Globo de nieve": "Globo de neve", "Marco navideño": "Moldura de Natal", "Gorro de elfo": "Gorro de elfo", "Aurora boreal": "Aurora boreal", "Gorro peludo": "Gorro peludo", "Pasamontañas brillante": "Balaclava brilhante", "Copos en la cara": "Flocos no rosto", "¿Qué negocio abrirías?": "Que negócio você abriria?", "¿A dónde viajas?": "Para onde você viaja?", "Tu Octo-suerte": "Sua Octo-sorte", "¿Qué BRUNO eres?": "Que BRUNO você é?", "Atrapa Octo Coins": "Pegue Octo Coins", "Sin marco": "Sem moldura", "Marco BRUNO": "Moldura BRUNO", "Polaroid": "Polaroid", "Ubicación": "Localização", "B-Card": "B-Card", "En vivo": "Ao vivo", "Logo": "Logo", "Pin": "Pin", "Octo Coin": "Octo Coin", "Hora": "Hora", "Fecha": "Data", "Mascota": "Mascote", "Contraste": "Contraste", "Saturación": "Saturação", "Calidez": "Calor", "Suavizado de piel": "Suavização de pele", "Viñeta": "Vinheta", "10 min": "10 min", "60 s": "60 s", "15 s": "15 s", "FOTO": "FOTO", "BOOMERANG": "BOOMERANG", "TEXTO": "TEXTO", "Sin diseño": "Sem layout", "2 arriba/abajo": "2 em cima/embaixo", "2 lado a lado": "2 lado a lado", "3 franjas": "3 faixas", "4 cuadros": "4 quadros", "6 cuadros": "6 quadros", "Suavizar piel": "Suavizar pele", "Afinar rostro": "Afinar rosto", "Ojos": "Olhos", "Labios": "Lábios", "Rubor": "Blush", "es-CO": "pt-BR", "Mi lugar": "Meu lugar", "EN VIVO": "AO VIVO", "Crear historia": "Criar história", "Crear reel": "Criar reel", "Enviar foto o video": "Enviar foto ou vídeo", "Foto de B-Card": "Foto do B-Card", "Crear": "Criar"}, gn: {"Texto": "Jehaipyre", "Música": "Purahéi", "Diseño": "Diseño", "Galería": "Galería", "Seleccionar varios": "Eiporavo heta", "Abrir cámara": "Embojuruja cámara", "Creado por BRUNO": "BRUNO ojapova'ekue", "Quitar sonido": "Eipe'a ryapu", "Capturar": "Ejapyhy", "Guardar efecto": "Eñongatu efecto", "Efectos": "Efecto", "Todos los efectos": "Opaite efecto", "Quitar efecto": "Eipe'a efecto", "Sin efecto": "Efecto'ỹre", "Creado por": "Ojapova'ekue", "Patrocinado": "Patrocinado", "Elige una foto de fondo": "Eiporavo peteĩ ta'ãnga pype g̃uarã", "Fondo": "Pype", "Tamaño": "Tuichakue", "Retocar": "Emoporãve", "Más": "Hetave", "Abrir galería": "Embojuruja galería", "Siguiente": "Upeigua", "Toca para escribir": "Epoko rehai hag̃ua", "Este dispositivo no permite grabar video aquí": "Ko dispositivo ndohejái ojegraba video ko'ápe", "No disponible aquí": "Ndaipóri ko'ápe", "Creando tu Boomerang…": "Ojejapo nde Boomerang…", "Agregar sonido": "Embojoapy ryapu", "Ninguno": "Mba'eve", "Buscar": "Eheka", "Recientes": "Ipyahúva", "Favoritos": "Ojehayhuvéva", "Buscar efectos": "Eheka efecto", "Aquí aparecen los efectos que guardes": "Ko'ápe ojehechauka efecto reñongatúva", "Aquí aparecen los efectos que uses": "Ko'ápe ojehechauka efecto reipurúva", "Sin resultados": "Ndaipóri ojejuhúva", "Activado": "Oñemyendýma", "Apagado": "Oñembogue", "Blanco": "Morotĩ", "Naranja": "Narã", "Etiqueta": "Etiqueta", "Guardado en tus efectos": "Oñeñongatu nde efecto-pe", "Original": "Ypykue", "Naranja BRUNO": "Narã BRUNO", "Crema": "Crema", "Grafito": "Grafito", "Atardecer": "Kuarahyreike", "Película": "Película", "Vintage": "Vintage", "Fresco": "Ro'ysã", "Neón Octo": "Neón Octo", "Brillo": "Hendy", "Noche": "Pyhare", "B/N suave": "Hũ ha morotĩ hũngy", "Glossy": "Glossy", "4K": "4K", "Claridad HD": "Hesakã HD", "Dorado": "Oro sa'y", "Rosa": "Pytãngy", "Lavanda": "Lavanda", "Menta": "Menta", "Océano": "Para guasu", "Bosque": "Ka'aguy", "Desierto": "Yvyty", "Mate": "Mate", "Drama": "Drama", "Instantánea": "Pya'eterei", "Retro 70": "Retro 70", "Cine": "Cine", "Noir": "Noir", "Sepia": "Sepia", "Ciudad": "Táva", "Primavera": "Arapoty", "Otoño": "Arakuañy", "Invierno": "Araro'y", "Duotono BRUNO": "Mokõi sa'y BRUNO", "Cómic": "Cómic", "Boceto": "Ta'ãngarã", "Para ti": "Ndéve g̃uarã", "Navidad": "Navidad", "Estéticos": "Iporãva", "Apariencia": "Jehechapy", "Belleza": "Porã", "BRUNO": "BRUNO", "Juegos": "Ñembosarái", "Divertidos": "Ombovy'áva", "Luz y brillos": "Tesape ha hendy", "Arte": "Arte", "Retro y glitch": "Retro ha glitch", "Fondos": "Pype", "Patrocinados": "Patrocinado", "Nuevo": "Pyahu", "Natural": "Natural", "Maquillaje": "Maquillaje", "Piel perfecta": "Pire porãite", "Retrato": "Retrato", "Modo BRUNO": "Modo BRUNO", "Gafas BRUNO": "Tesa ra'ãnga BRUNO", "Orejas": "Apysa", "Capucha": "Akãngao", "Hocico": "Tĩ", "Pines del mapa": "Mapa pin", "Octo Coins": "Octo Coins", "Ojos gigantes": "Tesa tuichaitéva", "Pestañas mágicas": "Tesapepo mágico", "Cabezón": "Akã tuicha", "Cara mini": "Tova michĩ", "Bocota": "Juru tuicha", "Alien": "Alien", "Desenfoque": "Ñemohesakã'ỹ", "Pantalla verde": "Pantalla hovy", "Fondo naranja": "Pype narã", "Fondo crema": "Pype crema", "Estudio grafito": "Estudio grafito", "Mapa BRUNO": "Mapa BRUNO", "Gorro navideño": "Navidad akãngao", "Nieve": "Ro'ysã", "Reno": "Reno", "Navidad BRUNO": "Navidad BRUNO", "Luces navideñas": "Navidad tesape", "Año nuevo": "Ary pyahu", "Destellos": "Hendy", "Lluvia de estrellas": "Mbyja ama", "Bokeh": "Bokeh", "Luz cálida": "Tesape haku", "Hora dorada": "Aravo oro", "Marco neón": "Marco neón", "Resplandor": "Tesape mimbi", "Gatito": "Mbarakaja'i", "Conejito": "Tapiti'i", "Realeza": "Mburuvicha guasu", "Diablito": "Aña'i", "Angelito": "Ángel'i", "Fiesta": "Vy'aguasu", "Enamorado": "Mborayhúpe", "Lentes de sol": "Kuarahy tesa ra'ãnga", "Bigotón": "Tendyva tuicha", "Pecas": "Pire ha'ã", "Kawaii": "Kawaii", "Peinado mágico": "Akãvo'o mágico", "Corona de flores": "Yvoty corona", "Burbujas": "Burbuja", "Trama pop": "Pop", "Cámara térmica": "Cámara haku", "Negativo": "Negativo", "Bordes neón": "Neón rembe'y", "Miniatura": "Michĩmi", "Píxel": "Píxel", "Arcoíris": "Yvaga ryru", "Glitch": "Glitch", "VHS": "VHS", "Prisma": "Prisma", "Película 8 mm": "Película 8 mm", "Espejo": "Ta'ãngaha", "Caleidoscopio": "Caleidoscopio", "Ojo de pez": "Pira resa", "Glam": "Glam", "Ojos ahumados": "Tesa hũngy", "Contorno": "Ijere", "Ojos azules": "Tesa hovy", "Ojos verdes": "Tesa hovyũ", "Ojos miel": "Tesa eíra", "Cabello rojo": "Akãrague pytã", "Cabello rubio": "Akãrague sa'yju", "Cabello rosa": "Akãrague pytãngy", "Cabello azul": "Akãrague hovy", "Cabello BRUNO": "Akãrague BRUNO", "Luz de estudio": "Estudio tesape", "Cámara desechable": "Cámara ojepoíva", "Ensueño": "Ke'ẽ", "Y2K": "Y2K", "Retrato en círculo": "Retrato apu'ápe", "Película suave": "Película hũngy", "Globo de nieve": "Ro'ysã globo", "Marco navideño": "Navidad marco", "Gorro de elfo": "Elfo akãngao", "Aurora boreal": "Aurora boreal", "Gorro peludo": "Akãngao tague", "Pasamontañas brillante": "Akãngao ojajáiva", "Copos en la cara": "Ro'ysã továpe", "¿Qué negocio abrirías?": "Mba'e negocio piko reipe'áta?", "¿A dónde viajas?": "Moõpa reho?", "Tu Octo-suerte": "Nde Octo-po'a", "¿Qué BRUNO eres?": "Mba'e BRUNO piko nde?", "Atrapa Octo Coins": "Ejapyhy Octo Coins", "Sin marco": "Marco'ỹre", "Marco BRUNO": "Marco BRUNO", "Polaroid": "Polaroid", "Ubicación": "Tenda", "B-Card": "B-Card", "En vivo": "Itekovépe", "Logo": "Logo", "Pin": "Pin", "Octo Coin": "Octo Coin", "Hora": "Aravo", "Fecha": "Ára", "Mascota": "Mymba", "Contraste": "Contraste", "Saturación": "Sa'y mbarete", "Calidez": "Haku", "Suavizado de piel": "Pire hũngy", "Viñeta": "Ñembypytũ rembe'y", "10 min": "10 min", "60 s": "60 s", "15 s": "15 s", "FOTO": "TA'ÃNGA", "BOOMERANG": "BOOMERANG", "TEXTO": "JEHAIPYRE", "Sin diseño": "Diseño'ỹre", "2 arriba/abajo": "2 yvate/yvy", "2 lado a lado": "2 ojoykére", "3 franjas": "3 franja", "4 cuadros": "4 cuadro", "6 cuadros": "6 cuadro", "Suavizar piel": "Emohũngy pire", "Afinar rostro": "Emopiri tova", "Ojos": "Tesa", "Labios": "Tembe", "Rubor": "Rubor", "es-CO": "es-PY", "Mi lugar": "Che renda", "EN VIVO": "ITEKOVÉPE", "Crear historia": "Ejapo historia", "Crear reel": "Ejapo reel", "Enviar foto o video": "Emondo ta'ãnga térã video", "Foto de B-Card": "B-Card ta'ãnga", "Crear": "Ejapo"} };
  var BC_LOCALE = { en: "en-US", pt: "pt-BR", gn: "es-PY" };
  function bcTr(lang, en, es) { return lang === "en" ? en : (BC_TR[lang] && BC_TR[lang][es]) || es; }
  function bcLocale(lang) { return BC_LOCALE[lang] || "es-CO"; }

  // ../bruno-camera/frontend/src/features/camera/core/engine.js
  var VERT = `
attribute vec2 aPos;
varying vec2 v;
void main(){ v = aPos; gl_Position = vec4(aPos.x*2.0-1.0, 1.0-aPos.y*2.0, 0.0, 1.0); }`;
  var FRAG_SMALL = `
precision mediump float;
varying vec2 v;
uniform sampler2D uSrc;
uniform vec4 uCrop;
uniform float uMirror;
uniform vec2 uStep;
vec2 srcUV(vec2 o){ vec2 q = vec2(uMirror > 0.5 ? 1.0 - o.x : o.x, o.y); return uCrop.xy + q * uCrop.zw; }
void main(){
  vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
    c += texture2D(uSrc, srcUV(v + vec2(float(i), float(j)) * uStep)).rgb;
  gl_FragColor = vec4(c / 9.0, 1.0);
}`;
  var FRAG = `
precision mediump float;
varying vec2 v;
uniform sampler2D uSrc, uMask, uSmall, uBg;
uniform vec4 uCrop;
uniform float uMirror;
uniform vec2 uTexel;      // tama\xF1o de un p\xEDxel de la fuente (uv)
uniform vec2 uSmallStep;  // tama\xF1o de un p\xEDxel de la textura peque\xF1a
uniform float uBeauty;
uniform float uBgMode;    // 0 nada \xB7 1 desenfoque \xB7 2 reemplazo
uniform float uHasMask;
uniform float uExposure, uContrast, uSaturation, uWarmth, uTint, uFade, uVignette, uGrain, uSplit, uTime;
uniform vec3 uShadow, uHigh;
uniform vec2 uRes;

uniform vec4 uBulge[6];   // deformaci\xF3n: x, y, radio, fuerza (+ agranda, - encoge) en uv de salida
uniform vec4 uMove[6];    // arrastre: x, y, radio, 0
uniform vec2 uMoveDir[6]; // direcci\xF3n del arrastre (uv)
uniform float uAspect;    // ancho / alto de la salida
uniform vec4 uHair;       // color de cabello rgb + fuerza
uniform vec4 uFaceEll;    // elipse de la cara (cx, cy, rx, ry) en uv de salida
uniform float uChinY;     // altura de la barbilla (uv)
uniform float uStyle;     // estilo de imagen (ver STYLES en engine.js)
uniform float uStyleAmt;  // fuerza del estilo 0..1

vec2 srcUV(vec2 o){ vec2 q = vec2(uMirror > 0.5 ? 1.0 - o.x : o.x, o.y); return uCrop.xy + q * uCrop.zw; }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec2 warp(vec2 p){
  for (int i = 0; i < 6; i++) {
    vec4 b = uBulge[i];
    if (b.z > 0.0) {
      vec2 d = p - b.xy; d.x *= uAspect;
      float l = length(d) / b.z;
      if (l < 1.0) { float f = 1.0 - b.w * (1.0 - l * l); d *= f; d.x /= uAspect; p = b.xy + d; }
    }
  }
  for (int i = 0; i < 6; i++) {
    vec4 m = uMove[i];
    if (m.z > 0.0) {
      vec2 d = p - m.xy; d.x *= uAspect;
      float l = length(d) / m.z;
      if (l < 1.0) { float k = 1.0 - l * l; p -= uMoveDir[i] * k * k; }
    }
  }
  return p;
}

vec3 thermal(float l){
  vec3 a = mix(vec3(0.05,0.0,0.35), vec3(0.6,0.0,0.6), smoothstep(0.0,0.3,l));
  a = mix(a, vec3(1.0,0.1,0.1), smoothstep(0.3,0.55,l));
  a = mix(a, vec3(1.0,0.85,0.0), smoothstep(0.55,0.8,l));
  return mix(a, vec3(1.0), smoothstep(0.85,1.0,l));
}
float edge(vec2 uv){
  vec2 e = uTexel * 1.5;
  float tl = luma(texture2D(uSrc, uv + vec2(-e.x,-e.y)).rgb), tr = luma(texture2D(uSrc, uv + vec2(e.x,-e.y)).rgb);
  float bl = luma(texture2D(uSrc, uv + vec2(-e.x, e.y)).rgb), br = luma(texture2D(uSrc, uv + vec2(e.x, e.y)).rgb);
  float gx = (tr + br) - (tl + bl), gy = (bl + br) - (tl + tr);
  return length(vec2(gx, gy));
}

void main(){
  float st = uStyle;
  vec2 wv = warp(v);
  // Estilos que mueven la imagen
  if (st > 0.5 && st < 1.5) { float px = (6.0 + uStyleAmt * 22.0); vec2 g = uRes / px; wv = (floor(wv * g) + 0.5) / g; }
  else if (st > 1.5 && st < 2.5) { wv.x = wv.x > 0.5 ? 1.0 - wv.x : wv.x; }
  else if (st > 2.5 && st < 3.5) { vec2 q = abs(wv - 0.5); wv = 0.25 + (0.5 - q); }
  else if (st > 3.5 && st < 4.5) { vec2 d = wv - 0.5; d.x *= uAspect; float r = length(d); d *= mix(1.0, 0.55 + 0.9 * r, uStyleAmt); d.x /= uAspect; wv = 0.5 + d; }
  else if (st > 4.5 && st < 5.5) { float band = floor(wv.y * 24.0); float tt = floor(uTime * 6.0); float hsh = hash(vec2(band, tt)); if (hsh > 0.82) wv.x += (hsh - 0.9) * 0.25 * uStyleAmt; }
  else if (st > 5.5 && st < 6.5) { wv.x += sin(wv.y * 50.0 + uTime * 30.0) * 0.0018 * uStyleAmt; }
  vec2 uv = srcUV(wv);
  vec3 base = texture2D(uSrc, uv).rgb;
  // Separaci\xF3n de color (glitch, VHS, prisma)
  if (st > 4.5 && st < 7.5) {
    vec2 o = vec2(uTexel.x * (4.0 + 10.0 * uStyleAmt), 0.0);
    base.r = texture2D(uSrc, uv + o).r; base.b = texture2D(uSrc, uv - o).b;
  }
  // Nitidez (4K / Claridad)
  if (st > 13.5 && st < 14.5) {
    vec2 e = uTexel * 1.2;
    vec3 avg = (texture2D(uSrc, uv + vec2(e.x,0.0)).rgb + texture2D(uSrc, uv - vec2(e.x,0.0)).rgb + texture2D(uSrc, uv + vec2(0.0,e.y)).rgb + texture2D(uSrc, uv - vec2(0.0,e.y)).rgb) * 0.25;
    base = clamp(base + (base - avg) * (1.2 + 2.0 * uStyleAmt), 0.0, 1.0);
  }
  vec3 c = base;

  // Suavizado de piel: filtro bilateral de 12 muestras solo sobre tonos de piel.
  if (uBeauty > 0.001) {
    float y = luma(base);
    float cb = (base.b - y) * 0.564 + 0.5;
    float cr = (base.r - y) * 0.713 + 0.5;
    float skin = smoothstep(0.02, 0.08, cr - 0.5) * (1.0 - smoothstep(0.05, 0.14, abs(cb - 0.45)));
    vec3 acc = base; float wsum = 1.0;
    vec2 r = uTexel * (2.0 + 4.0 * uBeauty);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5236;
      float rr = (i < 6) ? 1.0 : 2.0;
      vec2 off = vec2(cos(a), sin(a)) * r * rr;
      vec3 s = texture2D(uSrc, uv + off).rgb;
      vec3 d = s - base;
      float w = exp(-dot(d, d) * 60.0);
      acc += s * w; wsum += w;
    }
    vec3 smooth_ = acc / wsum;
    c = mix(base, smooth_, clamp(skin * uBeauty * 1.15, 0.0, 1.0));
    c += vec3(0.025, 0.02, 0.015) * uBeauty * skin; // luz suave
  }

  // Fondo con la m\xE1scara de la persona.
  if (uBgMode > 0.5 && uHasMask > 0.5) {
    float m = texture2D(uMask, uv).r;
    float person = smoothstep(0.35, 0.75, m);
    vec3 bg;
    if (uBgMode < 1.5) {
      bg = vec3(0.0);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
        bg += texture2D(uSmall, v + vec2(float(i), float(j)) * uSmallStep * 1.5).rgb;
      bg /= 9.0;
    } else if (uBgMode < 2.5) {
      bg = texture2D(uBg, v).rgb;
    } else {
      // Luz de estudio: el fondo se oscurece y se enfr\xEDa
      bg = c * vec3(0.26, 0.27, 0.32);
    }
    c = mix(bg, c, person);
  }

  // Color de cabello: silueta, fuera de la cara, sobre los hombros y en tonos oscuros.
  if (uHair.a > 0.0 && uHasMask > 0.5) {
    float m = smoothstep(0.35, 0.75, texture2D(uMask, uv).r);
    vec2 e = (v - uFaceEll.xy) / uFaceEll.zw;
    float outside = smoothstep(0.9, 1.1, length(e));
    float above = 1.0 - smoothstep(uChinY - 0.09, uChinY - 0.02, v.y);
    float l = luma(c);
    float dark = 1.0 - smoothstep(0.35, 0.65, l);
    float w = m * outside * above * dark * uHair.a;
    vec3 tinted = uHair.rgb * (0.25 + l * 1.9);
    c = mix(c, clamp(tinted, 0.0, 1.0), w);
  }

  // Gradaci\xF3n de color.
  c *= exp2(uExposure);
  c.r += uWarmth * 0.08; c.b -= uWarmth * 0.08; c.g += uTint * 0.06;
  c = (c - 0.5) * uContrast + 0.5;
  float l = luma(c);
  c = mix(vec3(l), c, uSaturation);
  c += uShadow * (1.0 - l) * uSplit + uHigh * l * uSplit;
  c = mix(c, vec3(0.08) + c * 0.86, uFade);
  // Estilos de color
  if (st > 7.5) {
    float L = luma(c);
    vec3 sc = c;
    if (st < 8.5) { // c\xF3mic
      sc = floor(c * 5.0 + 0.5) / 5.0; sc *= 1.0 - smoothstep(0.12, 0.3, edge(uv));
    } else if (st < 9.5) { // boceto
      float e = smoothstep(0.05, 0.3, edge(uv)); sc = vec3(0.97, 0.95, 0.9) * (1.0 - e * 0.85);
    } else if (st < 10.5) { // t\xE9rmica
      sc = thermal(L);
    } else if (st < 11.5) { // duotono BRUNO
      sc = mix(vec3(0.2), vec3(1.0, 0.44, 0.0), smoothstep(0.1, 0.7, L)); sc = mix(sc, vec3(0.96, 0.91, 0.83), smoothstep(0.75, 1.0, L));
    } else if (st < 12.5) { // trama de puntos
      vec2 g = v * uRes / 7.0; vec2 f = fract(g) - 0.5; float r = sqrt(1.0 - L) * 0.62;
      sc = mix(vec3(0.98, 0.95, 0.88), vec3(0.15), 1.0 - smoothstep(r - 0.06, r + 0.06, length(f)));
    } else if (st < 13.5) { // brillo suave (bloom)
      vec3 b = texture2D(uSmall, v).rgb; sc = c + max(b - 0.55, 0.0) * 1.8 + b * 0.12;
    } else if (st < 14.5) { sc = c; // nitidez ya aplicada
    } else if (st < 15.5) { // ne\xF3n
      float e = smoothstep(0.08, 0.35, edge(uv)); sc = c * 0.25 + e * mix(vec3(0.0, 0.9, 1.0), vec3(1.0, 0.44, 0.0), v.y);
    } else if (st < 16.5) { // desenfoque de maqueta (tilt-shift)
      vec3 b = texture2D(uSmall, v).rgb; sc = mix(c, b, smoothstep(0.12, 0.35, abs(v.y - 0.55))); sc = mix(vec3(luma(sc)), sc, 1.35);
    } else if (st < 17.5) { // negativo
      sc = 1.0 - c;
    } else if (st < 18.5) { // arco\xEDris
      sc = c + 0.18 * vec3(sin(v.y * 9.0 + uTime * 3.0), sin(v.y * 9.0 + 2.1 + uTime * 3.0), sin(v.y * 9.0 + 4.2 + uTime * 3.0));
    }
    c = mix(c, sc, (st > 13.5 && st < 14.5) ? 1.0 : clamp(0.35 + uStyleAmt, 0.0, 1.0));
  }
  // L\xEDneas de barrido (VHS)
  if (st > 5.5 && st < 6.5) { c *= 0.88 + 0.12 * sin(v.y * uRes.y * 1.6); c += (hash(v * uRes + uTime) - 0.5) * 0.06; }
  float d = distance(v, vec2(0.5));
  c *= 1.0 - uVignette * smoothstep(0.32, 0.85, d);
  if (uGrain > 0.001) c += (hash(v * uRes + uTime) - 0.5) * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
  function compile(gl, type, src) {
    const s2 = gl.createShader(type);
    gl.shaderSource(s2, src);
    gl.compileShader(s2);
    if (!gl.getShaderParameter(s2, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s2));
    return s2;
  }
  function program(gl, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  function texture(gl) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return t;
  }
  var STYLES = {
    pixel: 1,
    espejo: 2,
    caleido: 3,
    ojopez: 4,
    glitch: 5,
    vhs: 6,
    prisma: 7,
    comic: 8,
    boceto: 9,
    termica: 10,
    duotono: 11,
    trama: 12,
    bloom: 13,
    nitidez: 14,
    neon: 15,
    maqueta: 16,
    negativo: 17,
    arcoiris: 18
  };
  var NO_STYLE = { id: 0, amt: 0 };
  var EMPTY_WARPS = { bulge: new Float32Array(24), move: new Float32Array(24), dir: new Float32Array(12) };
  var FilterEngine = class {
    constructor() {
      this.canvas = document.createElement("canvas");
      const opts = { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false };
      const gl = this.canvas.getContext("webgl", opts) || this.canvas.getContext("experimental-webgl", opts);
      if (!gl) throw new Error("webgl");
      this.gl = gl;
      this.main = program(gl, FRAG);
      this.small = program(gl, FRAG_SMALL);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tSrc = texture(gl);
      this.tMask = texture(gl);
      this.tBg = texture(gl);
      this.tSmall = texture(gl);
      this.fbo = gl.createFramebuffer();
      this.smallSize = [0, 0];
      this.hasMask = false;
      this.bgKey = "";
    }
    setSize(w, h2) {
      if (this.canvas.width !== w || this.canvas.height !== h2) {
        this.canvas.width = w;
        this.canvas.height = h2;
      }
      const sw = Math.max(8, Math.round(w / 6));
      const sh = Math.max(8, Math.round(h2 / 6));
      if (sw !== this.smallSize[0] || sh !== this.smallSize[1]) {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.tSmall);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        this.smallSize = [sw, sh];
      }
    }
    setMask(source) {
      if (!source) {
        this.hasMask = false;
        return;
      }
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tMask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.hasMask = true;
    }
    setBackground(key, canvas) {
      if (key === this.bgKey) return;
      this.bgKey = key;
      if (!canvas) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tBg);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    }
    // crop: [u0, v0, uw, vh] en uv de la fuente. grade: salida de resolveGrade.
    render(source, crop, mirror, grade, bgMode, time, warps, style, hair) {
      const gl = this.gl;
      const W = this.canvas.width, H = this.canvas.height;
      const sw = source.videoWidth || source.naturalWidth || source.width;
      const sh = source.videoHeight || source.naturalHeight || source.height;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tSrc);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const sty = style || NO_STYLE;
      if (bgMode === 1 || sty.id === 13 || sty.id === 16) {
        const [smw, smh] = this.smallSize;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tSmall, 0);
        gl.viewport(0, 0, smw, smh);
        gl.useProgram(this.small.p);
        gl.uniform1i(this.small.u.uSrc, 0);
        gl.uniform4fv(this.small.u.uCrop, crop);
        gl.uniform1f(this.small.u.uMirror, mirror ? 1 : 0);
        gl.uniform2f(this.small.u.uStep, 2 / smw, 2 / smh);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, W, H);
      const { p, u } = this.main;
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.tMask);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.tSmall);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.tBg);
      gl.uniform1i(u.uSrc, 0);
      gl.uniform1i(u.uMask, 1);
      gl.uniform1i(u.uSmall, 2);
      gl.uniform1i(u.uBg, 3);
      gl.uniform4fv(u.uCrop, crop);
      gl.uniform1f(u.uMirror, mirror ? 1 : 0);
      gl.uniform2f(u.uTexel, 1 / sw, 1 / sh);
      gl.uniform2f(u.uSmallStep, 1 / this.smallSize[0], 1 / this.smallSize[1]);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform1f(u.uBeauty, grade.beauty);
      gl.uniform1f(u.uBgMode, bgMode);
      gl.uniform1f(u.uHasMask, this.hasMask ? 1 : 0);
      gl.uniform1f(u.uExposure, grade.exposure);
      gl.uniform1f(u.uContrast, grade.contrast);
      gl.uniform1f(u.uSaturation, grade.saturation);
      gl.uniform1f(u.uWarmth, grade.warmth);
      gl.uniform1f(u.uTint, grade.tint);
      gl.uniform1f(u.uFade, grade.fade);
      gl.uniform1f(u.uVignette, grade.vignette);
      gl.uniform1f(u.uGrain, grade.grain);
      gl.uniform1f(u.uSplit, grade.split);
      gl.uniform3fv(u.uShadow, grade.shadow);
      gl.uniform3fv(u.uHigh, grade.high);
      gl.uniform1f(u.uTime, time % 1e3 / 10);
      gl.uniform1f(u.uAspect, W / H);
      gl.uniform1f(u.uStyle, sty.id);
      const hr = hair || { rgb: [0, 0, 0], a: 0, ell: [0.5, 0.5, 1, 1], chin: 1 };
      gl.uniform4f(u.uHair, hr.rgb[0], hr.rgb[1], hr.rgb[2], hr.a);
      gl.uniform4fv(u.uFaceEll, hr.ell);
      gl.uniform1f(u.uChinY, hr.chin);
      gl.uniform1f(u.uStyleAmt, sty.amt == null ? 0.6 : sty.amt);
      const w = warps || EMPTY_WARPS;
      gl.uniform4fv(u.uBulge, w.bulge);
      gl.uniform4fv(u.uMove, w.move);
      gl.uniform2fv(u.uMoveDir, w.dir);
      gl.activeTexture(gl.TEXTURE0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return this.canvas;
    }
    destroy() {
      const ext = this.gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    }
  };
  function coverCrop(sw, sh, W, H, zoom = 1) {
    const sa = sw / sh, da = W / H;
    let uw = 1, vh = 1;
    if (sa > da) uw = da / sa;
    else vh = sa / da;
    uw /= zoom;
    vh /= zoom;
    return [(1 - uw) / 2, (1 - vh) / 2, uw, vh];
  }

  // ../bruno-camera/frontend/src/features/camera/core/presets.js
  var FILTERS = [
    { id: "original", es: "Original", en: "Original", p: {} },
    {
      id: "naranja",
      es: "Naranja BRUNO",
      en: "BRUNO Orange",
      p: { warmth: 0.45, saturation: 1.15, contrast: 1.08, high: [1, 0.44, 0], shadow: [0.2, 0.2, 0.2], split: 0.16 }
    },
    {
      id: "crema",
      es: "Crema",
      en: "Cream",
      p: { fade: 0.22, warmth: 0.28, saturation: 0.86, exposure: 0.08, high: [0.96, 0.91, 0.83], split: 0.12 }
    },
    {
      id: "grafito",
      es: "Grafito",
      en: "Graphite",
      p: { mono: 1, contrast: 1.22, fade: 0.08, exposure: 0.02 }
    },
    {
      id: "atardecer",
      es: "Atardecer",
      en: "Sunset",
      p: { warmth: 0.65, contrast: 1.06, saturation: 1.1, shadow: [0.35, 0.15, 0.45], high: [1, 0.55, 0.2], split: 0.2, vignette: 0.28 }
    },
    {
      id: "pelicula",
      es: "Pel\xEDcula",
      en: "Film",
      p: { contrast: 1.12, saturation: 0.95, shadow: [0, 0.45, 0.5], high: [1, 0.6, 0.3], split: 0.18, grain: 0.06, fade: 0.06 }
    },
    {
      id: "vintage",
      es: "Vintage",
      en: "Vintage",
      p: { fade: 0.32, saturation: 0.72, warmth: 0.38, grain: 0.09, vignette: 0.34, contrast: 0.96 }
    },
    {
      id: "fresco",
      es: "Fresco",
      en: "Fresh",
      p: { warmth: -0.38, tint: 0.05, contrast: 1.05, saturation: 1.06, exposure: 0.05 }
    },
    {
      id: "neon",
      es: "Ne\xF3n Octo",
      en: "Octo Neon",
      p: { saturation: 1.42, contrast: 1.16, shadow: [0, 0.35, 0.65], high: [1, 0.35, 0.55], split: 0.2 }
    },
    {
      id: "brillo",
      es: "Brillo",
      en: "Glow",
      p: { exposure: 0.16, fade: 0.1, saturation: 1.05, contrast: 0.97, high: [1, 0.9, 0.8], split: 0.08 }
    },
    {
      id: "noche",
      es: "Noche",
      en: "Night",
      p: { exposure: 0.28, contrast: 0.95, warmth: -0.2, saturation: 0.9, vignette: 0.3, shadow: [0.1, 0.15, 0.35], split: 0.12 }
    },
    {
      id: "bysuave",
      es: "B/N suave",
      en: "Soft B&W",
      p: { mono: 1, fade: 0.2, contrast: 0.98, exposure: 0.05 }
    },
    {
      id: "glossy",
      es: "Glossy",
      en: "Glossy",
      style: { id: "bloom", amt: 0.25 },
      p: { exposure: 0.1, contrast: 1.05, saturation: 1.1, high: [1, 0.85, 0.8], split: 0.08 }
    },
    { id: "4k", es: "4K", en: "4K", style: { id: "nitidez", amt: 0.5 }, p: { contrast: 1.1, saturation: 1.12 } },
    { id: "claridad", es: "Claridad HD", en: "HD Clarity", style: { id: "nitidez", amt: 0.25 }, p: { contrast: 1.04, exposure: 0.04 } },
    { id: "dorado", es: "Dorado", en: "Golden", p: { warmth: 0.5, saturation: 1.08, high: [1, 0.8, 0.3], split: 0.18, contrast: 1.05 } },
    { id: "rosa", es: "Rosa", en: "Rose", p: { tint: -0.25, warmth: 0.15, shadow: [0.55, 0.3, 0.45], high: [1, 0.75, 0.8], split: 0.15, fade: 0.08 } },
    { id: "lavanda", es: "Lavanda", en: "Lavender", p: { warmth: -0.1, shadow: [0.45, 0.35, 0.7], high: [0.85, 0.8, 1], split: 0.16, fade: 0.1, saturation: 0.9 } },
    { id: "menta", es: "Menta", en: "Mint", p: { warmth: -0.15, tint: 0.15, shadow: [0.2, 0.55, 0.5], high: [0.85, 1, 0.9], split: 0.14, fade: 0.06 } },
    { id: "oceano", es: "Oc\xE9ano", en: "Ocean", p: { warmth: -0.45, shadow: [0, 0.3, 0.55], high: [0.75, 0.95, 1], split: 0.18, saturation: 1.05 } },
    { id: "bosque", es: "Bosque", en: "Forest", p: { tint: 0.2, warmth: 0.05, shadow: [0.15, 0.4, 0.2], split: 0.16, contrast: 1.06, saturation: 0.9 } },
    { id: "desierto", es: "Desierto", en: "Desert", p: { warmth: 0.55, fade: 0.15, saturation: 0.85, high: [1, 0.85, 0.6], split: 0.12 } },
    { id: "mate", es: "Mate", en: "Matte", p: { fade: 0.32, contrast: 0.9, saturation: 0.9 } },
    { id: "drama", es: "Drama", en: "Drama", p: { contrast: 1.35, saturation: 0.85, vignette: 0.42, exposure: -0.05 } },
    { id: "polaroid", es: "Instant\xE1nea", en: "Instant", p: { fade: 0.2, warmth: 0.2, shadow: [0.2, 0.45, 0.45], split: 0.12, saturation: 0.92 } },
    { id: "retro70", es: "Retro 70", en: "Retro 70s", p: { warmth: 0.5, fade: 0.25, grain: 0.07, saturation: 0.88, shadow: [0.45, 0.3, 0.15], split: 0.12 } },
    { id: "cine", es: "Cine", en: "Cinema", p: { contrast: 1.18, shadow: [0, 0.5, 0.55], high: [1, 0.6, 0.25], split: 0.26, vignette: 0.35, saturation: 0.95 } },
    { id: "noir", es: "Noir", en: "Noir", p: { mono: 1, contrast: 1.45, vignette: 0.5, exposure: -0.05, grain: 0.05 } },
    { id: "sepia", es: "Sepia", en: "Sepia", p: { mono: 0.9, warmth: 0.6, high: [1, 0.8, 0.55], shadow: [0.4, 0.28, 0.18], split: 0.2, fade: 0.1 } },
    { id: "ciudad", es: "Ciudad", en: "City", p: { warmth: -0.2, contrast: 1.15, saturation: 0.8, fade: 0.05 } },
    { id: "primavera", es: "Primavera", en: "Spring", p: { saturation: 1.15, warmth: 0.1, exposure: 0.08, high: [1, 0.85, 0.9], split: 0.1 } },
    { id: "otono", es: "Oto\xF1o", en: "Autumn", p: { warmth: 0.5, saturation: 1.1, shadow: [0.45, 0.25, 0.1], split: 0.16, contrast: 1.05 } },
    { id: "invierno", es: "Invierno", en: "Winter", p: { warmth: -0.5, saturation: 0.8, exposure: 0.1, high: [0.85, 0.95, 1], split: 0.1 } },
    { id: "duotono", es: "Duotono BRUNO", en: "BRUNO Duotone", style: { id: "duotono", amt: 1 }, p: {} },
    { id: "comic", es: "C\xF3mic", en: "Comic", style: { id: "comic", amt: 1 }, p: { saturation: 1.2 } },
    { id: "boceto", es: "Boceto", en: "Sketch", style: { id: "boceto", amt: 1 }, p: {} }
  ];
  var EFFECT_CATS = [
    { id: "popular", es: "Para ti", en: "For you" },
    { id: "navidad", es: "Navidad", en: "Holidays" },
    { id: "esteticos", es: "Est\xE9ticos", en: "Aesthetic" },
    { id: "apariencia", es: "Apariencia", en: "Looks" },
    { id: "belleza", es: "Belleza", en: "Beauty" },
    { id: "bruno", es: "BRUNO", en: "BRUNO" },
    { id: "juegos", es: "Juegos", en: "Games" },
    { id: "divertidos", es: "Divertidos", en: "Fun" },
    { id: "luz", es: "Luz y brillos", en: "Light & sparkle" },
    { id: "arte", es: "Arte", en: "Art" },
    { id: "retro", es: "Retro y glitch", en: "Retro & glitch" },
    { id: "fondos", es: "Fondos", en: "Backgrounds" },
    { id: "patrocinados", es: "Patrocinados", en: "Sponsored" },
    { id: "nuevo", es: "Nuevo", en: "New" }
  ];
  var FOREHEAD_SETS = {
    negocio: ["Cafeter\xEDa", "Tienda B-Mall", "Barber\xEDa", "Panader\xEDa", "Estudio de tatuajes", "Food truck", "Boutique", "Agencia de viajes", "Gimnasio", "Pizzer\xEDa"],
    viaje: ["Cartagena", "Tokio", "Par\xEDs", "Canc\xFAn", "Nueva York", "Machu Picchu", "Madrid", "Bali", "Medell\xEDn", "Islandia"],
    suerte: ["+10 Octo Coins", "+50 Octo Coins", "+100 Octo Coins", "D\xEDa de suerte", "Hoy vendes todo", "Nuevo cliente", "Doble suerte", "\xA1Jackpot BRUNO!"],
    bruno: ["BRUNO Creador", "BRUNO Viajero", "BRUNO Gamer", "BRUNO Emprendedor", "BRUNO Artista", "BRUNO Foodie", "BRUNO Fitness", "BRUNO M\xFAsico"]
  };
  var EFFECTS = [
    {
      id: "natural",
      cats: ["popular", "belleza"],
      es: "Natural",
      en: "Natural",
      icon: "sparkle",
      color: "#F5E8D5",
      beauty: 0.55,
      look: { slim: 0.35, eyes: 0.15, nose: 0.25, lips: 0.25, lipColor: "#C8505E", blush: 0.35 }
    },
    {
      id: "glossy",
      cats: ["popular", "belleza"],
      es: "Glossy",
      en: "Glossy",
      icon: "sparkle",
      color: "#FFD2B8",
      filter: "brillo",
      beauty: 0.65,
      look: { slim: 0.25, eyes: 0.1, lips: 0.45, lipColor: "#E0566E", gloss: 1, blush: 0.25 }
    },
    {
      id: "maquillaje",
      cats: ["belleza"],
      es: "Maquillaje",
      en: "Makeup",
      icon: "lips",
      color: "#FF8FA3",
      beauty: 0.5,
      look: { lips: 0.85, lipColor: "#C4123A", blush: 0.6, lashes: 0.35, gloss: 0.5 }
    },
    { id: "piel", cats: ["belleza"], es: "Piel perfecta", en: "Perfect skin", icon: "sparkle", color: "#F7DCC6", beauty: 1 },
    {
      id: "retrato",
      cats: ["popular", "belleza", "fondos"],
      es: "Retrato",
      en: "Portrait",
      icon: "blur",
      color: "#C9B8A6",
      beauty: 0.4,
      bg: "blur",
      look: { slim: 0.15 }
    },
    { id: "bruno", cats: ["popular", "bruno"], es: "Modo BRUNO", en: "BRUNO mode", icon: "brand", color: "#FF7000", ar: "bruno", filter: "naranja" },
    { id: "gafas", cats: ["bruno"], es: "Gafas BRUNO", en: "BRUNO goggles", icon: "gafas", color: "#1E8BFF", ar: "gafas" },
    { id: "orejas", cats: ["bruno", "divertidos"], es: "Orejas", en: "Ears", icon: "orejas", color: "#8C949B", ar: "orejas" },
    { id: "capucha", cats: ["bruno"], es: "Capucha", en: "Hoodie", icon: "capucha", color: "#FF7000", ar: "capucha" },
    { id: "hocico", cats: ["bruno", "divertidos"], es: "Hocico", en: "Snout", icon: "hocico", color: "#333333", ar: "hocico" },
    { id: "pines", cats: ["bruno"], es: "Pines del mapa", en: "Map pins", icon: "pines", color: "#FF9A3D", ar: "pines" },
    { id: "coins", cats: ["popular", "bruno"], es: "Octo Coins", en: "Octo Coins", icon: "coins", color: "#FFB800", ar: "coins" },
    { id: "ojos", cats: ["popular", "divertidos"], es: "Ojos gigantes", en: "Giant eyes", icon: "eyes", color: "#7FD3FF", look: { eyes: 1 } },
    {
      id: "magia",
      cats: ["popular", "divertidos"],
      es: "Pesta\xF1as m\xE1gicas",
      en: "Magic lashes",
      icon: "eyes",
      color: "#D9A6FF",
      beauty: 0.6,
      look: { eyes: 0.9, lashes: 1, lips: 0.6, lipColor: "#E0566E", gloss: 1, mouth: 0.25, slim: 0.6 }
    },
    { id: "cabezon", cats: ["divertidos"], es: "Cabez\xF3n", en: "Big head", icon: "head", color: "#FFC14D", look: { head: 0.9 } },
    { id: "mini", cats: ["divertidos"], es: "Cara mini", en: "Tiny face", icon: "head", color: "#9FE0B8", look: { head: -0.6 } },
    { id: "boca", cats: ["divertidos"], es: "Bocota", en: "Big mouth", icon: "lips", color: "#FF6F91", look: { mouth: 1 } },
    { id: "alien", cats: ["divertidos"], es: "Alien", en: "Alien", icon: "eyes", color: "#7CFFB2", filter: "neon", look: { eyes: 1, slim: 1, chinUp: 1 } },
    { id: "desenfoque", cats: ["fondos"], es: "Desenfoque", en: "Blur", icon: "blur", color: "#B9B9B9", bg: "blur" },
    { id: "verde", cats: ["popular", "fondos"], es: "Pantalla verde", en: "Green screen", icon: "gallery", color: "#2EC46B", bg: "custom" },
    { id: "fondo-naranja", cats: ["fondos", "bruno"], es: "Fondo naranja", en: "Orange backdrop", icon: "brand", color: "#FF7000", bg: "naranja" },
    { id: "fondo-crema", cats: ["fondos"], es: "Fondo crema", en: "Cream backdrop", icon: "brand", color: "#F5E8D5", bg: "crema" },
    { id: "fondo-grafito", cats: ["fondos"], es: "Estudio grafito", en: "Graphite studio", icon: "brand", color: "#333333", bg: "grafito" },
    { id: "fondo-mapa", cats: ["fondos", "bruno"], es: "Mapa BRUNO", en: "BRUNO map", icon: "pines", color: "#BFE3C0", bg: "mapa" },
    { id: "gorro", cats: ["popular", "navidad"], es: "Gorro navide\xF1o", en: "Santa hat", icon: "hat", color: "#D7192B", acc: "gorro", particles: "snow" },
    { id: "nieve", cats: ["navidad"], es: "Nieve", en: "Snow", icon: "snow", color: "#CFE8FF", filter: "fresco", particles: "snow" },
    { id: "renos", cats: ["navidad", "divertidos"], es: "Reno", en: "Reindeer", icon: "antlers", color: "#7A4A26", acc: "renos" },
    {
      id: "navidad-bruno",
      cats: ["navidad", "bruno"],
      es: "Navidad BRUNO",
      en: "BRUNO Christmas",
      icon: "hat",
      color: "#FF7000",
      acc: "gorro",
      ar: "hocico",
      particles: "snow",
      filter: "atardecer",
      beauty: 0.3
    },
    { id: "luces-navidad", cats: ["navidad", "luz"], es: "Luces navide\xF1as", en: "Holiday lights", icon: "sparkle", color: "#FFB84D", particles: "bokeh", filter: "dorado", beauty: 0.3 },
    { id: "ano-nuevo", cats: ["navidad", "divertidos"], es: "A\xF1o nuevo", en: "New Year", icon: "sparkle", color: "#FFB800", acc: ["fiesta"], particles: "confetti", style: { id: "bloom", amt: 0.3 } },
    // Luz y brillos
    { id: "destellos", cats: ["popular", "luz"], es: "Destellos", en: "Sparkles", icon: "sparkle", color: "#FFF1C9", particles: "sparkles", style: { id: "bloom", amt: 0.4 }, beauty: 0.35 },
    { id: "estrellas", cats: ["luz"], es: "Lluvia de estrellas", en: "Star shower", icon: "sparkle", color: "#FFD84D", particles: "stars" },
    { id: "bokeh", cats: ["luz"], es: "Bokeh", en: "Bokeh", icon: "blur", color: "#FFC98A", particles: "bokeh", filter: "brillo", bg: "blur" },
    { id: "luz-calida", cats: ["popular", "luz"], es: "Luz c\xE1lida", en: "Warm light", icon: "sparkle", color: "#FF9A3D", light: "leak", filter: "dorado" },
    { id: "sol", cats: ["luz"], es: "Hora dorada", en: "Golden hour", icon: "sparkle", color: "#FFD27A", light: "flare", filter: "dorado", beauty: 0.3 },
    { id: "marco-neon", cats: ["luz", "retro"], es: "Marco ne\xF3n", en: "Neon frame", icon: "frame", color: "#00E5FF", light: "neonframe", filter: "neon" },
    { id: "halo-glow", cats: ["luz", "belleza"], es: "Resplandor", en: "Glow", icon: "sparkle", color: "#FFE3F0", style: { id: "bloom", amt: 0.7 }, beauty: 0.6 },
    // Divertidos
    { id: "gato", cats: ["popular", "divertidos"], es: "Gatito", en: "Kitty", icon: "orejas", color: "#FFB3C6", acc: ["gato"], look: { eyes: 0.3 }, ar: "hocico" },
    { id: "conejo", cats: ["divertidos"], es: "Conejito", en: "Bunny", icon: "orejas", color: "#FFFFFF", acc: ["conejo", "rubor"], look: { eyes: 0.3 } },
    { id: "corona", cats: ["divertidos"], es: "Realeza", en: "Royalty", icon: "sparkle", color: "#FFD84D", acc: ["corona"], particles: "sparkles" },
    { id: "diablito", cats: ["divertidos"], es: "Diablito", en: "Little devil", icon: "sparkle", color: "#E5212B", acc: ["cuernos"], filter: "drama" },
    { id: "angelito", cats: ["divertidos", "belleza"], es: "Angelito", en: "Little angel", icon: "sparkle", color: "#FFF6D6", acc: ["aureola"], particles: "sparkles", beauty: 0.6, style: { id: "bloom", amt: 0.35 } },
    { id: "fiesta", cats: ["divertidos"], es: "Fiesta", en: "Party", icon: "hat", color: "#FF7000", acc: ["fiesta"], particles: "confetti" },
    { id: "enamorado", cats: ["popular", "divertidos"], es: "Enamorado", en: "In love", icon: "sparkle", color: "#FF4D6D", acc: ["corazones"], particles: "hearts", filter: "rosa" },
    { id: "lentes", cats: ["divertidos"], es: "Lentes de sol", en: "Sunglasses", icon: "gafas", color: "#222222", acc: ["lentes"], filter: "dorado" },
    { id: "bigote", cats: ["divertidos"], es: "Bigot\xF3n", en: "Mustache", icon: "hocico", color: "#6B4A2E", acc: ["bigote"] },
    { id: "pecas", cats: ["belleza"], es: "Pecas", en: "Freckles", icon: "sparkle", color: "#E8B48A", acc: ["pecas"], beauty: 0.45, look: { blush: 0.4 } },
    { id: "kawaii", cats: ["popular", "divertidos", "belleza"], es: "Kawaii", en: "Kawaii", icon: "eyes", color: "#FFC2D6", acc: ["rubor", "estrellas"], look: { eyes: 0.55, slim: 0.6, chinUp: 0.4 }, beauty: 0.6, particles: "sparkles" },
    {
      id: "peinado",
      cats: ["popular", "divertidos"],
      es: "Peinado m\xE1gico",
      en: "Magic hairdo",
      icon: "eyes",
      color: "#C9A3FF",
      acc: ["coletas"],
      look: { eyes: 1, lashes: 1, lips: 0.6, lipColor: "#E0566E", gloss: 1, mouth: 0.35, slim: 0.6 },
      beauty: 0.7
    },
    { id: "flores", cats: ["belleza", "divertidos"], es: "Corona de flores", en: "Flower crown", icon: "sparkle", color: "#FF8FA3", acc: ["flores"], particles: "petals", filter: "primavera", beauty: 0.4 },
    { id: "burbujas", cats: ["divertidos", "luz"], es: "Burbujas", en: "Bubbles", icon: "blur", color: "#A9E4FF", particles: "bubbles", filter: "oceano" },
    // Arte
    { id: "fx-comic", cats: ["popular", "arte"], es: "C\xF3mic", en: "Comic", icon: "palette", color: "#FFE14D", style: { id: "comic", amt: 1 }, filter: "neon" },
    { id: "fx-boceto", cats: ["arte"], es: "Boceto", en: "Sketch", icon: "palette", color: "#F2EEE6", style: { id: "boceto", amt: 1 } },
    { id: "fx-trama", cats: ["arte"], es: "Trama pop", en: "Pop halftone", icon: "palette", color: "#FFFFFF", style: { id: "trama", amt: 1 } },
    { id: "fx-duotono", cats: ["arte", "bruno"], es: "Duotono BRUNO", en: "BRUNO Duotone", icon: "brand", color: "#FF7000", style: { id: "duotono", amt: 1 } },
    { id: "fx-termica", cats: ["arte"], es: "C\xE1mara t\xE9rmica", en: "Thermal", icon: "palette", color: "#B3196B", style: { id: "termica", amt: 1 } },
    { id: "fx-negativo", cats: ["arte"], es: "Negativo", en: "Negative", icon: "palette", color: "#3A3A3A", style: { id: "negativo", amt: 1 } },
    { id: "fx-neon", cats: ["arte", "luz"], es: "Bordes ne\xF3n", en: "Neon edges", icon: "palette", color: "#00E5FF", style: { id: "neon", amt: 1 } },
    { id: "fx-maqueta", cats: ["arte"], es: "Miniatura", en: "Miniature", icon: "blur", color: "#9FE0B8", style: { id: "maqueta", amt: 1 } },
    { id: "fx-pixel", cats: ["arte", "retro"], es: "P\xEDxel", en: "Pixel", icon: "grid", color: "#7CFFB2", style: { id: "pixel", amt: 0.4 } },
    { id: "fx-arcoiris", cats: ["arte", "luz"], es: "Arco\xEDris", en: "Rainbow", icon: "palette", color: "#FF6F91", style: { id: "arcoiris", amt: 0.6 } },
    // Retro y glitch
    { id: "fx-glitch", cats: ["popular", "retro"], es: "Glitch", en: "Glitch", icon: "grid", color: "#FF2E7E", style: { id: "glitch", amt: 0.8 } },
    { id: "fx-vhs", cats: ["retro"], es: "VHS", en: "VHS", icon: "grid", color: "#5C6BC0", style: { id: "vhs", amt: 0.7 }, filter: "retro70" },
    { id: "fx-prisma", cats: ["retro", "luz"], es: "Prisma", en: "Prism", icon: "sparkle", color: "#A0F0FF", style: { id: "prisma", amt: 0.6 } },
    { id: "fx-8mm", cats: ["retro"], es: "Pel\xEDcula 8 mm", en: "8 mm film", icon: "palette", color: "#C9A06A", filter: "vintage", style: { id: "vhs", amt: 0.2 }, light: "leak" },
    { id: "fx-espejo", cats: ["popular", "retro", "divertidos"], es: "Espejo", en: "Mirror", icon: "ratio", color: "#B9C4FF", style: { id: "espejo", amt: 1 } },
    { id: "fx-caleido", cats: ["retro", "arte"], es: "Caleidoscopio", en: "Kaleidoscope", icon: "sparkle", color: "#FFB3F0", style: { id: "caleido", amt: 1 } },
    { id: "fx-ojopez", cats: ["divertidos", "retro"], es: "Ojo de pez", en: "Fisheye", icon: "head", color: "#8FD3FF", style: { id: "ojopez", amt: 0.8 } },
    // Apariencia (glam, ojos, cabello, luz)
    {
      id: "glam",
      cats: ["popular", "apariencia", "nuevo"],
      es: "Glam",
      en: "Glam",
      icon: "lips",
      color: "#E8A08A",
      beauty: 0.6,
      look: { slim: 0.4, eyes: 0.15, nose: 0.3, lips: 0.55, lipColor: "#B8475A", blush: 0.3 },
      glam: { liner: 1, shadow: "#7A4A3A", contour: 1, highlight: 1 }
    },
    { id: "smokey", cats: ["apariencia"], es: "Ojos ahumados", en: "Smoky eyes", icon: "eyes", color: "#4A3A3A", beauty: 0.5, glam: { liner: 1.4, shadow: "#2A2026", shadowAmt: 1.3 } },
    { id: "contorno", cats: ["apariencia"], es: "Contorno", en: "Contour", icon: "head", color: "#C99A7E", beauty: 0.4, look: { slim: 0.5, nose: 0.4 }, glam: { contour: 1.3, highlight: 1.2 } },
    { id: "ojos-azules", cats: ["apariencia", "nuevo"], es: "Ojos azules", en: "Blue eyes", icon: "eyes", color: "#4FA8FF", glam: { iris: "#2F8BFF" } },
    { id: "ojos-verdes", cats: ["apariencia"], es: "Ojos verdes", en: "Green eyes", icon: "eyes", color: "#3FBF7F", glam: { iris: "#2EAA66" } },
    { id: "ojos-miel", cats: ["apariencia"], es: "Ojos miel", en: "Hazel eyes", icon: "eyes", color: "#C98A2E", glam: { iris: "#C98A2E" } },
    { id: "pelo-rojo", cats: ["popular", "apariencia", "nuevo"], es: "Cabello rojo", en: "Red hair", icon: "head", color: "#A3122B", hair: "#B0102C", beauty: 0.4 },
    { id: "pelo-rubio", cats: ["apariencia"], es: "Cabello rubio", en: "Blonde hair", icon: "head", color: "#E8C36A", hair: "#E3B85A" },
    { id: "pelo-rosa", cats: ["apariencia", "esteticos"], es: "Cabello rosa", en: "Pink hair", icon: "head", color: "#FF8FC8", hair: "#FF5FAF" },
    { id: "pelo-azul", cats: ["apariencia"], es: "Cabello azul", en: "Blue hair", icon: "head", color: "#3A6BFF", hair: "#2A5BFF" },
    { id: "pelo-naranja", cats: ["apariencia", "bruno"], es: "Cabello BRUNO", en: "BRUNO hair", icon: "brand", color: "#FF7000", hair: "#FF7000" },
    { id: "estudio", cats: ["popular", "apariencia", "fondos"], es: "Luz de estudio", en: "Studio light", icon: "sparkle", color: "#2A2A30", bg: "studio", beauty: 0.45, filter: "claridad" },
    // Estéticos
    { id: "desechable", cats: ["popular", "esteticos", "nuevo"], es: "C\xE1mara desechable", en: "Disposable cam", icon: "camera", color: "#C9A06A", filter: "retro70", special: "desechable", light: "leak" },
    { id: "ensueno", cats: ["esteticos", "belleza"], es: "Ensue\xF1o", en: "Dreamy", icon: "sparkle", color: "#F3D6FF", filter: "lavanda", style: { id: "bloom", amt: 0.6 }, beauty: 0.6, particles: "sparkles" },
    { id: "y2k", cats: ["esteticos"], es: "Y2K", en: "Y2K", icon: "sparkle", color: "#FF8FD1", filter: "rosa", style: { id: "bloom", amt: 0.45 }, particles: "stars", glam: { highlight: 1.4 } },
    { id: "retrato-circulo", cats: ["popular", "esteticos"], es: "Retrato en c\xEDrculo", en: "Circle portrait", icon: "frame", color: "#5A3A28", circle: "retrato", beauty: 0.4 },
    { id: "soft-film", cats: ["esteticos"], es: "Pel\xEDcula suave", en: "Soft film", icon: "palette", color: "#D9C3A5", filter: "polaroid", style: { id: "bloom", amt: 0.2 } },
    // Navidad (estilo vacaciones)
    { id: "globo-nieve", cats: ["popular", "navidad", "nuevo"], es: "Globo de nieve", en: "Snow globe", icon: "snow", color: "#CFE8FF", circle: "globo", particles: "snow", beauty: 0.4 },
    { id: "guirnalda", cats: ["navidad"], es: "Marco navide\xF1o", en: "Holiday frame", icon: "frame", color: "#1F6B3A", special: "guirnalda", acc: ["elfo"], particles: "snow" },
    { id: "elfo", cats: ["navidad", "divertidos"], es: "Gorro de elfo", en: "Elf hat", icon: "hat", color: "#1E9E4A", acc: ["elfo"], look: { eyes: 0.2 } },
    { id: "aurora", cats: ["navidad", "fondos", "nuevo"], es: "Aurora boreal", en: "Northern lights", icon: "sparkle", color: "#1BC98E", bg: "aurora", particles: "snow", filter: "invierno" },
    { id: "peludo", cats: ["navidad", "esteticos"], es: "Gorro peludo", en: "Fluffy hat", icon: "hat", color: "#FFC6DE", acc: ["peludo"], beauty: 0.5, particles: "snow" },
    { id: "pasamontanas", cats: ["navidad", "divertidos"], es: "Pasamonta\xF1as brillante", en: "Sparkle balaclava", icon: "head", color: "#1A1A22", acc: ["pasamontanas"] },
    { id: "copos", cats: ["navidad", "belleza"], es: "Copos en la cara", en: "Snowflake freckles", icon: "snow", color: "#E6F3FF", acc: ["copos"], beauty: 0.5, particles: "sparkles", filter: "invierno" },
    // Juegos
    { id: "juego-negocio", cats: ["juegos", "bruno", "nuevo"], es: "\xBFQu\xE9 negocio abrir\xEDas?", en: "What business?", icon: "brand", color: "#FF7000", game: "frente:negocio" },
    { id: "juego-viaje", cats: ["juegos"], es: "\xBFA d\xF3nde viajas?", en: "Where to travel?", icon: "pines", color: "#1E8BFF", game: "frente:viaje" },
    { id: "juego-suerte", cats: ["popular", "juegos"], es: "Tu Octo-suerte", en: "Your Octo luck", icon: "coins", color: "#FFB800", game: "frente:suerte", particles: "sparkles" },
    { id: "juego-bruno", cats: ["juegos", "bruno"], es: "\xBFQu\xE9 BRUNO eres?", en: "Which BRUNO are you?", icon: "brand", color: "#333333", game: "frente:bruno", ar: "gafas" },
    { id: "juego-coins", cats: ["popular", "juegos", "bruno"], es: "Atrapa Octo Coins", en: "Catch Octo Coins", icon: "coins", color: "#FFD84D", game: "coins" }
  ];
  var FRAMES = [
    { id: "none", es: "Sin marco", en: "No frame" },
    { id: "bruno", es: "Marco BRUNO", en: "BRUNO frame" },
    { id: "polaroid", es: "Polaroid", en: "Polaroid" },
    { id: "ubicacion", es: "Ubicaci\xF3n", en: "Location" },
    { id: "bcard", es: "B-Card", en: "B-Card" },
    { id: "live", es: "En vivo", en: "Live" }
  ];
  var STICKERS = [
    { id: "logo", es: "Logo", en: "Logo" },
    { id: "icon", es: "BRUNO", en: "BRUNO" },
    { id: "pin", es: "Pin", en: "Pin" },
    { id: "coin", es: "Octo Coin", en: "Octo Coin" },
    { id: "hora", es: "Hora", en: "Time" },
    { id: "fecha", es: "Fecha", en: "Date" },
    { id: "texto", es: "Texto", en: "Text" },
    { id: "mascot", es: "Mascota", en: "Mascot" }
  ];
  var ADJUSTMENTS = [
    { id: "brightness", es: "Brillo", en: "Brightness", min: -1, max: 1 },
    { id: "contrast", es: "Contraste", en: "Contrast", min: -1, max: 1 },
    { id: "saturation", es: "Saturaci\xF3n", en: "Saturation", min: -1, max: 1 },
    { id: "warmth", es: "Calidez", en: "Warmth", min: -1, max: 1 },
    { id: "beauty", es: "Suavizado de piel", en: "Skin smoothing", min: 0, max: 1 },
    { id: "vignette", es: "Vi\xF1eta", en: "Vignette", min: 0, max: 1 }
  ];
  function resolveGrade(filter, intensity, adj) {
    const p = filter && filter.p || {};
    const k = intensity;
    const lerp = (base, v) => base + (v - base) * k;
    const shadow = p.shadow || [0.5, 0.5, 0.5];
    const high = p.high || [0.5, 0.5, 0.5];
    return {
      exposure: lerp(0, p.exposure || 0) + (adj.brightness || 0) * 0.6,
      contrast: lerp(1, p.contrast || 1) * (1 + (adj.contrast || 0) * 0.35),
      saturation: lerp(1, p.saturation || 1) * (1 + (adj.saturation || 0) * 0.6) * (1 - lerp(0, p.mono || 0)),
      warmth: lerp(0, p.warmth || 0) + (adj.warmth || 0) * 0.6,
      tint: lerp(0, p.tint || 0),
      fade: lerp(0, p.fade || 0),
      vignette: Math.min(1, lerp(0, p.vignette || 0) + (adj.vignette || 0) * 0.7),
      grain: lerp(0, p.grain || 0),
      shadow: shadow.map((c) => c - 0.5),
      high: high.map((c) => c - 0.5),
      split: lerp(0, p.split || 0),
      beauty: adj.beauty || 0
    };
  }

  // ../bruno-camera/frontend/src/features/camera/core/vision.js
  var loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((resolve, reject) => {
      const s2 = document.createElement("script");
      s2.src = src;
      s2.async = true;
      s2.crossOrigin = "anonymous";
      s2.onload = resolve;
      s2.onerror = () => {
        delete loaded[src];
        reject(new Error("No se pudo cargar " + src));
      };
      document.head.appendChild(s2);
    });
    return loaded[src];
  }
  var Runner = class {
    constructor() {
      this.busy = false;
      this.ready = false;
      this.failed = false;
      this.result = null;
      this.model = null;
      this.loading = null;
    }
    async tick(image) {
      if (!this.ready || this.busy || !image) return;
      this.busy = true;
      try {
        await this.model.send({ image });
      } catch (e) {
      }
      this.busy = false;
    }
    close() {
      try {
        this.model && this.model.close();
      } catch (e) {
      }
      this.ready = false;
    }
  };
  var FaceTracker = class extends Runner {
    constructor(base, locate) {
      super();
      this.base = base.replace(/\/$/, "") + "/face_mesh/";
      this.locate = locate;
      this.smooth = null;
    }
    load() {
      if (this.loading) return this.loading;
      this.loading = (async () => {
        await loadScript(this.base + "face_mesh.js");
        const FM = window.FaceMesh;
        const m = new FM({ locateFile: (f) => this.locate && this.locate(f, this.base) || this.base + f });
        m.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5, selfieMode: false });
        m.onResults((r) => {
          const lm = r.multiFaceLandmarks && r.multiFaceLandmarks[0];
          if (!lm) {
            this.result = null;
            this.smooth = null;
            return;
          }
          if (!this.smooth || this.smooth.length !== lm.length) this.smooth = lm.map((p) => ({ x: p.x, y: p.y, z: p.z }));
          else for (let i = 0; i < lm.length; i++) {
            const s2 = this.smooth[i], p = lm[i];
            const k = Math.min(1, 0.35 + Math.hypot(p.x - s2.x, p.y - s2.y) * 30);
            s2.x += (p.x - s2.x) * k;
            s2.y += (p.y - s2.y) * k;
            s2.z += (p.z - s2.z) * k;
          }
          this.result = this.smooth;
        });
        await m.initialize();
        this.model = m;
        this.ready = true;
      })().catch((e) => {
        this.failed = true;
        this.loading = null;
        throw e;
      });
      return this.loading;
    }
  };
  var Segmenter = class extends Runner {
    constructor(base, locate) {
      super();
      this.base = base.replace(/\/$/, "") + "/selfie_segmentation/";
      this.locate = locate;
    }
    load() {
      if (this.loading) return this.loading;
      this.loading = (async () => {
        await loadScript(this.base + "selfie_segmentation.js");
        const SS = window.SelfieSegmentation;
        const m = new SS({ locateFile: (f) => this.locate && this.locate(f, this.base) || this.base + f });
        m.setOptions({ modelSelection: 1, selfieMode: false });
        m.onResults((r) => {
          this.result = r.segmentationMask || null;
        });
        await m.initialize();
        this.model = m;
        this.ready = true;
      })().catch((e) => {
        this.failed = true;
        this.loading = null;
        throw e;
      });
      return this.loading;
    }
  };

  // ../bruno-camera/frontend/src/features/camera/core/effects.js
  var OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  var ORANGE = "#FF7000";
  var GRAPHITE = "#333333";
  var CREAM = "#F5E8D5";
  function faceFrame(P) {
    const L = P[33], R = P[263], top = P[10], chin = P[152];
    const eyes = { x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 };
    const dxe = R.x - L.x, dye = R.y - L.y;
    const ang = dxe >= 0 ? Math.atan2(dye, dxe) : Math.atan2(-dye, -dxe);
    const w = Math.hypot(P[454].x - P[234].x, P[454].y - P[234].y);
    const h2 = Math.hypot(chin.x - top.x, chin.y - top.y);
    const eyeDist = Math.hypot(R.x - L.x, R.y - L.y);
    const mouthOpen = Math.hypot(P[14].x - P[13].x, P[14].y - P[13].y) / h2;
    return { L, R, top, chin, eyes, ang, w, h: h2, eyeDist, mouthOpen, nose: P[1] };
  }
  function withFrame(ctx, x, y, ang, fn) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    fn();
    ctx.restore();
  }
  function rr(ctx, x, y, w, h2, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h2, r);
    ctx.arcTo(x + w, y + h2, x, y + h2, r);
    ctx.arcTo(x, y + h2, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function goggles(ctx, cx, cy, ang, d) {
    withFrame(ctx, cx, cy, ang, () => {
      const lw = d * 0.78, lh = d * 0.56, gap = d * 0.12;
      ctx.fillStyle = ORANGE;
      rr(ctx, -d * 1.25, -lh * 0.18, d * 2.5, lh * 0.36, lh * 0.12);
      ctx.fill();
      for (const s2 of [-1, 1]) {
        const x = s2 < 0 ? -gap / 2 - lw : gap / 2;
        ctx.fillStyle = GRAPHITE;
        rr(ctx, x - d * 0.06, -lh / 2 - d * 0.06, lw + d * 0.12, lh + d * 0.12, lh * 0.5);
        ctx.fill();
        const g = ctx.createLinearGradient(x, -lh / 2, x + lw, lh / 2);
        g.addColorStop(0, "#7FD3FF");
        g.addColorStop(0.45, "#1E8BFF");
        g.addColorStop(1, "#0A3FA8");
        ctx.fillStyle = g;
        rr(ctx, x, -lh / 2, lw, lh, lh * 0.45);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.ellipse(x + lw * 0.32, -lh * 0.16, lw * 0.2, lh * 0.12, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = GRAPHITE;
      rr(ctx, -gap / 2 - d * 0.04, -lh * 0.12, gap + d * 0.08, lh * 0.24, lh * 0.1);
      ctx.fill();
    });
  }
  function ears(ctx, f, t) {
    const up = f.h * 0.1;
    const cx = f.top.x + Math.sin(f.ang) * up, cy = f.top.y - Math.cos(f.ang) * up;
    withFrame(ctx, cx, cy, f.ang, () => {
      const W = f.w, sway = Math.sin(t / 380) * 0.06;
      for (const s2 of [-1, 1]) {
        ctx.save();
        ctx.translate(s2 * W * 0.5, W * 0.02);
        ctx.rotate(s2 * (0.35 + sway));
        ctx.beginPath();
        ctx.moveTo(-W * 0.12, 0);
        ctx.bezierCurveTo(-W * 0.2, -W * 0.18, W * 0.2, -W * 0.22, W * 0.14, 0);
        ctx.bezierCurveTo(W * 0.24, W * 0.25, W * 0.12, W * 0.52, 0, W * 0.5);
        ctx.bezierCurveTo(-W * 0.14, W * 0.5, -W * 0.24, W * 0.22, -W * 0.12, 0);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, -W * 0.2, 0, W * 0.5);
        g.addColorStop(0, "#9AA0A6");
        g.addColorStop(1, "#5F656B");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "#2B2E33";
        [[-0.05, 0.05, 0.07], [0.07, 0.2, 0.06], [-0.06, 0.32, 0.05], [0.05, -0.08, 0.05]].forEach(([x, y, r]) => {
          ctx.beginPath();
          ctx.ellipse(x * W, y * W, r * W, r * W * 0.8, 0.4, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        ctx.lineWidth = Math.max(2, W * 0.012);
        ctx.strokeStyle = "rgba(30,30,30,0.5)";
        ctx.stroke();
        ctx.restore();
      }
    });
  }
  function hood(ctx, P, f) {
    const pts = OVAL.map((i) => P[i]);
    const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
    const sx = Math.sin(f.ang), cy_ = Math.cos(f.ang);
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => {
      const dx = p.x - c.x, dy = p.y - c.y;
      const below = dx * -sx + dy * cy_ > 0;
      const k = below ? 1.55 : 1.62;
      const x = c.x + dx * k + (below ? 0 : 0), y = c.y + dy * k + (below ? f.h * 0.35 * 1 : -f.h * 0.04);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    pts.slice().reverse().forEach((p, i) => {
      const x = c.x + (p.x - c.x) * 1.1, y = c.y + (p.y - c.y) * 1.12 - f.h * 0.03;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    const g = ctx.createRadialGradient(c.x, c.y, f.w * 0.4, c.x, c.y, f.w * 1.3);
    g.addColorStop(0, "#FF8A2A");
    g.addColorStop(1, "#D95A00");
    ctx.fillStyle = g;
    ctx.fill("evenodd");
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(3, f.w * 0.035);
    for (const s2 of [-1, 1]) {
      const bx = f.chin.x + Math.cos(f.ang) * s2 * f.w * 0.42 - sx * f.h * 0.05;
      const by = f.chin.y + Math.sin(f.ang) * s2 * f.w * 0.42 + cy_ * f.h * 0.05;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - sx * f.h * 0.45, by + cy_ * f.h * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }
  function snout(ctx, f) {
    const n = f.nose, s2 = f.w;
    withFrame(ctx, n.x, n.y, f.ang, () => {
      if (f.mouthOpen > 0.06) {
        const open = Math.min(1, (f.mouthOpen - 0.06) * 8);
        ctx.fillStyle = "#FF6F91";
        ctx.beginPath();
        ctx.ellipse(0, s2 * 0.3 + open * s2 * 0.12, s2 * 0.1, s2 * (0.1 + open * 0.14), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#E04B70";
        ctx.lineWidth = Math.max(2, s2 * 0.01);
        ctx.beginPath();
        ctx.moveTo(0, s2 * 0.24);
        ctx.lineTo(0, s2 * (0.34 + open * 0.16));
        ctx.stroke();
      }
      ctx.fillStyle = "#1C1C1E";
      ctx.beginPath();
      ctx.moveTo(-s2 * 0.11, -s2 * 0.03);
      ctx.bezierCurveTo(-s2 * 0.11, -s2 * 0.1, s2 * 0.11, -s2 * 0.1, s2 * 0.11, -s2 * 0.03);
      ctx.bezierCurveTo(s2 * 0.11, s2 * 0.05, s2 * 0.03, s2 * 0.08, 0, s2 * 0.08);
      ctx.bezierCurveTo(-s2 * 0.03, s2 * 0.08, -s2 * 0.11, s2 * 0.05, -s2 * 0.11, -s2 * 0.03);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath();
      ctx.ellipse(-s2 * 0.04, -s2 * 0.05, s2 * 0.03, s2 * 0.015, -0.3, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function drawPin(ctx, x, y, size, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    const r = size / 2;
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(0, -r * 1.2, r, Math.PI * 0.82, Math.PI * 2.18);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(0, -r * 1.2, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawCoin(ctx, x, y, size, spin = 0, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(Math.max(0.15, Math.abs(Math.cos(spin))), 1);
    const r = size / 2;
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#FFE58A");
    g.addColorStop(0.6, "#FFB800");
    g.addColorStop(1, "#E08A00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#C97400";
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#8A4B00";
    ctx.lineWidth = r * 0.16;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    for (const dx of [-0.24, 0, 0.24]) {
      ctx.beginPath();
      ctx.moveTo(dx * r, r * 0.26);
      ctx.lineTo(dx * r * 1.3, r * 0.48);
      ctx.stroke();
    }
    ctx.restore();
  }
  function pins(ctx, f, t) {
    const cx = f.top.x, cy = f.top.y - f.h * 0.08;
    const items = [0, 1, 2, 3].map((i) => {
      const a = t / 900 + i * Math.PI / 2;
      return { a, x: cx + Math.cos(a) * f.w * 0.75, y: cy + Math.sin(a) * f.w * 0.16, front: Math.sin(a) > 0 };
    });
    items.sort((a, b) => a.y - b.y).forEach((p) => drawPin(ctx, p.x, p.y, f.w * (p.front ? 0.2 : 0.14), p.front ? 1 : 0.65));
  }
  var CoinRain = class {
    constructor() {
      this.parts = [];
      this.last = 0;
    }
    draw(ctx, f, t, W, H) {
      const dt = Math.min(64, t - (this.last || t));
      this.last = t;
      const rate = f.mouthOpen > 0.06 ? 0.02 : 4e-3;
      if (dt > 0 && Math.random() < rate * dt && this.parts.length < 40)
        this.parts.push({ x: Math.random(), y: -0.04, v: 25e-5 + Math.random() * 3e-4, s: 0.05 + Math.random() * 0.04, spin: Math.random() * 6 });
      this.parts.forEach((p) => {
        p.y += p.v * dt;
        p.spin += dt / 200;
        drawCoin(ctx, p.x * W, p.y * H, p.s * W, p.spin);
      });
      this.parts = this.parts.filter((p) => p.y < 1.06);
      drawCoin(ctx, f.eyes.x - f.w * 0.75, f.eyes.y + Math.sin(t / 400) * f.h * 0.05, f.w * 0.2, t / 500);
      drawCoin(ctx, f.eyes.x + f.w * 0.75, f.eyes.y + Math.cos(t / 450) * f.h * 0.05, f.w * 0.16, t / 420);
    }
  };
  function drawEffect(ctx, id, P, t, state) {
    if (!P || id === "none") return;
    const f = faceFrame(P);
    const W = ctx.canvas.width, H = ctx.canvas.height;
    if (id === "gafas") goggles(ctx, f.eyes.x, f.eyes.y, f.ang, f.eyeDist);
    else if (id === "orejas") ears(ctx, f, t);
    else if (id === "capucha") hood(ctx, P, f);
    else if (id === "hocico") snout(ctx, f);
    else if (id === "pines") pins(ctx, f, t);
    else if (id === "coins") (state.rain || (state.rain = new CoinRain())).draw(ctx, f, t, W, H);
    else if (id === "bruno") {
      ears(ctx, f, t);
      const fh = P[151];
      goggles(ctx, fh.x + Math.sin(f.ang) * f.h * 0.07, fh.y - Math.cos(f.ang) * f.h * 0.07, f.ang, f.eyeDist * 0.68);
      snout(ctx, f);
    }
  }
  var LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
  var LIPS_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
  var LID_L = [33, 246, 161, 160, 159, 158, 157, 173, 133];
  var LID_R = [263, 466, 388, 387, 386, 385, 384, 398, 362];
  var mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function buildWarps(P, look, W, H, out) {
    out.bulge.fill(0);
    out.move.fill(0);
    out.dir.fill(0);
    if (!P || !look) return out;
    const asp = W / H;
    const dist = (a, b2) => Math.hypot((a.x - b2.x) * asp, a.y - b2.y);
    const eyeL = mid(P[33], P[133]), eyeR = mid(P[362], P[263]);
    const eyeD = dist(P[33], P[263]);
    const faceW = dist(P[234], P[454]);
    const faceH = dist(P[10], P[152]);
    const center = mid(P[10], P[152]);
    let b = 0, m = 0;
    const bulge = (p, r, s2) => {
      if (b < 6 && s2) {
        out.bulge.set([p.x, p.y, r, s2], b * 4);
        b++;
      }
    };
    const move = (p, r, dx, dy) => {
      if (m < 6) {
        out.move.set([p.x, p.y, r, 0], m * 4);
        out.dir.set([dx, dy], m * 2);
        m++;
      }
    };
    if (look.eyes) {
      bulge(eyeL, eyeD * 0.42, look.eyes * 0.4);
      bulge(eyeR, eyeD * 0.42, look.eyes * 0.4);
    }
    if (look.head) bulge(center, faceH * 0.95, look.head * 0.5);
    if (look.mouth) bulge(mid(P[13], P[14]), dist(P[61], P[291]) * 0.95, look.mouth * 0.55);
    if (look.nose) bulge(P[4], faceW * 0.16, -look.nose * 0.35);
    if (look.slim) {
      for (const i of [172, 397, 136, 365]) {
        const p = P[i];
        move(p, faceW * 0.32, (center.x - p.x) * look.slim * 0.22, (center.y - p.y) * look.slim * 0.08);
      }
    }
    if (look.chinUp) {
      const c = P[152];
      move(c, faceW * 0.35, 0, (P[10].y - c.y) * look.chinUp * 0.08);
    }
    return out;
  }
  function pathPts(ctx, P, idx) {
    idx.forEach((i, k) => k ? ctx.lineTo(P[i].x, P[i].y) : ctx.moveTo(P[i].x, P[i].y));
    ctx.closePath();
  }
  function drawLook(ctx, P, look) {
    if (!P || !look) return;
    const f = faceFrame(P);
    ctx.save();
    if (look.blush) {
      for (const i of [205, 425]) {
        const p = P[i], r = f.w * 0.17;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,95,120,${0.32 * look.blush})`);
        g.addColorStop(1, "rgba(255,95,120,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (look.lips) {
      ctx.beginPath();
      pathPts(ctx, P, LIPS_OUT);
      pathPts(ctx, P, LIPS_IN);
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = 0.55 * look.lips;
      ctx.fillStyle = look.lipColor || "#D9264A";
      ctx.fill("evenodd");
      ctx.globalCompositeOperation = "source-over";
      if (look.gloss) {
        ctx.globalAlpha = 0.35 * look.gloss;
        const lo = mid(P[14], P[17]);
        const g = ctx.createRadialGradient(lo.x, lo.y, 0, lo.x, lo.y, f.w * 0.09);
        g.addColorStop(0, "#FFFFFF");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(lo.x, lo.y, f.w * 0.1, f.w * 0.035, f.ang, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (look.lashes) {
      const len = f.w * (0.02 + look.lashes * 0.07);
      ctx.strokeStyle = "#1A1412";
      ctx.lineCap = "round";
      for (const lid of [LID_L, LID_R]) {
        const c = mid(P[lid[0]], P[lid[lid.length - 1]]);
        lid.slice(1, -1).forEach((i, k, arr) => {
          const p = P[i];
          let dx = p.x - c.x, dy = p.y - c.y - f.w * 0.05;
          const l = Math.hypot(dx, dy) || 1;
          dx /= l;
          dy /= l;
          const t = 0.6 + 0.4 * Math.sin(k / (arr.length - 1) * Math.PI);
          ctx.lineWidth = Math.max(1.5, f.w * 8e-3);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(p.x + dx * len * t * 0.5, p.y + dy * len * t * 0.7 - len * 0.2, p.x + dx * len * t * 1.05, p.y + dy * len * t * 0.6 - len * 0.35);
          ctx.stroke();
        });
      }
    }
    ctx.restore();
  }
  function santaHat(ctx, f, t) {
    const up = f.h * 0.02;
    const cx = f.top.x + Math.sin(f.ang) * up, cy = f.top.y - Math.cos(f.ang) * up;
    withFrame(ctx, cx, cy, f.ang, () => {
      const W = f.w * 1.05, sway = Math.sin(t / 500) * W * 0.04;
      ctx.fillStyle = "#D7192B";
      ctx.beginPath();
      ctx.moveTo(-W * 0.48, 0);
      ctx.bezierCurveTo(-W * 0.4, -W * 0.55, W * 0.15, -W * 0.85, W * 0.62 + sway, -W * 0.35);
      ctx.bezierCurveTo(W * 0.35, -W * 0.45, W * 0.45, -W * 0.2, W * 0.48, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.beginPath();
      ctx.moveTo(W * 0.1, -W * 0.05);
      ctx.bezierCurveTo(W * 0.2, -W * 0.4, W * 0.4, -W * 0.45, W * 0.62 + sway, -W * 0.35);
      ctx.bezierCurveTo(W * 0.4, -W * 0.3, W * 0.42, -W * 0.15, W * 0.45, 0);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      rr(ctx, -W * 0.55, -W * 0.08, W * 1.1, W * 0.2, W * 0.1);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W * 0.64 + sway, -W * 0.34, W * 0.09, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function antlers(ctx, f) {
    const up = f.h * 0.3;
    const cx = f.top.x + Math.sin(f.ang) * up * 0.3, cy = f.top.y - Math.cos(f.ang) * up * 0.3;
    withFrame(ctx, cx, cy, f.ang, () => {
      const W = f.w;
      ctx.strokeStyle = "#7A4A26";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const s2 of [-1, 1]) {
        ctx.lineWidth = W * 0.06;
        ctx.beginPath();
        ctx.moveTo(s2 * W * 0.25, 0);
        ctx.quadraticCurveTo(s2 * W * 0.45, -W * 0.35, s2 * W * 0.35, -W * 0.7);
        ctx.stroke();
        ctx.lineWidth = W * 0.045;
        [[0.36, -0.25, 0.62, -0.38], [0.42, -0.45, 0.62, -0.62], [0.38, -0.55, 0.2, -0.78]].forEach(([a, b, c2, d]) => {
          ctx.beginPath();
          ctx.moveTo(s2 * W * a, W * b);
          ctx.lineTo(s2 * W * c2, W * d);
          ctx.stroke();
        });
      }
    });
    ctx.fillStyle = "#E5212B";
    ctx.beginPath();
    ctx.arc(f.nose.x, f.nose.y, f.w * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.arc(f.nose.x - f.w * 0.025, f.nose.y - f.w * 0.025, f.w * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  function heart(ctx, x, y, s2) {
    ctx.beginPath();
    ctx.moveTo(x, y + s2 * 0.3);
    ctx.bezierCurveTo(x, y, x - s2 * 0.5, y, x - s2 * 0.5, y + s2 * 0.3);
    ctx.bezierCurveTo(x - s2 * 0.5, y + s2 * 0.6, x, y + s2 * 0.8, x, y + s2);
    ctx.bezierCurveTo(x, y + s2 * 0.8, x + s2 * 0.5, y + s2 * 0.6, x + s2 * 0.5, y + s2 * 0.3);
    ctx.bezierCurveTo(x + s2 * 0.5, y, x, y, x, y + s2 * 0.3);
    ctx.fill();
  }
  function star(ctx, x, y, r, n = 4, inner = 0.35) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = i * Math.PI / n - Math.PI / 2;
      const rr22 = i % 2 ? r * inner : r;
      ctx.lineTo(x + Math.cos(a) * rr22, y + Math.sin(a) * rr22);
    }
    ctx.closePath();
    ctx.fill();
  }
  var CONF = ["#FF7000", "#FFFFFF", "#FFB800", "#1E8BFF", "#FF6F91", "#7CFFB2"];
  var PCFG = {
    snow: { n: 90, up: false, speed: 5e-5, size: [1, 4.5] },
    hearts: { n: 26, up: true, speed: 12e-5, size: [14, 30] },
    sparkles: { n: 40, up: false, speed: 2e-5, size: [6, 16], twinkle: true },
    stars: { n: 34, up: false, speed: 4e-5, size: [8, 18], twinkle: true },
    confetti: { n: 70, up: false, speed: 16e-5, size: [6, 12] },
    bubbles: { n: 24, up: true, speed: 8e-5, size: [12, 34] },
    bokeh: { n: 22, up: true, speed: 15e-6, size: [30, 80] },
    petals: { n: 30, up: false, speed: 6e-5, size: [10, 18] }
  };
  var Particles = class {
    constructor(type) {
      this.type = type;
      this.cfg = PCFG[type] || PCFG.snow;
      this.parts = null;
      this.last = 0;
    }
    draw(ctx, t) {
      const W = ctx.canvas.width, H = ctx.canvas.height, k = W / 720, c = this.cfg;
      if (!this.parts) this.parts = Array.from({ length: c.n }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: c.size[0] + Math.random() * (c.size[1] - c.size[0]),
        v: c.speed * (0.6 + Math.random() * 0.8),
        ph: Math.random() * 6.28,
        col: CONF[Math.random() * CONF.length | 0],
        rot: Math.random() * 6
      }));
      const dt = Math.min(64, t - (this.last || t));
      this.last = t;
      ctx.save();
      for (const p of this.parts) {
        p.y += (c.up ? -1 : 1) * p.v * dt * (this.type === "snow" ? p.r / 2 : 1);
        p.x += Math.sin(t / 900 + p.ph) * 4e-4;
        p.rot += dt / 400;
        if (p.y > 1.05) {
          p.y = -0.05;
          p.x = Math.random();
        }
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
        const x = p.x * W, y = p.y * H, r = p.r * k;
        const tw = c.twinkle ? 0.35 + 0.65 * Math.abs(Math.sin(t / 300 + p.ph)) : 1;
        ctx.globalAlpha = tw;
        switch (this.type) {
          case "hearts":
            ctx.fillStyle = p.col === "#FFFFFF" ? "#FF4D6D" : p.ph > 3 ? "#FF4D6D" : "#FF7000";
            heart(ctx, x, y, r);
            break;
          case "sparkles":
            ctx.fillStyle = "#FFFFFF";
            star(ctx, x, y, r, 4, 0.25);
            break;
          case "stars":
            ctx.fillStyle = p.ph > 3 ? "#FFD84D" : "#FFFFFF";
            star(ctx, x, y, r, 5, 0.45);
            break;
          case "confetti":
            ctx.fillStyle = p.col;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.rot);
            ctx.fillRect(-r / 2, -r / 4, r, r / 2);
            ctx.restore();
            break;
          case "bubbles":
            ctx.strokeStyle = "rgba(255,255,255,0.8)";
            ctx.lineWidth = 2 * k;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 6.28);
            ctx.stroke();
            ctx.fillStyle = "rgba(255,255,255,0.35)";
            ctx.beginPath();
            ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, 6.28);
            ctx.fill();
            break;
          case "bokeh": {
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, p.ph > 3 ? "rgba(255,180,90,0.45)" : "rgba(255,240,200,0.4)");
            g.addColorStop(1, "rgba(255,200,120,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 6.28);
            ctx.fill();
            break;
          }
          case "petals":
            ctx.fillStyle = p.ph > 3 ? "#FFB3C6" : "#FFD1DC";
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.rot);
            ctx.beginPath();
            ctx.ellipse(0, 0, r * 0.5, r * 0.25, 0, 0, 6.28);
            ctx.fill();
            ctx.restore();
            break;
          default:
            ctx.fillStyle = "rgba(255,255,255,0.9)";
            ctx.beginPath();
            ctx.arc(x, y, r * 1, 0, 6.28);
            ctx.fill();
        }
      }
      ctx.restore();
    }
  };
  function drawLight(ctx, id, t) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.save();
    if (id === "leak") {
      ctx.globalCompositeOperation = "screen";
      const a = 0.35 + 0.1 * Math.sin(t / 1200);
      let g = ctx.createRadialGradient(W * 0.05, H * 0.1, 0, W * 0.05, H * 0.1, W * 0.9);
      g.addColorStop(0, `rgba(255,120,30,${a})`);
      g.addColorStop(1, "rgba(255,120,30,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      g = ctx.createRadialGradient(W, H * 0.85, 0, W, H * 0.85, W * 0.8);
      g.addColorStop(0, `rgba(255,60,120,${a * 0.8})`);
      g.addColorStop(1, "rgba(255,60,120,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (id === "neonframe") {
      ctx.globalCompositeOperation = "lighter";
      const m = W * 0.05, hue = t / 20 % 360;
      for (const [w, a] of [[W * 0.03, 0.15], [W * 0.012, 0.5], [W * 5e-3, 1]]) {
        ctx.strokeStyle = `hsla(${hue},100%,60%,${a})`;
        ctx.lineWidth = w;
        rr(ctx, m, m, W - m * 2, H - m * 2, W * 0.06);
        ctx.stroke();
      }
    } else if (id === "flare") {
      ctx.globalCompositeOperation = "screen";
      const x = W * (0.75 + 0.05 * Math.sin(t / 1500)), y = H * 0.18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.45);
      g.addColorStop(0, "rgba(255,250,230,0.8)");
      g.addColorStop(0.15, "rgba(255,200,120,0.35)");
      g.addColorStop(1, "rgba(255,160,60,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,220,160,0.25)";
      [0.3, 0.55, 0.8].forEach((k2, i) => {
        ctx.beginPath();
        ctx.arc(x + (W * 0.5 - x) * k2 * 2, y + (H * 0.6 - y) * k2 * 2, W * (0.03 + i * 0.02), 0, 6.28);
        ctx.fill();
      });
    }
    ctx.restore();
  }
  function topAnchor(f, k) {
    return { x: f.top.x + Math.sin(f.ang) * f.h * k, y: f.top.y - Math.cos(f.ang) * f.h * k };
  }
  function catEars(ctx, f, inner, outer, bunny) {
    const a = topAnchor(f, 0.08);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      const W = f.w;
      for (const s2 of [-1, 1]) {
        ctx.save();
        ctx.translate(s2 * W * 0.32, 0);
        ctx.rotate(s2 * 0.25);
        ctx.fillStyle = outer;
        ctx.beginPath();
        if (bunny) {
          ctx.ellipse(0, -W * 0.38, W * 0.12, W * 0.38, 0, 0, 6.28);
          ctx.fill();
          ctx.fillStyle = inner;
          ctx.beginPath();
          ctx.ellipse(0, -W * 0.36, W * 0.06, W * 0.28, 0, 0, 6.28);
        } else {
          ctx.moveTo(-W * 0.16, 0);
          ctx.lineTo(0, -W * 0.34);
          ctx.lineTo(W * 0.16, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = inner;
          ctx.beginPath();
          ctx.moveTo(-W * 0.09, -W * 0.03);
          ctx.lineTo(0, -W * 0.24);
          ctx.lineTo(W * 0.09, -W * 0.03);
          ctx.closePath();
        }
        ctx.fill();
        ctx.restore();
      }
    });
  }
  function crown(ctx, f) {
    const a = topAnchor(f, 0.12);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      const W = f.w * 0.7;
      const g = ctx.createLinearGradient(0, -W * 0.5, 0, 0);
      g.addColorStop(0, "#FFE58A");
      g.addColorStop(1, "#E0A000");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-W / 2, 0);
      ctx.lineTo(-W / 2, -W * 0.35);
      ctx.lineTo(-W / 4, -W * 0.15);
      ctx.lineTo(0, -W * 0.45);
      ctx.lineTo(W / 4, -W * 0.15);
      ctx.lineTo(W / 2, -W * 0.35);
      ctx.lineTo(W / 2, 0);
      ctx.closePath();
      ctx.fill();
      ["#FF7000", "#1E8BFF", "#FF4D6D"].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc((i - 1) * W * 0.28, -W * 0.08, W * 0.05, 0, 6.28);
        ctx.fill();
      });
    });
  }
  function flowerCrown(ctx, f, t) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + 0.2 + i / (n - 1) * (Math.PI - 0.4);
      const lx = Math.cos(a) * f.w * 0.52, ly = Math.sin(a) * f.h * 0.5 - f.h * 0.08;
      const x = f.eyes.x + lx * Math.cos(f.ang) - ly * Math.sin(f.ang), y = f.eyes.y + lx * Math.sin(f.ang) + ly * Math.cos(f.ang);
      const r = f.w * 0.07;
      ctx.fillStyle = i % 3 === 0 ? "#FF8FA3" : i % 3 === 1 ? "#FFFFFF" : "#FFB800";
      for (let p = 0; p < 5; p++) {
        const pa = p / 5 * 6.28 + t / 3e3;
        ctx.beginPath();
        ctx.arc(x + Math.cos(pa) * r * 0.6, y + Math.sin(pa) * r * 0.6, r * 0.5, 0, 6.28);
        ctx.fill();
      }
      ctx.fillStyle = "#FF7000";
      ctx.beginPath();
      ctx.arc(x, y, r * 0.35, 0, 6.28);
      ctx.fill();
    }
  }
  function heartEyes(ctx, P, f, t) {
    const s2 = f.eyeDist * (0.4 + 0.04 * Math.sin(t / 180));
    ctx.fillStyle = "#FF2D55";
    for (const [a, b] of [[33, 133], [362, 263]]) {
      const c = { x: (P[a].x + P[b].x) / 2, y: (P[a].y + P[b].y) / 2 };
      withFrame(ctx, c.x, c.y, f.ang, () => heart(ctx, 0, -s2 * 0.5, s2));
    }
  }
  function sunglasses(ctx, f) {
    withFrame(ctx, f.eyes.x, f.eyes.y, f.ang, () => {
      const d = f.eyeDist, lw = d * 0.8, lh = d * 0.5;
      ctx.fillStyle = "#111";
      for (const s2 of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s2 * d * 0.08, -lh / 2);
        ctx.lineTo(s2 * (d * 0.08 + lw), -lh / 2);
        ctx.lineTo(s2 * (d * 0.08 + lw * 0.9), lh / 2);
        ctx.quadraticCurveTo(s2 * (d * 0.08 + lw / 2), lh * 0.75, s2 * d * 0.12, lh / 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(-d * 0.1, -lh / 2, d * 0.2, lh * 0.15);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.ellipse(-d * 0.55, -lh * 0.15, lw * 0.18, lh * 0.08, -0.4, 0, 6.28);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(d * 0.35, -lh * 0.15, lw * 0.18, lh * 0.08, -0.4, 0, 6.28);
      ctx.fill();
    });
  }
  function freckles(ctx, P, f) {
    ctx.fillStyle = "rgba(120,70,40,0.45)";
    for (const i of [205, 425]) for (let k = 0; k < 9; k++) {
      const a = k * 2.4, r = k / 9 * f.w * 0.09;
      ctx.beginPath();
      ctx.arc(P[i].x + Math.cos(a) * r, P[i].y - f.w * 0.04 + Math.sin(a) * r * 0.6, f.w * 8e-3, 0, 6.28);
      ctx.fill();
    }
  }
  function starCheeks(ctx, P, f, t) {
    ctx.fillStyle = "#FFD84D";
    for (const i of [205, 425]) star(ctx, P[i].x, P[i].y, f.w * (0.05 + 0.01 * Math.sin(t / 200)), 5, 0.45);
  }
  function halo(ctx, f, t) {
    const a = topAnchor(f, 0.25);
    withFrame(ctx, a.x, a.y + Math.sin(t / 500) * f.h * 0.02, f.ang, () => {
      ctx.strokeStyle = "#FFE58A";
      ctx.lineWidth = f.w * 0.05;
      ctx.shadowColor = "#FFD84D";
      ctx.shadowBlur = f.w * 0.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.w * 0.38, f.w * 0.1, 0, 0, 6.28);
      ctx.stroke();
    });
  }
  function horns(ctx, f) {
    const a = topAnchor(f, 0.02);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      ctx.fillStyle = "#E5212B";
      for (const s2 of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s2 * f.w * 0.18, 0);
        ctx.quadraticCurveTo(s2 * f.w * 0.32, -f.w * 0.1, s2 * f.w * 0.36, -f.w * 0.32);
        ctx.quadraticCurveTo(s2 * f.w * 0.22, -f.w * 0.12, s2 * f.w * 0.06, -f.w * 0.02);
        ctx.closePath();
        ctx.fill();
      }
    });
  }
  function partyHat(ctx, f) {
    const a = topAnchor(f, 0.06);
    withFrame(ctx, a.x + f.w * 0.1, a.y, f.ang + 0.2, () => {
      const W = f.w * 0.42;
      ctx.fillStyle = "#FF7000";
      ctx.beginPath();
      ctx.moveTo(-W / 2, 0);
      ctx.lineTo(0, -W * 1.3);
      ctx.lineTo(W / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#FFFFFF";
      for (let i = 0; i < 4; i++) ctx.fillRect(-W, -W * 0.25 - i * W * 0.32, W * 2, W * 0.1);
      ctx.restore();
      ctx.fillStyle = "#FFB800";
      ctx.beginPath();
      ctx.arc(0, -W * 1.32, W * 0.13, 0, 6.28);
      ctx.fill();
    });
  }
  function mustache(ctx, P, f) {
    const c = { x: (P[164].x + P[0].x) / 2, y: (P[164].y + P[0].y) / 2 };
    withFrame(ctx, c.x, c.y, f.ang, () => {
      const W = f.w * 0.3;
      ctx.fillStyle = "#2B1A10";
      for (const s2 of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -W * 0.05);
        ctx.bezierCurveTo(s2 * W * 0.3, -W * 0.25, s2 * W * 0.7, -W * 0.1, s2 * W * 0.9, -W * 0.3);
        ctx.bezierCurveTo(s2 * W * 0.8, W * 0.05, s2 * W * 0.4, W * 0.15, 0, W * 0.05);
        ctx.fill();
      }
    });
  }
  function blushStickers(ctx, P, f) {
    for (const i of [205, 425]) {
      ctx.fillStyle = "rgba(255,110,140,0.55)";
      ctx.beginPath();
      ctx.ellipse(P[i].x, P[i].y, f.w * 0.08, f.w * 0.045, f.ang, 0, 6.28);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = f.w * 8e-3;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(P[i].x + k * f.w * 0.03 - f.w * 0.01, P[i].y + f.w * 0.015);
        ctx.lineTo(P[i].x + k * f.w * 0.03 + f.w * 0.01, P[i].y - f.w * 0.015);
        ctx.stroke();
      }
    }
  }
  function bunnyClips(ctx, f, t) {
    const a = topAnchor(f, -0.02);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      const W = f.w;
      ctx.strokeStyle = "#3A2A20";
      ctx.lineCap = "round";
      for (const s2 of [-1, 1]) {
        const sw = Math.sin(t / 350 + s2) * W * 0.04;
        for (let k = 0; k < 7; k++) {
          ctx.lineWidth = W * (0.012 + 6e-3 * (k % 2));
          ctx.beginPath();
          ctx.moveTo(s2 * W * 0.32, -W * 0.05);
          ctx.bezierCurveTo(s2 * W * 0.55, -W * 0.45, s2 * W * (0.85 + k * 0.02), -W * (0.35 - k * 0.03), s2 * W * (0.95 + k * 0.015) + sw, -W * (0.1 - k * 0.04));
          ctx.stroke();
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.save();
        ctx.translate(s2 * W * 0.36, -W * 0.08);
        ctx.beginPath();
        ctx.ellipse(0, 0, W * 0.07, W * 0.06, 0, 0, 6.28);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-W * 0.035, -W * 0.08, W * 0.022, W * 0.05, -0.2, 0, 6.28);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(W * 0.035, -W * 0.08, W * 0.022, W * 0.05, 0.2, 0, 6.28);
        ctx.fill();
        ctx.fillStyle = "#333";
        ctx.beginPath();
        ctx.arc(-W * 0.02, 0, W * 7e-3, 0, 6.28);
        ctx.arc(W * 0.02, 0, W * 7e-3, 0, 6.28);
        ctx.fill();
        ctx.restore();
      }
    });
  }
  var ACC = {
    gato: (ctx, P, f) => catEars(ctx, f, "#FFB3C6", "#333333"),
    conejo: (ctx, P, f) => catEars(ctx, f, "#FFB3C6", "#FFFFFF", true),
    corona: (ctx, P, f) => crown(ctx, f),
    flores: (ctx, P, f, t) => flowerCrown(ctx, f, t),
    corazones: (ctx, P, f, t) => heartEyes(ctx, P, f, t),
    lentes: (ctx, P, f) => sunglasses(ctx, f),
    pecas: (ctx, P, f) => freckles(ctx, P, f),
    estrellas: (ctx, P, f, t) => starCheeks(ctx, P, f, t),
    aureola: (ctx, P, f, t) => halo(ctx, f, t),
    cuernos: (ctx, P, f) => horns(ctx, f),
    fiesta: (ctx, P, f) => partyHat(ctx, f),
    bigote: (ctx, P, f) => mustache(ctx, P, f),
    rubor: (ctx, P, f) => blushStickers(ctx, P, f),
    coletas: (ctx, P, f, t) => bunnyClips(ctx, f, t)
  };
  function drawAccessories(ctx, ids, P, t) {
    if (!P || !ids) return;
    const f = faceFrame(P);
    (Array.isArray(ids) ? ids : [ids]).forEach((id) => {
      if (ACC[id]) ACC[id](ctx, P, f, t);
      else if (id === "gorro") santaHat(ctx, f, t);
      else if (id === "renos") antlers(ctx, f);
    });
  }
  var EYE_L = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
  var EYE_R = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
  function drawGlam(ctx, P, look) {
    if (!P || !look) return;
    const f = faceFrame(P);
    ctx.save();
    for (const eye of [EYE_L, EYE_R]) {
      const c = eye.reduce((a, i) => ({ x: a.x + P[i].x / eye.length, y: a.y + P[i].y / eye.length }), { x: 0, y: 0 });
      if (look.shadow) {
        const g = ctx.createRadialGradient(c.x, c.y - f.w * 0.03, 0, c.x, c.y - f.w * 0.03, f.w * 0.14);
        g.addColorStop(0, look.shadow);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.55 * (look.shadowAmt || 1);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y - f.w * 0.035, f.w * 0.15, f.w * 0.07, f.ang, 0, 6.28);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      if (look.iris) {
        const eh = Math.hypot(P[eye[4]].x - P[eye[12]].x, P[eye[4]].y - P[eye[12]].y);
        ctx.save();
        ctx.beginPath();
        pathPts(ctx, P, eye);
        ctx.clip();
        ctx.globalCompositeOperation = "color";
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = look.iris;
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(eh * 0.62, f.w * 0.035), 0, 6.28);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(c.x - f.w * 0.01, c.y - f.w * 0.01, f.w * 8e-3, 0, 6.28);
        ctx.fill();
        ctx.restore();
      }
      if (look.liner) {
        const top = eye === EYE_L ? LID_L : LID_R;
        ctx.strokeStyle = "#141010";
        ctx.lineWidth = Math.max(1.5, f.w * 0.012 * look.liner);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        top.forEach((i, k) => k ? ctx.lineTo(P[i].x, P[i].y) : ctx.moveTo(P[i].x, P[i].y));
        const outer = P[top[0]], away = eye === EYE_L ? -1 : 1;
        const dir = { x: outer.x - c.x, y: outer.y - c.y };
        const l = Math.hypot(dir.x, dir.y) || 1;
        ctx.moveTo(outer.x, outer.y);
        ctx.lineTo(outer.x + dir.x / l * f.w * 0.06 * look.liner, outer.y + dir.y / l * f.w * 0.06 * look.liner - f.w * 0.025 * look.liner);
        ctx.stroke();
      }
    }
    if (look.contour) {
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = 0.28 * look.contour;
      for (const i of [132, 361]) {
        const p = P[i];
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, f.w * 0.2);
        g.addColorStop(0, "#8A5A44");
        g.addColorStop(1, "rgba(138,90,68,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, f.w * 0.2, 0, 6.28);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    if (look.highlight) {
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.3 * look.highlight;
      for (const i of [6, 117, 346]) {
        const p = P[i];
        const r = f.w * (i === 6 ? 0.05 : 0.07);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, "#FFF6E8");
        g.addColorStop(1, "rgba(255,246,232,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, 6.28);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function elfHat(ctx, f, t) {
    const a = topAnchor(f, 0.02);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      const W = f.w * 1.05, sw = Math.sin(t / 450) * W * 0.05;
      ctx.fillStyle = "#1E9E4A";
      ctx.beginPath();
      ctx.moveTo(-W * 0.5, 0);
      ctx.bezierCurveTo(-W * 0.35, -W * 0.7, W * 0.3, -W * 0.75, W * 0.75 + sw, -W * 0.15);
      ctx.bezierCurveTo(W * 0.4, -W * 0.35, W * 0.45, -W * 0.15, W * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#D7192B";
      rr(ctx, -W * 0.55, -W * 0.1, W * 1.1, W * 0.18, W * 0.08);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(W * 0.78 + sw, -W * 0.14, W * 0.1, 0, 6.28);
      ctx.fill();
    });
  }
  function furHat(ctx, f, t) {
    const a = topAnchor(f, 0.05);
    withFrame(ctx, a.x, a.y, f.ang, () => {
      const W = f.w * 1.05;
      const puff = (x, y, r, c) => {
        ctx.fillStyle = c;
        for (let i = 0; i < 14; i++) {
          const an = i / 14 * 6.28;
          ctx.beginPath();
          ctx.arc(x + Math.cos(an) * r * 0.75, y + Math.sin(an) * r * 0.75, r * 0.35, 0, 6.28);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y, r * 0.8, 0, 6.28);
        ctx.fill();
      };
      puff(0, -W * 0.42, W * 0.42, "#FFC6DE");
      for (const s2 of [-1, 1]) puff(s2 * W * 0.5, W * 0.1, W * 0.2, "#FFB3D3");
      puff(0, -W * 0.42, W * 0.28, "#FFD6E8");
    });
    withFrame(ctx, f.eyes.x, f.eyes.y, f.ang, () => {
      const d = f.eyeDist;
      ctx.fillStyle = "rgba(255,150,200,0.55)";
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = d * 0.06;
      rr(ctx, -d * 0.95, -d * 0.3, d * 1.9, d * 0.6, d * 0.3);
      ctx.fill();
      ctx.stroke();
    });
  }
  function balaclava(ctx, P, f, t) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.save();
    ctx.beginPath();
    OVAL.forEach((i, k) => {
      const p = P[i];
      const x = f.eyes.x + (p.x - f.eyes.x) * 1.5, y = f.eyes.y + (p.y - f.eyes.y) * 1.35 + (p.y > f.eyes.y ? f.h * 0.4 : -f.h * 0.05);
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.moveTo(P[33].x - f.w * 0.06, P[33].y);
    ctx.ellipse((P[33].x + P[263].x) / 2, f.eyes.y, f.eyeDist * 0.95, f.eyeDist * 0.28, f.ang, Math.PI, -Math.PI, true);
    const g = ctx.createLinearGradient(0, f.top.y, 0, f.chin.y);
    g.addColorStop(0, "#1A1A22");
    g.addColorStop(1, "#0E0E14");
    ctx.fillStyle = g;
    ctx.fill("evenodd");
    ctx.clip("evenodd");
    for (let i = 0; i < 140; i++) {
      const x = f.eyes.x + Math.sin(i * 12.9898) * f.w * 0.9, y = f.eyes.y + Math.cos(i * 78.233) * f.h * 0.9;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t / 250 + i));
      ctx.fillStyle = i % 5 === 0 ? `rgba(255,112,0,${tw})` : `rgba(255,255,255,${tw * 0.8})`;
      ctx.beginPath();
      ctx.arc(x, y, f.w * 8e-3, 0, 6.28);
      ctx.fill();
    }
    ctx.restore();
  }
  function snowFreckles(ctx, P, f, t) {
    ctx.save();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(1, f.w * 6e-3);
    ctx.lineCap = "round";
    const pts = [205, 425, 4, 50, 280, 101, 330, 36, 266];
    pts.forEach((i, k) => {
      const p = P[i], r = f.w * (0.018 + 6e-3 * Math.sin(t / 300 + k));
      ctx.globalAlpha = 0.85;
      for (let a = 0; a < 3; a++) {
        const an = a * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(an) * r, p.y - Math.sin(an) * r);
        ctx.lineTo(p.x + Math.cos(an) * r, p.y + Math.sin(an) * r);
        ctx.stroke();
      }
    });
    ctx.restore();
  }
  Object.assign(ACC, {
    elfo: (ctx, P, f, t) => elfHat(ctx, f, t),
    peludo: (ctx, P, f, t) => furHat(ctx, f, t),
    pasamontanas: (ctx, P, f, t) => balaclava(ctx, P, f, t),
    copos: (ctx, P, f, t) => snowFreckles(ctx, P, f, t)
  });
  function drawCircle(ctx, P, kind, t) {
    if (!P) return;
    const f = faceFrame(P), W = ctx.canvas.width, H = ctx.canvas.height;
    const r = f.h * 0.9, cx = f.eyes.x, cy = f.eyes.y + f.h * 0.1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, false);
    if (kind === "globo") {
      const g = ctx.createRadialGradient(cx, cy, r, cx, cy, Math.max(W, H));
      g.addColorStop(0, "rgba(235,245,255,0.97)");
      g.addColorStop(1, "rgba(200,225,250,1)");
      ctx.fillStyle = g;
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = W * 0.012;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.28);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.45, cy - r * 0.55, r * 0.25, r * 0.1, -0.6, 0, 6.28);
      ctx.fill();
      ctx.fillStyle = "#7A4A26";
      rr(ctx, cx - r * 0.7, cy + r * 0.92, r * 1.4, r * 0.28, r * 0.08);
      ctx.fill();
      ctx.fillStyle = "#FF7000";
      ctx.font = `800 ${r * 0.13}px Inter, Poppins, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("BRUNO", cx, cy + r * 1.06);
    } else {
      const g = ctx.createRadialGradient(cx, cy, r, cx, cy, Math.max(W, H));
      g.addColorStop(0, "#5A3A28");
      g.addColorStop(1, "#2A1A12");
      ctx.fillStyle = g;
      ctx.fill("evenodd");
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = W * 0.014;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.28);
      ctx.stroke();
    }
    ctx.restore();
  }
  var ForeheadGame = class {
    constructor(options) {
      this.options = options;
      this.start = 0;
      this.result = null;
    }
    restart() {
      this.start = 0;
      this.result = null;
    }
    draw(ctx, P, t) {
      if (!P) return;
      const f = faceFrame(P);
      if (!this.start) this.start = t;
      const el = t - this.start, list = this.options;
      let idx;
      if (el < 3200) idx = Math.floor(el / (60 + el / 25)) % list.length;
      else {
        if (this.result == null) this.result = Math.floor(Math.random() * list.length);
        idx = this.result;
      }
      const a = topAnchor(f, 0.22);
      withFrame(ctx, a.x, a.y, f.ang, () => {
        const w = f.w * 1.1, h2 = f.w * 0.34;
        ctx.fillStyle = "#FF7000";
        rr(ctx, -w / 2, -h2 / 2, w, h2, h2 * 0.3);
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = h2 * 0.06;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        let fs = h2 * 0.4;
        ctx.font = `800 ${fs}px Inter, Poppins, sans-serif`;
        while (ctx.measureText(list[idx]).width > w * 0.88 && fs > 8) {
          fs *= 0.9;
          ctx.font = `800 ${fs}px Inter, Poppins, sans-serif`;
        }
        ctx.fillText(list[idx], 0, h2 * 0.03);
      });
      if (this.result != null && el > 3200 && el < 4200) {
        ctx.save();
        ctx.globalAlpha = 1 - (el - 3200) / 1e3;
        ctx.fillStyle = "#FFD84D";
        for (let i = 0; i < 12; i++) {
          const an = i / 12 * 6.28;
          star(ctx, a.x + Math.cos(an) * f.w * (0.6 + (el - 3200) / 2e3), a.y + Math.sin(an) * f.w * 0.3, f.w * 0.04, 5, 0.45);
        }
        ctx.restore();
      }
    }
  };
  var CoinCatch = class {
    constructor() {
      this.coins = [];
      this.score = 0;
      this.last = 0;
      this.pops = [];
    }
    restart() {
      this.coins = [];
      this.score = 0;
    }
    draw(ctx, P, t) {
      const W = ctx.canvas.width, H = ctx.canvas.height;
      const dt = Math.min(64, t - (this.last || t));
      this.last = t;
      if (dt > 0 && Math.random() < dt * 16e-4 && this.coins.length < 8) this.coins.push({ x: 0.15 + Math.random() * 0.7, y: -0.05, v: 18e-5 + Math.random() * 12e-5, spin: 0 });
      let mouth = null, open = false;
      if (P) {
        const f = faceFrame(P);
        mouth = { x: (P[13].x + P[14].x) / 2, y: (P[13].y + P[14].y) / 2, r: f.w * 0.22 };
        open = f.mouthOpen > 0.05;
      }
      this.coins.forEach((c) => {
        c.y += c.v * dt;
        c.spin += dt / 150;
        const x = c.x * W, y = c.y * H;
        if (mouth && open && Math.hypot(x - mouth.x, y - mouth.y) < mouth.r) {
          c.hit = true;
          this.score++;
          this.pops.push({ x, y, t });
        } else drawCoin(ctx, x, y, W * 0.09, c.spin);
      });
      this.coins = this.coins.filter((c) => !c.hit && c.y < 1.08);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      this.pops = this.pops.filter((p) => t - p.t < 700);
      this.pops.forEach((p) => {
        ctx.globalAlpha = 1 - (t - p.t) / 700;
        ctx.fillStyle = "#FFD84D";
        ctx.font = `800 ${W * 0.06}px Inter, sans-serif`;
        ctx.fillText("+1", p.x, p.y - (t - p.t) * 0.08);
      });
      ctx.globalAlpha = 1;
      ctx.font = `800 ${W * 0.075}px Inter, Poppins, sans-serif`;
      ctx.lineWidth = W * 0.012;
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineJoin = "round";
      const txt = `${this.score} Octo Coins`;
      ctx.strokeText(txt, W / 2, H * 0.2);
      ctx.fillStyle = "#FFB800";
      ctx.fillText(txt, W / 2, H * 0.2);
      if (!P) {
        ctx.font = `700 ${W * 0.04}px Inter, sans-serif`;
        ctx.fillStyle = "#FFF";
        ctx.strokeText("Abre la boca para atraparlas", W / 2, H * 0.27);
        ctx.fillText("Abre la boca para atraparlas", W / 2, H * 0.27);
      }
      ctx.restore();
    }
  };
  function drawSpecialFrame(ctx, id, t, opts = {}) {
    const W = ctx.canvas.width, H = ctx.canvas.height, u = W / 1080;
    ctx.save();
    if (id === "guirnalda") {
      const leaf = (x, y, a) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = "#1F6B3A";
        ctx.beginPath();
        ctx.ellipse(0, 0, 34 * u, 10 * u, 0, 0, 6.28);
        ctx.fill();
        ctx.fillStyle = "#2E8B4E";
        ctx.beginPath();
        ctx.ellipse(8 * u, -4 * u, 26 * u, 7 * u, 0.3, 0, 6.28);
        ctx.fill();
        ctx.restore();
      };
      const cols = ["#D7192B", "#FFB800", "#FF7000", "#FFFFFF"];
      const edge = (n, fx) => {
        for (let i = 0; i < n; i++) {
          const p = fx(i / (n - 1));
          for (let k = 0; k < 3; k++) leaf(p.x + Math.sin(i * 7 + k) * 18 * u, p.y + Math.cos(i * 5 + k) * 18 * u, i + k * 2);
        }
      };
      edge(22, (s2) => ({ x: s2 * W, y: 30 * u }));
      edge(22, (s2) => ({ x: s2 * W, y: H - 30 * u }));
      edge(36, (s2) => ({ x: 26 * u, y: s2 * H }));
      edge(36, (s2) => ({ x: W - 26 * u, y: s2 * H }));
      for (let i = 0; i < 40; i++) {
        const s2 = i / 40;
        const p = i % 4 === 0 ? { x: s2 * W, y: 40 * u } : i % 4 === 1 ? { x: s2 * W, y: H - 40 * u } : i % 4 === 2 ? { x: 34 * u, y: s2 * H } : { x: W - 34 * u, y: s2 * H };
        ctx.fillStyle = cols[i % cols.length];
        ctx.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(t / 400 + i));
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13 * u, 0, 6.28);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (id === "desechable") {
      const d = /* @__PURE__ */ new Date();
      const txt = `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getDate()).padStart(2, "0")}`;
      ctx.font = `700 ${54 * u}px 'Courier New', monospace`;
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "#FF7000";
      ctx.shadowBlur = 16 * u;
      ctx.fillStyle = "#FF9A3D";
      ctx.fillText(txt, W - 70 * u, H - 90 * u);
    } else if (id === "marca" && opts.brand) {
      const b = opts.brand;
      ctx.strokeStyle = b.color || "#FF7000";
      ctx.lineWidth = 18 * u;
      rr(ctx, 9 * u, 9 * u, W - 18 * u, H - 18 * u, 40 * u);
      ctx.stroke();
      if (opts.logo) {
        const lw = 260 * u, lh = lw * (opts.logo.height / opts.logo.width);
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = 12 * u;
        ctx.drawImage(opts.logo, (W - lw) / 2, H - 70 * u - lh, lw, lh);
      }
    }
    ctx.restore();
  }

  // ../bruno-camera/frontend/src/features/camera/core/overlays.js
  var FONT = "'Inter', 'Poppins', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }
  function rr2(ctx, x, y, w, h2, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h2, r);
    ctx.arcTo(x + w, y + h2, x, y + h2, r);
    ctx.arcTo(x, y + h2, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function makeBackground(id, W, H, assets) {
    const c = document.createElement("canvas");
    c.width = Math.round(W / 2);
    c.height = Math.round(H / 2);
    const ctx = c.getContext("2d");
    const w = c.width, h2 = c.height;
    if (id === "naranja") {
      const g = ctx.createLinearGradient(0, 0, w, h2);
      g.addColorStop(0, "#FF9A3D");
      g.addColorStop(1, "#E55A00");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h2);
      ctx.globalAlpha = 0.14;
      if (assets.icon) for (let y = 0; y < h2 + 80; y += w * 0.3) for (let x = y / (w * 0.3) % 2 ? w * 0.15 : 0; x < w + 80; x += w * 0.3)
        ctx.drawImage(assets.icon, x - w * 0.08, y - w * 0.08, w * 0.16, w * 0.16);
    } else if (id === "crema") {
      ctx.fillStyle = CREAM;
      ctx.fillRect(0, 0, w, h2);
      ctx.fillStyle = "rgba(255,112,0,0.18)";
      ctx.beginPath();
      ctx.arc(w * 0.9, h2 * 0.12, w * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.05, h2 * 0.9, w * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === "grafito") {
      const g = ctx.createRadialGradient(w / 2, h2 * 0.35, 10, w / 2, h2 / 2, h2 * 0.75);
      g.addColorStop(0, "#4A4A4A");
      g.addColorStop(1, "#1E1E1E");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h2);
    } else if (id === "aurora") {
      const g = ctx.createLinearGradient(0, 0, 0, h2);
      g.addColorStop(0, "#050B1E");
      g.addColorStop(0.7, "#0B1F3A");
      g.addColorStop(1, "#14223A");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h2);
      ctx.globalCompositeOperation = "lighter";
      [["rgba(60,255,170,0.35)", 0.22], ["rgba(80,200,255,0.25)", 0.3], ["rgba(180,90,255,0.18)", 0.16]].forEach(([c2, y0], k) => {
        ctx.strokeStyle = c2;
        ctx.lineWidth = h2 * 0.08;
        ctx.filter = `blur(${Math.round(w * 0.03)}px)`;
        ctx.beginPath();
        for (let x = -20; x <= w + 20; x += 10) {
          const y = h2 * y0 + Math.sin(x / w * 6 + k) * h2 * 0.05 + Math.sin(x / w * 13 + k * 2) * h2 * 0.02;
          x < -10 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      ctx.filter = "none";
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#FFFFFF";
      for (let i = 0; i < 120; i++) {
        ctx.globalAlpha = 0.3 + i % 7 / 10;
        ctx.beginPath();
        ctx.arc((Math.sin(i * 91.7) * 0.5 + 0.5) * w, (Math.cos(i * 37.3) * 0.5 + 0.5) * h2 * 0.6, i % 3 * 0.5 + 0.5, 0, 6.28);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#0A1426";
      ctx.beginPath();
      ctx.moveTo(0, h2);
      for (let x = 0; x <= w; x += w / 8) ctx.lineTo(x, h2 * 0.78 - Math.abs(Math.sin(x / w * 9)) * h2 * 0.08);
      ctx.lineTo(w, h2);
      ctx.fill();
    } else if (id === "mapa") {
      ctx.fillStyle = "#F3E6D2";
      ctx.fillRect(0, 0, w, h2);
      ctx.fillStyle = "#BFE3C0";
      rr2(ctx, w * 0.05, h2 * 0.55, w * 0.4, h2 * 0.2, 16);
      ctx.fill();
      ctx.fillStyle = "#A9D8F0";
      ctx.beginPath();
      ctx.ellipse(w * 0.85, h2 * 0.2, w * 0.35, h2 * 0.12, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineCap = "round";
      ctx.lineWidth = w * 0.05;
      [[0, 0.3, 1, 0.42], [0.2, 0, 0.35, 1], [0.6, 0, 0.75, 1], [0, 0.85, 1, 0.78]].forEach(([a, b, c2, d]) => {
        ctx.beginPath();
        ctx.moveTo(a * w, b * h2);
        ctx.lineTo(c2 * w, d * h2);
        ctx.stroke();
      });
      ctx.fillStyle = "#E9D7BC";
      [[0.4, 0.08], [0.82, 0.5], [0.45, 0.48], [0.1, 0.05], [0.82, 0.9]].forEach(([x, y]) => {
        rr2(ctx, x * w, y * h2, w * 0.14, h2 * 0.07, 8);
        ctx.fill();
      });
      [[0.3, 0.38], [0.7, 0.62], [0.52, 0.22]].forEach(([x, y]) => drawPin(ctx, x * w, y * h2, w * 0.09));
    }
    return c;
  }
  function drawFrame(ctx, id, opts) {
    if (!id || id === "none") return;
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const u = W / 1080;
    const safe = 40 * u;
    const { assets, lang, info = {} } = opts;
    ctx.save();
    if (id === "bruno") {
      const b = 22 * u;
      ctx.strokeStyle = ORANGE;
      ctx.lineWidth = b;
      rr2(ctx, b / 2, b / 2, W - b, H - b, 44 * u);
      ctx.stroke();
      if (assets.logo) {
        const lw = 300 * u, lh = lw / assets.logoRatio;
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = 12 * u;
        ctx.drawImage(assets.logo, (W - lw) / 2, H - safe - b - lh, lw, lh);
      }
    } else if (id === "polaroid") {
      const side = 36 * u, bottom = 230 * u;
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      rr2(ctx, side, side, W - side * 2, H - side - bottom, 14 * u);
      ctx.fill("evenodd");
      ctx.fillStyle = GRAPHITE;
      ctx.textBaseline = "middle";
      ctx.font = `600 ${44 * u}px ${FONT}`;
      const d = /* @__PURE__ */ new Date();
      const txt = info.caption || d.toLocaleDateString(bcLocale(lang), { day: "numeric", month: "long", year: "numeric" });
      ctx.fillText(txt, side + 24 * u, H - bottom / 2);
      if (assets.logo) {
        const lw = 220 * u, lh = lw / assets.logoRatio;
        ctx.drawImage(assets.logo, W - side - 24 * u - lw, H - bottom / 2 - lh / 2, lw, lh);
      }
    } else if (id === "ubicacion") {
      const place = info.place || (bcTr(lang, "My place", "Mi lugar"));
      ctx.font = `800 ${46 * u}px ${FONT}`;
      const tw = ctx.measureText(place).width;
      const ch = 96 * u, cw = tw + 130 * u, x = safe, y = safe + 60 * u;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      rr2(ctx, x, y, cw, ch, ch / 2);
      ctx.fill();
      drawPin(ctx, x + 56 * u, y + ch * 0.78, 52 * u);
      ctx.fillStyle = GRAPHITE;
      ctx.textBaseline = "middle";
      ctx.fillText(place, x + 100 * u, y + ch / 2 + 2 * u);
      if (assets.logo) {
        const lw = 220 * u, lh = lw / assets.logoRatio;
        ctx.shadowColor = "rgba(0,0,0,0.4)";
        ctx.shadowBlur = 14 * u;
        ctx.drawImage(assets.logo, W - safe - lw, H - safe - lh - 20 * u, lw, lh);
      }
    } else if (id === "bcard") {
      const ch = 250 * u, x = safe, y = H - safe - ch, cw = W - safe * 2;
      ctx.fillStyle = "rgba(28,28,30,0.78)";
      rr2(ctx, x, y, cw, ch, 40 * u);
      ctx.fill();
      ctx.fillStyle = ORANGE;
      rr2(ctx, x, y, 16 * u, ch, 8 * u);
      ctx.fill();
      const q = ch - 60 * u;
      if (opts.qr) {
        ctx.fillStyle = "#FFFFFF";
        rr2(ctx, x + cw - q - 30 * u, y + 30 * u, q, q, 16 * u);
        ctx.fill();
        ctx.drawImage(opts.qr, x + cw - q - 20 * u, y + 40 * u, q - 20 * u, q - 20 * u);
      } else if (assets.icon) ctx.drawImage(assets.icon, x + cw - q - 30 * u, y + 30 * u, q, q);
      ctx.fillStyle = "#FFFFFF";
      ctx.textBaseline = "alphabetic";
      ctx.font = `800 ${58 * u}px ${FONT}`;
      ctx.fillText(info.name || "BRUNO", x + 50 * u, y + 105 * u, cw - q - 110 * u);
      ctx.fillStyle = "#FFB27A";
      ctx.font = `600 ${38 * u}px ${FONT}`;
      ctx.fillText(info.handle || "brunocard.com", x + 50 * u, y + 170 * u, cw - q - 110 * u);
    } else if (id === "live") {
      const label = bcTr(lang, "LIVE", "EN VIVO");
      ctx.font = `800 ${40 * u}px ${FONT}`;
      const tw = ctx.measureText(label).width;
      const ch = 76 * u, x = safe, y = safe + 60 * u;
      ctx.fillStyle = "#E5212B";
      rr2(ctx, x, y, tw + 90 * u, ch, 16 * u);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(x + 36 * u, y + ch / 2, 11 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + 62 * u, y + ch / 2 + 2 * u);
      if (assets.logo) {
        const lw = 200 * u, lh = lw / assets.logoRatio;
        ctx.shadowColor = "rgba(0,0,0,0.4)";
        ctx.shadowBlur = 14 * u;
        ctx.drawImage(assets.logo, W - safe - lw, y + (ch - lh) / 2, lw, lh);
      }
    }
    ctx.restore();
  }
  function stickerBaseSize(kind, W) {
    return { logo: W * 0.5, icon: W * 0.3, pin: W * 0.16, coin: W * 0.18, hora: W * 0.42, fecha: W * 0.5, texto: W * 0.6, mascot: W * 0.45 }[kind] || W * 0.3;
  }
  function drawSticker(ctx, s2, opts) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const { assets, lang } = opts;
    const size = stickerBaseSize(s2.kind, W) * s2.scale;
    ctx.save();
    ctx.translate(s2.x * W, s2.y * H);
    ctx.rotate(s2.rot);
    const shadow = () => {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = size * 0.05;
      ctx.shadowOffsetY = size * 0.015;
    };
    if (s2.kind === "logo" && assets.logo) {
      shadow();
      ctx.drawImage(assets.logo, -size / 2, -size / assets.logoRatio / 2, size, size / assets.logoRatio);
    } else if (s2.kind === "icon" && assets.icon) {
      shadow();
      ctx.drawImage(assets.icon, -size / 2, -size / 2, size, size);
    } else if (s2.kind === "mascot" && assets.mascot) {
      const r = assets.mascot.width / assets.mascot.height;
      shadow();
      ctx.drawImage(assets.mascot, -size * r / 2, -size / 2, size * r, size);
    } else if (s2.kind === "pin") {
      shadow();
      drawPin(ctx, 0, size * 0.55, size);
    } else if (s2.kind === "coin") {
      shadow();
      drawCoin(ctx, 0, 0, size);
    } else {
      let text = s2.text;
      const d = /* @__PURE__ */ new Date();
      if (s2.kind === "hora") text = d.toLocaleTimeString(bcLocale(lang), { hour: "numeric", minute: "2-digit" });
      if (s2.kind === "fecha") text = d.toLocaleDateString(bcLocale(lang), { weekday: "short", day: "numeric", month: "short" });
      text = text || "BRUNO";
      const fs = size * (s2.kind === "texto" ? 0.16 : 0.2);
      ctx.font = `800 ${fs}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = String(text).split("\n").slice(0, 4);
      const style = s2.style || 0;
      lines.forEach((ln, i) => {
        const y = (i - (lines.length - 1) / 2) * fs * 1.15;
        if (style === 2) {
          const tw = ctx.measureText(ln).width;
          ctx.fillStyle = ORANGE;
          rr2(ctx, -tw / 2 - fs * 0.4, y - fs * 0.65, tw + fs * 0.8, fs * 1.3, fs * 0.35);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(ln, 0, y + fs * 0.04);
        } else {
          ctx.lineJoin = "round";
          ctx.lineWidth = fs * 0.14;
          ctx.strokeStyle = style === 1 ? "#FFFFFF" : "rgba(0,0,0,0.55)";
          ctx.strokeText(ln, 0, y);
          ctx.fillStyle = style === 1 ? ORANGE : "#FFFFFF";
          ctx.fillText(ln, 0, y);
        }
      });
    }
    ctx.restore();
  }
  function stickerHit(s2, px, py, W, H) {
    const size = stickerBaseSize(s2.kind, W) * s2.scale;
    const dx = px - s2.x * W, dy = py - s2.y * H;
    const c = Math.cos(-s2.rot), sn = Math.sin(-s2.rot);
    const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
    const hw = size / 2, hh = s2.kind === "logo" ? size / 8 : s2.kind === "hora" || s2.kind === "fecha" || s2.kind === "texto" ? size * 0.2 : size / 2;
    return Math.abs(lx) < hw + 20 && Math.abs(ly) < hh + 20;
  }

  // ../bruno-camera/frontend/src/features/camera/core/assets.js
  var LOGO_DATA_URL = "data:image/webp;base64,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";
  var ICON_DATA_URL = "data:image/svg+xml;base64,PHN2ZyBpZD0iQ2FwYV8xIiBkYXRhLW5hbWU9IkNhcGEgMSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB2aWV3Qm94PSIwIDAgMTA4MCAxMDgwIj4KICA8ZGVmcz4KICAgIDxzdHlsZT4KICAgICAgLmNscy0xIHsKICAgICAgICBmaWxsOiAjZmY2YTAwOwogICAgICB9CiAgICA8L3N0eWxlPgogIDwvZGVmcz4KICA8cGF0aCBjbGFzcz0iY2xzLTEiIGQ9Ik03ODYuMDcsNDkwLjg1Yy02LjQ2LDEuMjEtNDguMjgsMS4wOC01NC40OS0uMy0xMS45OS0yLjYzLTkuMzktMTcuNzUsMy4xNy0xOC4wOWw1MS4zMywxLjIyYzkuNjcsMi4zLDkuMzYsMTUuNDMsMCwxNy4xN1pNNzI5LjgxLDQwMS40YzMwLjk2LDQuMTcsNzAtMi44OCwxMDEuODUuMjIsMTEuNjYtMS41MiwxMi40My0xOC4zMy0uMTctMjAuMzgtMzMuMDUtNS4zNS03Mi40NC4zNC0xMDYuMTktMS4zMi0xNC45Nyw2LjE2LTEwLjQ2LDE5LjQ3LDQuNTEsMjEuNDhaTTEwNDcuNTUsMzQzLjc4Yy04LjA5LDY0LjgxLTQxLjYyLDEwNS44MS04Ny40OCwxMDcuMDNoLS4xNmMtMi40NCwyNC41LTYuODUsNDkuODktMTQuMTQsNzIuOTJsMTAuNiwzMS4wNGMyMC41OSw2MC4zLDE1LjMzLDEzMC42Mi0xNC40NCwxOTIuODctMjkuODcsNjIuNTEtODEuNSwxMTAuNTUtMTQxLjU5LDEzMS44MWwtMy41NiwxLjI3LTMuNzUuNDdjLTMxLjExLDMuOTQtNTcuMTYsMTguNS04Ny4zMSwzNS4zNi0xOC44LDEwLjUzLTM4LjI0LDIxLjM4LTYwLjI2LDMwLjI3bC0xLjcxLjYzYy0yOS44MiwxMC4yNS02Ny4yNywxNS4zNi0xMDUuMDYsMTUuMzYtMzkuOTMsMC04MC4yNi01LjctMTEyLjQ3LTE3LTIzLjA5LTguMTEtNDIuMi0xOS43Mi02MC42Ni0zMC45My0xNi41My0xMC4wNC0zMi4xNy0xOS41My00OC42My0yNC45Mi02OC44OC0xMi44Ny0xMzAuMi01NS40My0xNjguNDgtMTE3LjA3LTQwLjMtNjQuODgtNTEuMzctMTQzLjI2LTMwLjM5LTIxNS4wNWwxMS4yMy0zOC4zM2MtOC4wNC0yNS42Ny0xMC43NC01MS43OS0xMS44OS03MC45NS0yMC43NSwxLjQ1LTM5Ljc5LTUuNTEtNTQuMy0xOS45NS00NS45NS00NS44Ni0zMC4yOS0xNTYuMzktMjguMzUtMTY4Ljg2bC4yNi0xLjYyLjQtMS41OWMxOC41OS03My41LDkxLjUzLTk1LjIyLDE1MC4xNS0xMTIuNjQsMTYuNTUtNC45MiwzMi4yMi05LjU5LDQ1LjAyLTE0Ljg5LDU2LjY1LTI1LjgxLDk2Ljc2LTMuNDcsMTIzLjMzLDExLjMyLDE5Ljc3LDExLDIzLjA1LDExLjYxLDI3LjUzLDkuMzFsMS43OC0uOTEsMS44OC0uN2M0Ny4xNS0xNy44NCwxMDYuNzMtMjYuNjEsMTY3Ljc2LTI0LjY5LDUzLjgxLDEuNjksMTA0LjQ1LDExLjc3LDE0NS4yNywyOC43bDEuMzQtMS4wMWM3NC4xMS01Ni45LDE1NS42OC0yNC4xNSwyMjEuMjQsMi4xOCwxOS4xMSw3LjY3LDM3LjE0LDE0LjkxLDU0LjYxLDIwLjE5LDU4LjY2LDE2LjgzLDgxLjAxLDEwMC4yOCw3Mi4yNiwxNzAuMzhaTTkyMy4wOSw1NjYuMTVjLTQzLjYsNTcuNS0xOTcuNzksNTcuOC0yNTkuMDksNDEuOTctMzMuMTQtMTIuODktNDguMDYtNTMuMzUtODAuNTMtNjkuOTYtMjcuNy0xNC4xNy03NS42NC0xNC4yMS0xMDAuNzYsNS4zOS0zMy4yNywyNS45Ni0zOC4xMSw1OC43OC04NS45OSw2OS4yMS02Ny43OSw5LjU1LTE5Ni40LDEyLjk1LTI0NC45LTQ1LjA0LTM2LjkyLDEyNi4yMSw0My40LDI2NS4wOSwxNzMuNjIsMjg4LjA0LDQxLjAxLDEyLjYzLDcxLjUzLDQyLjUxLDExMi40Myw1Ni44Nyw1NC42MSwxOS4xOCwxMzkuNywyMC4zOSwxOTQuNDQsMS41Nyw1NC42NS0yMi4wNCw5Ni42NC02MC4zMywxNTYuMjktNjcuODgsMTA4LjAxLTM4LjIzLDE3MS40NS0xNzEuOTUsMTM0LjQ4LTI4MC4xN1pNMTUxLjgsNDMyLjFjMS45MSw0Ni40LDguOSwxMTUuNzMsNTgsMTM2LjM5LDIuNDgsMS4wNSw1LjE2LDIuMDUsOC4wMSwzLjAzLDEuNDcuNDksMi45OS45OSw0LjU2LDEuNDcsNC4yOCwxLjMsOC44OSwyLjU0LDEzLjc1LDMuNjgsNS44MiwxLjM4LDExLjk5LDIuNjMsMTguNDQsMy43OCw3Ljc2LDEuMzgsMTUuOTEsMi41NywyNC4yNCwzLjU5LDE3LjI4LDIuMSwzNS4zMiwzLjQyLDUyLjQyLDMuODcsNy43My4yLDE1LjI3LjI0LDIyLjQ2LjA5LDE0LjgtLjMsMjguMTItMS4zNiwzOC41NS0zLjIzLDQwLjItNy4yMSw1OS4yMS02NC44NSwxMDQuNDItNzguOTksMS40LS40NCwyLjc3LS44NSw0LjE1LTEuMjQsNDIuNDQtMTIuMDQsODIuODUtNC40OCwxMTYuNTksMjQuNzUsMTcuNjUsMTUuMjgsMzIuNjcsNDIuOTcsNTQuNDksNTAuNTQsOS4xOSwzLjE4LDIyLjg5LDUuMDksMzIuNzIsNi40Nyw0MS4xNSw1LjI1LDE1Ni42NC0uMTMsMTg1LjU1LTI5LjU3LDM1LjAyLTQwLjUxLDQwLjEyLTE0MC42NCwzNS43My0xOTEuNzEtNS42NC0yNS4yNi02My43Ni00My4xMy04NS44OS00OC4xNC00Ny4zNC0xMC43NC05My43OS05LjY5LTE0MS45NC0xMC45MS01MC43OS0xLjI5LTEwMS43NC0xLjgzLTE1Mi42Ny0xLjY5LTQzLjAzLjA5LTg2LjAzLjY3LTEyOC45MiwxLjY4LS4xNi4wMi0uMy4wMi0uNDUuMDItNy40OC4xNy0xNC44NS4zMy0yMi4xNC40OS0xOC4zNC4zOS0zNi4xMi43OC01My42MywxLjU1LTguNTEuMzktMTYuOTUuODYtMjUuMzcsMS40Ny02LjU1LjQ3LTEzLjExLDEuMDItMTkuNjQsMS42OS00Ljk5LjQ5LTkuOTcsMS4wNS0xNC45NiwxLjY4LTEuNjguMi0zLjM1LjQyLTUuMDMuNjYtMjQuNTgsMy4zNC00OS4zNyw4LjQyLTc1LjIsMTYuMzUtMTUuMDgsNC42NC00NC4yOSwxNS44OC00Ny44OSwzMy42My0yLjgyLDEzLjg5LTEsNTIuNjMtLjM0LDY4LjZaTTk2NS40MSwyMDcuMTRjLTgxLjU5LTI0LjUyLTE2OC42Mi04Ni41MS0yNDQuNTYtMjguMjEtMy4wMywyLjg0LTE0LjgsMTMuOTktMTcuOTgsMTQuMDgtODIuNjYtNDMuMS0yMTguNTktNDQuOTItMzA1LjM1LTEyLjEtNDkuMjQsMjUuMzUtNzguMTctNTQuMTQtMTUyLjg4LTE5LjY1LTU5LjM2LDI0Ljc1LTE1Ni45OSwzMi4wOC0xNzUuMTUsMTAzLjkxLTUuOTEsMzcuOTUtMTIuNjUsMTU3LjY5LDQ5LjQ0LDE0Ny44Ny0uMTktMjAuNzYtNC45MS0zOS44MywyLjMxLTYwLjA3LDEyLjUxLTM1LjA2LDQ5LjQyLTQ4LjA5LDgxLjkzLTU4LjM4LDExLjA4LTM3LjYxLDUxLjE3LTEwMi4xNiw5NC41Mi05MS40Nyw2LjkzLDE4LjU3LTQ3LjEyLDQzLjE0LTQ3LjE0LDgyLjQxLDE0NC4wNS0xNy40MSwyOTUuMzItMTIuNSw0NDAuNTEtOS40LDQyLjEzLjkxLDkwLjY1LS44NSwxMzEuNjksNy44NCw3Ljg3LTguOTctMTYuNzctNDAuNzctMjUuMDYtNTAuOTgtNzQuNDQtNjkuNDcsNjIuMy0xOS44OSw3NS41Niw2MS42MSw2OC4xOSwxOC4yNyw5MC41LDUwLjksODUuODgsMTIxLjA2LDcyLjA2LTEuOTEsNzIuNTgtMTg5LjgxLDYuMjYtMjA4LjUxWk04MTYuNjgsNjgwLjU5Yy0zNi4wMi02LjA5LTQ4Ljg5LDI1LjUxLTY3LjQ2LDQ3Ljc2LTQwLjUsMzYuNDctNTguMTksODYuNjMtOTkuNTUsMTIzLjA2LTUyLjMzLDQzLjg0LTE1Mi42OCw0Ni45My0yMDguMTksNy42Mi00Ny4xNC0zNC41OC02Mi44NC04Ny4xLTEwNC40Ny0xMjUuOTgtMTIuNzItMTUuMzMtMzYuMzktNTUuMzEtNTguNjMtNTMuNTUtMjguMTIsMTMuNzQtNi44LTM3LjMxLDcuOTctNDAuOTMsMjEuNjEtNS43NCwzNS42OSw5LjY2LDQ0LjM5LDI3LjA3LDMyLjI0LDQwLjUzLDc5LjI4LDYyLjM3LDEzMS4wNyw0OS42MiwzNC40Mi0xMS4wMiw1OS4wNS0xOS4yMSw1OC42NS02MC4zMS0yOS45My03LjAxLTcwLjk0LTIxLjg4LTYzLjYzLTYwLjY4LDEyLjE5LTY0LjcxLDE1MC4wOC02My4yMywxNjcuODEtMy4wNiwxMS43OCwzOS45OC0zMC44Myw1NS44Mi02MS43LDYyLjkyLDEuMDYsODEuODQsMTMzLjU5LDc3LjQzLDE3NS40MiwyOC44NSwxNy42OS0xNy40OSwyMi4xNC00OS42Myw1My45Mi00NC42NCwxNS41NCwyLjQ0LDI2LjgyLDI3LjY5LDI0LjQxLDQyLjIzWk02NDguNDQsNzYxLjgyYy0zNS4zMi0xNy4zNC04OC4yMi0xMS4yOS0xMDYuMTIsMjYuOTMtMi41LDEuODktMTAuOTQtMTEuNDktMTMuMDctMTMuNTYtMTYuOTctMTYuNDctMzcuNTktMjQuMjEtNjEuMzUtMjIuNDctNS4xNS4zOC0zOS44OCw4LjgzLTQxLjM3LDExLjE0LTIuMTEsMy4yNywzLjY1LDE2LjEzLDUuMzIsMjAuMTYsMzYuMzYsODcuNjcsMTg0Ljk2LDg2LjE0LDIxOS40Mi0zLjEzLDMuODMtOS45MSw3LjY5LTEzLjktMi44My0xOS4wN1pNNjg1LjI0LDc0OC45OGMtLjA3LjAyLS4xNC4wMi0uMjEuMDUuMDIuMDUuMDcuMDkuMDcuMTQuMDUtLjA3LjA5LS4xMi4xNC0uMTlaTTcxNy4yMyw0NDYuOTFjMTcuMTMsMi43LDQ1LjUyLS4yNyw2NC4yNC4wMyw5LjcuMTYsMjUuMTksNS40NywzMy41NS0yLjM4LDYuNDYtNi4wNywyLjA3LTE1LjMtNS40NC0xNy45bC05Ni44My4yOGMtNy4xNSwyLjEtNi4zMywxOC4yNiw0LjQ4LDE5Ljk3WiIvPgo8L3N2Zz4=";
  var LOGO_RATIO = 4.9231;

  // ../bruno-camera/frontend/src/features/camera/core/icons.js
  var s = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  var ICONS = {
    close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
    flip: s('<path d="M20 7h-3l-1.5-2h-7L7 7H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1z"/><path d="M9 13.5a3 3 0 0 0 5.2 1.6M15 12.5a3 3 0 0 0-5.2-1.6"/><path d="M14.5 16.5v-1.6h-1.6M9.5 9.5v1.6h1.6"/>'),
    flash: s('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
    timer: s('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>'),
    grid: s('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'),
    gallery: s('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>'),
    trash: s('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>'),
    none: s('<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>'),
    blur: s('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="2 3"/><circle cx="12" cy="12" r="10" stroke-dasharray="1.5 3.5" opacity=".6"/>'),
    gafas: s('<rect x="2.5" y="8" width="8" height="7" rx="3.5"/><rect x="13.5" y="8" width="8" height="7" rx="3.5"/><path d="M10.5 11h3"/>'),
    orejas: s('<path d="M6 4c-3 2-3 9 0 12 2-2 3-7 2-10zM18 4c3 2 3 9 0 12-2-2-3-7-2-10z"/><circle cx="12" cy="15" r="5"/>'),
    capucha: s('<path d="M12 2C6 2 4 7 4 12v8h16v-8c0-5-2-10-8-10z"/><ellipse cx="12" cy="12" rx="4.5" ry="5.5"/><path d="M10 20v-3M14 20v-3"/>'),
    hocico: s('<path d="M8 9c0-2 8-2 8 0 0 2.5-2.5 4-4 4s-4-1.5-4-4z"/><path d="M12 13v3M9 18c1.5 1.5 4.5 1.5 6 0"/>'),
    pines: s('<path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>'),
    coins: s('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="11" r="3"/><path d="M10 15l-.6 2M12 15v2M14 15l.6 2"/>'),
    text: s('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
    sliders: s('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    live: s('<circle cx="12" cy="12" r="2.5"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8"/>'),
    sparkle: s('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    lips: s('<path d="M3 12c2-3 5-4.5 6.5-3.5.8.5 1.5.5 2.5.5s1.7 0 2.5-.5C16 7.5 19 9 21 12c-2 3.5-5.5 5-9 5s-7-1.5-9-5z"/><path d="M3 12h18"/>'),
    brand: s('<circle cx="12" cy="12" r="9"/><rect x="6.5" y="9.5" width="4.5" height="3.5" rx="1.6"/><rect x="13" y="9.5" width="4.5" height="3.5" rx="1.6"/><path d="M9.5 16.5c1.5 1 3.5 1 5 0"/>'),
    eyes: s('<ellipse cx="7.5" cy="12" rx="4.5" ry="5.5"/><ellipse cx="16.5" cy="12" rx="4.5" ry="5.5"/><circle cx="8" cy="13" r="1.8" fill="currentColor"/><circle cx="17" cy="13" r="1.8" fill="currentColor"/>'),
    head: s('<circle cx="12" cy="10" r="7.5"/><path d="M8 21h8M12 17.5V21"/><circle cx="9.5" cy="9.5" r=".8" fill="currentColor"/><circle cx="14.5" cy="9.5" r=".8" fill="currentColor"/>'),
    hat: s('<path d="M4 17c1-7 5-12 11-11 2 .3 3 2 4 4-2-.5-3 0-3.5 1.5L17 17"/><rect x="3" y="16" width="16" height="4" rx="2"/><circle cx="20" cy="10.5" r="1.8"/>'),
    snow: s('<path d="M12 2v20M4 7l16 10M20 7L4 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>'),
    antlers: s('<path d="M8 21c0-4-1-6-3-8M5 13c-2-2-2-5-1-8M5 9L2 7M5 13l-3 0M16 21c0-4 1-6 3-8M19 13c2-2 2-5 1-8M19 9l3-2M19 13h3"/><circle cx="12" cy="17" r="2" fill="currentColor"/>'),
    bookmark: s('<path d="M6 3h12v18l-6-4-6 4z"/>'),
    bookmarkAdd: s('<path d="M6 3h8M6 3v18l6-4 6 4V11"/><path d="M18 2v6M15 5h6"/>'),
    search: s('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    music: s('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
    layout: s('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M11 3v18M11 12h10"/>'),
    ratio: s('<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>'),
    retouch: s('<circle cx="10" cy="8" r="4"/><path d="M3 21c0-4 3-7 7-7 1.5 0 2.8.4 3.9 1.1"/><path d="M18 3l.6 1.6L20 5l-1.4.5L18 7l-.6-1.5L16 5l1.4-.4z"/>'),
    palette: s('<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.6-1-2.7 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>'),
    frame: s('<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="10" height="10" rx="1"/>'),
    sticker: s('<path d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h8l7-7V6a3 3 0 0 0-3-3h-4z"/><path d="M14 21v-4a3 3 0 0 1 3-3h4"/>'),
    chevronDown: s('<path d="M6 9l6 6 6-6"/>'),
    chevronUp: s('<path d="M6 15l6-6 6 6"/>'),
    back: s('<path d="M15 5l-7 7 7 7"/>'),
    infinity: s('<path d="M7 8.5c-2 0-3.5 1.6-3.5 3.5S5 15.5 7 15.5c3.5 0 6.5-7 10-7 2 0 3.5 1.6 3.5 3.5S19 15.5 17 15.5c-3.5 0-6.5-7-10-7z"/>'),
    camera: s('<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>'),
    check: s('<path d="M5 12l5 5 9-10"/>'),
    undo: s('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    multi: s('<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M17 3H5a2 2 0 0 0-2 2v12"/>')
  };

  // ../bruno-camera/frontend/src/features/camera/core/i18n.js
  var T = {
    es: {
      titles: { reel: "Reel", story: "Historia", live: "B-Live", chat: "C\xE1mara", bcard: "Foto de B-Card" },
      tabs: { filters: "Filtros", effects: "Efectos", bg: "Fondo", frames: "Marcos", stickers: "Stickers", adjust: "Ajustes" },
      photo: "Foto",
      video: "Video",
      close: "Cerrar",
      flip: "Girar c\xE1mara",
      flash: "Flash",
      timer: "Temporizador",
      grid: "Cuadr\xEDcula",
      gallery: "Galer\xEDa",
      retake: "Repetir",
      save: "Guardar",
      intensity: "Intensidad",
      reset: "Restablecer",
      done: "Listo",
      use: { reel: "Siguiente", story: "Publicar historia", chat: "Enviar", bcard: "Usar foto", live: "Usar" },
      goLive: "Usar esta c\xE1mara",
      endLive: "Terminar",
      liveNow: "EN VIVO",
      textPh: "Escribe tu texto",
      textTitle: "Texto",
      adjustTitle: "Ajustes",
      backToCam: "Volver a la c\xE1mara",
      noCam: "No pudimos abrir la c\xE1mara",
      noCamHelp: "Permite el acceso a la c\xE1mara en los ajustes del tel\xE9fono o del navegador. Mientras tanto, puedes subir una foto y aplicarle los filtros.",
      upload: "Subir foto",
      loadingFx: "Cargando efecto\u2026",
      fxFail: "Este efecto no est\xE1 disponible en este dispositivo",
      faceHint: "Muestra tu cara a la c\xE1mara",
      dragDelete: "Suelta aqu\xED para quitar",
      noMic: "Grabando sin sonido: falta permiso del micr\xF3fono",
      holdHint: "Toca para foto \xB7 mant\xE9n para video",
      recLimit: (s2) => `M\xE1ximo ${s2} s`
    },
    en: {
      titles: { reel: "Reel", story: "Story", live: "B-Live", chat: "Camera", bcard: "B-Card photo" },
      tabs: { filters: "Filters", effects: "Effects", bg: "Background", frames: "Frames", stickers: "Stickers", adjust: "Adjust" },
      photo: "Photo",
      video: "Video",
      close: "Close",
      flip: "Flip camera",
      flash: "Flash",
      timer: "Timer",
      grid: "Grid",
      gallery: "Gallery",
      retake: "Retake",
      save: "Save",
      intensity: "Intensity",
      reset: "Reset",
      done: "Done",
      use: { reel: "Next", story: "Share story", chat: "Send", bcard: "Use photo", live: "Use" },
      goLive: "Use this camera",
      endLive: "End",
      liveNow: "LIVE",
      textPh: "Type your text",
      textTitle: "Text",
      adjustTitle: "Adjust",
      backToCam: "Back to camera",
      noCam: "We couldn't open the camera",
      noCamHelp: "Allow camera access in your phone or browser settings. Meanwhile, you can upload a photo and apply the filters.",
      upload: "Upload photo",
      loadingFx: "Loading effect\u2026",
      fxFail: "This effect isn't available on this device",
      faceHint: "Show your face to the camera",
      dragDelete: "Drop here to remove",
      noMic: "Recording without sound: microphone permission missing",
      holdHint: "Tap for photo \xB7 hold for video",
      recLimit: (s2) => `Up to ${s2} s`
    }
  };
  T.pt = {
    titles: { reel: "Reel", story: "História", live: "B-Live", chat: "Câmera", bcard: "Foto do B-Card" },
    tabs: { filters: "Filtros", effects: "Efeitos", bg: "Fundo", frames: "Molduras", stickers: "Figurinhas", adjust: "Ajustes" },
    photo: "Foto", video: "Vídeo", close: "Fechar", flip: "Virar câmera", flash: "Flash", timer: "Temporizador", grid: "Grade", gallery: "Galeria",
    retake: "Repetir", save: "Salvar", intensity: "Intensidade", reset: "Restaurar", done: "Pronto",
    use: { reel: "Próximo", story: "Publicar história", chat: "Enviar", bcard: "Usar foto", live: "Usar" },
    goLive: "Usar esta câmera", endLive: "Encerrar", liveNow: "AO VIVO", textPh: "Escreva seu texto", textTitle: "Texto", adjustTitle: "Ajustes",
    backToCam: "Voltar à câmera", noCam: "Não conseguimos abrir a câmera",
    noCamHelp: "Permita o acesso à câmera nas configurações do celular ou do navegador. Enquanto isso, você pode enviar uma foto e aplicar os filtros.",
    upload: "Enviar foto", loadingFx: "Carregando efeito…", fxFail: "Este efeito não está disponível neste dispositivo", faceHint: "Mostre seu rosto para a câmera",
    dragDelete: "Solte aqui para remover", noMic: "Gravando sem som: falta permissão do microfone", holdHint: "Toque para foto · segure para vídeo",
    recLimit: (s2) => `Máximo ${s2} s`
  };
  T.gn = {
    titles: { reel: "Reel", story: "Historia", live: "B-Live", chat: "Cámara", bcard: "B-Card ta'ãnga" },
    tabs: { filters: "Filtro", effects: "Efecto", bg: "Pype", frames: "Marco", stickers: "Sticker", adjust: "Ñemohenda" },
    photo: "Ta'ãnga", video: "Video", close: "Emboty", flip: "Ejere cámara", flash: "Flash", timer: "Aravopapaha", grid: "Cuadrícula", gallery: "Galería",
    retake: "Ejapyhy jey", save: "Eñongatu", intensity: "Mbarete", reset: "Embojevy", done: "Oĩma",
    use: { reel: "Upeigua", story: "Emoherakuã historia", chat: "Emondo", bcard: "Eipuru ta'ãnga", live: "Eipuru" },
    goLive: "Eipuru ko cámara", endLive: "Emohu'ã", liveNow: "ITEKOVÉPE", textPh: "Ehai nde jehaipyre", textTitle: "Jehaipyre", adjustTitle: "Ñemohenda",
    backToCam: "Ejevy cámara-pe", noCam: "Ndaikatúi rombojuruja cámara",
    noCamHelp: "Emoneĩ cámara jeike pumbyry térã navegador ñemboheko-pe. Upe aja, ikatu remondo peteĩ ta'ãnga ha remoĩ filtro.",
    upload: "Emondo ta'ãnga", loadingFx: "Oñemyenyhẽ efecto…", fxFail: "Ko efecto ndaipóri ko dispositivo-pe", faceHint: "Ehechauka nde rova cámara-pe",
    dragDelete: "Eheja ko'ápe reipe'a hag̃ua", noMic: "Ojegraba ryapu'ỹre: ofalta micrófono moneĩ", holdHint: "Epoko ta'ãnga g̃uarã · ejoko video g̃uarã",
    recLimit: (s2) => `Hetavéramo ${s2} s`
  };
  function strings(lang) {
    return T[lang] || T.es;
  }

  // ../bruno-camera/frontend/src/features/camera/core/styles.js
  var CSS = `
.bc-root{position:fixed;inset:0;z-index:9999;background:#000;color:#fff;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  display:flex;flex-direction:column;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.bc-root.bc-inline{position:absolute}
.bc-root *{box-sizing:border-box}
:where(.bc-root) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
.bc-root button:focus-visible,.bc-root input:focus-visible{outline:2px solid #FF7000;outline-offset:2px}
.bc-stagewrap{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.bc-stage{position:relative;max-width:100%;max-height:100%;border-radius:18px;overflow:hidden;background:#111}
.bc-stage canvas{display:block;width:100%;height:100%}
.bc-grid{position:absolute;inset:0;pointer-events:none;display:none;
  background:linear-gradient(90deg,transparent calc(33.33% - .5px),rgba(255,255,255,.35) 33.33%,transparent calc(33.33% + .5px),transparent calc(66.66% - .5px),rgba(255,255,255,.35) 66.66%,transparent calc(66.66% + .5px)),
  linear-gradient(0deg,transparent calc(33.33% - .5px),rgba(255,255,255,.35) 33.33%,transparent calc(33.33% + .5px),transparent calc(66.66% - .5px),rgba(255,255,255,.35) 66.66%,transparent calc(66.66% + .5px))}
.bc-grid.on{display:block}
.bc-circle{position:absolute;inset:6%;border-radius:50%;box-shadow:0 0 0 2000px rgba(0,0,0,.35);border:2px solid rgba(255,255,255,.8);pointer-events:none;display:none}
.bc-circle.on{display:block}
.bc-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .12s}
.bc-count{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:120px;font-weight:800;pointer-events:none;text-shadow:0 4px 30px rgba(0,0,0,.5)}
.bc-trash{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);width:64px;height:64px;border-radius:50%;display:none;align-items:center;justify-content:center;
  background:rgba(20,20,22,.6);border:2px solid rgba(255,255,255,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);transition:transform .15s,background .15s}
.bc-trash.show{display:flex}.bc-trash.hot{background:#E5212B;transform:translateX(-50%) scale(1.15)}
.bc-glass{background:rgba(22,22,24,.5);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border:1px solid rgba(255,255,255,.12)}
.bc-top{position:absolute;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 0;display:flex;justify-content:space-between;align-items:flex-start;z-index:3;pointer-events:none}
.bc-top>*{pointer-events:auto}
.bc-ibtn{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative}
.bc-ibtn svg{width:22px;height:22px}
.bc-ibtn.on{color:#FF7000}
.bc-ibtn .bc-badge{position:absolute;bottom:0;right:-2px;font-size:9px;font-weight:800;background:#FF7000;color:#fff;border-radius:8px;padding:0 4px;line-height:14px}
.bc-side{display:flex;flex-direction:column;gap:10px}
.bc-title{margin-top:10px;font-weight:700;font-size:15px;padding:6px 14px;border-radius:20px}
.bc-rec{position:absolute;top:calc(env(safe-area-inset-top,0px) + 70px);left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:6px 14px;border-radius:20px;font-weight:700;font-variant-numeric:tabular-nums;z-index:3}
.bc-rec.show{display:flex}.bc-rec i{width:10px;height:10px;border-radius:50%;background:#E5212B;animation:bc-blink 1s infinite}
@keyframes bc-blink{50%{opacity:.3}}
.bc-toast{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);padding:10px 16px;border-radius:14px;font-size:14px;font-weight:600;text-align:center;max-width:80%;opacity:0;transition:opacity .25s;pointer-events:none;z-index:4}
.bc-toast.show{opacity:1}
.bc-bottom{flex:none;padding:8px 0 calc(env(safe-area-inset-bottom,0px) + 10px);background:#000;z-index:3}
.bc-tray{display:flex;gap:12px;overflow-x:auto;padding:6px 16px 8px;scroll-snap-type:x proximity;scrollbar-width:none;touch-action:pan-x}
.bc-tray::-webkit-scrollbar{display:none}
.bc-item{flex:none;width:64px;display:flex;flex-direction:column;align-items:center;gap:6px;scroll-snap-align:center;font-size:11px;font-weight:600;color:rgba(255,255,255,.75)}
.bc-thumb{width:58px;height:58px;border-radius:50%;overflow:hidden;background:#222;border:2px solid transparent;display:flex;align-items:center;justify-content:center;transition:transform .15s,border-color .15s}
.bc-thumb canvas,.bc-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.bc-thumb svg{width:28px;height:28px}
.bc-item.on{color:#fff}.bc-item.on .bc-thumb{border-color:#FF7000;transform:scale(1.06)}
.bc-item span{max-width:72px;text-align:center;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-slider{display:flex;align-items:center;gap:12px;padding:2px 22px 6px;font-size:12px;font-weight:600;color:rgba(255,255,255,.75)}
.bc-slider input{flex:1}
.bc-root input[type=range]{-webkit-appearance:none;appearance:none;height:28px;background:transparent}
.bc-root input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#FF7000 var(--p,50%),rgba(255,255,255,.25) var(--p,50%))}
.bc-root input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:#fff;margin-top:-9px;box-shadow:0 1px 6px rgba(0,0,0,.4)}
.bc-root input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:rgba(255,255,255,.25)}
.bc-root input[type=range]::-moz-range-progress{height:4px;border-radius:2px;background:#FF7000}
.bc-root input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:0}
.bc-row{display:flex;align-items:center;justify-content:space-around;padding:6px 20px}
.bc-gal{width:44px;height:44px;border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center}
.bc-gal svg{width:22px;height:22px}
.bc-shutter{width:78px;height:78px;border-radius:50%;border:4px solid #fff;display:flex;align-items:center;justify-content:center;position:relative}
.bc-shutter i{width:62px;height:62px;border-radius:50%;background:#fff;transition:all .2s}
.bc-shutter.video i{background:#E5212B}
.bc-shutter.recording i{width:30px;height:30px;border-radius:8px;background:#E5212B}
.bc-shutter svg.bc-ring{position:absolute;inset:-4px;width:78px;height:78px;transform:rotate(-90deg);pointer-events:none}
.bc-shutter svg.bc-ring circle{fill:none;stroke:#FF7000;stroke-width:4;stroke-linecap:round}
.bc-livebtn{height:56px;padding:0 28px;border-radius:28px;background:#FF7000 !important;color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;gap:10px}
.bc-livebtn.end{background:#E5212B !important}
.bc-modes{display:flex;justify-content:center;gap:8px;padding:2px 0 6px}
.bc-modes button{padding:6px 14px;border-radius:16px;font-size:13px;font-weight:700;color:rgba(255,255,255,.6)}
.bc-modes button.on{color:#fff;background:rgba(255,255,255,.14)}
.bc-tabs{display:flex;gap:4px;overflow-x:auto;padding:4px 12px 0;scrollbar-width:none;justify-content:safe center}
.bc-tabs::-webkit-scrollbar{display:none}
.bc-tabs button{flex:none;padding:8px 12px;font-size:13px;font-weight:700;color:rgba(255,255,255,.55);position:relative}
.bc-tabs button.on{color:#fff}
.bc-tabs button.on::after{content:'';position:absolute;left:30%;right:30%;bottom:2px;height:3px;border-radius:2px;background:#FF7000}
.bc-sheetwrap{position:absolute;inset:0;z-index:6;display:none}
.bc-sheetwrap.open{display:block}
.bc-scrim{position:absolute;inset:0;background:rgba(0,0,0,.35);opacity:0;transition:opacity .25s}
.bc-sheetwrap.open .bc-scrim{opacity:1}
.bc-sheet{position:absolute;left:0;right:0;bottom:0;border-radius:24px 24px 0 0;padding:8px 18px calc(env(safe-area-inset-bottom,0px) + 18px);
  background:rgba(28,28,30,.82);backdrop-filter:blur(24px) saturate(150%);-webkit-backdrop-filter:blur(24px) saturate(150%);border-top:1px solid rgba(255,255,255,.12);
  transform:translateY(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1);max-height:75%;overflow:auto;touch-action:pan-y}
.bc-sheetwrap.open .bc-sheet{transform:translateY(0)}
.bc-handle{width:40px;height:5px;border-radius:3px;background:rgba(255,255,255,.35);margin:2px auto 12px}
.bc-sheet h3{margin:0 0 10px;font-size:17px;font-weight:700}
.bc-adj{display:grid;grid-template-columns:120px minmax(0,1fr) 40px;align-items:center;gap:10px;font-size:14px;font-weight:600;padding:4px 0}
.bc-adj output{text-align:right;color:rgba(255,255,255,.6);font-variant-numeric:tabular-nums;font-size:13px}
.bc-sheet textarea{width:100%;min-height:90px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font:600 18px Inter,system-ui,sans-serif;padding:12px;resize:none}
.bc-sheet textarea:focus{outline:2px solid #FF7000}
.bc-chiprow{display:flex;gap:8px;margin:12px 0}
.bc-chip{padding:8px 14px;border-radius:18px;font-weight:700;font-size:13px;border:1px solid rgba(255,255,255,.2)}
.bc-chip.on{border-color:#FF7000;color:#FF7000}
.bc-primary{width:100%;height:50px;border-radius:25px;background:#FF7000 !important;color:#fff;font-weight:800;font-size:16px;margin-top:8px}
.bc-secondary{height:44px;padding:0 18px;border-radius:22px;font-weight:700;font-size:14px;background:rgba(255,255,255,.14) !important}
.bc-review{position:absolute;inset:0;z-index:7;background:#000;display:none;flex-direction:column}
.bc-review.open{display:flex}
.bc-review .bc-media{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px 12px}
.bc-review .bc-media img,.bc-review .bc-media video{max-width:100%;max-height:100%;border-radius:18px}
.bc-review .bc-actions{display:flex;gap:10px;align-items:center;padding:12px 16px calc(env(safe-area-inset-bottom,0px) + 16px)}
.bc-review .bc-actions .bc-primary{flex:1;margin:0;min-width:0}
.bc-review .bc-actions .bc-secondary{flex:none;white-space:nowrap}
.bc-perm{position:absolute;inset:0;z-index:5;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:30px;text-align:center}
.bc-perm.open{display:flex}
.bc-perm h2{margin:0;font-size:20px}
.bc-perm p{margin:0;color:rgba(255,255,255,.7);max-width:340px;line-height:1.45;font-size:15px}
.bc-perm .bc-primary{max-width:260px}
.bc-back{position:absolute;left:50%;transform:translateX(-50%);bottom:14px;padding:8px 16px;border-radius:18px;font-weight:700;font-size:13px;display:none;z-index:2}
.bc-back.show{display:block}
.bc-create,.bc-cam{position:absolute;inset:0;display:none;flex-direction:column}
.bc-create.open,.bc-cam.open{display:flex}
.bc-create{background:#141416;overflow:auto;touch-action:pan-y}
.bc-chead{display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px 4px}
.bc-chead h2{margin:0;font-size:18px;font-weight:700}
.bc-shorts{display:flex;gap:10px;overflow-x:auto;padding:10px 14px;scrollbar-width:none;touch-action:pan-x}
.bc-shorts::-webkit-scrollbar{display:none}
.bc-shorts button{flex:none;width:96px;height:86px;border-radius:16px;background:#26262A !important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:13px;font-weight:600}
.bc-shorts button b{font-size:24px;line-height:24px}
.bc-shorts svg{width:26px;height:26px}
.bc-galhead{display:flex;align-items:center;justify-content:space-between;padding:8px 14px}
.bc-galsrc{display:flex;align-items:center;gap:4px;font-size:17px !important;font-weight:700 !important}
.bc-galsrc svg{width:18px;height:18px}
.bc-multi{display:flex;align-items:center;gap:8px;padding:8px 14px !important;border-radius:20px;border:1.5px solid rgba(255,255,255,.7) !important;font-size:13px;font-weight:600}
.bc-multi svg{width:18px;height:18px}
.bc-create.multi .bc-multi{background:#fff !important;color:#141416}
.bc-galgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding-bottom:100px}
.bc-gtile{position:relative;aspect-ratio:3/4;background:#222 !important;overflow:hidden}
.bc-gtile img{width:100%;height:100%;object-fit:cover;display:block}
.bc-gtile em{position:absolute;right:6px;bottom:6px;font-style:normal;font-size:12px;font-weight:700;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:8px}
.bc-gopen{display:flex !important;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:13px;font-weight:600;color:rgba(255,255,255,.85)}
.bc-gopen svg{width:30px;height:30px;color:#FF7000}
.bc-gsel{position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:50%;border:2px solid #fff;font-size:12px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.25)}
.bc-gsel.on{background:#FF7000;border-color:#FF7000}
.bc-camfab{position:fixed;right:18px;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);width:64px;height:64px;border-radius:50%;background:#FF7000 !important;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.45);z-index:2}
.bc-root.bc-inline .bc-camfab{position:absolute}
.bc-camfab svg{width:28px;height:28px}
.bc-multibar{display:none;position:sticky;bottom:0;padding:12px 16px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(transparent,#141416 30%)}
.bc-create.multi .bc-multibar{display:block}.bc-create.multi .bc-camfab{display:none}
.bc-cam .bc-stagewrap{padding-top:0}
.bc-top{align-items:flex-start}
.bc-sound{display:flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:20px;font-size:14px;font-weight:700;max-width:56%;margin-top:2px}
.bc-sound svg{width:18px;height:18px;flex:none}
.bc-sound span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-sound i{display:none;border-left:1px solid rgba(255,255,255,.35);padding-left:8px;margin-left:2px}
.bc-sound.has i{display:flex}
.bc-sound i svg{width:16px;height:16px}
.bc-rail{gap:4px;align-items:center}
.bc-rail .bc-ibtn{filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}
.bc-badge.ok{background:#E5212B !important;border-radius:50% !important;width:16px;height:16px;padding:0 !important;display:flex;align-items:center;justify-content:center}
.bc-effinfo{position:absolute;left:12px;top:calc(env(safe-area-inset-top,0px) + 64px);display:flex;align-items:center;gap:10px;opacity:0;transition:opacity .3s;pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,.6)}
.bc-effinfo.show{opacity:1}
.bc-effinfo .bc-et{width:44px;height:44px;border-radius:10px}
.bc-effinfo b{display:block;font-size:15px}.bc-effinfo small{font-size:12px;opacity:.85}
.bc-intens{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:12px;padding:4px 16px;border-radius:22px;font-size:12px;font-weight:700;opacity:0;pointer-events:none;transition:opacity .25s}
.bc-intens.show{opacity:1;pointer-events:auto}
.bc-intens input{flex:1}
.bc-et{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border-radius:50%}
.bc-et svg{width:52%;height:52%}
.bc-et.big{border-radius:inherit}
.bc-et.bc-photo{overflow:hidden;background:#333}.bc-et.bc-photo img{width:100%;height:100%;object-fit:cover;display:block}
.bc-carwrap{position:relative;height:96px;display:flex;align-items:center}
.bc-car{display:flex;gap:14px;overflow-x:auto;width:100%;padding:0 calc(50% - 29px);scroll-snap-type:x mandatory;scrollbar-width:none;touch-action:pan-x;align-items:center;height:100%}
.bc-car::-webkit-scrollbar{display:none}
.bc-citem{flex:none;width:58px;height:58px;border-radius:50%;overflow:hidden;scroll-snap-align:center;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.bc-carwrap .bc-shutter{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:86px;height:86px;border:5px solid #fff;background:transparent !important;pointer-events:auto}
.bc-shutter .bc-sthumb{position:absolute;inset:5px;border-radius:50%;overflow:hidden}
.bc-shutter .bc-sthumb:empty{display:none}
.bc-shutter i{width:66px;height:66px;background:#fff}
.bc-shutter .bc-sthumb:not(:empty)~i{background:transparent;width:0;height:0}
.bc-shutter.video i{background:#E5212B}
.bc-shutter.video .bc-sthumb:not(:empty)~i{width:22px;height:22px;background:#E5212B;border-radius:50%}
.bc-shutter.boom{border-color:#FF7000}
.bc-shutter.recording i{width:30px !important;height:30px !important;border-radius:8px;background:#E5212B !important}
.bc-shutter svg.bc-ring{inset:-5px;width:86px;height:86px}
.bc-carwrap.textmode .bc-car{visibility:hidden}
.bc-bar{display:flex;align-items:center;gap:12px;padding:6px 16px 0}
.bc-bar .bc-gal{flex:none}
.bc-gal img{width:100%;height:100%;object-fit:cover}
.bc-effpill{flex:1;min-width:0;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:space-between;padding:0 6px}
.bc-effpill button{height:44px;min-width:44px;display:flex;align-items:center;justify-content:center}
.bc-effpill button svg{width:22px;height:22px}
.bc-effpill [data-a="fav"].on{color:#FF7000}
.bc-efflabel{flex:1;font-weight:700 !important;font-size:15px !important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-clear{flex:none;width:44px;height:44px;border-radius:50%;background:#fff !important;color:#141416 !important;display:flex;align-items:center;justify-content:center}
.bc-clear svg{width:20px;height:20px}
.bc-modes{overflow-x:auto;scrollbar-width:none;justify-content:safe center;padding:0 12px 2px}
.bc-modes::-webkit-scrollbar{display:none}
.bc-modes button{flex:none;font-size:14px;font-weight:800;color:rgba(255,255,255,.75)}
.bc-modes button.on{background:#fff;color:#141416}
.bc-cam.live .bc-modes,.bc-cam.live .bc-gal{visibility:hidden}
.bc-fxtabs{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin:0 -6px 10px;touch-action:pan-x}
.bc-fxtabs::-webkit-scrollbar{display:none}
.bc-fxtabs button{flex:none;height:40px;min-width:40px;padding:0 12px;font-size:14px;font-weight:700;color:rgba(255,255,255,.6);position:relative;display:flex;align-items:center;justify-content:center}
.bc-fxtabs button svg{width:22px;height:22px}
.bc-fxtabs button.on{color:#fff}
.bc-fxtabs button.on::after{content:'';position:absolute;left:25%;right:25%;bottom:0;height:3px;border-radius:2px;background:#FF7000}
.bc-fxsearch{width:100%;height:42px;border-radius:21px;border:0;background:rgba(255,255,255,.1);color:#fff;font:500 16px Inter,system-ui,sans-serif;padding:0 16px;margin-bottom:12px}
.bc-fxgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 10px;min-height:200px;align-content:start}
.bc-fxi{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:11px;font-weight:600;color:rgba(255,255,255,.8);min-width:0}
.bc-fxi .bc-et{aspect-ratio:1;height:auto;border-radius:16px;border:2px solid transparent}
.bc-fxi.on .bc-et{border-color:#fff}
.bc-fxi{position:relative}.bc-new{position:absolute;top:4px;right:6px;width:9px;height:9px;border-radius:50%;background:#FF7000;border:2px solid #fff}
.bc-fxi span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-empty{grid-column:1/-1;text-align:center;color:rgba(255,255,255,.6);padding:30px 0}
.bc-sgrid{display:grid;gap:12px 10px}
.bc-sgi{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;font-weight:600;color:rgba(255,255,255,.8);min-width:0}
.bc-sgi span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-sgi .bc-round,.bc-sgi .bc-sq{width:100%;aspect-ratio:1;border-radius:50%;overflow:hidden;background:#333;display:block;border:2px solid transparent}
.bc-sgi .bc-sq{border-radius:16px;background:rgba(255,255,255,.08)}
.bc-sgi img{width:100%;height:100%;object-fit:cover;display:block}
.bc-sgi .bc-tall{width:100%;aspect-ratio:9/16;height:auto;border-radius:12px;border:2px solid transparent}
.bc-sgi .bc-lay{width:60%;fill:rgba(255,255,255,.16);stroke:#fff;stroke-width:1.2}
.bc-sgi.on .bc-round,.bc-sgi.on .bc-sq,.bc-sgi.on .bc-tall{border-color:#FF7000}
.bc-sgi.on{color:#fff}
.bc-sgi.on .bc-lay{stroke:#FF7000}
.bc-gal{border-radius:12px}
@media (prefers-reduced-motion:reduce){.bc-root *{transition:none!important;animation:none!important}}
`;
  var injected = false;
  function injectCSS() {
    if (injected || typeof document === "undefined") return;
    injected = true;
    const s2 = document.createElement("style");
    s2.setAttribute("data-bruno-camera", "");
    s2.textContent = CSS;
    document.head.appendChild(s2);
  }

  // ../bruno-camera/frontend/src/features/camera/core/camera.js
  var MODES = [
    { id: "10m", es: "10 min", en: "10 min", max: 600, video: true },
    { id: "60s", es: "60 s", en: "60 s", max: 60, video: true },
    { id: "15s", es: "15 s", en: "15 s", max: 15, video: true },
    { id: "photo", es: "FOTO", en: "PHOTO" },
    { id: "boomerang", es: "BOOMERANG", en: "BOOMERANG" },
    { id: "text", es: "TEXTO", en: "TEXT" }
  ];
  var LAYOUTS = [
    { id: "none", es: "Sin dise\xF1o", en: "No layout", cells: [] },
    { id: "2v", es: "2 arriba/abajo", en: "2 stacked", cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
    { id: "2h", es: "2 lado a lado", en: "2 side by side", cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
    { id: "3v", es: "3 franjas", en: "3 strips", cells: [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]] },
    { id: "4", es: "4 cuadros", en: "4 grid", cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
    { id: "6", es: "6 cuadros", en: "6 grid", cells: [0, 1, 2].flatMap((r) => [[0, r / 3, 0.5, 1 / 3], [0.5, r / 3, 0.5, 1 / 3]]) }
  ];
  var RATIOS = { "9:16": [720, 1280], "3:4": [720, 960], "1:1": [720, 720] };
  var TEXT_BGS = [
    ["#FF8A2A", "#E55A00"],
    ["#333333", "#1A1A1A"],
    ["#F5E8D5", "#EBD6B8"],
    ["#FF7000", "#333333"],
    ["#1E8BFF", "#0A3FA8"]
  ];
  var DEFAULT_RETOUCH = { on: true, smooth: 0.35, slim: 0.15, eyes: 0.1, lips: 0, blush: 0 };
  var STORE_KEY = "bruno-camera";
  var h = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  var esc = (s2) => String(s2).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var fmt = (s2) => `${Math.floor(s2 / 60)}:${String(Math.floor(s2 % 60)).padStart(2, "0")}`;
  var lumOf = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114) / 255;
  };
  function pickMime() {
    if (typeof MediaRecorder === "undefined") return null;
    const list = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    return list.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
  }
  function createBrunoCamera(container, options = {}) {
    injectCSS();
    const o = {
      mode: "story",
      lang: "es",
      mediapipeBase: "/mediapipe",
      startWith: "gallery",
      autoPicker: true,
      allowSave: true,
      info: {},
      assets: {},
      ...options
    };
    const t = strings(o.lang);
    const L = (x) => x[o.lang] || (BC_TR[o.lang] && BC_TR[o.lang][x.es]) || x.es;
    const ALL = [...EFFECTS, ...(o.sponsoredEffects || []).map((x) => ({
      icon: "brand",
      cats: ["patrocinados", "popular"],
      ...x,
      id: "sp-" + x.id,
      sponsored: true,
      special: x.logo || x.color ? "marca" : x.special
    }))];
    const brandLogos = {};
    ALL.filter((e) => e.sponsored && e.logo).forEach((e) => loadImage(e.logo).then((im) => {
      brandLogos[e.id] = im;
    }));
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    } catch (e) {
      saved = {};
    }
    const S = {
      screen: "create",
      facing: "user",
      stream: null,
      sourceKind: "none",
      source: null,
      capMode: o.mode === "reel" ? "60s" : o.mode === "story" ? "15s" : "photo",
      effect: null,
      filter: "original",
      intensity: 1,
      adj: {},
      retouch: { ...DEFAULT_RETOUCH, ...saved.retouch || {} },
      frame: "none",
      stickers: [],
      ratio: o.mode === "bcard" ? "1:1" : "9:16",
      zoom: 1,
      flash: false,
      timer: 0,
      grid: false,
      layout: null,
      shots: [],
      sound: null,
      railOpen: false,
      favs: new Set(saved.favs || []),
      recent: saved.recent || [],
      recording: null,
      live: null,
      busy: false,
      text: { value: "", bg: 0 },
      selected: /* @__PURE__ */ new Set(),
      picks: [],
      lastThumb: null,
      bgCustom: null,
      countdown: 0,
      destroyed: false,
      fxWarned: false
    };
    if (o.mode === "live" || o.mode === "bcard" || o.startWith === "camera") S.screen = "camera";
    const persist = () => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({ favs: [...S.favs], retouch: S.retouch, recent: S.recent }));
      } catch (e) {
      }
    };
    const assets = { logoRatio: LOGO_RATIO };
    Promise.all([loadImage(o.assets.logo || LOGO_DATA_URL), loadImage(o.assets.icon || ICON_DATA_URL), loadImage(o.assets.mascot), loadImage(o.qrDataUrl)]).then(([logo, icon, mascot, qr]) => {
      assets.logo = logo;
      assets.icon = icon;
      assets.mascot = mascot;
      S.qr = qr;
      if (o.assets.logo && logo) assets.logoRatio = logo.width / logo.height;
    });
    let engine;
    try {
      engine = new FilterEngine();
    } catch (e) {
      engine = null;
    }
    const face = new FaceTracker(o.mediapipeBase, o.mediapipeLocate);
    const seg = new Segmenter(o.mediapipeBase, o.mediapipeLocate);
    const fxState = {};
    const particles = (type) => fxState["p_" + type] || (fxState["p_" + type] = new Particles(type));
    const warpBuf = { bulge: new Float32Array(24), move: new Float32Array(24), dir: new Float32Array(12) };
    const video = document.createElement("video");
    video.playsInline = true;
    video.muted = true;
    video.setAttribute("playsinline", "");
    const root = h("div", "bc-root" + (o.inline ? " bc-inline" : ""));
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", t.titles[o.mode] || "BRUNO");
    container.appendChild(root);
    const filePick = h("input");
    filePick.type = "file";
    filePick.accept = "image/*,video/*";
    filePick.hidden = true;
    const fileMulti = h("input");
    fileMulti.type = "file";
    fileMulti.accept = "image/*,video/*";
    fileMulti.multiple = true;
    fileMulti.hidden = true;
    const fileBg = h("input");
    fileBg.type = "file";
    fileBg.accept = "image/*";
    fileBg.hidden = true;
    const fileSound = h("input");
    fileSound.type = "file";
    fileSound.accept = "audio/*";
    fileSound.hidden = true;
    root.append(filePick, fileMulti, fileBg, fileSound);
    const create = h("section", "bc-create");
    const createTitle = { story: "Crear historia", reel: "Crear reel", chat: "Enviar foto o video", bcard: "Foto de B-Card" };
    const createTitleEn = { story: "Create story", reel: "Create reel", chat: "Send photo or video", bcard: "B-Card photo" };
    create.innerHTML = `
    <header class="bc-chead"><button class="bc-ibtn" data-a="close" aria-label="${t.close}">${ICONS.close}</button>
      <h2>${esc(o.lang === "en" ? createTitleEn[o.mode] || "Create" : bcTr(o.lang, "", createTitle[o.mode] || "Crear"))}</h2><span style="width:44px"></span></header>
    <div class="bc-shorts">
      <button data-a="sc-text"><b>Aa</b><span>${bcTr(o.lang, "Text", "Texto")}</span></button>
      <button data-a="sc-music">${ICONS.music}<span>${bcTr(o.lang, "Music", "M\xFAsica")}</span></button>
      <button data-a="sc-boom">${ICONS.infinity}<span>Boomerang</span></button>
      <button data-a="sc-layout">${ICONS.layout}<span>${bcTr(o.lang, "Layout", "Dise\xF1o")}</span></button>
    </div>
    <div class="bc-galhead"><button class="bc-galsrc" data-a="pick">${bcTr(o.lang, "Gallery", "Galer\xEDa")} ${ICONS.chevronDown}</button>
      <button class="bc-multi" data-a="multi">${ICONS.multi}<span>${bcTr(o.lang, "Select multiple", "Seleccionar varios")}</span></button></div>
    <div class="bc-galgrid"></div>
    <button class="bc-camfab" data-a="to-camera" aria-label="${bcTr(o.lang, "Open camera", "Abrir c\xE1mara")}">${ICONS.camera}</button>
    <div class="bc-multibar"><button class="bc-primary" data-a="multi-next"></button></div>`;
    root.appendChild(create);
    const galGrid = create.querySelector(".bc-galgrid");
    const cam = h("section", "bc-cam");
    cam.innerHTML = `
    <div class="bc-stagewrap"><div class="bc-stage">
      <canvas class="bc-view"></canvas><div class="bc-grid"></div><div class="bc-circle"></div>
      <div class="bc-flash"></div><div class="bc-count"></div>
      <div class="bc-effinfo"><span class="bc-effthumb"></span><div><b></b><small>${bcTr(o.lang, "Created by BRUNO", "Creado por BRUNO")}</small></div></div>
      <div class="bc-intens bc-glass"><span>${t.intensity}</span><input type="range" min="0" max="100" value="100" aria-label="${t.intensity}"></div>
      <button class="bc-back bc-glass" data-a="back-cam">${t.backToCam}</button>
      <div class="bc-trash">${ICONS.trash}</div>
    </div></div>
    <div class="bc-top">
      <button class="bc-ibtn" data-a="close" aria-label="${t.close}">${ICONS.close}</button>
      <button class="bc-sound bc-glass" data-a="sound">${ICONS.music}<span></span><i data-a="sound-x" aria-label="${bcTr(o.lang, "Remove sound", "Quitar sonido")}">${ICONS.close}</i></button>
      <div class="bc-side bc-rail"></div>
    </div>
    <div class="bc-rec bc-glass"><i></i><span>0:00</span></div>
    <div class="bc-toast bc-glass"></div>
    <div class="bc-bottom">
      <div class="bc-modes"></div>
      <div class="bc-carwrap"><div class="bc-car"></div>
        <button class="bc-shutter" aria-label="${bcTr(o.lang, "Capture", "Capturar")}"><span class="bc-sthumb"></span><i></i>
          <svg class="bc-ring" viewBox="0 0 88 88"><circle cx="44" cy="44" r="42" stroke-dasharray="264" stroke-dashoffset="264"/></svg></button>
      </div>
      <div class="bc-bar">
        <button class="bc-gal" data-a="to-gallery" aria-label="${t.gallery}">${ICONS.gallery}</button>
        <div class="bc-effpill bc-glass"><button data-a="fav" aria-label="${bcTr(o.lang, "Save effect", "Guardar efecto")}">${ICONS.bookmarkAdd}</button>
          <button class="bc-efflabel" data-a="effects">${bcTr(o.lang, "Effects", "Efectos")}</button>
          <button data-a="effects" aria-label="${bcTr(o.lang, "All effects", "Todos los efectos")}">${ICONS.ratio}</button></div>
        <button class="bc-clear" data-a="clear-effect" aria-label="${bcTr(o.lang, "Remove effect", "Quitar efecto")}">${ICONS.close}</button>
      </div>
    </div>`;
    root.appendChild(cam);
    const $ = (sel) => cam.querySelector(sel);
    const view = $(".bc-view"), stage = $(".bc-stage"), stageWrap = $(".bc-stagewrap");
    const vctx = view.getContext("2d");
    const toastEl = $(".bc-toast"), recEl = $(".bc-rec"), shutter = $(".bc-shutter"), ringC = shutter.querySelector("circle");
    const car = $(".bc-car"), modesEl = $(".bc-modes"), rail = $(".bc-rail"), effInfo = $(".bc-effinfo");
    const intens = $(".bc-intens"), intensInput = intens.querySelector("input");
    const soundBtn = $(".bc-sound"), trash = $(".bc-trash"), countEl = $(".bc-count"), flashEl = $(".bc-flash");
    const perm = h("div", "bc-perm", `<h2>${t.noCam}</h2><p>${t.noCamHelp}</p>
    <button class="bc-primary" data-a="pick">${t.upload}</button><button class="bc-secondary bc-glass" data-a="close">${t.close}</button>`);
    cam.appendChild(perm);
    const review = h("div", "bc-review", `<div class="bc-media"></div><div class="bc-actions">
    <button class="bc-secondary bc-glass" data-a="retake">${t.retake}</button>
    ${o.allowSave ? `<button class="bc-secondary bc-glass" data-a="save">${t.save}</button>` : ""}
    <button class="bc-primary" data-a="use">${t.use[o.mode] || t.use.story}</button></div>`);
    root.appendChild(review);
    const sheetWrap = h("div", "bc-sheetwrap", '<div class="bc-scrim"></div><div class="bc-sheet" role="dialog"><div class="bc-handle"></div><div class="bc-sbody"></div></div>');
    root.appendChild(sheetWrap);
    const sheet = sheetWrap.querySelector(".bc-sheet"), sbody = sheetWrap.querySelector(".bc-sbody");
    let toastTimer;
    function toast(msg, ms = 2200) {
      toastEl.textContent = msg;
      toastEl.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
    }
    function setRangeFill(inp) {
      const p = (inp.value - inp.min) / (inp.max - inp.min) * 100;
      inp.style.setProperty("--p", p + "%");
    }
    let sheetOnClose = null;
    function openSheet(title, body, onClose) {
      sbody.innerHTML = "";
      if (title) sbody.appendChild(h("h3", "", esc(title)));
      sbody.appendChild(body);
      sheet.style.transform = "";
      sheetWrap.classList.add("open");
      sheetOnClose = onClose || null;
    }
    function closeSheet() {
      if (!sheetWrap.classList.contains("open")) return;
      sheet.style.transition = "";
      sheet.style.transform = "";
      sheetWrap.classList.remove("open");
      const cb = sheetOnClose;
      sheetOnClose = null;
      if (cb) cb();
    }
    sheetWrap.querySelector(".bc-scrim").addEventListener("click", closeSheet);
    (() => {
      let y0 = null, t0 = 0, dy = 0;
      sheet.addEventListener("pointerdown", (e) => {
        if (e.target.closest("input,textarea,select") || sheet.scrollTop > 0) return;
        y0 = e.clientY;
        t0 = performance.now();
        dy = 0;
        sheet.style.transition = "none";
      });
      window.addEventListener("pointermove", (e) => {
        if (y0 == null) return;
        dy = Math.max(0, e.clientY - y0);
        sheet.style.transform = `translateY(${dy}px)`;
      });
      window.addEventListener("pointerup", () => {
        if (y0 == null) return;
        const v = dy / Math.max(1, performance.now() - t0);
        y0 = null;
        sheet.style.transition = "";
        if (dy > sheet.offsetHeight * 0.28 || v > 0.5 && dy > 24) closeSheet();
        else sheet.style.transform = "";
      });
    })();
    function effThumb(e, big) {
      const c = e ? e.color : "#2A2A2C";
      const fg = lumOf(c) > 0.6 ? "#333333" : "#FFFFFF";
      const icon = e ? ICONS[e.icon] || ICONS.sparkle : ICONS.none;
      const img = e && e.icon === "brand" ? `<img src="${ICON_DATA_URL}" alt="" style="width:62%;height:62%;object-fit:contain;filter:${fg === "#FFFFFF" ? "brightness(0) invert(1)" : "none"}">` : icon;
      return `<span class="bc-et${big ? " big" : ""}" style="background:radial-gradient(circle at 30% 25%, ${c}, ${c}cc 60%, ${c}99);color:${fg}">${img}</span>`;
    }
    const previewCache = /* @__PURE__ */ new Map();
    let previewAt = 0;
    function effectPreviews(list = ALL) {
      if (!S.source || S.sourceKind === "none" || S.capMode === "text") return false;
      const now = performance.now();
      if (now - previewAt > 8e3) previewCache.clear();
      previewAt = now;
      const c = document.createElement("canvas");
      c.width = 144;
      c.height = 256;
      const ctx = c.getContext("2d");
      const out = document.createElement("canvas");
      out.width = 112;
      out.height = 112;
      const octx = out.getContext("2d");
      let cx = 72, cy = 108, side = 144;
      const src = S.source, sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height;
      if (face.result && sw) {
        const cr = coverCrop(sw, sh, 144, 256, S.zoom), mir = S.facing === "user" && S.sourceKind === "camera";
        const map = (p) => {
          let x = (p.x - cr[0]) / cr[2];
          if (mir) x = 1 - x;
          return { x: x * 144, y: (p.y - cr[1]) / cr[3] * 256 };
        };
        const a = map(face.result[234]), b = map(face.result[454]), n = map(face.result[6]);
        side = Math.max(60, Math.min(144, Math.hypot(a.x - b.x, a.y - b.y) * 2.1));
        cx = n.x;
        cy = n.y - side * 0.08;
      }
      for (const e of list) {
        if (!e || previewCache.has(e.id)) continue;
        try {
          renderTo(ctx, 144, 256, now, { live: false, effect: e });
          octx.drawImage(c, cx - side / 2, cy - side / 2, side, side, 0, 0, 112, 112);
          previewCache.set(e.id, out.toDataURL("image/jpeg", 0.75));
        } catch (err) {
        }
      }
      return true;
    }
    function thumbFor(e, big) {
      const u = e && previewCache.get(e.id);
      return u ? `<span class="bc-et bc-photo${big ? " big" : ""}"><img src="${u}" alt=""></span>` : effThumb(e, big);
    }
    let carItems = [];
    function buildCarousel() {
      const favs = ALL.filter((e) => S.favs.has(e.id));
      const pop = ALL.filter((e) => e.cats.includes("popular") && !S.favs.has(e.id));
      carItems = [null, ...favs, ...pop];
      if (S.effect && !carItems.includes(S.effect)) carItems.splice(1, 0, S.effect);
      car.innerHTML = carItems.map((e, i) => `<button class="bc-citem" data-i="${i}" aria-label="${esc(e ? L(e) : bcTr(o.lang, "No effect", "Sin efecto"))}">${thumbFor(e)}</button>`).join("");
      requestAnimationFrame(() => scrollCarTo(Math.max(0, carItems.indexOf(S.effect)), false));
    }
    const pitch = () => {
      const a = car.children[0], b = car.children[1];
      return a && b ? b.offsetLeft - a.offsetLeft : 70;
    };
    function scrollCarTo(i, smooth = true) {
      car.scrollTo({ left: i * pitch(), behavior: smooth ? "smooth" : "auto" });
    }
    let carTimer;
    car.addEventListener("scroll", () => {
      clearTimeout(carTimer);
      carTimer = setTimeout(() => {
        const i = Math.max(0, Math.min(carItems.length - 1, Math.round(car.scrollLeft / pitch())));
        if (carItems[i] !== S.effect) setEffect(carItems[i], false);
      }, 110);
    });
    car.addEventListener("click", (e) => {
      const b = e.target.closest(".bc-citem");
      if (b) scrollCarTo(+b.dataset.i);
    });
    function setEffect(e, scroll = true) {
      S.effect = e || null;
      const thumb = shutter.querySelector(".bc-sthumb");
      thumb.innerHTML = e ? thumbFor(e, true) : "";
      cam.querySelector(".bc-clear").style.visibility = e ? "visible" : "hidden";
      const favBtn = cam.querySelector('[data-a="fav"]');
      favBtn.classList.toggle("on", !!(e && S.favs.has(e.id)));
      favBtn.innerHTML = e && S.favs.has(e.id) ? ICONS.bookmark : ICONS.bookmarkAdd;
      cam.querySelector(".bc-efflabel").textContent = e ? L(e) : bcTr(o.lang, "Effects", "Efectos");
      if (e) {
        S.recent = [e.id, ...S.recent.filter((x) => x !== e.id)].slice(0, 24);
        persist();
        if (S.game && S.game.eff === e.id) S.game.g.restart();
        effInfo.querySelector("small").textContent = e.sponsored ? `${bcTr(o.lang, "Created by", "Creado por")} ${e.brand || "BRUNO"} \xB7 ${bcTr(o.lang, "Sponsored", "Patrocinado")}` : bcTr(o.lang, "Created by BRUNO", "Creado por BRUNO");
        effInfo.querySelector(".bc-effthumb").innerHTML = thumbFor(e);
        effInfo.querySelector("b").textContent = L(e);
        effInfo.classList.add("show");
        clearTimeout(effInfo._t);
        effInfo._t = setTimeout(() => effInfo.classList.remove("show"), 2600);
        if (e.bg === "custom" && !S.bgCustom) {
          toast(bcTr(o.lang, "Choose a background photo", "Elige una foto de fondo"));
          fileBg.click();
        }
        ensureVision();
      } else effInfo.classList.remove("show");
      if (scroll) {
        const i = carItems.indexOf(S.effect);
        if (i < 0) buildCarousel();
        else scrollCarTo(i);
      }
    }
    function buildRail() {
      const items = [];
      if (S.capMode === "text") {
        items.push(["text-bg", ICONS.palette, bcTr(o.lang, "Background", "Fondo")]);
      } else {
        items.push(["flip", ICONS.flip, t.flip]);
        items.push(["flash", ICONS.flash, t.flash, S.flash ? "on" : ""]);
        items.push(["timer", ICONS.timer, t.timer, S.timer ? "on" : "", S.timer ? S.timer + "s" : ""]);
        if (o.mode !== "live" && o.mode !== "bcard") items.push(["layout", ICONS.layout, bcTr(o.lang, "Layout", "Dise\xF1o"), S.layout ? "on" : ""]);
        if (o.mode !== "bcard") items.push(["ratio", ICONS.ratio, bcTr(o.lang, "Size", "Tama\xF1o"), "", S.ratio]);
        items.push(["retouch", ICONS.retouch, bcTr(o.lang, "Retouch", "Retocar"), "", S.retouch.on ? "\u2713" : ""]);
        items.push(["filters", ICONS.palette, t.tabs.filters, S.filter !== "original" ? "on" : ""]);
        if (S.railOpen) {
          items.push(["frames", ICONS.frame, t.tabs.frames, S.frame !== "none" ? "on" : ""]);
          items.push(["stickers", ICONS.sticker, t.tabs.stickers]);
          items.push(["adjust", ICONS.sliders, t.tabs.adjust]);
          items.push(["grid", ICONS.grid, t.grid, S.grid ? "on" : ""]);
        }
        items.push(["more", S.railOpen ? ICONS.chevronUp : ICONS.chevronDown, bcTr(o.lang, "More", "M\xE1s")]);
      }
      rail.innerHTML = items.map(([a, ic, label, cls = "", badge = ""]) => `<button class="bc-ibtn ${cls}" data-a="${a}" aria-label="${esc(label)}" title="${esc(label)}">${ic}${badge ? `<span class="bc-badge${badge === "\u2713" ? " ok" : ""}">${badge}</span>` : ""}</button>`).join("");
    }
    function buildModes() {
      if (o.mode === "bcard") {
        modesEl.style.display = "none";
        return;
      }
      if (o.mode === "live") {
        modesEl.innerHTML = `<button class="on">${S.live ? t.liveNow : t.goLive}</button>`;
        return;
      }
      const list = MODES.filter((m) => !(o.mode === "chat" && m.id === "10m"));
      modesEl.innerHTML = list.map((m) => `<button data-mode="${m.id}" class="${m.id === S.capMode ? "on" : ""}">${L(m)}</button>`).join("");
      const on = modesEl.querySelector(".on");
      if (on) requestAnimationFrame(() => on.scrollIntoView({ inline: "center", block: "nearest" }));
    }
    modesEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mode]");
      if (b) setCapMode(b.dataset.mode);
    });
    function setCapMode(m) {
      if (S.recording) return;
      S.capMode = m;
      if (m === "text") {
        if (!S.text.value) openTextSheet("card");
      }
      if (m !== "photo" && S.layout) {
        S.layout = null;
        S.shots = [];
      }
      buildModes();
      buildRail();
      updateShutter();
      $(".bc-carwrap").classList.toggle("textmode", m === "text");
    }
    function updateShutter() {
      const md = MODES.find((x) => x.id === S.capMode) || {};
      shutter.classList.toggle("video", !!md.video || o.mode === "live");
      shutter.classList.toggle("boom", S.capMode === "boomerang");
      shutter.classList.toggle("recording", !!(S.recording || S.live));
    }
    async function startCamera() {
      stopCamera();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showPerm();
        return;
      }
      try {
        const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: S.facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (S.destroyed) {
          st.getTracks().forEach((x) => x.stop());
          return;
        }
        S.stream = st;
        video.srcObject = st;
        await video.play().catch(() => {
        });
        S.source = video;
        S.sourceKind = "camera";
        S.zoom = 1;
        S.thumbsDone = false;
        S.sourceAt = 0;
        perm.classList.remove("open");
        $(".bc-back").classList.remove("show");
        applyTorch();
        ensureVision(true);
      } catch (err) {
        showPerm();
        if (o.onError) o.onError(err);
      }
    }
    function stopCamera() {
      if (S.stream) {
        S.stream.getTracks().forEach((x) => x.stop());
        S.stream = null;
      }
    }
    function showPerm() {
      if (S.sourceKind === "none") perm.classList.add("open");
    }
    function applyTorch() {
      const tr = S.stream && S.stream.getVideoTracks()[0];
      if (!tr || !tr.getCapabilities) return;
      const caps = tr.getCapabilities();
      if (caps.torch) tr.applyConstraints({ advanced: [{ torch: S.flash && S.facing === "environment" }] }).catch(() => {
      });
    }
    function renderGallery() {
      const items = S.picks;
      const tiles = [`<button class="bc-gtile bc-gopen" data-a="pick">${ICONS.gallery}<span>${bcTr(o.lang, "Open gallery", "Abrir galer\xEDa")}</span></button>`];
      items.forEach((it, i) => {
        const sel = [...S.selected].indexOf(i);
        tiles.push(`<button class="bc-gtile" data-gi="${i}">${it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : ""}
        ${it.type === "video" && it.duration ? `<em>${fmt(it.duration)}</em>` : ""}
        ${create.classList.contains("multi") ? `<b class="bc-gsel${sel >= 0 ? " on" : ""}">${sel >= 0 ? sel + 1 : ""}</b>` : ""}</button>`);
      });
      galGrid.innerHTML = tiles.join("");
      const n = S.selected.size;
      create.querySelector('[data-a="multi-next"]').textContent = (bcTr(o.lang, "Next", "Siguiente")) + (n ? ` (${n})` : "");
    }
    async function loadGalleryFromApp() {
      if (!o.listGallery) return;
      try {
        const list = await o.listGallery();
        S.picks = (list || []).map((x) => ({ url: x.url, thumb: x.thumb || x.url, type: x.type || "image", duration: x.duration, file: x.file }));
        renderGallery();
      } catch (e) {
      }
    }
    async function addFiles(files) {
      const out = [];
      for (const f of files) {
        const url = URL.createObjectURL(f);
        const type = f.type.startsWith("video") ? "video" : "image";
        let duration = 0, thumb = url;
        if (type === "video") {
          const v = document.createElement("video");
          v.src = url;
          v.muted = true;
          v.playsInline = true;
          await new Promise((r) => {
            v.onloadeddata = r;
            v.onerror = r;
            setTimeout(r, 2500);
          });
          duration = v.duration || 0;
          try {
            v.currentTime = Math.min(0.2, duration / 2);
            await new Promise((r) => {
              v.onseeked = r;
              setTimeout(r, 800);
            });
            const c = document.createElement("canvas");
            c.width = 240;
            c.height = Math.round(240 * (v.videoHeight / v.videoWidth || 1.77));
            c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
            thumb = c.toDataURL("image/jpeg", 0.7);
          } catch (e) {
            thumb = "";
          }
        }
        out.push({ url, thumb, type, duration, file: f });
      }
      S.picks = [...out, ...S.picks].slice(0, 60);
      return out;
    }
    filePick.addEventListener("change", async () => {
      const files = [...filePick.files];
      filePick.value = "";
      if (!files.length) return;
      const [it] = await addFiles(files);
      renderGallery();
      openMedia(it);
    });
    fileMulti.addEventListener("change", async () => {
      const files = [...fileMulti.files];
      fileMulti.value = "";
      if (!files.length) return;
      const before = S.picks.length;
      const added = await addFiles(files);
      S.selected = new Set(added.map((_, i) => i));
      if (before === 0 && added.length === 1) S.selected = /* @__PURE__ */ new Set([0]);
      renderGallery();
    });
    fileBg.addEventListener("change", async () => {
      const f = fileBg.files[0];
      fileBg.value = "";
      if (!f) return;
      const im = await loadImage(URL.createObjectURL(f));
      if (im) {
        S.bgCustom = im;
        if (engine) engine.bgKey = "";
      }
    });
    fileSound.addEventListener("change", () => {
      const f = fileSound.files[0];
      fileSound.value = "";
      if (f) setSound({ title: f.name.replace(/\.[^.]+$/, ""), url: URL.createObjectURL(f) });
    });
    async function openMedia(it) {
      if (!it) return;
      stopCamera();
      if (it.type === "video") {
        const v = document.createElement("video");
        v.src = it.url;
        v.playsInline = true;
        v.loop = true;
        v.muted = true;
        v.crossOrigin = "anonymous";
        v.setAttribute("playsinline", "");
        await v.play().catch(() => {
        });
        S.source = v;
        S.sourceKind = "video";
        S.mediaFile = it;
        if (S.capMode === "photo" || S.capMode === "text" || S.capMode === "boomerang") setCapMode("60s");
      } else {
        const im = await loadImage(it.url);
        if (!im) return;
        S.source = im;
        S.sourceKind = "image";
        S.mediaFile = it;
        if (S.capMode !== "photo" && o.mode !== "live") setCapMode("photo");
      }
      S.lastThumb = it.thumb;
      S.thumbsDone = false;
      S.sourceAt = 0;
      cam.querySelector(".bc-gal").innerHTML = it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : ICONS.gallery;
      S.zoom = 1;
      perm.classList.remove("open");
      $(".bc-back").classList.add("show");
      ensureVision(true);
      goScreen("camera", true);
    }
    function goScreen(name, keepSource) {
      S.screen = name;
      create.classList.toggle("open", name === "create");
      cam.classList.toggle("open", name === "camera");
      if (name === "camera") {
        if (!keepSource && S.sourceKind !== "camera") startCamera();
        fit();
      } else if (name === "create") {
        stopCamera();
        S.sourceKind = "none";
        S.source = null;
        renderGallery();
      }
    }
    function outSize() {
      return RATIOS[S.ratio] || RATIOS["9:16"];
    }
    function fit() {
      const [W, H] = outSize();
      if (view.width !== W || view.height !== H) {
        view.width = W;
        view.height = H;
      }
      const r = stageWrap.getBoundingClientRect();
      const k = Math.min(r.width / W, r.height / H) || 1;
      stage.style.width = W * k + "px";
      stage.style.height = H * k + "px";
      $(".bc-circle").classList.toggle("on", o.mode === "bcard");
    }
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(stageWrap);
    else window.addEventListener("resize", fit);
    function currentLook(e = S.effect) {
      const r = S.retouch;
      const base = r.on ? { slim: r.slim, eyes: r.eyes, lips: r.lips, blush: r.blush, lipColor: "#C8505E" } : {};
      const el = e && e.look || {};
      const out = { ...base };
      for (const k of Object.keys(el)) {
        if (typeof el[k] === "number") out[k] = Math.abs(el[k]) >= Math.abs(out[k] || 0) ? el[k] : out[k];
        else out[k] = el[k];
      }
      return out;
    }
    function needsFace(e = S.effect) {
      const lk = currentLook(e);
      return !!(e && (e.ar || e.acc || e.glam || e.hair || e.circle || e.game) || lk.slim || lk.eyes || lk.head || lk.mouth || lk.nose || lk.chinUp || lk.lips || lk.blush || lk.lashes);
    }
    function bgId(e = S.effect) {
      return e && e.bg || "none";
    }
    function needsSeg(e = S.effect) {
      return bgId(e) !== "none" || !!(e && e.hair);
    }
    function ensureVision(quiet) {
      if (!face.ready && !face.failed && (quiet || needsFace())) {
        if (!face.loading && !quiet) toast(t.loadingFx, 1500);
        face.load().catch(() => warnFx());
      }
      if (needsSeg() && !seg.ready && !seg.failed) seg.load().catch(() => warnFx());
    }
    function warnFx() {
      if (!S.fxWarned) {
        S.fxWarned = true;
        toast(t.fxFail, 3e3);
      }
    }
    function warpFwd(p, w, asp) {
      let x = p.x, y = p.y;
      for (let i = 0; i < 6; i++) {
        const r = w.bulge[i * 4 + 2];
        if (r <= 0) continue;
        let dx = (x - w.bulge[i * 4]) * asp, dy = y - w.bulge[i * 4 + 1];
        const l = Math.hypot(dx, dy) / r;
        if (l < 1) {
          const f = 1 - w.bulge[i * 4 + 3] * (1 - l * l);
          dx *= f;
          dy *= f;
          x = w.bulge[i * 4] + dx / asp;
          y = w.bulge[i * 4 + 1] + dy;
        }
      }
      for (let i = 0; i < 6; i++) {
        const r = w.move[i * 4 + 2];
        if (r <= 0) continue;
        const dx = (x - w.move[i * 4]) * asp, dy = y - w.move[i * 4 + 1];
        const l = Math.hypot(dx, dy) / r;
        if (l < 1) {
          const k = 1 - l * l;
          x -= w.dir[i * 2] * k * k;
          y -= w.dir[i * 2 + 1] * k * k;
        }
      }
      return { x, y };
    }
    function screenPoints(P, w, asp) {
      return P.map((p) => {
        let q = { x: p.x, y: p.y };
        for (let n = 0; n < 4; n++) {
          const r = warpFwd(q, w, asp);
          q = { x: q.x + (p.x - r.x), y: q.y + (p.y - r.y) };
        }
        return q;
      });
    }
    function drawTextCard(ctx, W, H) {
      const [a, b] = TEXT_BGS[S.text.bg % TEXT_BGS.length];
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const light = lumOf(a) > 0.6;
      const txt = S.text.value || (bcTr(o.lang, "Tap to write", "Toca para escribir"));
      ctx.save();
      ctx.fillStyle = light ? "#333333" : "#FFFFFF";
      ctx.globalAlpha = S.text.value ? 1 : 0.6;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let fs = W * 0.09;
      const maxW = W * 0.82;
      const wrap = (size) => {
        ctx.font = `800 ${size}px Inter, Poppins, system-ui, sans-serif`;
        const lines2 = [];
        txt.split("\n").forEach((para) => {
          let line = "";
          para.split(" ").forEach((w) => {
            const test = line ? line + " " + w : w;
            if (ctx.measureText(test).width > maxW && line) {
              lines2.push(line);
              line = w;
            } else line = test;
          });
          lines2.push(line);
        });
        return lines2;
      };
      let lines = wrap(fs);
      while (lines.length * fs * 1.2 > H * 0.7 && fs > W * 0.04) {
        fs *= 0.9;
        lines = wrap(fs);
      }
      lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 + (i - (lines.length - 1) / 2) * fs * 1.2));
      ctx.restore();
      if (assets.logo) {
        const key = light ? "logoDark" : "logoWhite";
        if (!assets[key]) {
          const c = document.createElement("canvas");
          c.width = assets.logo.width;
          c.height = assets.logo.height;
          const x = c.getContext("2d");
          x.drawImage(assets.logo, 0, 0);
          x.globalCompositeOperation = "source-in";
          x.fillStyle = light ? "#333333" : "#FFFFFF";
          x.fillRect(0, 0, c.width, c.height);
          assets[key] = c;
        }
        const lw = W * 0.22;
        ctx.drawImage(assets[key], (W - lw) / 2, H - W * 0.07 - lw / assets.logoRatio, lw, lw / assets.logoRatio);
      }
    }
    function renderTo(ctx, W, H, now, { live = true, effect } = {}) {
      if (S.capMode === "text" && S.screen === "camera") {
        drawTextCard(ctx, W, H);
        stickersAndFrame(ctx);
        return;
      }
      const src = S.source;
      const sw = src && (src.videoWidth || src.naturalWidth || src.width);
      const sh = src && (src.videoHeight || src.naturalHeight || src.height);
      if (!src || !sw || !sh || !engine) {
        ctx.fillStyle = "#111";
        ctx.fillRect(0, 0, W, H);
        return;
      }
      const crop = coverCrop(sw, sh, W, H, S.zoom);
      const mirror = S.facing === "user" && S.sourceKind === "camera";
      const eff = effect !== void 0 ? effect : S.effect;
      const fId = S.filter !== "original" ? S.filter : eff && eff.filter || "original";
      const grade = resolveGrade(FILTERS.find((f) => f.id === fId), S.filter !== "original" ? S.intensity : 1, S.adj);
      grade.beauty = Math.max(grade.beauty, S.retouch.on ? S.retouch.smooth : 0, eff && eff.beauty || 0);
      const look = currentLook(eff);
      let Puv = null;
      if (face.result && needsFace(eff)) {
        Puv = face.result.map((p) => {
          let x = (p.x - crop[0]) / crop[2];
          const y = (p.y - crop[1]) / crop[3];
          if (mirror) x = 1 - x;
          return { x, y };
        });
      }
      const warps = Puv ? buildWarps(Puv, look, W, H, warpBuf) : EMPTY_WARPS;
      const bid = bgId(eff);
      let bgMode = 0;
      if (bid === "blur") bgMode = 1;
      else if (bid === "studio") bgMode = 3;
      else if (bid !== "none") {
        bgMode = 2;
        if (bid === "custom") {
          if (S.bgCustom) {
            const key = "custom" + S.bgCustom.src.length + W + "x" + H;
            if (engine.bgKey !== key) {
              const c = document.createElement("canvas");
              c.width = W / 2;
              c.height = H / 2;
              const k = Math.max(c.width / S.bgCustom.width, c.height / S.bgCustom.height);
              c.getContext("2d").drawImage(S.bgCustom, (c.width - S.bgCustom.width * k) / 2, (c.height - S.bgCustom.height * k) / 2, S.bgCustom.width * k, S.bgCustom.height * k);
              engine.setBackground(key, c);
            }
          } else bgMode = 0;
        } else {
          const key = bid + W + "x" + H;
          if (engine.bgKey !== key) engine.setBackground(key, makeBackground(bid, W, H, assets));
        }
      }
      engine.setSize(W, H);
      engine.setMask((bgMode || eff && eff.hair) && seg.result ? seg.result : null);
      if (bgMode && !seg.result) bgMode = 0;
      const fObj = FILTERS.find((f) => f.id === fId);
      const sty = eff && eff.style || fObj && fObj.style || null;
      const style = sty ? { id: STYLES[sty.id] || 0, amt: sty.amt } : null;
      let hair = null;
      if (eff && eff.hair && Puv && seg.result) {
        const n = parseInt(eff.hair.slice(1), 16);
        const top = Puv[10], chin = Puv[152], a = Puv[234], b = Puv[454];
        hair = {
          rgb: [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255],
          a: 0.85,
          ell: [(top.x + chin.x) / 2, (top.y + chin.y) / 2 + (chin.y - top.y) * 0.04, Math.abs(b.x - a.x) * 0.55, Math.abs(chin.y - top.y) * 0.56],
          chin: chin.y
        };
      }
      engine.render(src, crop, mirror, grade, bgMode, now, warps, style, hair);
      ctx.drawImage(engine.canvas, 0, 0, W, H);
      if (Puv) {
        const asp = W / H;
        const Ppx = screenPoints(Puv, warps, asp).map((p) => ({ x: p.x * W, y: p.y * H }));
        drawLook(ctx, Ppx, look);
        if (eff && eff.glam) drawGlam(ctx, Ppx, eff.glam);
        if (eff && eff.circle) drawCircle(ctx, Ppx, eff.circle, now);
        if (eff && eff.ar) drawEffect(ctx, eff.ar, Ppx, now, fxState);
        if (eff && eff.acc) drawAccessories(ctx, eff.acc, Ppx, now);
      } else if (live && needsFace() && face.ready && S.sourceKind === "camera" && now - (S.lastFaceHint || 0) > 6e3 && eff && (eff.ar || eff.acc)) {
        S.lastFaceHint = now;
        toast(t.faceHint, 1800);
      }
      if (eff && eff.light) drawLight(ctx, eff.light, now);
      if (eff && eff.particles) particles(eff.particles).draw(ctx, now);
      if (eff && eff.game && live) {
        const g = gameFor(eff);
        g.draw(ctx, Puv ? screenPoints(Puv, warps, W / H).map((p) => ({ x: p.x * W, y: p.y * H })) : null, now);
      } else if (eff && eff.game && Puv && S.game && S.game.eff === eff.id) S.game.g.draw(ctx, screenPoints(Puv, warps, W / H).map((p) => ({ x: p.x * W, y: p.y * H })), now);
      if (eff && eff.special) drawSpecialFrame(ctx, eff.special, now, { brand: eff, logo: brandLogos[eff.id] });
      stickersAndFrame(ctx);
    }
    function gameFor(eff) {
      if (!S.game || S.game.eff !== eff.id) {
        const [kind, set] = eff.game.split(":");
        S.game = { eff: eff.id, g: kind === "coins" ? new CoinCatch() : new ForeheadGame(FOREHEAD_SETS[set] || FOREHEAD_SETS.bruno) };
      }
      return S.game.g;
    }
    function stickersAndFrame(ctx) {
      const op = { assets, lang: o.lang };
      S.stickers.forEach((s2) => drawSticker(ctx, s2, op));
      drawFrame(ctx, S.frame, { assets, lang: o.lang, info: o.info, qr: S.qr });
    }
    function drawLayout(ctx, W, H) {
      if (!S.layout) return;
      const cells = S.layout.cells;
      ctx.save();
      cells.forEach(([x, y, w, hh], i) => {
        const r = [x * W, y * H, w * W, hh * H];
        if (S.shots[i]) ctx.drawImage(S.shots[i], r[0], r[1], r[2], r[3]);
        else if (i !== S.shots.length) {
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillRect(...r);
        }
      });
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 4;
      cells.forEach(([x, y, w, hh]) => ctx.strokeRect(x * W, y * H, w * W, hh * H));
      const cur = cells[S.shots.length];
      if (cur) {
        ctx.strokeStyle = "#FF7000";
        ctx.lineWidth = 8;
        ctx.strokeRect(cur[0] * W + 4, cur[1] * H + 4, cur[2] * W - 8, cur[3] * H - 8);
      }
      ctx.restore();
    }
    let raf = 0;
    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (S.screen !== "camera" || review.classList.contains("open")) return;
      const [W, H] = outSize();
      if (S.boomPlay) {
        S.boomPlay(now);
      } else if (S.layout) {
        const lc = S.layoutCanvas || (S.layoutCanvas = document.createElement("canvas"));
        if (lc.width !== W || lc.height !== H) {
          lc.width = W;
          lc.height = H;
        }
        renderTo(lc.getContext("2d"), W, H, now);
        vctx.fillStyle = "#000";
        vctx.fillRect(0, 0, W, H);
        const cur = S.layout.cells[S.shots.length];
        if (cur) {
          const cw = cur[2] * W, ch = cur[3] * H, k = Math.max(cw / W, ch / H);
          vctx.save();
          vctx.beginPath();
          vctx.rect(cur[0] * W, cur[1] * H, cw, ch);
          vctx.clip();
          vctx.drawImage(lc, cur[0] * W + (cw - W * k) / 2, cur[1] * H + (ch - H * k) / 2, W * k, H * k);
          vctx.restore();
        }
        drawLayout(vctx, W, H);
      } else renderTo(vctx, W, H, now);
      if (!S.thumbsDone && !S.recording && !S.live && S.source && (face.result || now - (S.sourceAt || now) > 3e3)) {
        S.thumbsDone = true;
        previewCache.clear();
        if (effectPreviews(carItems)) {
          const sl = car.scrollLeft;
          buildCarousel();
          car.scrollLeft = sl;
          setEffect(S.effect, false);
        }
      }
      if (!S.sourceAt && S.source) S.sourceAt = now;
      if (S.source && (S.sourceKind === "camera" || S.sourceKind === "video" || S.sourceKind === "image")) {
        if ((needsFace() || !S.thumbsDone) && face.ready) face.tick(S.source);
        if (needsSeg() && seg.ready) seg.tick(S.source);
      }
      if (S.recording) {
        const el = (now - S.recording.t0) / 1e3;
        recEl.querySelector("span").textContent = fmt(el);
        const max = S.recording.max;
        ringC.style.strokeDashoffset = String(264 * (1 - Math.min(1, el / max)));
        if (el >= max) stopRecording();
      } else if (S.live) {
        recEl.querySelector("span").textContent = `${t.liveNow} ${fmt((now - S.live.t0) / 1e3)}`;
      }
    }
    raf = requestAnimationFrame(loop);
    function renderPhotoCanvas() {
      const [W, H] = outSize();
      const k = 1.5;
      const c = document.createElement("canvas");
      c.width = W * k;
      c.height = H * k;
      renderTo(c.getContext("2d"), c.width, c.height, performance.now(), { live: false });
      return c;
    }
    const toBlob = (c, type = "image/jpeg", q = 0.92) => new Promise((r) => c.toBlob(r, type, q));
    async function frontFlash() {
      if (!(S.flash && S.facing === "user" && S.sourceKind === "camera")) return;
      flashEl.style.opacity = "1";
      await new Promise((r) => setTimeout(r, 260));
    }
    async function countdown() {
      if (!S.timer) return true;
      for (let i = S.timer; i > 0; i--) {
        if (S.destroyed) return false;
        countEl.textContent = i;
        await new Promise((r) => setTimeout(r, 1e3));
      }
      countEl.textContent = "";
      return true;
    }
    async function takePhoto() {
      if (S.busy) return;
      S.busy = true;
      try {
        if (!await countdown()) return;
        await frontFlash();
        if (S.layout && S.capMode === "photo") {
          const big = renderPhotoCanvas();
          const [x, y, w, hh] = S.layout.cells[S.shots.length];
          const c2 = document.createElement("canvas");
          c2.width = Math.round(w * big.width);
          c2.height = Math.round(hh * big.height);
          const k = Math.max(c2.width / big.width, c2.height / big.height);
          c2.getContext("2d").drawImage(big, (c2.width - big.width * k) / 2, (c2.height - big.height * k) / 2, big.width * k, big.height * k);
          S.shots.push(c2);
          flashEl.style.opacity = "0";
          if (S.shots.length < S.layout.cells.length) return;
          const out = document.createElement("canvas");
          out.width = big.width;
          out.height = big.height;
          const octx = out.getContext("2d");
          S.layout.cells.forEach(([cx, cy, cw, ch], i) => octx.drawImage(S.shots[i], cx * out.width, cy * out.height, cw * out.width, ch * out.height));
          octx.strokeStyle = "#FFFFFF";
          octx.lineWidth = 6;
          S.layout.cells.forEach(([cx, cy, cw, ch]) => octx.strokeRect(cx * out.width, cy * out.height, cw * out.width, ch * out.height));
          const blob2 = await toBlob(out);
          S.shots = [];
          showReview({ blob: blob2, type: "photo", mime: "image/jpeg", width: out.width, height: out.height, layout: S.layout.id });
          return;
        }
        const c = renderPhotoCanvas();
        flashEl.style.opacity = "0";
        const blob = await toBlob(c);
        showReview({ blob, type: "photo", mime: "image/jpeg", width: c.width, height: c.height });
      } finally {
        S.busy = false;
        flashEl.style.opacity = "0";
      }
    }
    let actx = null;
    const mediaNodes = /* @__PURE__ */ new WeakMap();
    let micStream = null;
    function audioCtx() {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        actx = AC ? new AC() : null;
      }
      if (actx && actx.state === "suspended") actx.resume();
      return actx;
    }
    function nodeFor(el) {
      if (!mediaNodes.has(el)) mediaNodes.set(el, actx.createMediaElementSource(el));
      return mediaNodes.get(el);
    }
    async function buildAudio(withMic) {
      const ac = audioCtx();
      if (!ac) return null;
      const dest = ac.createMediaStreamDestination();
      let any = false;
      if (S.sourceKind === "video" && S.source) {
        S.source.muted = false;
        const n = nodeFor(S.source);
        n.connect(dest);
        n.connect(ac.destination);
        any = true;
      } else if (withMic) {
        try {
          if (!micStream || micStream.getTracks().some((x) => x.readyState === "ended")) micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          ac.createMediaStreamSource(micStream).connect(dest);
          any = true;
        } catch (e) {
          toast(t.noMic, 2600);
        }
      }
      if (S.sound && S.sound.el) {
        const el = S.sound.el;
        el.currentTime = 0;
        const n = nodeFor(el);
        n.connect(dest);
        n.connect(ac.destination);
        el.play().catch(() => {
        });
        any = true;
      }
      return any ? dest.stream : null;
    }
    async function startRecording(maxSec) {
      if (S.recording || S.busy) return;
      const mime = pickMime();
      if (mime == null || !view.captureStream) {
        toast(bcTr(o.lang, "Video recording is not supported here", "Este dispositivo no permite grabar video aqu\xED"));
        return;
      }
      S.busy = true;
      if (!await countdown()) {
        S.busy = false;
        return;
      }
      if (S.sourceKind === "video") {
        S.source.currentTime = 0;
        S.source.loop = false;
        await S.source.play().catch(() => {
        });
        maxSec = Math.min(maxSec || 600, (S.source.duration || 60) + 0.2);
      }
      const vs = view.captureStream(30);
      const as = await buildAudio(true);
      const tracks = [...vs.getVideoTracks(), ...as ? as.getAudioTracks() : []];
      const stream = new MediaStream(tracks);
      let rec;
      try {
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : void 0);
      } catch (e) {
        rec = new MediaRecorder(stream);
      }
      const chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || mime || "video/webm";
        const blob = new Blob(chunks, { type });
        const dur = (performance.now() - S.recording.t0) / 1e3;
        tracks.forEach((x) => x.stop());
        if (S.sound && S.sound.el) S.sound.el.pause();
        if (S.sourceKind === "video" && S.source) {
          S.source.loop = true;
          S.source.muted = true;
          S.source.play().catch(() => {
          });
        }
        S.recording = null;
        updateShutter();
        recEl.classList.remove("show");
        ringC.style.strokeDashoffset = "264";
        showReview({ blob, type: "video", mime: type, width: view.width, height: view.height, duration: dur });
      };
      rec.start(1e3);
      S.recording = { rec, t0: performance.now(), max: maxSec || 60 };
      S.busy = false;
      recEl.classList.add("show");
      updateShutter();
      if (S.sourceKind === "video") S.source.onended = () => stopRecording();
    }
    function stopRecording() {
      if (!S.recording) return;
      if (S.recording.rec.state !== "inactive") S.recording.rec.stop();
    }
    async function boomerang() {
      if (S.busy || !view.captureStream || pickMime() == null) {
        if (!view.captureStream) toast(bcTr(o.lang, "Not supported here", "No disponible aqu\xED"));
        return;
      }
      S.busy = true;
      if (!await countdown()) {
        S.busy = false;
        return;
      }
      const W = view.width, H = view.height, frames = [];
      recEl.classList.add("show");
      recEl.querySelector("span").textContent = "Boomerang";
      const t0 = performance.now();
      await new Promise((resolve) => {
        const grab = () => {
          const c = document.createElement("canvas");
          c.width = W;
          c.height = H;
          c.getContext("2d").drawImage(view, 0, 0);
          frames.push(c);
          if (performance.now() - t0 < 1500 && frames.length < 48) setTimeout(grab, 1e3 / 30);
          else resolve();
        };
        grab();
      });
      toast(bcTr(o.lang, "Making your Boomerang\u2026", "Creando tu Boomerang\u2026"), 4e3);
      const seq = [...frames, ...frames.slice(1, -1).reverse()];
      const total = seq.length * 3;
      const mime = pickMime();
      const vs = view.captureStream(30);
      const rec = new MediaRecorder(vs, mime ? { mimeType: mime } : void 0);
      const chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      let i = 0, last = 0;
      await new Promise((resolve) => {
        rec.onstop = resolve;
        rec.start(500);
        S.boomPlay = (now) => {
          if (now - last < 1e3 / 30) return;
          last = now;
          if (i >= total) {
            S.boomPlay = null;
            rec.stop();
            return;
          }
          vctx.drawImage(seq[i % seq.length], 0, 0);
          i++;
        };
      });
      vs.getTracks().forEach((x) => x.stop());
      recEl.classList.remove("show");
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "video/webm" });
      S.busy = false;
      showReview({ blob, type: "video", mime: blob.type, width: W, height: H, duration: total / 30, boomerang: true });
    }
    async function startLive() {
      if (S.live || !view.captureStream) return;
      const vs = view.captureStream(30);
      const as = await buildAudio(true);
      const stream = new MediaStream([...vs.getVideoTracks(), ...as ? as.getAudioTracks() : []]);
      S.live = { stream, t0: performance.now() };
      recEl.classList.add("show");
      updateShutter();
      buildModes();
      if (o.onLiveStart) o.onLiveStart(stream, { stop: endLive });
    }
    function endLive() {
      if (!S.live) return;
      S.live.stream.getTracks().forEach((x) => x.stop());
      S.live = null;
      recEl.classList.remove("show");
      updateShutter();
      buildModes();
      if (o.onLiveEnd) o.onLiveEnd();
    }
    let pending = null;
    function showReview(res) {
      pending = { ...res, meta: { effect: S.effect && S.effect.id, filter: S.filter, frame: S.frame, stickers: S.stickers.length, mode: o.mode, capMode: S.capMode, sound: S.sound && S.sound.title } };
      const media = review.querySelector(".bc-media");
      const url = URL.createObjectURL(res.blob);
      pending.url = url;
      media.innerHTML = res.type === "photo" ? `<img src="${url}" alt="">` : `<video src="${url}" autoplay loop playsinline controls></video>`;
      review.classList.add("open");
    }
    function closeReview() {
      const media = review.querySelector(".bc-media");
      const v = media.querySelector("video");
      if (v) v.pause();
      media.innerHTML = "";
      if (pending && pending.url) setTimeout(() => URL.revokeObjectURL(pending.url), 1e3);
      review.classList.remove("open");
    }
    function setSound(snd) {
      if (S.sound && S.sound.el) S.sound.el.pause();
      S.sound = snd ? { ...snd, el: Object.assign(new Audio(snd.url), { crossOrigin: "anonymous", loop: true }) } : null;
      soundBtn.classList.toggle("has", !!S.sound);
      soundBtn.querySelector("span").textContent = S.sound ? S.sound.title : bcTr(o.lang, "Add sound", "Agregar sonido");
    }
    async function pickSound() {
      if (o.pickSound) {
        try {
          const s2 = await o.pickSound();
          if (s2) setSound(s2);
        } catch (e) {
        }
      } else fileSound.click();
    }
    function grid(items, render, onPick, cols = 4) {
      const g = h("div", "bc-sgrid");
      g.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
      g.innerHTML = items.map((it, i) => `<button class="bc-sgi${render(it).on ? " on" : ""}" data-i="${i}">${render(it).html}<span>${esc(render(it).label)}</span></button>`).join("");
      g.addEventListener("click", (e) => {
        const b = e.target.closest(".bc-sgi");
        if (b) {
          onPick(items[+b.dataset.i]);
          closeSheet();
        }
      });
      return g;
    }
    function openEffectsPanel(tab = "popular") {
      effectPreviews();
      const box = h("div", "bc-fxpanel");
      const tabs = [
        { id: "none", icon: ICONS.none, label: bcTr(o.lang, "None", "Ninguno") },
        { id: "search", icon: ICONS.search, label: bcTr(o.lang, "Search", "Buscar") },
        { id: "recent", icon: ICONS.undo, label: bcTr(o.lang, "Recent", "Recientes") },
        { id: "saved", icon: ICONS.bookmark, label: bcTr(o.lang, "Favorites", "Favoritos") },
        ...EFFECT_CATS.filter((c) => ALL.some((e) => e.cats.includes(c.id))).map((c) => ({ id: c.id, label: L(c) }))
      ];
      box.innerHTML = `<div class="bc-fxtabs">${tabs.map((x) => `<button data-t="${x.id}" aria-label="${esc(x.label)}">${x.icon || esc(x.label)}</button>`).join("")}</div>
      <input class="bc-fxsearch" type="search" placeholder="${bcTr(o.lang, "Search effects", "Buscar efectos")}" hidden><div class="bc-fxgrid"></div>`;
      const gridEl = box.querySelector(".bc-fxgrid"), search = box.querySelector(".bc-fxsearch");
      function show(id) {
        if (id === "none") {
          setEffect(null);
          closeSheet();
          return;
        }
        box.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === id));
        search.hidden = id !== "search";
        let list;
        if (id === "search") {
          const q = search.value.trim().toLowerCase();
          list = ALL.filter((e) => !q || L(e).toLowerCase().includes(q) || e.id.includes(q));
          setTimeout(() => search.focus(), 50);
        } else if (id === "saved") list = ALL.filter((e) => S.favs.has(e.id));
        else if (id === "recent") list = S.recent.map((x) => ALL.find((e) => e.id === x)).filter(Boolean);
        else list = ALL.filter((e) => e.cats.includes(id));
        gridEl.innerHTML = list.length ? list.map((e) => `<button class="bc-fxi${S.effect === e ? " on" : ""}" data-id="${e.id}">${thumbFor(e, true)}${e.cats.includes("nuevo") ? '<em class="bc-new"></em>' : ""}<span>${esc(L(e))}</span></button>`).join("") : `<p class="bc-empty">${id === "saved" ? bcTr(o.lang, "Effects you save appear here", "Aqu\xED aparecen los efectos que guardes") : id === "recent" ? bcTr(o.lang, "Effects you use appear here", "Aqu\xED aparecen los efectos que uses") : bcTr(o.lang, "No results", "Sin resultados")}</p>`;
      }
      box.querySelector(".bc-fxtabs").addEventListener("click", (e) => {
        const b = e.target.closest("[data-t]");
        if (b) show(b.dataset.t);
      });
      search.addEventListener("input", () => show("search"));
      gridEl.addEventListener("click", (e) => {
        const b = e.target.closest(".bc-fxi");
        if (!b) return;
        setEffect(ALL.find((x) => x.id === b.dataset.id));
        closeSheet();
      });
      openSheet("", box);
      show(tab);
    }
    let thumbEngine = null;
    function filterThumbs() {
      const src = S.source;
      if (!src || !(src.videoWidth || src.naturalWidth)) return FILTERS.map(() => "");
      try {
        thumbEngine = thumbEngine || new FilterEngine();
      } catch (e) {
        return FILTERS.map(() => "");
      }
      const sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
      const crop = coverCrop(sw, sh, 96, 96, 1.2);
      return FILTERS.map((f) => {
        thumbEngine.setSize(96, 96);
        const c = thumbEngine.render(src, crop, S.facing === "user" && S.sourceKind === "camera", resolveGrade(f, 1, {}), 0, 0, EMPTY_WARPS);
        return c.toDataURL("image/jpeg", 0.8);
      });
    }
    function openFilters() {
      const urls = filterThumbs();
      openSheet(t.tabs.filters, grid(
        FILTERS,
        (f) => ({ on: S.filter === f.id, label: L(f), html: `<span class="bc-round">${urls[FILTERS.indexOf(f)] ? `<img src="${urls[FILTERS.indexOf(f)]}" alt="">` : ""}</span>` }),
        (f) => {
          S.filter = f.id;
          S.intensity = 1;
          intensInput.value = 100;
          setRangeFill(intensInput);
          buildRail();
          if (f.id !== "original") showIntensity();
        }
      ));
    }
    let intensTimer;
    function showIntensity() {
      intens.classList.add("show");
      clearTimeout(intensTimer);
      intensTimer = setTimeout(() => intens.classList.remove("show"), 4e3);
    }
    intensInput.addEventListener("input", () => {
      S.intensity = intensInput.value / 100;
      setRangeFill(intensInput);
      showIntensity();
    });
    function sliderRows(defs, obj, onChange) {
      const box = h("div", "");
      box.innerHTML = defs.map((d) => `<label class="bc-adj"><span>${esc(L(d))}</span><input type="range" min="${d.min * 100}" max="${d.max * 100}" value="${Math.round((obj[d.id] || 0) * 100)}" data-id="${d.id}"><output>${Math.round((obj[d.id] || 0) * 100)}</output></label>`).join("");
      box.querySelectorAll("input").forEach((inp) => {
        setRangeFill(inp);
        inp.addEventListener("input", () => {
          obj[inp.dataset.id] = inp.value / 100;
          inp.nextElementSibling.textContent = inp.value;
          setRangeFill(inp);
          onChange && onChange();
        });
      });
      return box;
    }
    function openAdjust() {
      const box = h("div", "");
      box.appendChild(sliderRows(ADJUSTMENTS, S.adj));
      const reset = h("button", "bc-secondary bc-glass", t.reset);
      reset.style.marginTop = "10px";
      reset.addEventListener("click", () => {
        S.adj = {};
        closeSheet();
      });
      box.appendChild(reset);
      openSheet(t.adjustTitle, box);
    }
    function openRetouch() {
      const box = h("div", "");
      const tog = h("div", "bc-chiprow", `<button class="bc-chip${S.retouch.on ? " on" : ""}" data-v="1">${bcTr(o.lang, "On", "Activado")}</button><button class="bc-chip${!S.retouch.on ? " on" : ""}" data-v="0">${bcTr(o.lang, "Off", "Apagado")}</button>`);
      tog.addEventListener("click", (e) => {
        const b = e.target.closest("[data-v]");
        if (!b) return;
        S.retouch.on = b.dataset.v === "1";
        persist();
        buildRail();
        ensureVision();
        closeSheet();
      });
      box.appendChild(tog);
      const defs = [
        { id: "smooth", es: "Suavizar piel", en: "Smooth skin", min: 0, max: 1 },
        { id: "slim", es: "Afinar rostro", en: "Slim face", min: 0, max: 1 },
        { id: "eyes", es: "Ojos", en: "Eyes", min: 0, max: 1 },
        { id: "lips", es: "Labios", en: "Lips", min: 0, max: 1 },
        { id: "blush", es: "Rubor", en: "Blush", min: 0, max: 1 }
      ];
      box.appendChild(sliderRows(defs, S.retouch, () => {
        S.retouch.on = true;
        persist();
        ensureVision();
      }));
      const reset = h("button", "bc-secondary bc-glass", t.reset);
      reset.style.marginTop = "10px";
      reset.addEventListener("click", () => {
        S.retouch = { ...DEFAULT_RETOUCH };
        persist();
        buildRail();
        closeSheet();
      });
      box.appendChild(reset);
      openSheet(bcTr(o.lang, "Retouch", "Retocar"), box);
    }
    function previewCanvas(draw) {
      const c = document.createElement("canvas");
      c.width = 180;
      c.height = 320;
      const ctx = c.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, 0, 320);
      g.addColorStop(0, "#6B6B70");
      g.addColorStop(1, "#2A2A2C");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 180, 320);
      draw(ctx);
      return c.toDataURL("image/png");
    }
    function openFrames() {
      const urls = FRAMES.map((f) => previewCanvas((ctx) => drawFrame(ctx, f.id, { assets, lang: o.lang, info: o.info, qr: S.qr })));
      openSheet(t.tabs.frames, grid(FRAMES, (f) => ({ on: S.frame === f.id, label: L(f), html: `<img class="bc-tall" src="${urls[FRAMES.indexOf(f)]}" alt="">` }), (f) => {
        S.frame = f.id;
        buildRail();
      }, 3));
    }
    function openStickers() {
      const list = STICKERS.filter((s2) => s2.id !== "mascot" || assets.mascot);
      const urls = list.map((s2) => {
        const c = document.createElement("canvas");
        c.width = 160;
        c.height = 160;
        drawSticker(c.getContext("2d"), { kind: s2.id, x: 0.5, y: 0.5, scale: s2.id === "logo" || s2.id === "fecha" || s2.id === "hora" || s2.id === "texto" ? 1.6 : 1.6, rot: 0, text: "Aa" }, { assets, lang: o.lang });
        return c.toDataURL("image/png");
      });
      openSheet(t.tabs.stickers, grid(list, (s2) => ({ on: false, label: L(s2), html: `<span class="bc-sq"><img src="${urls[list.indexOf(s2)]}" alt=""></span>` }), (s2) => {
        if (s2.id === "texto") {
          setTimeout(() => openTextSheet("sticker"), 300);
          return;
        }
        S.stickers.push({ kind: s2.id, x: 0.5, y: 0.42, scale: 1, rot: 0 });
      }));
    }
    function openTextSheet(kind, sticker) {
      const box = h("div", "");
      const ta = h("textarea");
      ta.placeholder = t.textPh;
      ta.maxLength = 160;
      ta.value = sticker ? sticker.text || "" : kind === "card" ? S.text.value : "";
      box.appendChild(ta);
      let style = sticker ? sticker.style || 0 : 0;
      if (kind === "sticker") {
        const row = h("div", "bc-chiprow", [bcTr(o.lang, "White", "Blanco"), bcTr(o.lang, "Orange", "Naranja"), bcTr(o.lang, "Label", "Etiqueta")].map((l, i) => `<button class="bc-chip${i === style ? " on" : ""}" data-s="${i}">${l}</button>`).join(""));
        row.addEventListener("click", (e) => {
          const b = e.target.closest("[data-s]");
          if (!b) return;
          style = +b.dataset.s;
          row.querySelectorAll(".bc-chip").forEach((c) => c.classList.toggle("on", c === b));
        });
        box.appendChild(row);
      }
      const done = h("button", "bc-primary", t.done);
      done.addEventListener("click", () => {
        const v = ta.value.trim();
        if (kind === "card") S.text.value = v;
        else if (sticker) {
          if (v) {
            sticker.text = v;
            sticker.style = style;
          } else S.stickers = S.stickers.filter((s2) => s2 !== sticker);
        } else if (v) S.stickers.push({ kind: "texto", x: 0.5, y: 0.4, scale: 1, rot: 0, text: v, style });
        closeSheet();
      });
      box.appendChild(done);
      openSheet(t.textTitle, box);
      setTimeout(() => ta.focus(), 250);
    }
    function openLayouts() {
      const thumb = (l) => {
        const cells = l.cells.length ? l.cells : [[0, 0, 1, 1]];
        return `<svg viewBox="0 0 36 64" class="bc-lay">${cells.map(([x, y, w, hh]) => `<rect x="${x * 36 + 1}" y="${y * 64 + 1}" width="${w * 36 - 2}" height="${hh * 64 - 2}" rx="2"/>`).join("")}</svg>`;
      };
      openSheet(bcTr(o.lang, "Layout", "Dise\xF1o"), grid(LAYOUTS, (l) => ({ on: (S.layout ? S.layout.id : "none") === l.id, label: L(l), html: thumb(l) }), (l) => {
        S.layout = l.cells.length ? l : null;
        S.shots = [];
        if (S.layout && S.capMode !== "photo") setCapMode("photo");
        buildRail();
      }, 3));
    }
    async function act(a, el) {
      switch (a) {
        case "close":
          if (o.onCloseRequest) { o.onCloseRequest(); break; }
          destroy();
          if (o.onClose) o.onClose();
          break;
        case "pick":
          if (o.pickMedia) {
            try {
              const it = await o.pickMedia();
              if (it) openMedia(it);
            } catch (e) {
            }
          } else filePick.click();
          break;
        case "multi":
          create.classList.toggle("multi");
          S.selected.clear();
          if (create.classList.contains("multi") && !S.picks.length && !o.listGallery) fileMulti.click();
          renderGallery();
          break;
        case "multi-next": {
          const items = [...S.selected].map((i) => S.picks[i]).filter(Boolean);
          if (!items.length) return;
          if (o.onPickMultiple) o.onPickMultiple(items);
          else if (o.onCapture) o.onCapture({ type: "multi", items, meta: { mode: o.mode } });
          break;
        }
        case "to-camera":
          goScreen("camera");
          break;
        case "to-gallery":
          if (o.mode === "live") return;
          if (S.recording) return;
          goScreen("create");
          if (!S.picks.length && !o.listGallery) filePick.click();
          break;
        case "back-cam":
          $(".bc-back").classList.remove("show");
          startCamera();
          break;
        case "sc-text":
          goScreen("camera");
          setCapMode("text");
          break;
        case "sc-music":
          goScreen("camera");
          pickSound();
          break;
        case "sc-boom":
          goScreen("camera");
          setCapMode("boomerang");
          break;
        case "sc-layout":
          goScreen("camera");
          setCapMode("photo");
          openLayouts();
          break;
        case "flip":
          S.facing = S.facing === "user" ? "environment" : "user";
          if (S.sourceKind === "camera" || S.sourceKind === "none") startCamera();
          break;
        case "flash":
          S.flash = !S.flash;
          applyTorch();
          buildRail();
          break;
        case "timer":
          S.timer = S.timer === 0 ? 3 : S.timer === 3 ? 10 : 0;
          buildRail();
          break;
        case "grid":
          S.grid = !S.grid;
          $(".bc-grid").classList.toggle("on", S.grid);
          buildRail();
          break;
        case "ratio": {
          const ks = Object.keys(RATIOS);
          S.ratio = ks[(ks.indexOf(S.ratio) + 1) % ks.length];
          fit();
          buildRail();
          break;
        }
        case "layout":
          openLayouts();
          break;
        case "retouch":
          openRetouch();
          break;
        case "filters":
          openFilters();
          break;
        case "frames":
          openFrames();
          break;
        case "stickers":
          openStickers();
          break;
        case "adjust":
          openAdjust();
          break;
        case "more":
          S.railOpen = !S.railOpen;
          buildRail();
          break;
        case "text-bg":
          S.text.bg++;
          break;
        case "sound":
          pickSound();
          break;
        case "sound-x":
          setSound(null);
          break;
        case "effects":
          openEffectsPanel();
          break;
        case "clear-effect":
          setEffect(null);
          break;
        case "fav": {
          if (!S.effect) {
            openEffectsPanel("saved");
            return;
          }
          const id = S.effect.id;
          if (S.favs.has(id)) S.favs.delete(id);
          else {
            S.favs.add(id);
            toast(bcTr(o.lang, "Saved to your effects", "Guardado en tus efectos"));
          }
          persist();
          setEffect(S.effect, false);
          break;
        }
        case "retake":
          closeReview();
          break;
        case "save":
          if (pending) {
            if (o.onSave) o.onSave(pending);
            else {
              const a2 = document.createElement("a");
              a2.href = pending.url;
              a2.download = `BRUNO-${Date.now()}.${pending.type === "photo" ? "jpg" : pending.mime.includes("mp4") ? "mp4" : "webm"}`;
              a2.click();
            }
          }
          break;
        case "use":
          if (pending && o.onCapture) {
            const { blob, type, mime, width, height, duration, meta } = pending;
            o.onCapture({ blob, type, mime, width, height, duration, meta });
          }
          closeReview();
          break;
        default:
          break;
      }
    }
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]");
      if (b && root.contains(b)) {
        e.stopPropagation();
        act(b.dataset.a, b);
      }
      const g = e.target.closest("[data-gi]");
      if (g) {
        const i = +g.dataset.gi;
        if (create.classList.contains("multi")) {
          if (S.selected.has(i)) S.selected.delete(i);
          else if (S.selected.size < 10) S.selected.add(i);
          renderGallery();
        } else openMedia(S.picks[i]);
      }
    });
    let pressT = 0, holdTimer = null, held = false;
    shutter.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pressT = performance.now();
      held = false;
      if (S.capMode === "photo" && o.mode !== "bcard" && o.mode !== "live" && !S.layout && S.sourceKind !== "image") {
        holdTimer = setTimeout(() => {
          held = true;
          startRecording(60);
        }, 380);
      }
    });
    shutter.addEventListener("pointerup", () => {
      clearTimeout(holdTimer);
      if (held) {
        stopRecording();
        return;
      }
      if (performance.now() - pressT > 1200) return;
      if (o.mode === "live") {
        if (S.live) endLive();
        else startLive();
        return;
      }
      if (S.recording) {
        stopRecording();
        return;
      }
      const md = MODES.find((m) => m.id === S.capMode);
      if (S.capMode === "boomerang") boomerang();
      else if (md && md.video) startRecording(md.max);
      else takePhoto();
    });
    shutter.addEventListener("pointerleave", () => {
      clearTimeout(holdTimer);
      if (held) {
        held = false;
        stopRecording();
      }
    });
    const pts = /* @__PURE__ */ new Map();
    let drag = null, lastTap = 0;
    const toCanvas = (e) => {
      const r = view.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * view.width, y: (e.clientY - r.top) / r.height * view.height };
    };
    view.addEventListener("pointerdown", (e) => {
      view.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, toCanvas(e));
      const p = pts.get(e.pointerId);
      if (pts.size === 1) {
        const s2 = [...S.stickers].reverse().find((st) => stickerHit(st, p.x, p.y, view.width, view.height));
        drag = s2 ? { s: s2, start: p, x0: s2.x, y0: s2.y, moved: false } : { s: null, start: p, moved: false };
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y), a0 = Math.atan2(b.y - a.y, b.x - a.x);
        drag = { ...drag || {}, pinch: { d0, a0, scale0: drag && drag.s ? drag.s.scale : S.zoom, rot0: drag && drag.s ? drag.s.rot : 0 }, moved: true };
      }
    });
    view.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId) || !drag) return;
      pts.set(e.pointerId, toCanvas(e));
      if (drag.pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const k = Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch.d0;
        if (drag.s) {
          drag.s.scale = Math.max(0.3, Math.min(4, drag.pinch.scale0 * k));
          drag.s.rot = drag.pinch.rot0 + Math.atan2(b.y - a.y, b.x - a.x) - drag.pinch.a0;
        } else S.zoom = Math.max(1, Math.min(4, drag.pinch.scale0 * k));
        return;
      }
      const p = pts.get(e.pointerId);
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 8) drag.moved = true;
      if (drag.s) {
        drag.s.x = drag.x0 + (p.x - drag.start.x) / view.width;
        drag.s.y = drag.y0 + (p.y - drag.start.y) / view.height;
        trash.classList.add("show");
        trash.classList.toggle("hot", drag.s.y > 0.86 && Math.abs(drag.s.x - 0.5) < 0.18);
      }
    });
    const endPtr = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) return;
      if (drag && drag.s && trash.classList.contains("hot")) S.stickers = S.stickers.filter((s2) => s2 !== drag.s);
      trash.classList.remove("show", "hot");
      if (drag && !drag.moved) {
        const now = performance.now();
        if (drag.s && drag.s.kind === "texto" && now - lastTap < 320) openTextSheet("sticker", drag.s);
        else if (!drag.s && S.capMode === "text") openTextSheet("card");
        else if (!drag.s && S.effect && S.effect.game && S.game && now - lastTap >= 320) S.game.g.restart();
        else if (!drag.s && now - lastTap < 320 && S.sourceKind === "camera") act("flip");
        lastTap = now;
      }
      drag = null;
    };
    view.addEventListener("pointerup", endPtr);
    view.addEventListener("pointercancel", endPtr);
    setSound(null);
    buildModes();
    buildRail();
    buildCarousel();
    setEffect(null, false);
    updateShutter();
    renderGallery();
    setRangeFill(intensInput);
    if (o.mode === "live") cam.classList.add("live");
    goScreen(S.screen);
    if (S.screen === "create") {
      loadGalleryFromApp();
      if (o.autoPicker && !o.listGallery) setTimeout(() => act("pick"), 0);
    }
    function destroy() {
      if (S.destroyed) return;
      S.destroyed = true;
      cancelAnimationFrame(raf);
      if (S.recording) try {
        S.recording.rec.stop();
      } catch (e) {
      }
      endLive();
      stopCamera();
      if (micStream) micStream.getTracks().forEach((x) => x.stop());
      if (S.sound && S.sound.el) S.sound.el.pause();
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", fit);
      face.close();
      seg.close();
      if (engine) engine.destroy();
      if (thumbEngine) thumbEngine.destroy();
      if (actx) actx.close().catch(() => {
      });
      root.remove();
    }
    return {
      destroy,
      openCamera: () => goScreen("camera"),
      openGallery: () => goScreen("create"),
      setEffect: (id) => setEffect(ALL.find((e) => e.id === id) || null),
      getLiveStream: () => S.live ? S.live.stream : null,
      startLive: () => startLive(),
      endLive: () => endLive(),
      isLive: () => !!S.live
    };
  }
  return __toCommonJS(camera_exports);
})();
