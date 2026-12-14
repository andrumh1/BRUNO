"""Tarjetas de ejemplo (identidades ficticias) para la galería «Inspírate con ejemplos».

Separadas de las tarjetas reales (colección `card_examples`). Textos en es/en; nombres propios se mantienen.
"""
from utils.card_design import PRESETS, INVITE_IDS, INVITE_KEEP_CLASSIC, INVITE_STYLES, EVENT_IDS, EVENT_KEEP_CLASSIC, EVENT_STYLES, JOB_IDS, JOB_KEEP_CLASSIC, JOB_STYLES

IMG = "/examples"
ALL_PRESETS = ["classic", "minimal", "modern", "glass", "formal", "photo", "animated", "glamour", "noir", "editorial", "spotlight"]
NO_SHOWCASE = ["classic", "minimal", "modern", "glass", "formal", "photo", "animated"]
SHOWCASE_PRESETS = ["glamour", "noir", "editorial", "spotlight"]
# ÚNICA regla de compatibilidad (misma lista que frontend PresetPicker.SHOWCASE_TYPES): las plantillas «showcase» (foto protagonista)
# se declaran compatibles solo con estos tipos; el resto de plantillas gratuitas y las premium valen para todos los tipos.
SHOWCASE_TYPES = ["personal", "curriculum", "servicios", "mascotas", "guardian"]
EXAMPLE_USER_ID = "bruno-examples"


INVITE_TYPES = ["invitacion"]
EVENT_TYPES = ["evento"]
JOB_TYPES = ["oferta_trabajo", "busqueda_personal", "solicitud_servicio"]


def presets_for(card_type: str) -> list:
    if card_type in INVITE_TYPES:  # plantillas exclusivas de invitación + pocas de las de siempre
        return list(INVITE_IDS) + list(INVITE_KEEP_CLASSIC)
    if card_type in EVENT_TYPES:  # carteles dinámicos de evento + pocas de las de siempre
        return list(EVENT_IDS) + list(EVENT_KEEP_CLASSIC)
    if card_type in JOB_TYPES:  # ofertas de empleo formales e informales + pocas de las de siempre
        return list(JOB_IDS) + list(JOB_KEEP_CLASSIC)
    return list(ALL_PRESETS if card_type in SHOWCASE_TYPES else NO_SHOWCASE)


def compat_for(preset: str):
    if preset in INVITE_IDS:
        return list(INVITE_TYPES)
    if preset in EVENT_IDS:
        return list(EVENT_TYPES)
    if preset in JOB_IDS:
        return list(JOB_TYPES)
    return list(SHOWCASE_TYPES) if preset in SHOWCASE_PRESETS else "all"


def g(t, n=5):
    return [f"{IMG}/{t}-g{i}.jpg" for i in range(1, n + 1)]


def _hours(es=True):
    return {"lunes" if es else "monday": "08:00–20:00", "martes" if es else "tuesday": "08:00–20:00", "miércoles" if es else "wednesday": "08:00–20:00", "jueves" if es else "thursday": "08:00–20:00", "viernes" if es else "friday": "08:00–22:00", "sábado" if es else "saturday": "09:00–22:00", "domingo" if es else "sunday": "09:00–14:00"}


SOCIAL = [{"type": "instagram", "platform": "instagram", "url": "https://example.com/demo-instagram"}, {"type": "linkedin", "platform": "linkedin", "url": "https://example.com/demo-linkedin"}, {"type": "website", "platform": "website", "url": "https://example.com/demo-web"}]
CONTACT = {"phone": "+34 600 000 000", "email": "hola@ejemplo.bruno", "whatsapp": "+34 600 000 000", "website": "https://example.com"}
LOC = {"address": "Plaza de Ejemplo 1 (ubicación ficticia)", "city": "Ciudad Demo", "country": "ES", "lat": 40.4168, "lng": -3.7038}

