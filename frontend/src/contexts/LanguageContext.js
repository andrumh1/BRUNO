import React, { createContext, useContext, useState, useEffect } from "react";
import enStrings from "@/i18n/en.json";

// Diccionarios planos (texto en español → traducción). en va en el bundle; pt y gn se cargan aparte (solo quien los usa los descarga).
const flatDictionaries = { en: enStrings };
const LAZY_DICTS = {
  pt: () => import(/* webpackChunkName: "i18n-pt" */ "@/i18n/pt.json"),
  gn: () => import(/* webpackChunkName: "i18n-gn" */ "@/i18n/gn.json"),
};
/** Carga el diccionario de un idioma (pt/gn) si aún no está; mientras tanto t() muestra el español original. */
export async function ensureDictionary(lang) {
  if (flatDictionaries[lang] || !LAZY_DICTS[lang]) return true;
  try { const m = await LAZY_DICTS[lang](); flatDictionaries[lang] = m.default || m; return true; } catch { return false; }
}

// Traducciones ES/EN
const translations = {
  es: {
    // Navegación
    nav: {
      explore: "Explorar",
      map: "Mapa",
      myPanel: "Mi Panel",
      login: "Iniciar Sesión",
      register: "Registrarse",
      logout: "Cerrar Sesión",
      pricing: "Precios",
      contact: "Contacto",
      help: "Ayuda",
    },
    // Feed
    feed: {
      title: "Explorar Tarjetas",
      subtitle: "Descubre tarjetas digitales de profesionales y negocios",
      searchPlaceholder: "Buscar tarjetas...",
      allTypes: "Todos",
      noResults: "No se encontraron tarjetas",
      views: "vistas",
      listView: "Lista",
      gridView: "Cuadrícula",
    },
    // Dashboard
    dashboard: {
      title: "Mi Panel",
      myCards: "Mis Tarjetas",
      createCard: "Crear Tarjeta",
      noCards: "Aún no tienes tarjetas",
      noCardsDesc: "Crea tu primera tarjeta digital y compártela con el mundo",
      edit: "Editar",
      view: "Ver",
      delete: "Eliminar",
      share: "Compartir",
      qrCode: "Código QR",
    },
    // Tarjetas
    cards: {
      types: {
        personal: "Personal",
        empresarial: "Empresarial",
        negocio: "Negocio",
        lugares: "Lugares",
        guardian: "Guardián",
        curriculum: "Curriculum",
        mascotas: "Mascotas",
      },
      typeDescriptions: {
        personal: "Tarjeta de presentación personal",
        empresarial: "Presentación corporativa",
        negocio: "Información de empresa o negocio",
        lugares: "Turismo, información, advertencias",
        guardian: "Para niños, ancianos o personas con necesidades especiales",
        curriculum: "Hoja de vida profesional",
        mascotas: "Para tu mascota: información de contacto si se pierde",
      },
    },
    // Crear/Editar tarjeta
    cardForm: {
      createTitle: "Crear Nueva Tarjeta",
      editTitle: "Editar Tarjeta",
      cardType: "Tipo de Tarjeta",
      selectType: "Selecciona el tipo de tarjeta",
      template: "Plantilla",
      selectTemplate: "Elige el diseño de tu tarjeta",
      images: "Imágenes",
      uploadImages: "Sube tu foto de perfil y banner",
      banner: "Banner",
      avatar: "Foto de Perfil",
      changeBanner: "Cambiar Banner",
      changePhoto: "Cambiar Foto",
      uploadBanner: "Click para subir banner",
      uploadPhoto: "Click para subir foto",
      uploading: "Subiendo...",
      recommended: "Recomendado",
      basicInfo: "Información Básica",
      title: "Nombre",
      subtitle: "Subtítulo",
      description: "Descripción",
      addDescription: "Agrega una descripción...",
      socialLinks: "Redes Sociales y Contacto",
      socialLinksDesc: "Agrega tus redes sociales, sitio web y formas de contacto",
      location: "Ubicación",
      locationDesc: "Agrega la ubicación de tu tarjeta (opcional)",
      colors: "Colores",
      backgroundColor: "Color de Fondo",
      textColor: "Color de Texto",
      privacy: "Privacidad",
      isPublic: "Tarjeta pública",
      isPublicDesc: "Cualquiera con el enlace puede ver esta tarjeta",
      feedVisibility: "Visibilidad en el Feed",
      showInFeed: "Mostrar en el Feed público",
      showInFeedDesc: "Si está desmarcado, solo se podrá acceder con el enlace directo",
      animation: "Animación",
      isAnimated: "Activar efecto dinámico",
      savedSuccess: "¡Tarjeta guardada exitosamente!",
      updateSuccess: "¡Tarjeta actualizada exitosamente!",
      isAnimatedDesc: "Aplica suaves movimientos tipo burbuja a la tarjeta",
      cancel: "Cancelar",
      create: "Crear Tarjeta",
      creating: "Creando...",
      save: "Guardar Cambios",
      saving: "Guardando...",
      preview: "Vista Previa",
      previewDesc: "Así se verá tu tarjeta",
    },
    // CURRICULUM específico
    curriculum: {
      experience: "Experiencia Laboral",
      addExperience: "Agregar Experiencia",
      education: "Educación",
      addEducation: "Agregar Educación",
      skills: "Habilidades",
      addSkill: "Agregar Habilidad",
      languages: "Idiomas",
      addLanguage: "Agregar Idioma",
      certifications: "Certificaciones",
      addCertification: "Agregar Certificación",
      documents: "Documentos",
      addDocument: "Agregar Documento",
      references: "Referencias Laborales",
      addReference: "Agregar Referencia",
      downloadPDF: "Descargar PDF",
      company: "Empresa",
      position: "Cargo",
      startDate: "Fecha de Inicio",
      endDate: "Fecha de Fin",
      current: "Actualmente",
      institution: "Institución",
      degree: "Título",
      level: "Nivel",
      native: "Nativo",
      fluent: "Fluido",
      intermediate: "Intermedio",
      basic: "Básico",
      referenceName: "Nombre del Contacto",
      referencePosition: "Cargo del Contacto",
      referenceCompany: "Empresa",
      referencePhone: "Teléfono",
      referenceEmail: "Email",
      referenceRelationship: "Relación",
    },
    // Campos específicos por tipo de perfil
    profileFields: {
      // EMPRESARIAL / Corporativo
      empresarial: {
        sectionTitle: "Información Corporativa",
        position: "Cargo / Puesto",
        department: "Departamento",
        employeeId: "ID de Empleado",
        officeLocation: "Ubicación de Oficina",
        directPhone: "Teléfono Directo",
        assistant: "Asistente",
        responsibilities: "Funciones Principales",
        addResponsibility: "Agregar Función",
      },
      // NEGOCIO / Empresa
      negocio: {
        sectionTitle: "Información del Negocio",
        businessType: "Tipo de Negocio",
        foundedYear: "Año de Fundación",
        employeeCount: "Número de Empleados",
        schedule: "Horario de Atención",
        services: "Servicios",
        addService: "Agregar Servicio",
        gallery: "Galería de Fotos",
        addPhoto: "Agregar Foto",
        googleReviews: "Reseñas de Google",
        googleMapsUrl: "URL de Google Maps",
        googlePlaceId: "ID de Google Place",
        websiteUrl: "Sitio Web",
        priceRange: "Rango de Precios",
      },
      // LUGARES
      lugares: {
        sectionTitle: "Información del Lugar",
        locationType: "Tipo de Lugar",
        attractions: "Atracciones",
        addAttraction: "Agregar Atracción",
        openingHours: "Horarios",
        admissionFee: "Costo de Entrada",
        accessibility: "Accesibilidad",
        warnings: "Advertencias",
        addWarning: "Agregar Advertencia",
        nearbyPlaces: "Lugares Cercanos",
        tours: "Tours Disponibles",
      },
      // GUARDIAN
      guardian: {
        sectionTitle: "Información de Guardián",
        personName: "Nombre de la Persona",
        relationship: "Relación",
        bloodType: "Tipo de Sangre",
        allergies: "Alergias",
        addAllergy: "Agregar Alergia",
        medications: "Medicamentos",
        addMedication: "Agregar Medicamento",
        medicalConditions: "Condiciones Médicas",
        emergencyContacts: "Contactos de Emergencia",
        addEmergencyContact: "Agregar Contacto",
        specialNeeds: "Necesidades Especiales",
        doctorInfo: "Información del Médico",
        insuranceInfo: "Información del Seguro",
      },
      // PERSONAL
      personal: {
        sectionTitle: "Información Personal",
        profession: "Profesión",
        company: "Empresa Actual",
        interests: "Intereses",
        addInterest: "Agregar Interés",
        portfolio: "Portafolio",
        availability: "Disponibilidad",
      },
      // MASCOTAS
      mascotas: {
        sectionTitle: "Información de la Mascota",
        petName: "Nombre de la Mascota",
        species: "Especie",
        breed: "Raza",
        age: "Edad",
        color: "Color",
        size: "Tamaño",
        identifyingMarks: "Marcas Distintivas",
        medicalInfo: "Información Médica",
        vaccinated: "Vacunado",
        sterilized: "Esterilizado",
        microchip: "Microchip",
        medicalConditions: "Condiciones Médicas",
        vetInfo: "Veterinario",
        ifLostTitle: "Si Encuentras a Esta Mascota",
        reward: "Recompensa",
        lostInstructions: "Instrucciones si se Pierde",
        ownerContacts: "Contactos del Dueño",
      },
    },
    // Visor de tarjeta
    cardView: {
      share: "Compartir",
      qrCode: "Código QR",
      connectWithMe: "Conecta conmigo",
      gallery: "Galería",
      notFound: "Tarjeta no encontrada",
      backHome: "Volver al inicio",
      loading: "Cargando tarjeta...",
      createMyCard: "Crear mi tarjeta BRUNO",
      createdWith: "Creado con",
      digitalCards: "Tarjetas digitales del futuro",
      downloadQR: "Descargar QR con Logo",
      permanentQR: "QR permanente - nunca cambia, solo actualiza la información de la tarjeta",
      linkCopied: "¡Enlace copiado al portapapeles!",
    },
    // Auth
    auth: {
      login: "Iniciar Sesión",
      register: "Registrarse",
      email: "Email",
      password: "Contraseña",
      name: "Nombre",
      confirmPassword: "Confirmar Contraseña",
      forgotPassword: "¿Olvidaste tu contraseña?",
      noAccount: "¿No tienes cuenta?",
      hasAccount: "¿Ya tienes cuenta?",
      orContinueWith: "O continúa con",
      loginWithGoogle: "Iniciar sesión con Google",
      registerWithGoogle: "Registrarse con Google",
    },
    // Precios
    pricing: {
      title: "Planes para cada necesidad",
      subtitle: "Desde individuos hasta grandes empresas. Encuentra el plan perfecto para ti.",
      free: "Gratis",
      forever: "siempre",
      month: "/mes",
      startFree: "Comenzar Gratis",
      startTrial: "Empezar Prueba",
      contactSales: "Contactar Ventas",
      mostPopular: "Más Popular",
      compareFeatures: "Compara características",
      faq: "Preguntas Frecuentes sobre Planes",
      customPlan: "¿Necesitas un plan personalizado?",
      customPlanDesc: "Para empresas con necesidades específicas, creamos un plan a tu medida",
      talkToSales: "Hablar con Ventas",
    },
    // Editor de imágenes
    imageEditor: {
      title: "Editar Imagen",
      crop: "Recortar",
      rotate: "Rotar",
      flip: "Voltear",
      brightness: "Brillo",
      contrast: "Contraste",
      apply: "Aplicar",
      cancel: "Cancelar",
      rotateLeft: "Rotar Izquierda",
      rotateRight: "Rotar Derecha",
      flipHorizontal: "Voltear Horizontal",
      flipVertical: "Voltear Vertical",
    },
    // General
    common: {
      loading: "Cargando...",
      error: "Error",
      success: "Éxito",
      save: "Guardar",
      cancel: "Cancelar",
      delete: "Eliminar",
      edit: "Editar",
      view: "Ver",
      close: "Cerrar",
      confirm: "Confirmar",
      yes: "Sí",
      no: "No",
      search: "Buscar",
      filter: "Filtrar",
      sort: "Ordenar",
      more: "Más",
      less: "Menos",
      all: "Todos",
      none: "Ninguno",
      optional: "opcional",
      required: "requerido",
    },
  },
  en: {
    // Navigation
    nav: {
      explore: "Explore",
      map: "Map",
      myPanel: "My Panel",
      login: "Log In",
      register: "Sign Up",
      logout: "Log Out",
      pricing: "Pricing",
      contact: "Contact",
      help: "Help",
    },
    // Feed
    feed: {
      title: "Explore Cards",
      subtitle: "Discover digital cards from professionals and businesses",
      searchPlaceholder: "Search cards...",
      allTypes: "All",
      noResults: "No cards found",
      views: "views",
      listView: "List",
      gridView: "Grid",
    },
    // Dashboard
    dashboard: {
      title: "My Panel",
      myCards: "My Cards",
      createCard: "Create Card",
      noCards: "You don't have any cards yet",
      noCardsDesc: "Create your first digital card and share it with the world",
      edit: "Edit",
      view: "View",
      delete: "Delete",
      share: "Share",
      qrCode: "QR Code",
    },
    // Cards
    cards: {
      types: {
        personal: "Personal",
        empresarial: "Corporate",
        negocio: "Business",
        lugares: "Places",
        guardian: "Guardian",
        curriculum: "Resume",
        mascotas: "Pets",
      },
      typeDescriptions: {
        personal: "Personal presentation card",
        empresarial: "Corporate presentation",
        negocio: "Company or business information",
        lugares: "Tourism, information, warnings",
        guardian: "For children, elderly or people with special needs",
        curriculum: "Professional resume",
        mascotas: "For your pet: contact info if lost",
      },
    },
    // Create/Edit card
    cardForm: {
      createTitle: "Create New Card",
      editTitle: "Edit Card",
      cardType: "Card Type",
      selectType: "Select the card type",
      template: "Template",
      selectTemplate: "Choose your card design",
      images: "Images",
      uploadImages: "Upload your profile photo and banner",
      banner: "Banner",
      avatar: "Profile Photo",
      changeBanner: "Change Banner",
      changePhoto: "Change Photo",
      uploadBanner: "Click to upload banner",
      uploadPhoto: "Click to upload photo",
      uploading: "Uploading...",
      recommended: "Recommended",
      basicInfo: "Basic Information",
      title: "Name",
      subtitle: "Subtitle",
      description: "Description",
      addDescription: "Add a description...",
      socialLinks: "Social Links & Contact",
      socialLinksDesc: "Add your social networks, website and contact methods",
      location: "Location",
      locationDesc: "Add your card location (optional)",
      colors: "Colors",
      backgroundColor: "Background Color",
      textColor: "Text Color",
      privacy: "Privacy",
      isPublic: "Public card",
      isPublicDesc: "Anyone with the link can view this card",
      feedVisibility: "Feed Visibility",
      showInFeed: "Show in public Feed",
      showInFeedDesc: "If unchecked, can only be accessed with direct link",
      animation: "Animation",
      isAnimated: "Enable dynamic effect",
      isAnimatedDesc: "Apply smooth bubble-like movements to the card",
      cancel: "Cancel",
      create: "Create Card",
      creating: "Creating...",
      save: "Save Changes",
      saving: "Saving...",
      preview: "Preview",
      previewDesc: "This is how your card will look",
      savedSuccess: "Card saved successfully!",
      updateSuccess: "Card updated successfully!",
    },
    // CURRICULUM specific
    curriculum: {
      experience: "Work Experience",
      addExperience: "Add Experience",
      education: "Education",
      addEducation: "Add Education",
      skills: "Skills",
      addSkill: "Add Skill",
      languages: "Languages",
      addLanguage: "Add Language",
      certifications: "Certifications",
      addCertification: "Add Certification",
      documents: "Documents",
      addDocument: "Add Document",
      references: "Work References",
      addReference: "Add Reference",
      downloadPDF: "Download PDF",
      company: "Company",
      position: "Position",
      startDate: "Start Date",
      endDate: "End Date",
      current: "Currently",
      institution: "Institution",
      degree: "Degree",
      level: "Level",
      native: "Native",
      fluent: "Fluent",
      intermediate: "Intermediate",
      basic: "Basic",
      referenceName: "Contact Name",
      referencePosition: "Contact Position",
      referenceCompany: "Company",
      referencePhone: "Phone",
      referenceEmail: "Email",
      referenceRelationship: "Relationship",
    },
    // Profile-specific fields
    profileFields: {
      // EMPRESARIAL / Corporate
      empresarial: {
        sectionTitle: "Corporate Information",
        position: "Position / Title",
        department: "Department",
        employeeId: "Employee ID",
        officeLocation: "Office Location",
        directPhone: "Direct Phone",
        assistant: "Assistant",
        responsibilities: "Main Responsibilities",
        addResponsibility: "Add Responsibility",
      },
      // NEGOCIO / Business
      negocio: {
        sectionTitle: "Business Information",
        businessType: "Business Type",
        foundedYear: "Founded Year",
        employeeCount: "Number of Employees",
        schedule: "Business Hours",
        services: "Services",
        addService: "Add Service",
        gallery: "Photo Gallery",
        addPhoto: "Add Photo",
        googleReviews: "Google Reviews",
        googleMapsUrl: "Google Maps URL",
        googlePlaceId: "Google Place ID",
        websiteUrl: "Website",
        priceRange: "Price Range",
      },
      // LUGARES / Places
      lugares: {
        sectionTitle: "Place Information",
        locationType: "Location Type",
        attractions: "Attractions",
        addAttraction: "Add Attraction",
        openingHours: "Opening Hours",
        admissionFee: "Admission Fee",
        accessibility: "Accessibility",
        warnings: "Warnings",
        addWarning: "Add Warning",
        nearbyPlaces: "Nearby Places",
        tours: "Available Tours",
      },
      // GUARDIAN
      guardian: {
        sectionTitle: "Guardian Information",
        personName: "Person's Name",
        relationship: "Relationship",
        bloodType: "Blood Type",
        allergies: "Allergies",
        addAllergy: "Add Allergy",
        medications: "Medications",
        addMedication: "Add Medication",
        medicalConditions: "Medical Conditions",
        emergencyContacts: "Emergency Contacts",
        addEmergencyContact: "Add Contact",
        specialNeeds: "Special Needs",
        doctorInfo: "Doctor Information",
        insuranceInfo: "Insurance Information",
      },
      // PERSONAL
      personal: {
        sectionTitle: "Personal Information",
        profession: "Profession",
        company: "Current Company",
        interests: "Interests",
        addInterest: "Add Interest",
        portfolio: "Portfolio",
        availability: "Availability",
      },
      // MASCOTAS / Pets
      mascotas: {
        sectionTitle: "Pet Information",
        petName: "Pet Name",
        species: "Species",
        breed: "Breed",
        age: "Age",
        color: "Color",
        size: "Size",
        identifyingMarks: "Identifying Marks",
        medicalInfo: "Medical Information",
        vaccinated: "Vaccinated",
        sterilized: "Sterilized",
        microchip: "Microchip",
        medicalConditions: "Medical Conditions",
        vetInfo: "Veterinarian",
        ifLostTitle: "If You Find This Pet",
        reward: "Reward",
        lostInstructions: "Instructions if Lost",
        ownerContacts: "Owner Contacts",
      },
    },
    // Card viewer
    cardView: {
      share: "Share",
      qrCode: "QR Code",
      connectWithMe: "Connect with me",
      gallery: "Gallery",
      notFound: "Card not found",
      backHome: "Back to home",
      loading: "Loading card...",
      createMyCard: "Create my BRUNO card",
      createdWith: "Created with",
      digitalCards: "Digital cards of the future",
      downloadQR: "Download QR with Logo",
      permanentQR: "Permanent QR - never changes, only updates card information",
      linkCopied: "Link copied to clipboard!",
    },
    // Auth
    auth: {
      login: "Log In",
      register: "Sign Up",
      email: "Email",
      password: "Password",
      name: "Name",
      confirmPassword: "Confirm Password",
      forgotPassword: "Forgot your password?",
      noAccount: "Don't have an account?",
      hasAccount: "Already have an account?",
      orContinueWith: "Or continue with",
      loginWithGoogle: "Log in with Google",
      registerWithGoogle: "Sign up with Google",
    },
    // Pricing
    pricing: {
      title: "Plans for every need",
      subtitle: "From individuals to large companies. Find the perfect plan for you.",
      free: "Free",
      forever: "forever",
      month: "/month",
      startFree: "Start Free",
      startTrial: "Start Trial",
      contactSales: "Contact Sales",
      mostPopular: "Most Popular",
      compareFeatures: "Compare features",
      faq: "Frequently Asked Questions about Plans",
      customPlan: "Need a custom plan?",
      customPlanDesc: "For companies with specific needs, we create a plan tailored to you",
      talkToSales: "Talk to Sales",
    },
    // Image editor
    imageEditor: {
      title: "Edit Image",
      crop: "Crop",
      rotate: "Rotate",
      flip: "Flip",
      brightness: "Brightness",
      contrast: "Contrast",
      apply: "Apply",
      cancel: "Cancel",
      rotateLeft: "Rotate Left",
      rotateRight: "Rotate Right",
      flipHorizontal: "Flip Horizontal",
      flipVertical: "Flip Vertical",
    },
    // General
    common: {
      loading: "Loading...",
      error: "Error",
      success: "Success",
      save: "Save",
      cancel: "Cancel",
      delete: "Delete",
      edit: "Edit",
      view: "View",
      close: "Close",
      confirm: "Confirm",
      yes: "Yes",
      no: "No",
      search: "Search",
      filter: "Filter",
      sort: "Sort",
      more: "More",
      less: "Less",
      all: "All",
      none: "None",
      optional: "optional",
      required: "required",
    },
  },
};

