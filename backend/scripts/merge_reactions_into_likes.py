"""Unifica el almacén de likes: una fila por (usuario, post) en `likes` (con `reaction_type`).
- Respaldo JSON de `likes` y `reactions(post)` antes de tocar nada.
- Dedupe de `likes` (misma persona, mismo post) conservando la fila más antigua.
- Las reacciones de posts (`reactions`, almacén paralelo histórico) pasan a `likes` si esa persona aún no tenía like en ese post.
- Recalcula `posts.likes_count` = nº de personas distintas con like (solo posts afectados).
- Crea el índice único uniq_like_per_user_target.
Idempotente. Uso: cd /app/backend && python3 scripts/merge_reactions_into_likes.py [--apply]  (sin --apply solo informa)."""
import json
import os
import sys
from datetime import datetime, timezone

from dotenv import load_dotenv
from pymongo import ASCENDING, MongoClient

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))
APPLY = "--apply" in sys.argv
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

likes = list(db.likes.find({"target_type": "post"}))
reactions = list(db.reactions.find({"target_type": "post"}))
print(f"likes(post)={len(likes)} reactions(post)={len(reactions)}")

seen, dup_ids, affected = {}, [], set()
for lk in sorted(likes, key=lambda x: str(x.get("created_at") or "")):
    k = (lk["user_id"], lk["target_id"])
    if k in seen:
        dup_ids.append(lk["_id"]); affected.add(lk["target_id"])
    else:
        seen[k] = lk
to_insert = []
for r in reactions:
    k = (r["user_id"], r["target_id"])
    if k not in seen:
        to_insert.append({"id": r.get("id"), "user_id": r["user_id"], "target_id": r["target_id"], "target_type": "post", "reaction_type": r.get("reaction_type") or "like",
                          "created_at": r.get("created_at") or datetime.now(timezone.utc).isoformat(), "migrated_from": "reactions"})
        seen[k] = r; affected.add(r["target_id"])
    elif r.get("reaction_type") and seen[k].get("reaction_type") in (None, "like") and r["reaction_type"] != "like":
        affected.add(r["target_id"])
print(f"duplicados a borrar={len(dup_ids)}  reacciones a mover={len(to_insert)}  posts a recontar={len(affected)}")
if not APPLY:
    print("(sin --apply no se cambia nada)"); sys.exit(0)

stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
backup = f"/app/backend/data/backup_likes_reactions_{stamp}.json"
os.makedirs(os.path.dirname(backup), exist_ok=True)
with open(backup, "w") as f:
    json.dump({"likes": likes, "reactions": reactions}, f, default=str)
print("respaldo:", backup)

if dup_ids:
    db.likes.delete_many({"_id": {"$in": dup_ids}})
if to_insert:
    db.likes.insert_many(to_insert)
for pid in affected:
    n = len(db.likes.distinct("user_id", {"target_id": pid, "target_type": "post"}))
    db.posts.update_one({"id": pid}, {"$set": {"likes_count": n}})
db.likes.create_index([("user_id", ASCENDING), ("target_type", ASCENDING), ("target_id", ASCENDING)], name="uniq_like_per_user_target", unique=True)
print("listo: likes unificados, contadores recalculados, índice único creado")