# Cada ejemplo: type, presets compatibles, texto por idioma, datos comunes.
EXAMPLES = [
    {"type": "personal", "presets": presets_for("personal"), "title": "Lucía Ferrer", "avatar": f"{IMG}/personal-avatar.jpg", "banner": f"{IMG}/personal-banner.jpg", "gallery": g("personal"),
     "cover_desc": {"es": "Preséntate con tu estilo: bio, intereses, redes y galería.", "en": "Introduce yourself: bio, interests, social links and gallery."},
     "i18n": {"es": {"subtitle": "Ilustradora y viajera", "description": "Dibujo ciudades a acuarela, horneo pan los domingos y colecciono mapas antiguos. Esta tarjeta reúne mis redes, mi portafolio y cómo contactarme.",
                     "custom_fields": {"profession": "Ilustradora freelance", "company": "Estudio propio", "availability": "Disponible para encargos", "interests": ["Acuarela", "Senderismo", "Cerámica", "Fotografía analógica", "Panadería casera"], "portfolio": "https://example.com/portafolio-demo"}},
              "en": {"subtitle": "Illustrator & traveller", "description": "I paint cities in watercolour, bake bread on Sundays and collect old maps. This card gathers my socials, portfolio and how to reach me.",
                     "custom_fields": {"profession": "Freelance illustrator", "company": "Own studio", "availability": "Open for commissions", "interests": ["Watercolour", "Hiking", "Pottery", "Film photography", "Home baking"], "portfolio": "https://example.com/portfolio-demo"}}},
     "links": [{"type": "link", "label": {"es": "Mi portafolio", "en": "My portfolio"}, "url": "https://example.com/portafolio-demo"}, {"type": "link", "label": {"es": "Blog de viajes", "en": "Travel blog"}, "url": "https://example.com/blog-demo"}]},
    {"type": "empresarial", "presets": presets_for("empresarial"), "title": "Atelier Norte Arquitectura", "avatar": f"{IMG}/empresarial-avatar.jpg", "banner": f"{IMG}/empresarial-banner.jpg", "gallery": g("empresarial"),
     "cover_desc": {"es": "Tu marca con servicios, equipo, horarios y galería de proyectos.", "en": "Your brand with services, team, opening hours and project gallery."},
     "i18n": {"es": {"subtitle": "Estudio de arquitectura sostenible", "description": "Diseñamos viviendas y espacios públicos con madera, luz y bajo impacto. Más de 60 proyectos construidos desde 2012.",
                     "custom_fields": {"position": "Dirección creativa", "department": "Proyectos", "officeLocation": "Planta 3, Edificio Demo", "directPhone": "+34 600 000 001", "assistant": "Recepción Atelier", "responsibilities": "Diseño, dirección de obra y consultoría energética",
                                       "services": [{"name": "Proyecto de vivienda", "price": "desde 9.000 €", "description": "Anteproyecto, básico y ejecución"}, {"name": "Reforma integral", "price": "desde 4.500 €", "description": "Interiorismo y dirección de obra"}, {"name": "Certificación energética", "price": "180 €", "description": "Informe y registro"}],
                                       "team": [{"name": "Inés Rovira", "role": "Arquitecta · socia"}, {"name": "Tomás Beltrán", "role": "Arquitecto técnico"}, {"name": "Sara Quiroga", "role": "Interiorista"}], "schedule": _hours()}},
              "en": {"subtitle": "Sustainable architecture studio", "description": "We design homes and public spaces with timber, light and low impact. 60+ built projects since 2012.",
                     "custom_fields": {"position": "Creative direction", "department": "Projects", "officeLocation": "3rd floor, Demo Building", "directPhone": "+34 600 000 001", "assistant": "Atelier front desk", "responsibilities": "Design, site management and energy consulting",
                                       "services": [{"name": "Housing project", "price": "from €9,000", "description": "Concept, basic and execution design"}, {"name": "Full renovation", "price": "from €4,500", "description": "Interiors and site management"}, {"name": "Energy certificate", "price": "€180", "description": "Report and registration"}],
                                       "team": [{"name": "Inés Rovira", "role": "Architect · partner"}, {"name": "Tomás Beltrán", "role": "Technical architect"}, {"name": "Sara Quiroga", "role": "Interior designer"}], "schedule": _hours(False)}}},
     "links": [{"type": "link", "label": {"es": "Proyectos", "en": "Projects"}, "url": "https://example.com/proyectos-demo"}]},
    {"type": "negocio", "presets": presets_for("negocio"), "title": "Café Luma", "avatar": f"{IMG}/negocio-avatar.jpg", "banner": f"{IMG}/negocio-banner.jpg", "gallery": g("negocio"),
     "cover_desc": {"es": "Carta, productos, horarios y cómo llegar a tu local.", "en": "Menu, products, hours and directions to your shop."},
     "i18n": {"es": {"subtitle": "Café de especialidad y obrador", "description": "Tostamos en pequeños lotes y horneamos cada mañana. Terraza, wifi y espacio para trabajar.",
                     "custom_fields": {"businessType": "Cafetería", "foundedYear": "2018", "priceRange": "€€", "websiteUrl": "https://example.com/cafe-luma", "schedule": _hours(),
                                       "products": [{"name": "Espresso de origen", "price": "2,20 €"}, {"name": "Croissant de mantequilla", "price": "2,80 €"}, {"name": "Bolsa de café 250 g", "price": "11,50 €"}, {"name": "Brunch Luma", "price": "14,90 €"}],
                                       "services": [{"name": "Catas de café", "description": "Sábados 11:00"}, {"name": "Eventos privados", "description": "Hasta 30 personas"}, {"name": "Pedidos para empresas", "description": "Entrega local"}]}},
              "en": {"subtitle": "Specialty coffee & bakery", "description": "Small-batch roasting and fresh pastries every morning. Terrace, wifi and a quiet corner to work.",
                     "custom_fields": {"businessType": "Coffee shop", "foundedYear": "2018", "priceRange": "€€", "websiteUrl": "https://example.com/cafe-luma", "schedule": _hours(False),
                                       "products": [{"name": "Single-origin espresso", "price": "€2.20"}, {"name": "Butter croissant", "price": "€2.80"}, {"name": "250 g coffee bag", "price": "€11.50"}, {"name": "Luma brunch", "price": "€14.90"}],
                                       "services": [{"name": "Coffee tastings", "description": "Saturdays 11:00"}, {"name": "Private events", "description": "Up to 30 guests"}, {"name": "Office orders", "description": "Local delivery"}]}}}},
    {"type": "servicios", "presets": presets_for("servicios"), "title": "Rafael Osuna · Electricista", "avatar": f"{IMG}/servicios-avatar.jpg", "banner": f"{IMG}/servicios-banner.jpg", "gallery": g("servicios"),
     "cover_desc": {"es": "Servicios con precios, zona de trabajo y trabajos realizados.", "en": "Services with prices, coverage area and completed jobs."},
     "i18n": {"es": {"subtitle": "Instalaciones eléctricas y domótica", "description": "Instalador autorizado con 15 años de experiencia. Presupuesto sin compromiso en 24 h.",
                     "custom_fields": {"services": [{"name": "Boletín eléctrico", "price": "desde 120 €"}, {"name": "Punto de recarga para coche eléctrico", "price": "desde 650 €"}, {"name": "Iluminación LED", "price": "a medida"}, {"name": "Urgencias 24 h", "price": "60 €/h"}], "availability": "Lunes a sábado · urgencias 24 h", "schedule": _hours()}},
              "en": {"subtitle": "Electrical installations & smart home", "description": "Licensed installer with 15 years of experience. Free quote within 24 h.",
                     "custom_fields": {"services": [{"name": "Electrical certificate", "price": "from €120"}, {"name": "EV charging point", "price": "from €650"}, {"name": "LED lighting", "price": "custom"}, {"name": "24 h emergencies", "price": "€60/h"}], "availability": "Monday to Saturday · 24 h emergencies", "schedule": _hours(False)}}}},
    {"type": "lugares", "presets": presets_for("lugares"), "title": "Jardín Aurora", "avatar": f"{IMG}/lugares-avatar.jpg", "banner": f"{IMG}/lugares-banner.jpg", "gallery": g("lugares"),
     "cover_desc": {"es": "Un espacio con fotos, horarios, servicios y ubicación.", "en": "A venue with photos, hours, amenities and location."},
     "i18n": {"es": {"subtitle": "Jardín botánico e invernaderos", "description": "Doce hectáreas, tres invernaderos históricos y un jardín japonés. Visitas guiadas los fines de semana.",
                     "custom_fields": {"locationType": "Jardín botánico", "admissionFee": "6 € · menores de 12 gratis", "openingHours": "Todos los días 09:00–19:00", "accessibility": "Accesible en silla de ruedas · baños adaptados", "attractions": ["Invernadero tropical", "Jardín japonés", "Estanque de nenúfares", "Pabellón del desierto", "Café del jardín"], "warnings": "Prohibido el acceso con mascotas salvo perros guía"}},
              "en": {"subtitle": "Botanical garden & greenhouses", "description": "Twelve hectares, three historic greenhouses and a Japanese garden. Guided tours on weekends.",
                     "custom_fields": {"locationType": "Botanical garden", "admissionFee": "€6 · under 12 free", "openingHours": "Daily 09:00–19:00", "accessibility": "Wheelchair accessible · adapted restrooms", "attractions": ["Tropical greenhouse", "Japanese garden", "Lily pond", "Desert pavilion", "Garden café"], "warnings": "No pets except guide dogs"}}}},
    {"type": "guardian", "presets": presets_for("guardian"), "title": "Guardián de Joaquín Peralta", "avatar": f"{IMG}/guardian-avatar.jpg", "banner": f"{IMG}/guardian-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Datos médicos y contactos de emergencia de una persona a tu cuidado.", "en": "Medical data and emergency contacts for someone in your care."},
     "i18n": {"es": {"subtitle": "Tarjeta de emergencia", "description": "Si encuentras a Joaquín desorientado, por favor llama a su familia. Gracias por tu ayuda.",
                     "custom_fields": {"personName": "Joaquín Peralta", "age": "81", "bloodType": "A+", "allergies": ["Penicilina"], "medications": ["Metformina 850 mg", "Atorvastatina 20 mg"], "medicalConditions": ["Diabetes tipo 2", "Pérdida de memoria leve"], "emergencyContacts": [{"name": "Marta Peralta (hija)", "phone": "+34 600 000 002"}, {"name": "Centro de salud Demo", "phone": "+34 900 000 000"}]}},
              "en": {"subtitle": "Emergency card", "description": "If you find Joaquín disoriented, please call his family. Thank you for helping.",
                     "custom_fields": {"personName": "Joaquín Peralta", "age": "81", "bloodType": "A+", "allergies": ["Penicillin"], "medications": ["Metformin 850 mg", "Atorvastatin 20 mg"], "medicalConditions": ["Type 2 diabetes", "Mild memory loss"], "emergencyContacts": [{"name": "Marta Peralta (daughter)", "phone": "+34 600 000 002"}, {"name": "Demo health centre", "phone": "+34 900 000 000"}]}}}},
    {"type": "curriculum", "presets": presets_for("curriculum"), "title": "Mateo Villalba", "avatar": f"{IMG}/curriculum-avatar.jpg", "banner": f"{IMG}/curriculum-banner.jpg", "gallery": g("empresarial", 3),
     "cover_desc": {"es": "Tu currículum vivo: experiencia, estudios, habilidades e idiomas.", "en": "Your living résumé: experience, education, skills and languages."},
     "i18n": {"es": {"subtitle": "Ingeniero de software · Backend y datos", "description": "Construyo APIs y plataformas de datos para equipos de producto. Me gusta el código simple y medible.",
                     "custom_fields": {"experience": [{"position": "Ingeniero de software senior", "company": "Nébula Labs", "startDate": "2021", "endDate": "", "current": True, "description": "Plataforma de eventos en tiempo real"}, {"position": "Desarrollador backend", "company": "Río Digital", "startDate": "2018", "endDate": "2021", "description": "APIs de pagos y facturación"}, {"position": "Becario de datos", "company": "Universidad Demo", "startDate": "2017", "endDate": "2018", "description": "Pipelines de analítica"}],
                                       "education": [{"degree": "Grado en Ingeniería Informática", "institution": "Universidad Demo", "startDate": "2013", "endDate": "2017"}, {"degree": "Máster en Ciencia de Datos", "institution": "Escuela Demo", "startDate": "2019", "endDate": "2020"}],
                                       "skills": [{"name": "Python", "level": 95}, {"name": "FastAPI", "level": 90}, {"name": "MongoDB", "level": 85}, {"name": "React", "level": 70}, {"name": "Kubernetes", "level": 65}],
                                       "languages": [{"name": "Español", "level": "native"}, {"name": "Inglés", "level": "advanced"}, {"name": "Portugués", "level": "intermediate"}],
                                       "certifications": [{"name": "AWS Solutions Architect", "issuer": "AWS", "date": "2022"}, {"name": "Scrum Master", "issuer": "Scrum.org", "date": "2020"}],
                                       "documents": [{"name": "CV de demostración (PDF/TXT)", "url": f"{IMG}/cv-demo.txt"}]}},
              "en": {"subtitle": "Software engineer · Backend & data", "description": "I build APIs and data platforms for product teams. I like simple, measurable code.",
                     "custom_fields": {"experience": [{"position": "Senior software engineer", "company": "Nébula Labs", "startDate": "2021", "endDate": "", "current": True, "description": "Real-time events platform"}, {"position": "Backend developer", "company": "Río Digital", "startDate": "2018", "endDate": "2021", "description": "Payments and billing APIs"}, {"position": "Data intern", "company": "Demo University", "startDate": "2017", "endDate": "2018", "description": "Analytics pipelines"}],
                                       "education": [{"degree": "BSc Computer Engineering", "institution": "Demo University", "startDate": "2013", "endDate": "2017"}, {"degree": "MSc Data Science", "institution": "Demo School", "startDate": "2019", "endDate": "2020"}],
                                       "skills": [{"name": "Python", "level": 95}, {"name": "FastAPI", "level": 90}, {"name": "MongoDB", "level": 85}, {"name": "React", "level": 70}, {"name": "Kubernetes", "level": 65}],
                                       "languages": [{"name": "Spanish", "level": "native"}, {"name": "English", "level": "advanced"}, {"name": "Portuguese", "level": "intermediate"}],
                                       "certifications": [{"name": "AWS Solutions Architect", "issuer": "AWS", "date": "2022"}, {"name": "Scrum Master", "issuer": "Scrum.org", "date": "2020"}],
                                       "documents": [{"name": "Demo résumé (PDF/TXT)", "url": f"{IMG}/cv-demo.txt"}]}}},
     "links": [{"type": "link", "label": {"es": "Descargar CV de ejemplo", "en": "Download sample résumé"}, "url": f"{IMG}/cv-demo.txt"}]},
    {"type": "mascotas", "presets": presets_for("mascotas"), "title": "Toby", "avatar": f"{IMG}/mascotas-avatar.jpg", "banner": f"{IMG}/mascotas-banner.jpg", "gallery": g("mascotas"),
     "cover_desc": {"es": "Datos de tu mascota, contactos del dueño y qué hacer si se pierde.", "en": "Your pet's details, owner contacts and what to do if lost."},
     "i18n": {"es": {"subtitle": "Golden retriever · 4 años", "description": "Toby es muy sociable y responde a su nombre. Si lo encuentras, por favor avisa a su familia.",
                     "custom_fields": {"petName": "Toby", "species": "Perro", "breed": "Golden retriever", "age": "4 años", "color": "Dorado", "size": "Grande", "microchip": "941000000000000 (ficticio)", "vaccinated": True, "sterilized": True, "identifyingMarks": "Pañuelo rojo y mancha blanca en el pecho", "lostInstructions": "No corras tras él; agáchate y llámalo por su nombre.", "reward": "Sí", "ownerContacts": [{"name": "Familia Ortega", "phone": "+34 600 000 003"}]}},
              "en": {"subtitle": "Golden retriever · 4 years", "description": "Toby is very friendly and answers to his name. If you find him, please contact his family.",
                     "custom_fields": {"petName": "Toby", "species": "Dog", "breed": "Golden retriever", "age": "4 years", "color": "Golden", "size": "Large", "microchip": "941000000000000 (fictional)", "vaccinated": True, "sterilized": True, "identifyingMarks": "Red bandana and white chest patch", "lostInstructions": "Don't chase him; crouch and call his name.", "reward": "Yes", "ownerContacts": [{"name": "Ortega family", "phone": "+34 600 000 003"}]}}}},
    {"type": "oferta_trabajo", "presets": presets_for("oferta_trabajo"), "title": "Nébula Labs busca Diseñador/a de producto", "avatar": f"{IMG}/jobs-avatar.jpg", "banner": f"{IMG}/jobs-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Publica una vacante con salario, modalidad y requisitos.", "en": "Post a vacancy with salary, work mode and requirements."},
     "i18n": {"es": {"subtitle": "Oferta de empleo · Remoto desde España", "description": "Buscamos una persona que convierta investigación en interfaces claras. Equipo de 12, producto en 5 países.",
                     "custom_fields": {"job_details": {"salary_min": "38.000", "salary_max": "48.000", "salary_currency": "EUR", "contract_type": "Indefinido", "remote_option": "Remoto", "experience_required": "3 años", "vacancies": 1, "urgency": "normal", "benefits": ["Horario flexible", "Presupuesto de formación", "Seguro médico"], "requirements": ["Portafolio con casos reales", "Figma avanzado", "Inglés B2"], "application_deadline": "2026-09-30"}}},
              "en": {"subtitle": "Job offer · Remote from Spain", "description": "We're looking for someone who turns research into clear interfaces. Team of 12, product in 5 countries.",
                     "custom_fields": {"job_details": {"salary_min": "38,000", "salary_max": "48,000", "salary_currency": "EUR", "contract_type": "Permanent", "remote_option": "Remote", "experience_required": "3 years", "vacancies": 1, "urgency": "normal", "benefits": ["Flexible hours", "Learning budget", "Health insurance"], "requirements": ["Portfolio with real cases", "Advanced Figma", "English B2"], "application_deadline": "2026-09-30"}}}}},
    {"type": "busqueda_personal", "presets": presets_for("busqueda_personal"), "title": "Café Luma busca barista", "avatar": f"{IMG}/negocio-avatar.jpg", "banner": f"{IMG}/jobs-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Encuentra personal para tu negocio: puesto, turnos y condiciones.", "en": "Find staff for your business: role, shifts and conditions."},
     "i18n": {"es": {"subtitle": "Búsqueda de personal · Media jornada", "description": "Incorporación inmediata para turnos de mañana. Formación en café de especialidad incluida.",
                     "custom_fields": {"job_details": {"salary_min": "900", "salary_max": "1.100", "salary_currency": "EUR", "contract_type": "Temporal 6 meses", "remote_option": "Presencial", "experience_required": "1 año", "vacancies": 2, "urgency": "urgent", "benefits": ["Propinas", "Desayuno incluido"], "requirements": ["Trato al cliente", "Disponibilidad fines de semana"], "application_deadline": "2026-07-15"}}},
              "en": {"subtitle": "Hiring · Part-time", "description": "Immediate start for morning shifts. Specialty coffee training included.",
                     "custom_fields": {"job_details": {"salary_min": "900", "salary_max": "1,100", "salary_currency": "EUR", "contract_type": "6-month temporary", "remote_option": "On-site", "experience_required": "1 year", "vacancies": 2, "urgency": "urgent", "benefits": ["Tips", "Breakfast included"], "requirements": ["Customer service", "Weekend availability"], "application_deadline": "2026-07-15"}}}}},
    {"type": "solicitud_servicio", "presets": presets_for("solicitud_servicio"), "title": "Reforma de cocina · Carmen Ibáñez", "avatar": f"{IMG}/solicitud-avatar.jpg", "banner": f"{IMG}/solicitud-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Pide un servicio describiendo qué necesitas, cuándo y tu presupuesto.", "en": "Request a service describing what you need, when and your budget."},
     "i18n": {"es": {"subtitle": "Solicitud de servicio · Presupuesto abierto", "description": "Busco profesional para renovar una cocina de 12 m²: electricidad, fontanería y muebles. Fotos disponibles.",
                     "custom_fields": {"job_details": {"salary_min": "6.000", "salary_max": "9.000", "salary_currency": "EUR", "contract_type": "Obra", "remote_option": "Presencial", "experience_required": "Referencias", "vacancies": 1, "urgency": "normal", "requirements": ["Presupuesto detallado", "Seguro de responsabilidad civil", "Inicio en septiembre"], "application_deadline": "2026-08-20"}}},
              "en": {"subtitle": "Service request · Open budget", "description": "Looking for a professional to renovate a 12 m² kitchen: electrics, plumbing and cabinets. Photos available.",
                     "custom_fields": {"job_details": {"salary_min": "6,000", "salary_max": "9,000", "salary_currency": "EUR", "contract_type": "Project", "remote_option": "On-site", "experience_required": "References", "vacancies": 1, "urgency": "normal", "requirements": ["Itemised quote", "Liability insurance", "Start in September"], "application_deadline": "2026-08-20"}}}}},
    {"type": "evento", "presets": presets_for("evento"), "title": "Festival Norte · Diseño & Tecnología", "avatar": f"{IMG}/evento-avatar.jpg", "banner": f"{IMG}/evento-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Fecha, lugar, organizador y aforo; entradas QR, agenda y álbum como subtarjetas.", "en": "Date, venue, organizer and capacity; QR tickets, schedule and album as subcards."},
     "i18n": {"es": {"subtitle": "Evento · 14 de marzo · Teatro Demo", "description": "Dos días de charlas, talleres y showcase de producto. Entradas QR, agenda por salas y álbum colaborativo para asistentes.",
                     "custom_fields": {"eventDate": "2027-03-14", "eventTime": "09:00", "venue": "Teatro Demo", "venueAddress": "Avenida de Ejemplo 20, Ciudad Demo", "host": "Nébula Labs", "dressCode": "Casual", "rsvpDeadline": "2027-03-07", "capacity": "600", "eventCategory": "festival", "ticketPrice": "Desde $20", "endDate": "2027-03-15", "lineup": ["Keynote: Diseño con IA", "Taller de producto", "Showcase Nébula", "DJ de cierre"]}},
              "en": {"subtitle": "Event · March 14 · Demo Theater", "description": "Two days of talks, workshops and product showcase. QR tickets, room schedule and a collaborative album for attendees.",
                     "custom_fields": {"eventDate": "2027-03-14", "eventTime": "09:00", "venue": "Demo Theater", "venueAddress": "20 Sample Avenue, Demo City", "host": "Nébula Labs", "dressCode": "Casual", "rsvpDeadline": "2027-03-07", "capacity": "600", "eventCategory": "festival", "ticketPrice": "From $20", "endDate": "2027-03-15", "lineup": ["Keynote: Design with AI", "Product workshop", "Nébula showcase", "Closing DJ"]}}},
     "links": [{"type": "link", "label": {"es": "Programa completo", "en": "Full programme"}, "url": "https://example.com/programa-demo"}]},
    {"type": "invitacion", "presets": presets_for("invitacion"), "title": "Ana & Carlos", "avatar": f"{IMG}/invitacion-avatar.jpg", "banner": f"{IMG}/invitacion-banner.jpg", "gallery": [],
     "cover_desc": {"es": "Ocasión, anfitriones, lugar y confirmación; pase QR, menú y mesa como subtarjetas.", "en": "Occasion, hosts, venue and RSVP; QR pass, menu and seating as subcards."},
     "i18n": {"es": {"subtitle": "Nuestra boda · 6 de junio", "description": "Nos casamos y queremos celebrarlo contigo. Confirma tu asistencia antes del 15 de mayo y guarda tu pase QR para la entrada.",
                     "custom_fields": {"eventDate": "2027-06-06", "eventTime": "17:30", "venue": "Finca Demo", "venueAddress": "Camino de Ejemplo 3, Ciudad Demo", "host": "Ana y Carlos", "dressCode": "Formal", "rsvpDeadline": "2027-05-15", "capacity": "120"}},
              "en": {"subtitle": "Our wedding · June 6", "description": "We're getting married and want to celebrate with you. RSVP before May 15 and keep your QR pass for the entrance.",
                     "custom_fields": {"eventDate": "2027-06-06", "eventTime": "17:30", "venue": "Demo Estate", "venueAddress": "3 Sample Lane, Demo City", "host": "Ana & Carlos", "dressCode": "Formal", "rsvpDeadline": "2027-05-15", "capacity": "120"}}},
     "links": [{"type": "link", "label": {"es": "Lista de regalos", "en": "Gift registry"}, "url": "https://example.com/regalos-demo"}]},
]

