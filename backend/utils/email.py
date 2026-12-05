"""Emergent managed email (Resend). Templates are server-side only; callers pass IDs, never markup."""
import ipaddress
import logging
import os
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException

load_dotenv()
logger = logging.getLogger(__name__)

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY", "")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "BRUNO")
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO")

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan(); scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} ≠ real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str, reply_to: str | None = None) -> str | None:
    _assert_safe_email(subject, html)
    if not EMAIL_KEY:
        raise HTTPException(status_code=503, detail="Email no configurado")
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if reply_to or EMAIL_REPLY_TO:
        payload["contact_email"] = reply_to or EMAIL_REPLY_TO
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": EMAIL_KEY}, json=payload)
        resp.raise_for_status()
        return resp.json().get("id")
    except httpx.HTTPStatusError as e:
        try:
            code = e.response.json().get("code", "")
        except ValueError:
            code = ""
        if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            logger.warning(f"Email paused: {code} ({e.response.status_code}): {e.response.text[:200]}")
            raise HTTPException(status_code=503, detail="El envío de correos no está disponible ahora mismo")
        if code == "undeliverable_recipient":
            raise HTTPException(status_code=400, detail="No pudimos verificar que ese correo pueda recibir mensajes. Revisa la dirección de tu cuenta.")
        logger.error(f"Email send failed: {e.response.status_code} {e.response.text}")
        raise HTTPException(status_code=502, detail="No se pudo enviar el correo")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Email send error: {e}")
        raise HTTPException(status_code=500, detail="No se pudo enviar el correo")


def _row(label: str, value: str, bold: bool = False) -> str:
    w = "font-weight:700;" if bold else ""
    return (f'<tr><td style="padding:6px 0;color:#6b6b6b;font-size:14px">{escape(label)}</td>'
            f'<td style="padding:6px 0;text-align:right;font-size:14px;{w}">{escape(value)}</td></tr>')


def receipt_html(*, buyer_name: str, item_name: str, kind_label: str, date_label: str, receipt_no: str,
                 subtotal: str, discount: str | None, discount_code: str | None, shipping: str | None, total: str,
                 seller_name: str | None, app_url: str | None) -> str:
    rows = _row("Importe", subtotal)
    if discount:
        rows += _row(f"Descuento ({discount_code})", f"−{discount}")
    if shipping:
        rows += _row("Envío", shipping)
    rows += _row("Total pagado", total, bold=True)
    seller = f'<p style="margin:0 0 6px;font-size:13px;color:#6b6b6b">Vendedor/creador: {escape(seller_name)}</p>' if seller_name else ""
    link = (f'<p style="margin:18px 0 0"><a href="{escape(app_url)}/earnings" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;'
            f'padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">Abrir BRUNO</a></p>') if app_url and app_url.startswith("https://") else ""
    brand = escape(EMAIL_FROM_NAME)
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 16px;font-size:22px">Recibo de tu compra</h1>'
        f'<p style="margin:0 0 6px;font-size:15px">Hola {escape(buyer_name)}, gracias por tu compra en {brand}.</p>'
        f'<p style="margin:0 0 6px;font-size:13px;color:#6b6b6b">{escape(kind_label)} · {escape(date_label)}</p>'
        f'<p style="margin:0 0 14px;font-size:13px;color:#6b6b6b">N.º de recibo: {escape(receipt_no)}</p>'
        f'<p style="margin:0 0 10px;font-size:16px;font-weight:700">{escape(item_name)}</p>{seller}'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee;border-bottom:1px solid #eee;margin:10px 0">{rows}</table>'
        f'{link}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">Pago procesado de forma segura por Stripe. Enviado por {brand}. '
        'Nunca te pediremos tu contraseña ni los datos de tu tarjeta por correo.</p>'
        '</td></tr></table></td></tr></table>'
    )