const LanguageContext = createContext();

/* ───────── Almacén global único del idioma de interfaz (web, PWA y Capacitor) ─────────
 * Preferencia del usuario "bruno_language_pref": auto | es | en (la misma en Ajustes rápidos y completos, y en la cuenta).
 *  - auto: lo decide el PAÍS real (servidor: EE. UU. → en · Latinoamérica/España → es · resto → en); sin país → idioma del
 *    dispositivo (es/en) → idioma global de BRUNO. Se resuelve ANTES del primer render (resolveLanguageBeforeRender) para no parpadear.
 *  - es/en: manda sobre el país; viajar no cambia el idioma.
 * "bruno_language" guarda el idioma efectivo (caché para el arranque instantáneo) y "bruno_lang" el idioma al que se traduce contenido ajeno. */
const STORAGE_KEY = "bruno_language";
const PREF_KEY = "bruno_language_pref";
const GEO_KEY = "bruno_geo_lang";
const GEO_TTL_MS = 12 * 60 * 60 * 1000;
const SUPPORTED_UI = ["es", "en", "pt", "gn"];
const PREFS = ["auto", "es", "en", "pt", "gn"];
/** Nombre de cada idioma en su propia lengua (selectores de idioma). */
export const LANGUAGE_NAMES = { es: "Español", en: "English", pt: "Português", gn: "Avañe'ẽ (Guaraní)" };
const listeners = new Set();
const prefListeners = new Set();
const API_BASE = `${process.env.REACT_APP_BACKEND_URL}/api`;

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } };

/** Idioma del dispositivo: es/en/pt/gn (null si es otro). */
export function detectDeviceLanguage() {
  if (typeof navigator === "undefined") return null;
  const list = [...(navigator.languages || []), navigator.language || navigator.userLanguage].filter(Boolean).map((l) => String(l).toLowerCase());
  for (const l of list) {
    if (l.startsWith("gn")) return "gn";
    if (l.startsWith("pt")) return "pt";
    if (l.startsWith("es")) return "es";
    if (l.startsWith("en")) return "en";
  }
  return null;
}

const readGeo = () => { try { const g = JSON.parse(lsGet(GEO_KEY) || "null"); return g && SUPPORTED_UI.includes(g.lang) ? g : null; } catch { return null; } };

let currentPref = (() => {
  const p = lsGet(PREF_KEY);
  if (PREFS.includes(p)) return p;
  // Usuarios anteriores: si ya habían elegido un idioma a mano, se conserva como preferencia manual
  const legacy = lsGet(STORAGE_KEY);
  if (SUPPORTED_UI.includes(legacy) && lsGet("bruno_language_manual") === "1") { lsSet(PREF_KEY, legacy); return legacy; }
  lsSet(PREF_KEY, "auto");
  return "auto";
})();

const resolveAuto = () => {
  const geo = readGeo();
  if (geo) return geo.lang;
  return detectDeviceLanguage() || lsGet(STORAGE_KEY) || "es";
};