# Mismos nombres que el catálogo de creación (card_activation.TYPE_CATALOG): un solo vocabulario en toda la app.
TYPE_NAMES = {"personal": {"es": "Personal", "en": "Personal"}, "empresarial": {"es": "Empresa", "en": "Company"}, "negocio": {"es": "Negocio", "en": "Business"}, "servicios": {"es": "Servicios", "en": "Services"}, "lugares": {"es": "Lugares", "en": "Places"}, "guardian": {"es": "Guardián", "en": "Guardian"}, "curriculum": {"es": "Currículum", "en": "Résumé"}, "mascotas": {"es": "Mascotas", "en": "Pets"}, "evento": {"es": "Evento", "en": "Event"}, "invitacion": {"es": "Invitación", "en": "Invitation"}, "oferta_trabajo": {"es": "Oferta laboral", "en": "Job offer"}, "busqueda_personal": {"es": "Búsqueda de personal", "en": "Hiring call"}, "solicitud_servicio": {"es": "Solicitud de servicio", "en": "Service request"}}
PRESET_NAMES = {"classic": {"es": "Clásico", "en": "Classic"}, "minimal": {"es": "Minimalista", "en": "Minimal"}, "modern": {"es": "Moderno", "en": "Modern"}, "glass": {"es": "Cristal", "en": "Glass"}, "formal": {"es": "Formal", "en": "Formal"}, "photo": {"es": "Foto", "en": "Photo"}, "animated": {"es": "Animado", "en": "Animated"}, "glamour": {"es": "Glamour", "en": "Glamour"}, "noir": {"es": "Noir", "en": "Noir"}, "editorial": {"es": "Editorial", "en": "Editorial"}, "spotlight": {"es": "Spotlight", "en": "Spotlight"}}
from utils.premium_templates import PREMIUM_TEMPLATES, PREMIUM_IDS  # noqa: E402
PREMIUM_NAMES = {k: {"es": v["name"], "en": {"aurora": "Aurora", "neon": "Neon", "ocean": "Ocean", "gold": "Gold dust", "cinematic": "Cinematic", "forest": "Forest of light", "snow": "Snow", "galaxy": "Galaxy", "prism": "3D Prism", "warp": "Hyperspace", "synthwave": "Synthwave", "orbit": "Orbit", "hologram": "Hologram", "lava": "Liquid lava", "cubes": "Cubes", "silk": "Silk"}.get(k, v["name"])} for k, v in PREMIUM_TEMPLATES.items()}
PRESET_NAMES.update({k: {"es": v[0], "en": v[1]} for k, v in INVITE_STYLES.items()})
PRESET_NAMES.update({k: {"es": v[0], "en": v[1]} for k, v in EVENT_STYLES.items()})
PRESET_NAMES.update({k: {"es": v[0], "en": v[1]} for k, v in JOB_STYLES.items()})

