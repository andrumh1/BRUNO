"""Algoritmo por idioma y país: el feed prioriza contenido en el idioma del usuario y de su país, sin ocultar el resto.

- Idioma del que mira: el de la petición (X-Lang → middleware) · país: el último resuelto por su app (user_preferences.country_resolved).
- Idioma/país del autor: su idioma de interfaz efectivo y su país (las publicaciones antiguas no se tocan: se usa el perfil del autor).
- Multiplicadores suaves: mismo idioma ×1.6 · mismo país ×1.4 · otro idioma ×0.8 (aparece menos, nunca desaparece).
  El guaraní y el español comparten público en Paraguay: entre ellos cuentan como el mismo idioma.
"""
from typing import Iterable, Optional, Tuple

from utils.database import db
from utils.locale import current_lang

SAME_LANG, SAME_COUNTRY, OTHER_LANG = 1.6, 1.4, 0.8
_FAMILY = {"gn": "es"}  # guaraní ↔ español (Paraguay es bilingüe)


def _fam(lang: Optional[str]) -> Optional[str]:
    return _FAMILY.get(lang, lang) if lang else None


async def viewer_locale(user_id: Optional[str]) -> Tuple[str, Optional[str]]:
    lang, country = current_lang(), None
    if user_id:
        pref = await db.user_preferences.find_one({"user_id": user_id}, {"_id": 0, "country_resolved": 1}) or {}
        country = pref.get("country_resolved")
    return lang, country


async def author_locales(user_ids: Iterable[str]) -> dict:
    ids = [u for u in set(user_ids) if u]
    out: dict = {}
    if not ids:
        return out
    async for p in db.user_preferences.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "language": 1, "language_resolved": 1, "country_resolved": 1}):
        lang = p.get("language_resolved") or (p.get("language") if p.get("language") not in (None, "auto") else None)
        out[p["user_id"]] = (lang, p.get("country_resolved"))
    return out


def factor(viewer: Tuple[str, Optional[str]], author: Optional[Tuple[Optional[str], Optional[str]]]) -> float:
    """Multiplicador de relevancia por idioma/país; 1.0 si no sabemos nada del autor."""
    if not author:
        return 1.0
    v_lang, v_cc = viewer
    a_lang, a_cc = author
    f = 1.0
    if a_lang:
        f *= SAME_LANG if _fam(a_lang) == _fam(v_lang) else OTHER_LANG
    if v_cc and a_cc and v_cc == a_cc:
        f *= SAME_COUNTRY
    return f
