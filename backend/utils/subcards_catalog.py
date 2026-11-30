"""Catálogo de subtarjetas (Sección 3): exactamente diez opciones por tipo principal. Una misma subtarjeta puede usarse en varios tipos
(componentes y reglas compartidos). Cada opción declara sus campos de configuración; la acción del visitante se conecta por tipo en la Fase 3."""


def F(key, kind, es, en, required=False, options=None, default=None, hint_es=None, hint_en=None):
    f = {"key": key, "type": kind, "label": {"es": es, "en": en}, "required": required}
    if options:
        f["options"] = options
    if default is not None:
        f["default"] = default
    if hint_es:
        f["hint"] = {"es": hint_es, "en": hint_en or hint_es}
    return f


# Campos presentes en TODAS las subtarjetas
COMMON_FIELDS = [
    F("title", "text", "Título", "Title", required=True),
    F("description", "textarea", "Texto para el visitante", "Text for the visitor"),
    F("image", "image", "Imagen", "Image"),
    F("visibility", "select", "Visibilidad", "Visibility", options=[{"value": "public", "es": "Pública (en la tarjeta)", "en": "Public (on the card)"}, {"value": "private", "es": "Privada (solo tú y tu equipo)", "en": "Private (you and your team)"}], default="public"),
    F("starts_at", "datetime", "Desde", "From"),
    F("ends_at", "datetime", "Hasta", "Until"),
    F("limit", "number", "Cupos / usos máximos", "Max slots / uses", hint_es="Vacío = sin límite", hint_en="Empty = no limit"),
    F("cta_label", "text", "Texto del botón", "Button label"),
    F("cta_url", "url", "Destino del botón", "Button destination", hint_es="Enlace, WhatsApp o «chat» para abrir tu chat BRUNO", hint_en="Link, WhatsApp or “chat” to open your BRUNO chat"),
]

SEL = lambda *pairs: [{"value": v, "es": es, "en": en} for v, es, en in pairs]  # noqa: E731