# Ejemplos de empleo con el cuestionario por país (país, empleador, puesto, contrato legal, periodo de pago, cómo postular)
_JOB_EXTRA = {
    "oferta_trabajo": {"country": "ES", "company_name": "Nébula Labs", "position": {"es": "Diseñador/a de producto", "en": "Product designer"}, "contract_type": "indefinite", "remote_option": "remote", "schedule": "full", "salary_period": "year", "salary_type": "range", "city": "Madrid", "apply_method": "chat"},
    "busqueda_personal": {"country": "ES", "company_name": "Café Luma", "position": {"es": "Barista", "en": "Barista"}, "contract_type": "fixed", "remote_option": "on-site", "schedule": "part", "salary_period": "month", "city": "Valencia", "apply_method": "chat"},
    "solicitud_servicio": {"country": "ES", "contract_type": "project", "remote_option": "on-site", "salary_period": "project", "apply_method": "chat"},
}
for _ex in EXAMPLES:
    _extra = _JOB_EXTRA.get(_ex.get("type"))
    if not _extra:
        continue
    for _lg, _blk in (_ex.get("i18n") or {}).items():
        _jd = (_blk.setdefault("custom_fields", {})).setdefault("job_details", {})
        for _k, _v in _extra.items():
            _val = _v.get(_lg, _v.get("es")) if isinstance(_v, dict) else _v
            if _k in ("contract_type", "remote_option") or not _jd.get(_k):
                _jd[_k] = _val

assert set(PRESET_NAMES) == set(ALL_PRESETS) | set(INVITE_IDS) | set(EVENT_IDS) | set(JOB_IDS) == set(PRESETS.keys()) - set(PREMIUM_IDS), "Cada preset gratuito real necesita nombre y cobertura en la galería"