let currentLanguage = currentPref === "auto" ? resolveAuto() : currentPref;
lsSet(STORAGE_KEY, currentLanguage);
if (typeof document !== "undefined") document.documentElement.lang = currentLanguage;

const applyLanguage = (lang) => {
  if (!SUPPORTED_UI.includes(lang) || lang === currentLanguage) return false;
  if (LAZY_DICTS[lang] && !flatDictionaries[lang]) { ensureDictionary(lang).then(() => { if (currentLanguage === lang) listeners.forEach((fn) => fn(lang)); }); }
  currentLanguage = lang;
  lsSet(STORAGE_KEY, lang);
  if (!lsGet("bruno_lang_override")) lsSet("bruno_lang", lang);
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  listeners.forEach((fn) => fn(lang));
  return true;
};

/** Consulta el país real al servidor (con tope de tiempo) y guarda el idioma automático resultante. */
async function fetchGeoLang(timeoutMs = 1800) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const q = new URLSearchParams(); const dev = detectDeviceLanguage(); if (dev) q.set("device", dev);
    const r = await fetch(`${API_BASE}/i18n/locale?${q}`, { signal: ctrl?.signal, headers: { Accept: "application/json" } });
    if (!r.ok) return null;
    const d = await r.json();
    if (!SUPPORTED_UI.includes(d.lang)) return null;
    lsSet(GEO_KEY, JSON.stringify({ lang: d.lang, country: d.country || null, ts: Date.now() }));
    return d;
  } catch { return null; } finally { clearTimeout(timer); }
}

