# BRUNO · Lugares con pago y enlaces de Stripe

Actualizado el 12 dic 2026. Todos los cobros pasan por la cuenta Stripe de OVC del servidor (variable `STRIPE_API_KEY`). El servidor confirma cada pago directamente con Stripe, nunca con una captura de pantalla.

## 1. Planes «Lo hacemos por ti» (pago único)

Estos son los únicos cobros que usan **Payment Links** de Stripe. El botón «Pagar con Stripe» de cada página usa el Payment Link si está guardado; si no hay uno, abre Stripe Checkout con el mismo precio. Los dos caminos cobran lo mismo y se verifican igual.

| Plan | Página (botón de pagar) | Precio | Producto en Stripe |
|---|---|---|---|
| A · B-Card $30 | https://brunocard.com/servicios/tarjeta-bruno/ | US$30 (Colombia: COP 30.000 con Wompi) | BRUNO · Plan A · B-Card BRUNO |
| B · B-Mall $30 | https://brunocard.com/servicios/tienda-mall/ | US$30 (Colombia: COP 30.000 con Wompi) | BRUNO · Plan B · Tienda B-MALL |
| **D · Plan 50 B-Mall (nuevo)** | https://brunocard.com/servicios/tienda-mall-3d/ | **US$50** (solo Stripe) | BRUNO · Plan D · B-Mall 3D |
| **C · BRUNO Total** | https://brunocard.com/servicios/bruno-total/ | **US$80** (antes US$50; solo Stripe) | BRUNO · Plan C · BRUNO Total |

Página con los 4 planes: https://brunocard.com/servicios/

### Cómo dejar listos los Payment Links

**Opción 1, automática (recomendada).** Con la clave **Live** puesta, entra en Admin → Planes y pulsa **«Generar enlaces»**. El servidor crea en Stripe el producto, el precio y el Payment Link de los 4 planes, con la metadata y la URL de retorno correctas, y los guarda. Los botones empiezan a usarlos solos.

**Opción 2, manual en el panel de Stripe.** Crea un Payment Link por plan con estos datos exactos:
- **Precio:** importe exacto en USD, pago único (US$30, US$30, US$50 o US$80). Si el importe no coincide, el servidor rechaza el pago.
- **Metadata:** `kind` = `bruno_plan` y `plan` = `A`, `B`, `D` o `C`.
- **Después del pago, redirigir a:**
  - A: `https://brunocard.com/servicios/pago?plan=A&session_id={CHECKOUT_SESSION_ID}`
  - B: `https://brunocard.com/servicios/pago?plan=B&session_id={CHECKOUT_SESSION_ID}`
  - D: `https://brunocard.com/servicios/pago?plan=D&session_id={CHECKOUT_SESSION_ID}`
  - C: `https://brunocard.com/servicios/pago?plan=C&session_id={CHECKOUT_SESSION_ID}`

Luego pega cada enlace en Admin → Planes.

**Importante:** si ya existe un Payment Link viejo de **BRUNO Total a US$50**, hay que reemplazarlo. Si no, el botón seguiría abriendo el enlace de $50 y el servidor rechazaría ese pago, porque ahora espera US$80.

**Webhook:** debe apuntar a `https://brunocard.com/api/bruno-service/payments/stripe/webhook` con el evento `checkout.session.completed`. Así queda igual que antes.

## 2. Cobros dentro de la app (Stripe Checkout creado por el servidor)

Estos cobros **no** usan Payment Links. El servidor crea la sesión de pago con el precio de cada compra (por ejemplo, el valor de cada producto o entrada), así que no hay enlaces que crear. Para que funcionen solo se necesitan la clave Live y el webhook de `/api/money/...`.

| Dónde, en la app | Qué se cobra | Precio |
|---|---|---|
| Editor de B-Card → plantillas premium | Plantilla premium | US$3 (300 Oro) |
| Editor de B-Card → «Efectos 3D» (nuevo) | Plantilla 3D | US$5 (500 Oro) |
| Activación de tarjeta (eventos, invitaciones y tipos con costo) | Activación única por tarjeta | Según el país (catálogo de activación) |
| Eventos (álbum) | Activación del evento y paquetes de almacenamiento | US$5 / COP 20.000 · +1 GB US$4,99 · +5 GB US$14,99 |
| B-Mall → crear otra tienda | Tienda adicional (la primera es gratis) | US$20 |
| Octo → comprar Octo Oro | Paquetes de créditos | US$1 / US$5 / US$10… según el paquete |
| Promocionar | Promoción 7 o 30 días | US$9,99 / US$29,99 |
| B-Live | Entradas y regalos | Precio de cada creador (BRUNO cobra y reparte) |
| Marketplace / B-Mall | Carrito de productos y suscripciones de vendedores | Precio de cada producto (BRUNO cobra y reparte) |
| PIUP (NFC físico) | Productos NFC | Catálogo PIUP |
| Premium BRUNO | Suscripción mensual o anual | Precios de la pantalla Premium (Stripe Billing) |

## 3. Pendientes de decisión (no configurados a propósito)

- **B-ook:** la compra devuelve `payments_not_configured` hasta que se conecte el método de pago.
- **Suscripción BRUNO para cobrar fuera de BRUNO:** aún no existe. Mientras tanto, la versión gratis cobra con el Stripe de BRUNO, como está hoy.
- **Google Play y App Store:** lo digital comprado dentro de la app móvil debe ir por la facturación de la tienda. Hay que crear el producto `bruno.template.premium3d` (plantilla 3D de US$5) en Play Console y en App Store Connect.
- **Tarjetas de pago (Evento, Invitación):** el interruptor `paid_cards` debe estar encendido en producción para que se muestre el precio.