# id → definición compartida
KINDS = {
    # ── NEGOCIO ──
    "promocion": {"name": {"es": "Promoción", "en": "Promotion"}, "desc": {"es": "Beneficio con productos, sedes, fechas y condiciones; se muestra solo con su estado real.", "en": "Benefit with products, locations, dates and terms; shown only with its real state."}, "multi": True, "action": "cta",
                  "fields": [F("benefit", "text", "Beneficio", "Benefit", True), F("products", "list", "Productos incluidos", "Products included"), F("locations", "list", "Sedes", "Locations"), F("conditions", "textarea", "Condiciones", "Terms")]},
    "cupon": {"name": {"es": "Cupón", "en": "Coupon"}, "desc": {"es": "Código o QR con descuento, elegibilidad, vigencia y límites; el operador valida antes de confirmar.", "en": "Code or QR with discount, eligibility, validity and limits; the operator validates before confirming."}, "multi": True, "action": "redeem",
              "fields": [F("discount", "text", "Descuento", "Discount", True), F("code", "text", "Código", "Code", hint_es="Vacío = BRUNO genera uno", hint_en="Empty = BRUNO generates one"), F("eligibility", "textarea", "Quién puede usarlo", "Who can use it"), F("per_user_limit", "number", "Usos por persona", "Uses per person", default=1)]},
    "sellos_compra": {"name": {"es": "Sellos por compra", "en": "Purchase stamps"}, "desc": {"es": "Cada compra válida suma un sello; al completar la meta se desbloquea la recompensa.", "en": "Each valid purchase adds a stamp; completing the goal unlocks the reward."}, "multi": True, "action": "stamps",
                      "fields": [F("goal", "number", "Compras para la recompensa", "Purchases for the reward", True, default=10), F("reward", "text", "Recompensa", "Reward", True), F("min_amount", "number", "Compra mínima", "Minimum purchase"), F("locations", "list", "Sedes", "Locations"), F("exclusions", "textarea", "Exclusiones", "Exclusions")]},
    "sellos_visita": {"name": {"es": "Sellos por visita", "en": "Visit stamps"}, "desc": {"es": "Meta de visitas, intervalo mínimo, sedes y recompensa; el operador verifica cada visita.", "en": "Visit goal, minimum interval, locations and reward; the operator verifies each visit."}, "multi": True, "action": "stamps",
                      "fields": [F("goal", "number", "Visitas para la recompensa", "Visits for the reward", True, default=5), F("interval_hours", "number", "Horas mínimas entre visitas", "Minimum hours between visits", default=24), F("reward", "text", "Recompensa", "Reward", True), F("locations", "list", "Sedes", "Locations")]},
    "referidos": {"name": {"es": "Referidos", "en": "Referrals"}, "desc": {"es": "Enlace personal para recomendar; el beneficio se libera al confirmar la acción elegible.", "en": "Personal link to recommend; the benefit is released once the eligible action is confirmed."}, "multi": False, "action": "referral",
                  "fields": [F("reward_referrer", "text", "Premio para quien refiere", "Reward for the referrer", True), F("reward_referred", "text", "Premio para el referido", "Reward for the referred"), F("qualifying_action", "select", "Acción que califica", "Qualifying action", options=SEL(("compra", "Compra", "Purchase"), ("reserva", "Reserva", "Booking"), ("registro", "Registro", "Sign-up")), default="compra"), F("max_per_user", "number", "Máximo por persona", "Max per person")]},
    "catalogo": {"name": {"es": "Catálogo", "en": "Catalog"}, "desc": {"es": "Artículos propios o productos activos de tu tienda MALL; la ficha original manda en precio y disponibilidad.", "en": "Your items or active MALL products; the original listing rules price and availability."}, "multi": False, "action": "catalog",
                 "fields": [F("items", "list", "Artículos", "Items", hint_es="Nombre · precio · enlace o id del producto MALL", hint_en="Name · price · link or MALL product id"), F("mode", "select", "Acción del visitante", "Visitor action", options=SEL(("consultar", "Consultar", "Inquire"), ("reservar", "Reservar", "Reserve"), ("comprar", "Comprar", "Buy")), default="consultar")]},
    "reservas": {"name": {"es": "Reservas", "en": "Bookings"}, "desc": {"es": "Horarios, duración, capacidad, sede y reglas de cancelación; protege el último cupo.", "en": "Hours, duration, capacity, location and cancellation rules; protects the last slot."}, "multi": True, "action": "booking",
                 "fields": [F("duration_min", "number", "Duración (min)", "Duration (min)", default=30), F("capacity", "number", "Capacidad por turno", "Capacity per slot", default=1), F("location", "text", "Sede", "Location"), F("timezone", "text", "Zona horaria", "Time zone", default="America/Bogota"), F("hours", "textarea", "Horarios disponibles", "Available hours", hint_es="Ej. Lun–Vie 9:00–18:00", hint_en="E.g. Mon–Fri 9:00–18:00"), F("cancel_policy", "textarea", "Cancelaciones", "Cancellations")]},
    "cotizacion": {"name": {"es": "Solicitud de cotización", "en": "Quote request"}, "desc": {"es": "Formulario con campos y fotos opcionales; respondes en la conversación vinculada.", "en": "Form with fields and optional photos; you reply in the linked conversation."}, "multi": False, "action": "form",
                   "fields": [F("questions", "list", "Preguntas del formulario", "Form questions"), F("allow_photos", "toggle", "Permitir fotos", "Allow photos", default=True)]},
    "combos": {"name": {"es": "Combos", "en": "Bundles"}, "desc": {"es": "Productos o servicios incluidos, precio y vigencia; si un componente falta, el combo cambia de estado.", "en": "Included products or services, price and validity; if a component is missing the bundle changes state."}, "multi": True, "action": "cta",
               "fields": [F("items", "list", "Incluye", "Includes", True), F("price", "text", "Precio", "Price", True), F("availability", "textarea", "Disponibilidad", "Availability")]},
    "credencial_empleado": {"name": {"es": "Credencial de empleado", "en": "Employee credential"}, "desc": {"es": "Afiliación por @usuario con cargo, sede, ID y vigencia; verificable por QR.", "en": "Affiliation by @username with role, location, ID and validity; QR-verifiable."}, "multi": False, "action": "affiliation",
                            "fields": [F("roles", "list", "Cargos", "Roles"), F("locations", "list", "Sedes", "Locations"), F("validity_days", "number", "Vigencia (días)", "Validity (days)", default=365)]},
    # ── FASE 5 · AFILIACIONES ──
    "membresia": {"name": {"es": "Membresía", "en": "Membership"}, "desc": {"es": "Clientes que se afilian al negocio: niveles por puntos, beneficios por nivel y código de miembro con QR.", "en": "Customers who join the business: point tiers, per-tier benefits and a member code with QR."}, "multi": False, "action": "membership",
                  "fields": [F("tiers", "list", "Niveles (Nombre · puntos · beneficio)", "Tiers (Name · points · benefit)", hint_es="Ej.: Plata · 0 · 5 % de descuento", hint_en="E.g. Silver · 0 · 5% off"),
                             F("points_per_visit", "number", "Puntos por visita", "Points per visit", default=10), F("points_per_amount", "number", "Puntos por cada 1.000 de compra", "Points per 1,000 spent", default=0),
                             F("welcome_benefit", "text", "Beneficio de bienvenida", "Welcome benefit")]},
    "afiliados": {"name": {"es": "Programa de afiliados", "en": "Affiliate program"}, "desc": {"es": "Enlaces de afiliado con comisión por venta, reserva o activación; el negocio registra y paga las comisiones.", "en": "Affiliate links with a commission per sale, booking or activation; the business records and pays commissions."}, "multi": False, "action": "affiliate",
                  "fields": [F("commission_type", "select", "Tipo de comisión", "Commission type", options=SEL(("percent", "% de la venta", "% of the sale"), ("fixed", "Monto fijo por conversión", "Fixed amount per conversion")), default="percent"),
                             F("commission_value", "number", "Comisión", "Commission", default=10),
                             F("conversion", "select", "Qué cuenta como conversión", "What counts as a conversion", options=SEL(("venta", "Venta registrada", "Registered sale"), ("reserva", "Reserva completada", "Completed booking"), ("activacion", "Activación / alta", "Activation / sign-up")), default="venta"),
                             F("hold_days", "number", "Días de espera antes de aprobar", "Hold days before approval", default=7), F("terms", "textarea", "Condiciones", "Terms")]},
    "afiliaciones": {"name": {"es": "Afiliaciones", "en": "Affiliations"}, "desc": {"es": "Vincula tarjetas Personal o Negocio a la empresa como empleados, sedes o aliados, con permisos y directorio.", "en": "Link Personal or Business cards to the company as employees, branches or partners, with permissions and a directory."}, "multi": False, "action": "company",
                     "fields": [F("roles", "list", "Roles", "Roles", default=["Empleado", "Sede", "Aliado"]),
                                F("public_directory", "select", "Directorio público", "Public directory", options=SEL(("yes", "Sí, mostrar afiliados en la tarjeta", "Yes, show affiliates on the card"), ("no", "No, solo interno", "No, internal only")), default="yes"),
                                F("accept_requests", "select", "Aceptar solicitudes de afiliación", "Accept affiliation requests", options=SEL(("yes", "Sí", "Yes"), ("no", "No", "No")), default="yes")]},
    # ── EMPRESA ──
    "directorio": {"name": {"es": "Directorio", "en": "Directory"}, "desc": {"es": "Integrantes autorizados con su visibilidad y canal laboral.", "en": "Authorized members with their visibility and work channel."}, "multi": False, "action": "directory",
                   "fields": [F("members", "list", "@usuarios autorizados", "Authorized @usernames"), F("channel", "select", "Canal de contacto", "Contact channel", options=SEL(("chat", "Chat BRUNO", "BRUNO chat"), ("email", "Correo", "Email"), ("phone", "Teléfono", "Phone")), default="chat")]},
    "sucursales": {"name": {"es": "Sucursales", "en": "Branches"}, "desc": {"es": "Dirección, horarios, contacto y mapa de cada sede.", "en": "Address, hours, contact and map for each location."}, "multi": True, "action": "map",
                   "fields": [F("address", "text", "Dirección", "Address", True), F("hours", "textarea", "Horarios", "Hours"), F("phone", "text", "Teléfono", "Phone"), F("map_url", "url", "Enlace de mapa", "Map link")]},
    "servicios_corporativos": {"name": {"es": "Servicios corporativos", "en": "Corporate services"}, "desc": {"es": "Servicios por área con sus responsables.", "en": "Services by area with their owners."}, "multi": False, "action": "cta",
                               "fields": [F("services", "list", "Servicios", "Services", hint_es="Servicio · área · responsable", hint_en="Service · area · owner")]},
    "portafolio": {"name": {"es": "Portafolio", "en": "Portfolio"}, "desc": {"es": "Proyectos, fotos y resultados; consulta por un trabajo similar.", "en": "Projects, photos and results; ask for similar work."}, "multi": True, "action": "cta",
                   "fields": [F("results", "textarea", "Resultados", "Results"), F("services", "list", "Servicios relacionados", "Related services")]},
    "cotizacion_empresarial": {"name": {"es": "Cotización empresarial", "en": "Business quote"}, "desc": {"es": "Preguntas por servicio; el pedido llega al área asignada.", "en": "Questions per service; the request reaches the assigned area."}, "multi": False, "action": "form",
                               "fields": [F("areas", "list", "Áreas", "Areas"), F("questions", "list", "Preguntas", "Questions")]},
    "agenda_reuniones": {"name": {"es": "Agenda de reuniones", "en": "Meeting scheduler"}, "desc": {"es": "Personas, horarios y disponibilidad por departamento.", "en": "People, hours and availability per department."}, "multi": True, "action": "booking",
                         "fields": [F("department", "text", "Departamento", "Department"), F("people", "list", "Personas (@usuarios)", "People (@usernames)"), F("hours", "textarea", "Horarios", "Hours"), F("duration_min", "number", "Duración (min)", "Duration (min)", default=30)]},
    "documentos": {"name": {"es": "Documentos públicos", "en": "Public documents"}, "desc": {"es": "Documentos aprobados con título y versión.", "en": "Approved documents with title and version."}, "multi": False, "action": "files",
                   "fields": [F("documents", "list", "Documentos", "Documents", hint_es="Título · versión · enlace", hint_en="Title · version · link")]},
    "proveedores": {"name": {"es": "Registro de proveedores", "en": "Supplier registration"}, "desc": {"es": "Formulario y bandeja privada de solicitudes.", "en": "Form and private inbox of applications."}, "multi": False, "action": "form",
                    "fields": [F("questions", "list", "Preguntas", "Questions"), F("requirements", "textarea", "Requisitos", "Requirements")]},
    "vacantes": {"name": {"es": "Vacantes", "en": "Job openings"}, "desc": {"es": "Ofertas activas de la empresa; cada botón abre la vacante original.", "en": "Active openings; each button opens the original job card."}, "multi": False, "action": "links",
                 "fields": [F("job_cards", "list", "Ofertas laborales vinculadas", "Linked job cards", hint_es="Enlaces /c/… de tus tarjetas de Oferta laboral", hint_en="/c/… links of your Job offer cards")]},
    # ── EVENTO ──
    "registro_asistentes": {"name": {"es": "Registro de asistentes", "en": "Attendee registration"}, "desc": {"es": "Fechas, cupos y acompañantes; confirmar o cancelar.", "en": "Dates, capacity and companions; confirm or cancel."}, "multi": False, "action": "rsvp",
                            "fields": [F("companions_max", "number", "Acompañantes máximos", "Max companions", default=0), F("close_at", "datetime", "Cierre de registros", "Registration closes")]},
    "entrada_qr": {"name": {"es": "Entrada QR", "en": "QR ticket"}, "desc": {"es": "Pase individual o familiar validado por el operador; sin ingresos duplicados.", "en": "Individual or family pass validated by the operator; no duplicate entries."}, "multi": False, "action": "ticket",
                   "fields": [F("pass_type", "select", "Tipo de pase", "Pass type", options=SEL(("individual", "Individual", "Individual"), ("familiar", "Familiar", "Family")), default="individual"), F("gates", "list", "Puntos de acceso", "Access points")]},
    "agenda": {"name": {"es": "Agenda", "en": "Schedule"}, "desc": {"es": "Bloques con hora, lugar y descripción; agregar al calendario.", "en": "Blocks with time, place and description; add to calendar."}, "multi": False, "action": "schedule",
               "fields": [F("blocks", "list", "Bloques", "Blocks", hint_es="Hora · actividad · lugar", hint_en="Time · activity · place"), F("timezone", "text", "Zona horaria", "Time zone", default="America/Bogota")]},
    "ponentes": {"name": {"es": "Ponentes o artistas", "en": "Speakers or artists"}, "desc": {"es": "Biografía, actividad y enlaces autorizados.", "en": "Bio, activity and authorized links."}, "multi": True, "action": "cta",
                 "fields": [F("bio", "textarea", "Biografía", "Bio"), F("session", "text", "Actividad / sesión", "Activity / session")]},
    "ubicacion": {"name": {"es": "Ubicación", "en": "Venue"}, "desc": {"es": "Sede, acceso y parqueadero; «Cómo llegar» abre el mapa.", "en": "Venue, access and parking; “Directions” opens the map."}, "multi": False, "action": "map",
                  "fields": [F("venue", "text", "Sede", "Venue", True), F("address", "text", "Dirección", "Address"), F("access_notes", "textarea", "Instrucciones de acceso", "Access instructions"), F("parking", "textarea", "Parqueadero", "Parking"), F("map_url", "url", "Enlace de mapa", "Map link"), F("private_address", "toggle", "Dirección solo para invitados", "Address only for guests")]},
    "album_colaborativo": {"name": {"es": "Álbum colaborativo", "en": "Collaborative album"}, "desc": {"es": "Invitados autorizados suben fotos con autor; aprobación y PIN opcionales.", "en": "Authorized guests upload photos with author; optional approval and PIN."}, "multi": False, "action": "album",
                           "fields": [F("requires_approval", "toggle", "Aprobar antes de mostrar", "Approve before showing"), F("pin", "text", "PIN de acceso", "Access PIN"), F("allow_download", "toggle", "Permitir descargar", "Allow download", default=True)]},
    "avisos": {"name": {"es": "Avisos", "en": "Announcements"}, "desc": {"es": "Cambios publicados en el evento y sus invitaciones; aviso interno y correo (nunca SMS).", "en": "Changes published on the event and its invitations; in-app and email (never SMS)."}, "multi": True, "action": "notice",
               "fields": [F("channels", "select", "Canales", "Channels", options=SEL(("interno", "Notificación interna", "In-app"), ("interno_correo", "Interna + correo", "In-app + email")), default="interno")]},
    "preguntas_escenario": {"name": {"es": "Preguntas al escenario", "en": "Questions to the stage"}, "desc": {"es": "El moderador aprueba y ordena; la audiencia ve las aprobadas.", "en": "The moderator approves and orders; the audience sees approved ones."}, "multi": False, "action": "qa",
                            "fields": [F("moderation", "toggle", "Requiere moderación", "Requires moderation", default=True)]},
    "encuesta": {"name": {"es": "Encuesta", "en": "Survey"}, "desc": {"es": "Preguntas, cierre y visibilidad de resultados.", "en": "Questions, closing and results visibility."}, "multi": True, "action": "survey",
                 "fields": [F("questions", "list", "Preguntas", "Questions", True), F("close_at", "datetime", "Cierre", "Closes"), F("results_public", "toggle", "Resultados públicos", "Public results")]},
    "materiales": {"name": {"es": "Materiales", "en": "Materials"}, "desc": {"es": "Archivos, enlaces o recursos de una sesión.", "en": "Files, links or resources of a session."}, "multi": True, "action": "files",
                   "fields": [F("files", "list", "Archivos / enlaces", "Files / links", hint_es="Título · enlace", hint_en="Title · link")]},
    # ── INVITACIÓN ──
    "confirmar_asistencia": {"name": {"es": "Confirmar asistencia", "en": "RSVP"}, "desc": {"es": "Aceptar, rechazar o modificar dentro del plazo; actualiza el evento vinculado.", "en": "Accept, decline or change before the deadline; updates the linked event."}, "multi": False, "action": "rsvp",
                             "fields": [F("deadline", "datetime", "Plazo", "Deadline"), F("allow_modify", "toggle", "Permitir cambios", "Allow changes", default=True), F("event_link", "url", "Evento vinculado", "Linked event", hint_es="Enlace /e/… del evento", hint_en="/e/… event link")]},
    "acompanantes": {"name": {"es": "Acompañantes", "en": "Companions"}, "desc": {"es": "Máximo por invitado dentro del cupo global.", "en": "Max per guest within the global capacity."}, "multi": False, "action": "rsvp",
                     "fields": [F("max_companions", "number", "Máximo por invitado", "Max per guest", True, default=1)]},
    "pase_qr": {"name": {"es": "Pase QR", "en": "QR pass"}, "desc": {"es": "Pase individual o familiar tras confirmar; misma validación que el evento.", "en": "Individual or family pass after confirming; same validation as the event."}, "multi": False, "action": "ticket",
                "fields": [F("pass_type", "select", "Tipo de pase", "Pass type", options=SEL(("individual", "Individual", "Individual"), ("familiar", "Familiar", "Family")), default="individual")]},
    "calendario": {"name": {"es": "Calendario", "en": "Calendar"}, "desc": {"es": "Entrada con fecha, hora, zona horaria, lugar y enlace vigentes.", "en": "Entry with current date, time, time zone, place and link."}, "multi": False, "action": "calendar",
                   "fields": [F("venue", "text", "Lugar", "Place"), F("timezone", "text", "Zona horaria", "Time zone", default="America/Bogota"), F("link", "url", "Enlace", "Link")]},
    "como_llegar": {"name": {"es": "Cómo llegar", "en": "Directions"}, "desc": {"es": "Mapa del lugar e instrucciones para ese invitado.", "en": "Venue map and instructions for that guest."}, "multi": False, "action": "map",
                    "fields": [F("map_url", "url", "Enlace de mapa", "Map link", True), F("instructions", "textarea", "Instrucciones", "Instructions")]},
    "programa": {"name": {"es": "Programa", "en": "Program"}, "desc": {"es": "Horarios y actividades; puede seguir la agenda del evento.", "en": "Times and activities; can follow the event schedule."}, "multi": False, "action": "schedule",
                 "fields": [F("blocks", "list", "Bloques", "Blocks", hint_es="Hora · actividad", hint_en="Time · activity"), F("use_event_agenda", "toggle", "Usar la agenda del evento", "Use the event schedule")]},
    "seleccion_menu": {"name": {"es": "Selección de menú", "en": "Menu choice"}, "desc": {"es": "Opciones y plazo; el invitado elige y puede cambiar mientras esté abierto.", "en": "Options and deadline; the guest chooses and can change while open."}, "multi": False, "action": "choice",
                       "fields": [F("options", "list", "Opciones", "Options", True), F("deadline", "datetime", "Plazo", "Deadline")]},
    "mesa_asiento": {"name": {"es": "Mesa o asiento", "en": "Table or seat"}, "desc": {"es": "Asignación dentro del cupo; sin asientos duplicados.", "en": "Assignment within capacity; no duplicate seats."}, "multi": False, "action": "seating",
                     "fields": [F("assignments", "list", "Asignaciones", "Assignments", hint_es="@usuario · mesa / asiento", hint_en="@username · table / seat")]},
    "lista_regalos": {"name": {"es": "Lista de regalos", "en": "Gift list"}, "desc": {"es": "Artículos y enlaces; reservas sin exponer quién reservó.", "en": "Items and links; reservations without exposing who reserved."}, "multi": False, "action": "gifts",
                      "fields": [F("gifts", "list", "Regalos", "Gifts", hint_es="Regalo · enlace", hint_en="Gift · link"), F("allow_reserve", "toggle", "Permitir reservar", "Allow reserving", default=True)]},
    "mensaje_anfitrion": {"name": {"es": "Mensaje al anfitrión", "en": "Message the host"}, "desc": {"es": "Consulta o nota en la conversación privada.", "en": "Question or note in the private conversation."}, "multi": False, "action": "chat",
                          "fields": [F("prompt", "text", "Texto de invitación a escribir", "Prompt text")]},
    # ── OFERTA LABORAL ──
    "postulacion": {"name": {"es": "Postulación", "en": "Application"}, "desc": {"es": "Formulario con confirmación; llega a la vacante correcta.", "en": "Form with confirmation; reaches the right opening."}, "multi": False, "action": "form",
                    "fields": [F("questions", "list", "Campos del formulario", "Form fields"), F("requires_cv", "toggle", "Exigir CV", "Require CV", default=True)]},
    "requisitos": {"name": {"es": "Requisitos", "en": "Requirements"}, "desc": {"es": "Habilidades y requisitos antes de postular.", "en": "Skills and requirements before applying."}, "multi": False, "action": "info",
                   "fields": [F("skills", "list", "Habilidades", "Skills"), F("requirements", "list", "Requisitos", "Requirements")]},
    "condiciones": {"name": {"es": "Condiciones", "en": "Terms"}, "desc": {"es": "Jornada, modalidad, ubicación y rango salarial.", "en": "Schedule, modality, location and salary range."}, "multi": False, "action": "info",
                    "fields": [F("schedule", "text", "Jornada", "Schedule"), F("modality", "select", "Modalidad", "Modality", options=SEL(("presencial", "Presencial", "On-site"), ("remoto", "Remoto", "Remote"), ("hibrido", "Híbrido", "Hybrid"))), F("location", "text", "Ubicación", "Location"), F("salary_min", "number", "Salario mínimo", "Min salary"), F("salary_max", "number", "Salario máximo", "Max salary"), F("currency", "text", "Moneda", "Currency", default="USD")]},
    "cv_portafolio": {"name": {"es": "CV y portafolio", "en": "CV and portfolio"}, "desc": {"es": "Archivos o enlaces bajo control del candidato.", "en": "Files or links under the candidate's control."}, "multi": False, "action": "files",
                      "fields": [F("accept_files", "toggle", "Aceptar archivos", "Accept files", default=True), F("accept_links", "toggle", "Aceptar enlaces", "Accept links", default=True)]},
    "preguntas_postulacion": {"name": {"es": "Preguntas de postulación", "en": "Application questions"}, "desc": {"es": "Respuestas obligatorias guardadas con la postulación.", "en": "Required answers saved with the application."}, "multi": False, "action": "form",
                              "fields": [F("questions", "list", "Preguntas", "Questions", True)]},
    "agenda_entrevista": {"name": {"es": "Agenda de entrevista", "en": "Interview scheduling"}, "desc": {"es": "Horarios ofrecidos al candidato; ambos ven el estado.", "en": "Slots offered to the candidate; both see the state."}, "multi": False, "action": "booking",
                          "fields": [F("slots", "list", "Horarios", "Slots", hint_es="Fecha · hora", hint_en="Date · time"), F("duration_min", "number", "Duración (min)", "Duration (min)", default=30)]},
    "estado_privado": {"name": {"es": "Estado privado", "en": "Private status"}, "desc": {"es": "Etapas visibles solo para cada candidato y notas internas.", "en": "Stages visible only to each candidate plus internal notes."}, "multi": False, "action": "status",
                       "fields": [F("stages", "list", "Etapas", "Stages", default=["Recibida", "En revisión", "Entrevista", "Finalista", "Cerrada"])]},
    "faq": {"name": {"es": "Preguntas frecuentes", "en": "FAQ"}, "desc": {"es": "Respuestas publicadas y consultas adicionales.", "en": "Published answers and extra questions."}, "multi": False, "action": "info",
            "fields": [F("items", "list", "Preguntas y respuestas", "Questions and answers", hint_es="Pregunta · respuesta", hint_en="Question · answer")]},
    "compartir_oferta": {"name": {"es": "Compartir oferta", "en": "Share offer"}, "desc": {"es": "Enlace y QR directos a la oferta original.", "en": "Direct link and QR to the original offer."}, "multi": False, "action": "share", "fields": []},
    "contacto_reclutamiento": {"name": {"es": "Contacto de reclutamiento", "en": "Recruiting contact"}, "desc": {"es": "Canal laboral autorizado y vigente.", "en": "Authorized, current work channel."}, "multi": False, "action": "chat",
                               "fields": [F("recruiter", "text", "@usuario responsable", "Responsible @username"), F("channel", "select", "Canal", "Channel", options=SEL(("chat", "Chat BRUNO", "BRUNO chat"), ("email", "Correo", "Email")), default="chat")]},
    # ── BÚSQUEDA DE PERSONAL ──
    "perfiles_solicitados": {"name": {"es": "Perfiles solicitados", "en": "Requested profiles"}, "desc": {"es": "Varios cargos con cupos y requisitos.", "en": "Several roles with openings and requirements."}, "multi": False, "action": "form",
                             "fields": [F("profiles", "list", "Perfiles", "Profiles", True, hint_es="Cargo · cupos · requisitos", hint_en="Role · openings · requirements")]},
    "bolsa_talento": {"name": {"es": "Bolsa de talento", "en": "Talent pool"}, "desc": {"es": "Inscripción voluntaria, editable y retirable.", "en": "Voluntary, editable, withdrawable sign-up."}, "multi": False, "action": "form",
                      "fields": [F("consent_text", "textarea", "Texto de consentimiento", "Consent text")]},
    "referidos_talento": {"name": {"es": "Referidos", "en": "Referrals"}, "desc": {"es": "Enlace al perfil solicitado con atribución permitida.", "en": "Link to the requested profile with permitted attribution."}, "multi": False, "action": "referral",
                          "fields": [F("reward", "text", "Reconocimiento", "Recognition")]},
    "disponibilidad": {"name": {"es": "Disponibilidad", "en": "Availability"}, "desc": {"es": "Fechas y turnos elegidos por la persona.", "en": "Dates and shifts chosen by the person."}, "multi": False, "action": "form",
                       "fields": [F("shifts", "list", "Turnos", "Shifts")]},
    "zona_trabajo": {"name": {"es": "Zona de trabajo", "en": "Work area"}, "desc": {"es": "Zonas de interés o cobertura.", "en": "Areas of interest or coverage."}, "multi": False, "action": "form",
                     "fields": [F("zones", "list", "Zonas", "Areas")]},
    "experiencia_oficios": {"name": {"es": "Experiencia y oficios", "en": "Experience and trades"}, "desc": {"es": "Habilidades, experiencia y referencias opcionales.", "en": "Skills, experience and optional references."}, "multi": False, "action": "form",
                            "fields": [F("trades", "list", "Oficios", "Trades")]},
    "cuestionario_inicial": {"name": {"es": "Cuestionario inicial", "en": "Initial questionnaire"}, "desc": {"es": "Respuestas por perfil con revisión humana.", "en": "Answers per profile with human review."}, "multi": False, "action": "form",
                             "fields": [F("questions", "list", "Preguntas", "Questions", True)]},
    "entrevistas_grupales": {"name": {"es": "Entrevistas grupales", "en": "Group interviews"}, "desc": {"es": "Horarios y cupos; reservar, cancelar o cambiar.", "en": "Slots and capacity; book, cancel or change."}, "multi": False, "action": "booking",
                             "fields": [F("sessions", "list", "Sesiones", "Sessions", hint_es="Fecha · hora · cupos", hint_en="Date · time · capacity")]},
    "bandeja_candidatos": {"name": {"es": "Bandeja de candidatos", "en": "Candidate inbox"}, "desc": {"es": "Postulaciones y estado por cargo; responsables y acciones.", "en": "Applications and state per role; owners and actions."}, "multi": False, "action": "inbox",
                           "fields": [F("assignees", "list", "Responsables (@usuarios)", "Owners (@usernames)")]},
    "alertas_futuras": {"name": {"es": "Alertas futuras", "en": "Future alerts"}, "desc": {"es": "Suscripción a convocatorias; aviso interno y correo (nunca SMS).", "en": "Subscription to calls; in-app and email (never SMS)."}, "multi": False, "action": "subscribe",
                        "fields": [F("topics", "list", "Temas", "Topics")]},
    # ── SOLICITUD DE SERVICIO ──
    "alcance": {"name": {"es": "Alcance", "en": "Scope"}, "desc": {"es": "Necesidad y requisitos; los prestadores pasan a cotizar.", "en": "Need and requirements; providers move on to quote."}, "multi": False, "action": "info",
                "fields": [F("category", "text", "Categoría", "Category"), F("requirements", "list", "Requisitos", "Requirements")]},
    "fotos_archivos": {"name": {"es": "Fotos y archivos", "en": "Photos and files"}, "desc": {"es": "Evidencias con visibilidad elegida.", "en": "Evidence with chosen visibility."}, "multi": False, "action": "files",
                       "fields": [F("files", "list", "Archivos", "Files", hint_es="Título · enlace", hint_en="Title · link"), F("files_visibility", "select", "Quién puede verlos", "Who can see them", options=SEL(("participantes", "Participantes autorizados", "Authorized participants"), ("todos", "Todos", "Everyone")), default="participantes")]},
    "fecha_urgencia": {"name": {"es": "Fecha y urgencia", "en": "Date and urgency"}, "desc": {"es": "Plazos y turnos preferidos.", "en": "Deadlines and preferred shifts."}, "multi": False, "action": "info",
                       "fields": [F("deadline", "datetime", "Plazo", "Deadline"), F("urgency", "select", "Urgencia", "Urgency", options=SEL(("normal", "Normal", "Normal"), ("alta", "Alta", "High"), ("urgente", "Urgente", "Urgent")), default="normal"), F("preferred_shifts", "list", "Turnos preferidos", "Preferred shifts")]},
    "ubicacion_servicio": {"name": {"es": "Ubicación", "en": "Location"}, "desc": {"es": "Zona aproximada pública; dirección exacta solo con autorización.", "en": "Public approximate area; exact address only with authorization."}, "multi": False, "action": "map",
                           "fields": [F("zone", "text", "Zona aproximada", "Approximate area", True), F("exact_address", "text", "Dirección exacta (privada)", "Exact address (private)")]},
    "presupuesto": {"name": {"es": "Presupuesto", "en": "Budget"}, "desc": {"es": "Rango opcional con la visibilidad elegida.", "en": "Optional range with chosen visibility."}, "multi": False, "action": "info",
                    "fields": [F("budget_min", "number", "Mínimo", "Min"), F("budget_max", "number", "Máximo", "Max"), F("currency", "text", "Moneda", "Currency", default="USD")]},
    "cotizaciones": {"name": {"es": "Cotizaciones", "en": "Quotes"}, "desc": {"es": "Precio, alcance, plazo y vigencia; elegir o declinar propuestas.", "en": "Price, scope, term and validity; choose or decline proposals."}, "multi": False, "action": "quotes",
                     "fields": [F("deadline", "datetime", "Recibir hasta", "Receive until"), F("max_quotes", "number", "Máximo de propuestas", "Max proposals")]},
    "preguntas_privadas": {"name": {"es": "Preguntas privadas", "en": "Private questions"}, "desc": {"es": "Conversación entre solicitante y prestador para esta solicitud.", "en": "Conversation between requester and provider for this request."}, "multi": False, "action": "chat", "fields": []},
    "agenda_visita": {"name": {"es": "Agenda de visita", "en": "Visit scheduling"}, "desc": {"es": "Proponer, confirmar o cancelar fecha y hora.", "en": "Propose, confirm or cancel date and time."}, "multi": False, "action": "booking",
                      "fields": [F("slots", "list", "Horarios propuestos", "Proposed slots")]},
    "estado_servicio": {"name": {"es": "Estado", "en": "Status"}, "desc": {"es": "Abierta, en conversación, asignada, completada o cerrada.", "en": "Open, in conversation, assigned, completed or closed."}, "multi": False, "action": "status",
                        "fields": [F("stage", "select", "Etapa actual", "Current stage", options=SEL(("abierta", "Abierta", "Open"), ("en_conversacion", "En conversación", "In conversation"), ("asignada", "Asignada", "Assigned"), ("completada", "Completada", "Completed"), ("cerrada", "Cerrada", "Closed")), default="abierta")]},
    "evaluacion": {"name": {"es": "Evaluación", "en": "Review"}, "desc": {"es": "Una respuesta por participante al completar el servicio.", "en": "One answer per participant once the service is completed."}, "multi": False, "action": "review",
                   "fields": [F("criteria", "list", "Criterios", "Criteria", default=["Puntualidad", "Calidad", "Trato"])]},
    # ── ANTESALA (varias tarjetas BRUNO en un solo enlace y QR) ──
    "tarjetas_incluidas": {"name": {"es": "Tarjetas incluidas", "en": "Included cards"}, "desc": {"es": "Tarjetas BRUNO propias o autorizadas que se muestran dentro de la antesala; el servidor valida que existan, sean públicas y no formen ciclos.", "en": "Your own or authorized BRUNO cards shown inside the lobby; the server checks they exist, are public and form no cycles."}, "multi": False, "action": "cards",
                           "fields": [F("cards", "list", "Tarjetas", "Cards", True, hint_es="Un enlace /c/… o id por línea", hint_en="One /c/… link or id per line"), F("layout", "select", "Presentación", "Layout", options=SEL(("grid", "Cuadrícula", "Grid"), ("list", "Lista", "List")), default="grid")]},
    "destacada": {"name": {"es": "Destacada del momento", "en": "Featured now"}, "desc": {"es": "Una tarjeta incluida que se muestra primero y en grande durante su vigencia.", "en": "One included card shown first and larger while it is current."}, "multi": False, "action": "cards",
                  "fields": [F("card", "text", "Tarjeta destacada", "Featured card", True, hint_es="Enlace /c/… o id (debe estar incluida)", hint_en="/c/… link or id (must be included)"), F("reason", "text", "Motivo", "Reason")]},
    "bienvenida": {"name": {"es": "Mensaje de bienvenida", "en": "Welcome message"}, "desc": {"es": "Texto corto y video opcional que recibe a quien entra.", "en": "Short text and optional video greeting whoever enters."}, "multi": False, "action": "info",
                   "fields": [F("video_url", "url", "Video (enlace)", "Video (link)")]},
    "horario": {"name": {"es": "Horario de atención", "en": "Opening hours"}, "desc": {"es": "Horario y zona horaria; muestra si ahora está abierto.", "en": "Hours and time zone; shows whether it is open now."}, "multi": False, "action": "info",
                "fields": [F("hours", "textarea", "Horario", "Hours", True, hint_es="Ej. Lun–Vie 9:00–18:00", hint_en="E.g. Mon–Fri 9:00–18:00"), F("timezone", "text", "Zona horaria", "Time zone", default="America/Bogota")]},
    "avisos_antesala": {"name": {"es": "Avisos", "en": "Announcements"}, "desc": {"es": "Novedades de la antesala; quien las sigue recibe aviso interno.", "en": "Lobby news; followers get an in-app notice."}, "multi": True, "action": "notice",
                        "fields": [F("channels", "select", "Canales", "Channels", options=SEL(("interno", "Notificación interna", "In-app"), ("interno_correo", "Interna + correo", "In-app + email")), default="interno")]},
    "acceso": {"name": {"es": "Acceso", "en": "Access"}, "desc": {"es": "Antesala pública, con PIN o solo para @usuarios invitados.", "en": "Public lobby, with PIN or only for invited @usernames."}, "multi": False, "action": "access",
               "fields": [F("mode", "select", "Quién entra", "Who gets in", options=SEL(("public", "Todos", "Everyone"), ("pin", "Con PIN", "With PIN"), ("invited", "Solo invitados", "Invited only")), default="public"), F("pin", "text", "PIN", "PIN"), F("invited", "list", "@usuarios invitados", "Invited @usernames")]},
    "contacto_directo": {"name": {"es": "Contacto directo", "en": "Direct contact"}, "desc": {"es": "Canal único para escribir a quien administra la antesala.", "en": "Single channel to reach the lobby admin."}, "multi": False, "action": "chat",
                         "fields": [F("channel", "select", "Canal", "Channel", options=SEL(("chat", "Chat BRUNO", "BRUNO chat"), ("whatsapp", "WhatsApp", "WhatsApp"), ("phone", "Teléfono", "Phone")), default="chat"), F("value", "text", "Número (si no es chat)", "Number (if not chat)")]},
    "mapa_sedes": {"name": {"es": "Mapa de sedes", "en": "Locations map"}, "desc": {"es": "Sedes de las tarjetas incluidas con su mapa.", "en": "Locations of the included cards with their map."}, "multi": True, "action": "map",
                   "fields": [F("address", "text", "Dirección", "Address", True), F("map_url", "url", "Enlace de mapa", "Map link"), F("hours", "textarea", "Horarios", "Hours")]},
    "solicitud_inclusion": {"name": {"es": "Pedir ser incluido", "en": "Request inclusion"}, "desc": {"es": "Otra tarjeta pide entrar a la antesala; tú apruebas o rechazas.", "en": "Another card asks to join the lobby; you approve or decline."}, "multi": False, "action": "form",
                            "fields": [F("requirements", "textarea", "Requisitos para entrar", "Requirements to join"), F("questions", "list", "Preguntas", "Questions")]},
    "compartir": {"name": {"es": "Compartir", "en": "Share"}, "desc": {"es": "Enlace y QR de la antesala listos para compartir.", "en": "Lobby link and QR ready to share."}, "multi": False, "action": "share", "fields": []},
}