/** Antes del primer render: en modo automático sin país reciente, espera (máx. ~1.8 s) la respuesta del servidor para abrir ya en el idioma correcto. */
export async function resolveLanguageBeforeRender() {
  const done = async () => { await ensureDictionary(currentLanguage); return currentLanguage; };
  if (currentPref !== "auto") return done();
  const geo = readGeo();
  if (geo && Date.now() - (geo.ts || 0) < GEO_TTL_MS) {
    fetchGeoLang(4000).then((d) => { if (d && d.lang !== currentLanguage) applyLanguage(d.lang); }); // viaje: refresco silencioso
    return done();
  }
  const d = await fetchGeoLang();
  if (d) applyLanguage(d.lang);
  return done();
}

/** En Capacitor el idioma del sistema puede diferir del WebView: solo cuenta en modo automático y sin país conocido. */
export async function applyNativeDeviceLanguage() {
  try {
    if (currentPref !== "auto" || readGeo()) return;
    const cap = window.Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    const { Device } = await import("@capacitor/device");
    const { value } = await Device.getLanguageCode();
    const v = String(value || "").toLowerCase();
    const lang = ["gn", "pt", "es", "en"].find((c) => v.startsWith(c)) || null;
    if (lang) applyLanguage(lang);
  } catch { /* plugin ausente o no nativo */ }
}

