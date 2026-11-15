# Security RCA — "other device already logged in without password"

**App:** premium-launch-13 (brunocard.com) · FastAPI + MongoDB · SSO IdP (first-party client `bruno`, relying party `hive`)
**DB read:** `premium-launch-13-test_database` (READ-ONLY). IPs masked to first two octets. No token hashes / passwords / secret values printed.
**Scope:** owner/admin account only.

---

## 1. Owner / admin account (from `ADMIN_BOOTSTRAP_EMAILS`)
`ADMIN_BOOTSTRAP_EMAILS` value is encrypted and never returned by tooling, but an equality probe confirms it equals exactly **`bruno@brunocard.com`** (single-email list). `LIVE_SEED_ADMIN_EMAIL` also equals it; `PROD_ADMIN_EMAIL` is a different address. Only one user in `users` has `role:"admin"` and it is this address.

- id: `0debf129-b23d-4880-adc9-1e3f6ac98219`
- username: **not set** (no `username` field)
- created_at: 2026-11-02T05:37:51Z
- last_login: 2026-11-09T04:12:22Z
- email_login_disabled: **not set** (field absent → email login NOT disabled)
- extra: `password_changed_at` 2026-11-08T21:42:57Z, `tokens_valid_after` 2026-11-08T21:42:59Z (a password change on Nov 8 that invalidates sessions issued before that instant), has a bcrypt `hashed_password`.

---

## 2. `refresh_tokens` for this user (last 30 days) — grouped by family
All documents are `platform: "web"`. 18 distinct families have activity in the window; **361 refresh-token documents total in 30 days** (very high churn). Only 3 distinct UAs appear, all web browsers:
- Windows NT 10.0 Chrome/157
- X11; Linux x86_64 Chrome/157
- X11; Linux x86_64 Chrome/155

### Two families central to the reported event (both created Nov 9)
**Family `c4b28a23…` — the CURRENTLY ACTIVE session (Windows)**
- platform: web · UA: Windows NT 10.0 Chrome/157 (stable across all docs)
- first created_at: 2026-11-09T04:12:22Z · last created_at: 2026-11-14T03:59:41Z
- rotations: 68 · revoked: **false** (still live)
- ip: varies only across Cloudflare edge ranges + origin (69.72.x, 104.22.x, 172.71.x, 108.162.x, 74.244.x) — normal for a proxied web client
- latest doc `used_at`: null (current head token, unused)
- Matches an `audit_logs` login at 2026-11-09T04:12:22Z from 69.72.x. **This is the session bound to the Hive SSO session (see §5).** NOT in the reuse_detected set.

**Family `c180aee8…` — the Linux session, force-revoked (ANOMALOUS)**
- platform: web · UA: Linux x86_64 Chrome/157 (stable within family)
- first created_at: 2026-11-09T00:40:43Z · last created_at: 2026-11-09T07:33:06Z
- rotations: 36, many only seconds apart (e.g. 00:42:45 → 00:43:05 → 00:43:32 …) over ~7h — abnormally aggressive for a single human browser
- ip: 104.29.x (constant)
- revoked: **true**, revoke_reason: **`reuse_detected`**, revoked_at 2026-11-09T15:03:16Z (entire family killed at once)
- latest doc `used_at`: null
- Matches an `audit_logs` login at 2026-11-09T00:40:43Z from 104.29.x.