def sale_html(*, seller_name: str, item_name: str, buyer_name: str, kind_label: str, total: str, fee: str, net: str, app_url: str | None) -> str:
    rows = _row("Pagó el comprador", total) + _row("Comisión BRUNO", f"−{fee}") + _row("Tu parte", net, bold=True)
    brand = escape(EMAIL_FROM_NAME)
    link = (f'<p style="margin:18px 0 0"><a href="{escape(app_url)}/earnings" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;'
            f'padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">Ver mis ingresos</a></p>') if app_url and app_url.startswith("https://") else ""
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 16px;font-size:22px">¡Nueva venta!</h1>'
        f'<p style="margin:0 0 6px;font-size:15px">Hola {escape(seller_name)}, {escape(buyer_name)} acaba de comprar:</p>'
        f'<p style="margin:0 0 4px;font-size:16px;font-weight:700">{escape(item_name)}</p>'
        f'<p style="margin:0 0 14px;font-size:13px;color:#6b6b6b">{escape(kind_label)}</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee;border-bottom:1px solid #eee;margin:10px 0">{rows}</table>'
        f'{link}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">Tu parte queda en tu cuenta de cobros y la retiras cuando quieras desde Mis ingresos. Enviado por {brand}.</p>'
        '</td></tr></table></td></tr></table>'
    )


_WD_T = {
    "es": {"title": "Recibo de retiro", "hello": "Hola {name}, tu retiro ya fue enviado.", "meta": "Recibo {no} · {date} · {rail}", "amount": "Retiro solicitado", "fee": "Fee de retiro", "transferred": "Transferido a tu cuenta",
           "cum": "Total retirado hasta la fecha", "tid": "Id de transferencia Stripe", "items": "Ingresos incluidos en este retiro", "more": "… y {n} ingresos más", "cta": "Ver mis ingresos",
           "foot": "Stripe envía el dinero a tu banco según su calendario (normalmente 1–3 días hábiles). Estos ingresos quedan marcados como retirados en tu historial. Enviado por {brand}.",
           "rail_connect": "Stripe Connect (tu cuenta de cobros)", "rail_gp": "Stripe Global Payouts (pago a tu banco local)"},
    "en": {"title": "Withdrawal receipt", "hello": "Hi {name}, your withdrawal has been sent.", "meta": "Receipt {no} · {date} · {rail}", "amount": "Withdrawal requested", "fee": "Withdrawal fee", "transferred": "Transferred to your account",
           "cum": "Total withdrawn to date", "tid": "Stripe transfer id", "items": "Earnings included in this withdrawal", "more": "… and {n} more", "cta": "View my earnings",
           "foot": "Stripe sends the money to your bank on its schedule (usually 1–3 business days). These earnings are now marked as withdrawn in your history. Sent by {brand}.",
           "rail_connect": "Stripe Connect (your payout account)", "rail_gp": "Stripe Global Payouts (local bank payout)"},
}