export const getLanguage = () => currentLanguage;
/** Locale para fechas/horas según el idioma de la interfaz (en → en-US, es → es-ES). */
const LOCALES = { en: ["en-US", "en-US"], es: ["es-ES", "es-CO"], pt: ["pt-BR", "pt-BR"], gn: ["es-PY", "es-PY"] }; // Intl no trae guaraní: fechas y números al estilo de Paraguay
export const dateLocale = () => (LOCALES[currentLanguage] || LOCALES.es)[0];
/** Locale para números/importes: 55,903 en inglés · 55.903 en español. */
export const numberLocale = () => (LOCALES[currentLanguage] || LOCALES.es)[1];
export const getLanguagePref = () => currentPref;
export const getGeoCountry = () => readGeo()?.country || null;
export const SUPPORTED_UI_LANGUAGES = SUPPORTED_UI;
export const LANGUAGE_PREFS = PREFS;

/** Cambia la preferencia (auto | es | en) desde cualquiera de los dos controles; la interfaz cambia al instante. */
export function setLanguagePref(pref) {
  if (!PREFS.includes(pref)) return;
  const changed = pref !== currentPref;
  currentPref = pref; lsSet(PREF_KEY, pref); lsSet("bruno_language_manual", pref === "auto" ? null : "1");
  if (changed) prefListeners.forEach((fn) => fn(pref));
  if (pref === "auto") {
    applyLanguage(resolveAuto());
    fetchGeoLang(4000).then((d) => { if (d) applyLanguage(d.lang); });
  } else applyLanguage(pref);
}