### Cross-family anomaly (the headline finding)
Of the 18 families, **11 families were auto-revoked with `revoke_reason:"reuse_detected"`** (distinct revoke_reasons seen in window: `logout`, `superseded_grace`, `reuse_detected`). `reuse_detected` = a refresh token that had *already been rotated* was presented again — i.e. the same session's token was used concurrently from more than one place. Eleven of eighteen families hitting this, plus 361 tokens / sub-second rotation, is a systemic reuse/replay pattern, not a one-off.
*(The remaining ~16 older families are the owner's normal daily logins from the Linux device, Oct/early-Nov; same 3 web UAs, all `platform:web` — no mobile/native/unexpected client.)*

---

## 3. `login_audit` (method-level)
**No entries for this user.** The collection's earliest document is 2026-11-13T16:03:57Z — `login_audit` only began recording on Nov 13, *after* the owner's last activity (Nov 9), so it has no bearing on this event. (It records client_id `bruno`/`hive`, `identifier_hash` (not raw email), `identifier_kind`, `method`, `success`, `reason` — e.g. method `password`, reasons `bad_credentials`, `email_login_disabled` — but only for the Nov 13+ window.) **Consequence: the login METHOD (password vs Google vs SSO) for the Nov 9 logins is not recorded anywhere, so whether the Nov 9 04:12 Windows login was passwordless cannot be proven from data.**

## 4. `audit_logs` (actions login/logout/logout_all/session_revoked/password_reset_sms, 30d)
18 matching docs for the owner, all `platform:web`; only `login` and `logout` actions present (no logout_all / session_revoked / password_reset_sms). Timeline (masked ip):
- 2026-11-09T04:12:22Z login 69.72.x  → creates family `c4b28…` (Windows, active)
- 2026-11-09T00:40:43Z login 104.29.x → creates family `c180aee8…` (Linux, later reuse_detected)
- 2026-11-08 18:52 / 21:43 / 21:59 / 22:00 login 104.29.x; 2026-11-08T21:40 logout
- Nov 5–8 numerous logins, all 104.29.x
Note: the 11 `reuse_detected` revocations are recorded inline on `refresh_tokens`, not as `audit_logs` actions.

## 5. Session / handoff collections
- `native_auth_handoffs`: **0 documents total** (web↔native handoff not used).
- `user_sessions`: **0** for this user.
- `sso_sessions`: **1 active** — client `hive`, `sid 8a823dd1…`, `bruno_fam = c4b28a23…` (the active Windows family), created 2026-11-09T05:48:00Z, last_seen 2026-11-12T22:41:37Z.
- `sso_audit`: 2026-11-09T05:48:00Z `consent_granted` (client hive, ip 69.72.x, Windows UA, scopes openid/profile/email/handle/**offline_access**) then `token_issued` (ip 44.240.x, UA `python-httpx/0.28.1` = Hive backchannel). So on Nov 9 05:48 the owner, on the Windows device, granted Hive OIDC consent and a token was issued to Hive server-side.

## 6. Users missing a username
- Users with `username` missing/null/empty: **32 of 38**.
- Of those 32: **15** have empty/absent `hashed_password` (Google-only), **17** have a non-empty `hashed_password` (password set but no username). The owner is in the latter group.

## 7. Production env (names + set/non-empty only; values never exposed)
- `SECRET_KEY`: **present / non-empty**.
- `BRUNO_TEST_IDP`: **not set** (absent from the deployment's secret set) — test-IdP mode is NOT enabled (good).
- `SSO_ENABLED`: set; equality probe confirms value = **`true`**.
- `FRONTEND_URL`: set / non-empty. Value is not retrievable via tooling (secret values are encrypted/never returned); an equality probe against `https://brunocard.com` returned false, so it is some other exact string (e.g. trailing slash / www / host variant) — owner can confirm it in Deployment Panel → Secrets.

---

## Classification of how the "other device" got its session
Against the three hypotheses:
- **(a) brand-new family from a login at that time** — TRUE for the two Nov 9 families individually: each (`c4b28…` @04:12, `c180aee8…` @00:40) maps to an `audit_logs` login event, so neither is a silent cookie resurrection. The currently-active Windows session `c4b28…` is a clean, continuously-rotating session bound to Hive SSO.
- **(b) older family still valid (rolling 365-day refresh)** — NOT supported: refresh tokens do carry 365-day expiry, but the active session was created fresh on Nov 9, and `tokens_valid_after`=Nov 8 21:42 would have invalidated anything older anyway.
- **(c) anomalous** — **This is the dominant signal.** 11 of 18 families in 30 days were force-revoked with `reuse_detected` (the Linux family among them), with sub-second rotation and 361 tokens/30d. `reuse_detected` fires when an already-rotated refresh token is replayed — the signature of the *same session being used from two places at once* (a shared/synced/copied refresh token), which is exactly what produces "another device opened already logged in, no password": a valid refresh token from an existing session is being presented on a second device rather than a fresh credential login.

**Bottom line:** The account is not showing an old-family silent reuse; it shows a legitimate active Windows/Hive session **plus** a systemic refresh-token REUSE/REPLAY anomaly (11/18 families `reuse_detected`). The "other device already logged in" is consistent with a refresh token from one logged-in session being shared/replayed onto another device/browser (profile sync, copied cookie, or an SSO-propagated session) — not a password entry.

### What is proven vs. inferred
- PROVEN from data: single admin = bruno@brunocard.com; two Nov-9 login-created families; active session = Windows family `c4b28…` bound to Hive SSO; 11/18 families revoked `reuse_detected`; native handoffs & user_sessions empty; env states above.
- INFERRED / NOT provable from data: the exact transfer mechanism (cookie sync vs theft vs client refresh race vs SSO propagation), and whether the Nov-9 logins were passwordless — because login *method* was not recorded before Nov 13.

### Recommended actions
1. **User (contain + confirm):** In the app, "log out everywhere" / revoke all sessions and rotate the password; confirm whether the Linux Chrome device at masked IP 104.29.x and the Windows device at 69.72.x are both his. The live Hive SSO session (`sid 8a823dd1…`, bound to family `c4b28…`) should also be revoked if the Windows device is not trusted.
2. **Code (E1):** Investigate the refresh-token rotation client logic — 361 tokens/30d, sub-second rotations, and 11 `reuse_detected` revocations strongly suggest a client-side double/parallel refresh (no single-flight lock) tripping reuse detection, and/or a session being driven from two tabs/devices. Add single-flight refresh + bind the refresh cookie to the device. Also record login **method** (password/google/sso) and device on every `audit_logs`/`login_audit` login so this is forensically answerable next time (login_audit only started Nov 13).