def withdrawal_html(*, lang: str, name: str, date_label: str, receipt_no: str, amount: str, fee: str, transferred: str, transfer_id: str, rail: str, cumulative: str, items: list, more: int, app_url: str | None) -> str:
    t = _WD_T["en" if lang == "en" else "es"]
    rows = _row(t["amount"], amount) + _row(t["fee"], f"−{fee}") + _row(t["transferred"], transferred, bold=True) + _row(t["cum"], cumulative)
    rail_label = t["rail_gp"] if rail == "global_payouts" else t["rail_connect"]
    detail = "".join(f'<tr><td style="padding:4px 0;font-size:12px;color:#555">{escape(label)}</td><td align="right" style="padding:4px 0;font-size:12px;color:#555">{escape(value)}</td></tr>' for label, value in items)
    if more:
        detail += f'<tr><td colspan="2" style="padding:4px 0;font-size:12px;color:#888">{escape(t["more"].format(n=more))}</td></tr>'
    brand = escape(EMAIL_FROM_NAME)
    link = (f'<p style="margin:18px 0 0"><a href="{escape(app_url)}/earnings" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;'
            f'padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">{escape(t["cta"])}</a></p>') if app_url and app_url.startswith("https://") else ""
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 16px;font-size:22px">{escape(t["title"])}</h1>'
        f'<p style="margin:0 0 6px;font-size:15px">{escape(t["hello"].format(name=name))}</p>'
        f'<p style="margin:0 0 14px;font-size:13px;color:#6b6b6b">{escape(t["meta"].format(no=receipt_no, date=date_label, rail=rail_label))}</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee;border-bottom:1px solid #eee;margin:10px 0">{rows}</table>'
        f'<p style="margin:12px 0 4px;font-size:12px;color:#555">{escape(t["tid"])}: <span style="font-family:monospace">{escape(transfer_id)}</span></p>'
        f'<p style="margin:14px 0 4px;font-size:13px;font-weight:700">{escape(t["items"])}</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{detail}</table>'
        f'{link}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">{escape(t["foot"].format(brand=EMAIL_FROM_NAME))}</p>'
        '</td></tr></table></td></tr></table>'
    )


_ST_T = {
    "es": {"title": "Resumen de ingresos · {period}", "hello": "Hola {name}, así fue tu mes en BRUNO.", "col": ("Fuente", "Operaciones", "Bruto", "BRUNO", "Stripe", "Tu neto"), "earned": "Neto ganado en el mes", "wd_title": "Retiros del mes",
           "wd_none": "No hiciste retiros este mes.", "wd_row": "{date} · {no} · retiro {amount} · fee {fee} · transferido {tr}", "closing": "Saldo al cierre", "available": "Disponible para retirar", "pending": "En espera", "withdrawn": "Retirado hasta la fecha",
           "cta": "Ver mis ingresos", "foot": "Resumen generado por {brand} desde tu libro contable. Los porcentajes de cada operación son los vigentes en el momento de cada cobro."},
    "en": {"title": "Earnings statement · {period}", "hello": "Hi {name}, here is your month on BRUNO.", "col": ("Source", "Operations", "Gross", "BRUNO", "Stripe", "Your net"), "earned": "Net earned this month", "wd_title": "Withdrawals this month",
           "wd_none": "No withdrawals this month.", "wd_row": "{date} · {no} · withdrawal {amount} · fee {fee} · transferred {tr}", "closing": "Closing balance", "available": "Available to withdraw", "pending": "On hold", "withdrawn": "Withdrawn to date",
           "cta": "View my earnings", "foot": "Statement generated by {brand} from your ledger. Percentages are the ones in force at the time of each payment."},
}