/** Compatibilidad: fijar un idioma concreto equivale a elegirlo manualmente. */
export function setGlobalLanguage(lang) { if (SUPPORTED_UI.includes(lang)) setLanguagePref(lang); }

/* Las etiquetas definidas como constantes de módulo se evalúan al cargar el bundle: tras guardar la preferencia,
 * LanguageProfileSync hace una recarga corta para que el 100 % de la interfaz (web, PWA y app) quede en el idioma elegido. */
export function reloadForLanguage() {
  if (typeof window === "undefined" || window.__brunoLangReloading) return;
  window.__brunoLangReloading = true;
  setTimeout(() => window.location.reload(), 250);
}

const isKeyPath = (s) => /^[a-z][\w]*(\.[a-z][\w]*)+$/i.test(s) && !/\s/.test(s);
const interpolate = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

/* Nombres de producto visibles: Mall → B-Mall · Mapa/Map → B-Map · Tarjeta(s)/Card(s) → B-Card(s), también en español. Solo texto
 * mostrado; rutas e identificadores internos no cambian. Se aplica a la salida de t() en ambos idiomas (nunca sobre palabras ya «B-»).
 * Excepciones: tarjeta/card bancaria o de pago («pagar con tarjeta», «credit card»), NFC, SIM y la tarjeta de sellos. */
