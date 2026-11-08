import re
# 1) posts_feed: index user after profile update
p="/app/backend/routers/posts_feed.py"; s=open(p).read()
s=s.replace('    return {"message": "Profile updated successfully"}','    try:\n        await search_sync.index_user(current_user.id)\n    except Exception:  # noqa: BLE001\n        pass\n    return {"message": "Profile updated successfully"}',1)
open(p,"w").write(s)

# 2) auth: index user after register and /me
p="/app/backend/routers/auth.py"; s=open(p).read()
if "from utils import search_sync" not in s:
    s=s.replace("from models.user import", "from utils import search_sync\nfrom models.user import",1)
s=s.replace('    await db.users.insert_one(user_doc)\n    \n    access_token = create_access_token(data={"sub": user_obj.email})','    await db.users.insert_one(user_doc)\n    try:\n        await search_sync.index_user(user_doc["id"])\n    except Exception:  # noqa: BLE001\n        pass\n    \n    access_token = create_access_token(data={"sub": user_obj.email})',1)
# /me: find the return User(**user_dict) after update_me
i=s.index('@router.put("/me")'); j=s.index('    return User(**user_dict)', i)
s=s[:j]+'    try:\n        await search_sync.index_user(current_user.id)\n    except Exception:  # noqa: BLE001\n        pass\n'+s[j:]
open(p,"w").write(s)

# 3) search_sync: hashtags from content when array missing; legacy posts without visibility count as public
p="/app/backend/utils/search_sync.py"; s=open(p).read()
old='''    pipeline = [
        {"$match": {"visibility": "public", "is_deleted": {"$ne": True}, "hashtags.0": {"$exists": True}, "user_id": {"$nin": private_ids}}},
        {"$unwind": "$hashtags"},
        {"$group": {"_id": {"$toLower": "$hashtags"}, "count": {"$sum": 1}, "last": {"$max": "$created_at"}}},
    ]
    rows = await db.posts.aggregate(pipeline).to_list(None)
    docs = [doc_hashtag(r["_id"], r["count"], _iso(r.get("last"))) for r in rows if r["_id"]]'''
new='''    agg: dict = {}
    q = {"visibility": {"$in": ["public", None]}, "is_deleted": {"$ne": True}, "user_id": {"$nin": private_ids},
         "$or": [{"hashtags.0": {"$exists": True}}, {"content": {"$regex": "#"}}]}
    async for p in db.posts.find(q, {"_id": 0, "hashtags": 1, "content": 1, "created_at": 1}):
        tags = {str(t).lstrip("#").lower() for t in (p.get("hashtags") or []) if t}
        tags |= {m.lower() for m in re.findall(r"#([\\w\\u00C0-\\u024F]+)", p.get("content") or "")}
        for t in tags:
            cur = agg.setdefault(t, {"count": 0, "last": None})
            cur["count"] += 1
            if p.get("created_at") and (cur["last"] is None or str(p["created_at"]) > str(cur["last"])):
                cur["last"] = p["created_at"]
    docs = [doc_hashtag(t, v["count"], _iso(v["last"])) for t, v in agg.items() if t]'''
assert old in s
s=s.replace(old,new)
if not re.search(r"^import re$", s, re.M):
    s="import re\n"+s
open(p,"w").write(s)
print("ok")