def statement_html(*, lang: str, name: str, period_label: str, doc: dict, labels: dict, app_url: str | None) -> str:
    t = _ST_T["en" if lang == "en" else "es"]
    cur = doc.get("currency", "usd")
    m = lambda v: f"{int(v) / 100:,.2f} {cur.upper()}"  # noqa: E731
    td = 'style="padding:6px 4px;font-size:12px;border-bottom:1px solid #eee"'
    head = "".join(f'<th align="{"left" if i == 0 else "right"}" style="padding:6px 4px;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #ddd">{escape(c)}</th>' for i, c in enumerate(t["col"]))
    body = ""
    for src, v in (doc.get("by_source") or {}).items():
        if not v.get("count"):
            continue
        body += f'<tr><td {td}>{escape(labels.get(src, src))}</td><td align="right" {td}>{v["count"]}</td><td align="right" {td}>{m(v["gross_minor"])}</td><td align="right" {td}>{m(v["bruno_fee_minor"])}</td><td align="right" {td}>{m(v["stripe_fee_minor"])}</td><td align="right" {td}><b>{m(v["net_minor"])}</b></td></tr>'
    rf = doc.get("refunds") or {}
    if rf.get("count"):
        body += f'<tr><td {td}>{escape(labels.get("refund", "Refunds"))}</td><td align="right" {td}>{rf["count"]}</td><td align="right" {td}>—</td><td align="right" {td}>—</td><td align="right" {td}>—</td><td align="right" {td} style="color:#b00020"><b>{m(rf["net_minor"])}</b></td></tr>'
    wds = doc.get("withdrawals") or []
    wd_html = f'<p style="margin:0;font-size:13px;color:#555">{escape(t["wd_none"])}</p>' if not wds else "".join(
        f'<p style="margin:0 0 4px;font-size:12px;color:#555">{escape(t["wd_row"].format(date=str(w.get("created_at", ""))[:10], no=w.get("receipt_number") or w.get("transfer_id") or "", amount=m(w["amount_minor"]), fee=m(w["fee_minor"]), tr=m(w["transfer_minor"])))}</p>' for w in wds)
    cl = doc.get("closing") or {}
    closing = _row(t["available"], m(cl.get("available_minor", 0)), bold=True) + _row(t["pending"], m(cl.get("pending_minor", 0))) + _row(t["withdrawn"], m(cl.get("withdrawn_total_minor", 0)))
    brand = escape(EMAIL_FROM_NAME)
    link = (f'<p style="margin:18px 0 0"><a href="{escape(app_url)}/earnings" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">{escape(t["cta"])}</a></p>') if app_url else ""
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 10px;font-size:22px">{escape(t["title"].format(period=period_label))}</h1>'
        f'<p style="margin:0 0 16px;font-size:15px">{escape(t["hello"].format(name=name))}</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>{head}</tr>{body}</table>'
        f'<p style="margin:14px 0 0;font-size:15px"><b>{escape(t["earned"])}: {m(doc.get("earned_net_minor", 0))}</b></p>'
        f'<h2 style="margin:22px 0 8px;font-size:15px">{escape(t["wd_title"])}</h2>{wd_html}'
        f'<h2 style="margin:22px 0 6px;font-size:15px">{escape(t["closing"])}</h2>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee;border-bottom:1px solid #eee">{closing}</table>'
        f'{link}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">{escape(t["foot"].format(brand=EMAIL_FROM_NAME))}</p>'
        '</td></tr></table></td></tr></table>'
    )


def simple_html(*, title: str, body: str, cta: str, url: str, name: str = "") -> str:
    brand = escape(EMAIL_FROM_NAME)
    link = (f'<p style="margin:18px 0 0"><a href="{escape(url)}" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">{escape(cta)}</a></p>') if url.startswith("https://") else ""
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 14px;font-size:22px">{escape(title)}</h1>'
        + (f'<p style="margin:0 0 8px;font-size:15px">{escape(name)},</p>' if name else "")
        + f'<p style="margin:0;font-size:15px;line-height:1.5">{escape(body)}</p>{link}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">Enviado por {brand}. BRUNO nunca guarda tus datos bancarios: Stripe verifica tu identidad y custodia tu cuenta.</p>'
        '</td></tr></table></td></tr></table>'
    )