const BRAND_EXACT = { "Mis tarjetas": "Mis B-Cards", "My cards": "My B-Cards", "Mapa": "B-Map", "Map": "B-Map", "MALL": "B-MALL", "Mall": "B-Mall" };
const BRAND_RULES = [
  [/(^|[^\w/\-_.@#])(MALL)(?![\w-])/g, "$1B-MALL"],
  [/(^|[^\w/\-_.@#])([Mm]all)(?![\w-])/g, "$1B-Mall"],
  [/(^|[^\w/\-_.@#])Mapa(?![\w-])/g, "$1B-Map"],
  [/(^|[^\w/\-_.@#])(el|al|del|un) mapa(?![\w-])/g, "$1$2 B-Map"],
  [/(^|[^\w/\-_.@#])Map(?![\w-])/g, "$1B-Map"],
  [/(^|[^\w/\-_.@#])Marketplace(?![\w-])/g, "$1B-Mall"],
  [/\b[Tt]arjetas? digitale?s?\b/g, (m) => (/s\b/.test(m.split(" ")[0]) ? "B-Cards" : "B-Card")],
  [/\b[Dd]igital cards?\b/g, (m) => (m.endsWith("s") ? "B-Cards" : "B-Card")],
];
const CARD_BEFORE = /(con|por|with|by|pay|paga[rs]?|payment|pago|credit|debit|bank|NFC|SIM|stamp|gift|loyalty|business|SD|graphics|sound|Stripe|Wompi|Visa|Mastercard)\s*\(?\s*$/i;
const CARD_AFTER = /^\s*(Octo\b|de\s+(cr[ée]dito|d[ée]bito|sellos|pago|regalo|visita|compra|memoria)|bancaria|f[ií]sica|NFC|SIM|payment|number|reader|details|\(Stripe\))/i;
const cardWord = (m, s, off, str) => {
  const before = str.slice(Math.max(0, off - 18), off), after = str.slice(off + m.length, off + m.length + 22);
  if (/B-$/.test(before) || CARD_BEFORE.test(before) || CARD_AFTER.test(after)) return m;
  return s ? "B-Cards" : "B-Card";
};
const BRAND_TEST = /mall|mapa|\bMap\b|tarjeta|\bcards?\b|marketplace/i;
export function brandize(s) {
  if (typeof s !== "string" || !BRAND_TEST.test(s)) return s;
  if (BRAND_EXACT[s]) return BRAND_EXACT[s];
  let out = s;
  for (const [re, rep] of BRAND_RULES) out = out.replace(re, rep);
  out = out.replace(/\b[Tt]arjeta(s?)\b/g, (m, pl, off, str) => cardWord(m, pl, off, str));
  out = out.replace(/\b[Cc]ard(s?)\b/g, (m, pl, off, str) => cardWord(m, pl, off, str));
  return out;
}

/** t("Texto en español") → traducción del diccionario plano (src/i18n/en.json); t("nav.explore") → clave anidada.
 *  Si no hay traducción devuelve el texto original. Usable fuera de React (el árbol se remonta al cambiar idioma). */
export function t(text, vars) {
  if (text == null) return "";
  const lang = currentLanguage;
  if (lang !== "es") {
    const flat = flatDictionaries[lang];
    if (flat && Object.prototype.hasOwnProperty.call(flat, text)) return brandize(interpolate(flat[text], vars));
  }
  if (isKeyPath(text)) {
    const lookup = (dict) => text.split(".").reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), dict);
    const hit = lookup(translations[lang]) ?? lookup(translations.es);
    if (hit !== undefined) return typeof hit === "string" ? brandize(interpolate(hit, vars)) : hit;
  }
  return brandize(interpolate(text, vars));
}

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
};

export const LanguageProvider = ({ children }) => {
  const [language, setLanguageState] = useState(currentLanguage);
  const [pref, setPrefState] = useState(currentPref);

  useEffect(() => {
    document.documentElement.lang = currentLanguage;
    const fn = (lang) => setLanguageState(lang);
    const pf = (p) => setPrefState(p);
    listeners.add(fn); prefListeners.add(pf);
    return () => { listeners.delete(fn); prefListeners.delete(pf); };
  }, []);

  const setLanguage = (next) => setLanguagePref(typeof next === "function" ? next(currentLanguage) : next);
  const toggleLanguage = () => setLanguagePref(SUPPORTED_UI[(SUPPORTED_UI.indexOf(currentLanguage) + 1) % SUPPORTED_UI.length]);

  return (
    <LanguageContext.Provider value={{ language, pref, setLanguage, setPref: setLanguagePref, toggleLanguage, t, supported: SUPPORTED_UI, prefs: PREFS, country: getGeoCountry() }}>
      {children}
    </LanguageContext.Provider>
  );
};

/** Remonta solo la interfaz (no los providers de sesión) al cambiar de idioma: todos los t() se recalculan al instante. */
export const LanguageRemount = ({ children }) => {
  const { language } = useLanguage();
  return <React.Fragment key={language}>{children}</React.Fragment>;
};

export default LanguageContext;