# Exactamente diez opciones por tipo principal
BY_TYPE = {
    "antesala": ["tarjetas_incluidas", "destacada", "bienvenida", "horario", "avisos_antesala", "acceso", "contacto_directo", "mapa_sedes", "solicitud_inclusion", "compartir"],
    "negocio": ["promocion", "cupon", "sellos_compra", "sellos_visita", "referidos", "catalogo", "reservas", "cotizacion", "combos", "credencial_empleado", "membresia", "afiliados"],
    "empresarial": ["credencial_empleado", "directorio", "sucursales", "servicios_corporativos", "portafolio", "cotizacion_empresarial", "agenda_reuniones", "documentos", "proveedores", "vacantes", "afiliaciones", "afiliados"],
    "evento": ["registro_asistentes", "entrada_qr", "agenda", "ponentes", "ubicacion", "album_colaborativo", "avisos", "preguntas_escenario", "encuesta", "materiales"],
    "invitacion": ["confirmar_asistencia", "acompanantes", "pase_qr", "calendario", "como_llegar", "programa", "seleccion_menu", "mesa_asiento", "lista_regalos", "mensaje_anfitrion"],
    "oferta_trabajo": ["postulacion", "requisitos", "condiciones", "cv_portafolio", "preguntas_postulacion", "agenda_entrevista", "estado_privado", "faq", "compartir_oferta", "contacto_reclutamiento"],
    "busqueda_personal": ["perfiles_solicitados", "bolsa_talento", "referidos_talento", "disponibilidad", "zona_trabajo", "experiencia_oficios", "cuestionario_inicial", "entrevistas_grupales", "bandeja_candidatos", "alertas_futuras"],
    "solicitud_servicio": ["alcance", "fotos_archivos", "fecha_urgencia", "ubicacion_servicio", "presupuesto", "cotizaciones", "preguntas_privadas", "agenda_visita", "estado_servicio", "evaluacion"],
}
assert all(10 <= len(v) <= 12 for v in BY_TYPE.values())  # base 10 + Fase 5 (membresía, afiliados, afiliaciones)
assert all(k in KINDS for v in BY_TYPE.values() for k in v)


def catalog_for(card_type: str) -> list:
    return [{"id": k, **KINDS[k], "fields": COMMON_FIELDS + KINDS[k]["fields"]} for k in BY_TYPE.get(card_type, [])]


def kind_def(card_type: str, kind: str):
    return next((k for k in catalog_for(card_type) if k["id"] == kind), None)


def types_with_subcards() -> dict:
    return {t: len(v) for t, v in BY_TYPE.items()}