# Textos de los correos de cuenta en ES/EN (el idioma lo decide la preferencia del destinatario)
_ACC = {
    "es": {
        "footer": "Enviado por {brand}, una aplicación de Octopus Vision Company (OVC). Nunca te pediremos tu contraseña por correo.",
        "reset_title": "Restablece tu contraseña", "reset_intro": "Hola {name}, recibimos una solicitud para cambiar la contraseña de tu cuenta.",
        "reset_exp": "El enlace caduca en {minutes} minutos y solo puede usarse una vez.", "reset_cta": "Crear nueva contraseña",
        "reset_ignore": "Si no fuiste tú, ignora este mensaje: tu contraseña seguirá igual. ",
        "verify_title": "Confirma tu correo", "verify_intro": "Hola {name}, confirma que este correo es tuyo para proteger tu cuenta BRUNO.",
        "verify_exp": "El enlace caduca en {hours} horas y solo puede usarse una vez.", "verify_cta": "Confirmar mi correo",
        "verify_code": "Si prefieres, escribe este código dentro de la app BRUNO:", "verify_ignore": "Si no creaste una cuenta en BRUNO, ignora este mensaje.",
        "login_title": "Nuevo inicio de sesión", "login_intro": "Hola {name}, se inició sesión en tu cuenta BRUNO desde un dispositivo nuevo.",
        "date": "Fecha", "device": "Dispositivo", "ip": "Dirección IP", "ok": "Si fuiste tú, no tienes que hacer nada.",
        "login_warn": "Si no reconoces este acceso, cambia tu contraseña y cierra la sesión en todos los dispositivos desde Configuraciones.", "login_cta": "Revisar mi seguridad",
        "closed_title": "Sesión cerrada desde otro dispositivo", "closed_intro": "Hola {name}, se cerró una sesión de tu cuenta BRUNO desde otro dispositivo.",
        "closed_session": "Sesión cerrada", "closed_from": "Cerrada desde",
        "closed_warn": "Si no reconoces esta acción, cambia tu contraseña y revisa tus dispositivos en Configuraciones.", "closed_cta": "Ver mis dispositivos",
    },
    "en": {
        "footer": "Sent by {brand}, an Octopus Vision Company (OVC) app. We will never ask for your password by email.",
        "reset_title": "Reset your password", "reset_intro": "Hi {name}, we received a request to change the password of your account.",
        "reset_exp": "The link expires in {minutes} minutes and can only be used once.", "reset_cta": "Create a new password",
        "reset_ignore": "If this wasn't you, ignore this message: your password stays the same. ",
        "verify_title": "Confirm your email", "verify_intro": "Hi {name}, confirm this email is yours to protect your BRUNO account.",
        "verify_exp": "The link expires in {hours} hours and can only be used once.", "verify_cta": "Confirm my email",
        "verify_code": "If you prefer, enter this code inside the BRUNO app:", "verify_ignore": "If you didn't create a BRUNO account, ignore this message.",
        "login_title": "New sign-in", "login_intro": "Hi {name}, someone signed in to your BRUNO account from a new device.",
        "date": "Date", "device": "Device", "ip": "IP address", "ok": "If this was you, there's nothing to do.",
        "login_warn": "If you don't recognize this sign-in, change your password and sign out of all devices from Settings.", "login_cta": "Review my security",
        "closed_title": "Session closed from another device", "closed_intro": "Hi {name}, a session of your BRUNO account was closed from another device.",
        "closed_session": "Closed session", "closed_from": "Closed from",
        "closed_warn": "If you don't recognize this action, change your password and review your devices in Settings.", "closed_cta": "See my devices",
    },
}
ACCOUNT_EMAIL_SUBJECTS = {
    "es": {"verify": "Confirma tu correo de BRUNO", "reset": "Restablece tu contraseña de BRUNO", "login": "Nuevo inicio de sesión en tu cuenta BRUNO", "closed": "Se cerró una sesión de tu cuenta BRUNO"},
    "en": {"verify": "Confirm your BRUNO email", "reset": "Reset your BRUNO password", "login": "New sign-in to your BRUNO account", "closed": "A session of your BRUNO account was closed"},
}


def _acc(lang: str) -> dict:
    return _ACC["en" if lang == "en" else "es"]


def _shell(title: str, inner: str, lang: str = "es") -> str:
    brand = escape(EMAIL_FROM_NAME)
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 0;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px;padding:28px">'
        f'<tr><td><p style="margin:0 0 4px;font-size:12px;letter-spacing:.18em;color:#F26A1B;font-weight:700">{brand}</p>'
        f'<h1 style="margin:0 0 16px;font-size:22px">{escape(title)}</h1>{inner}'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">{_acc(lang)["footer"].format(brand=brand)}</p>'
        '</td></tr></table></td></tr></table>'
    )


def reset_password_html(*, name: str, reset_url: str, minutes: int = 60, lang: str = "es") -> str:
    t = _acc(lang)
    inner = (
        f'<p style="margin:0 0 10px;font-size:15px">{escape(t["reset_intro"].format(name=name))}</p>'
        f'<p style="margin:0 0 18px;font-size:14px;color:#6b6b6b">{t["reset_exp"].format(minutes=minutes)}</p>'
        f'<p style="margin:0"><a href="{escape(reset_url)}" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">{t["reset_cta"]}</a></p>'
        f'<p style="margin:22px 0 0;font-size:12px;color:#888">{t["reset_ignore"]}</p>'
    )
    return _shell(t["reset_title"], inner, lang)


def verify_email_html(*, name: str, verify_url: str, code: str, hours: int = 24, lang: str = "es") -> str:
    t = _acc(lang)
    inner = (
        f'<p style="margin:0 0 10px;font-size:15px">{escape(t["verify_intro"].format(name=name))}</p>'
        f'<p style="margin:0 0 18px;font-size:14px;color:#6b6b6b">{t["verify_exp"].format(hours=hours)}</p>'
        f'<p style="margin:0 0 18px"><a href="{escape(verify_url)}" style="display:inline-block;background:#F26A1B;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">{t["verify_cta"]}</a></p>'
        f'<p style="margin:0 0 6px;font-size:14px">{t["verify_code"]}</p>'
        f'<p style="margin:0 0 12px;font-size:28px;letter-spacing:.35em;font-weight:700;color:#1c1c1c">{escape(code)}</p>'
        f'<p style="margin:0;font-size:12px;color:#888">{t["verify_ignore"]}</p>'
    )
    return _shell(t["verify_title"], inner, lang)


def _acc_row(label: str, value: str) -> str:
    return f'<tr><td style="padding:4px 14px 4px 0;color:#6b6b6b">{label}</td><td style="padding:4px 0">{escape(value)}</td></tr>'


def new_login_html(*, name: str, when: str, device: str, ip: str, settings_url: str, lang: str = "es") -> str:
    t = _acc(lang)
    inner = (
        f'<p style="margin:0 0 10px;font-size:15px">{escape(t["login_intro"].format(name=name))}</p>'
        f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;font-size:14px;color:#1c1c1c">'
        f'{_acc_row(t["date"], when)}{_acc_row(t["device"], device)}{_acc_row(t["ip"], ip)}</table>'
        f'<p style="margin:0 0 10px;font-size:14px">{t["ok"]}</p>'
        f'<p style="margin:0 0 18px;font-size:14px">{t["login_warn"]}</p>'
        f'<p style="margin:0"><a href="{escape(settings_url)}" style="display:inline-block;background:#1c1c1c;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">{t["login_cta"]}</a></p>'
    )
    return _shell(t["login_title"], inner, lang)


def session_closed_html(*, name: str, when: str, closed_device: str, by_device: str, ip: str, settings_url: str, lang: str = "es") -> str:
    t = _acc(lang)
    inner = (
        f'<p style="margin:0 0 10px;font-size:15px">{escape(t["closed_intro"].format(name=name))}</p>'
        f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;font-size:14px;color:#1c1c1c">'
        f'{_acc_row(t["date"], when)}{_acc_row(t["closed_session"], closed_device)}{_acc_row(t["closed_from"], by_device)}{_acc_row(t["ip"], ip)}</table>'
        f'<p style="margin:0 0 10px;font-size:14px">{t["ok"]}</p>'
        f'<p style="margin:0 0 18px;font-size:14px">{t["closed_warn"]}</p>'
        f'<p style="margin:0"><a href="{escape(settings_url)}" style="display:inline-block;background:#1c1c1c;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">{t["closed_cta"]}</a></p>'
    )
    return _shell(t["closed_title"], inner, lang)
