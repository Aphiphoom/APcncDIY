# Plugin login version telemetry (APCP #26)

Approved design 2026-12-30: latest successful interactive plugin login per account only, replace previous version/time (not a full event history). No admin UI needed. A browser login, failed login, missing/invalid version or native background refresh is not counted. Account using multiple machines is represented by most recent interactive login; absence of recent logins is not proof of inactivity. Client-reported version is telemetry, never authorization. No credentials, device fingerprint, or email collected. Current public version 2.3.048 and DEV 2.3.144 both pass plugin_version to hosted APAuth.init; no new RBZ required for this scope.

Migration 20261230082441 applied by owner approval on 2026-12-30 15:24 ICT. Readback: RLS enabled, member SELECT/INSERT denied, anon RPC denied, authenticated RPC allowed, exposed wrapper invoker. Transactional live test 2.3.048 -> 2.3.144 one row, rollback verified zero records. Prior website Worker version 0d3b8578-7cbc-457d-a2ad-8360e4235384. The private table is not exposed to anonymous/members; RPC only authenticated, identity derived from auth.uid, server timestamp; one row per account, cascade on account deletion. Migration rollout: approved SQL first, role/permission/readback verification; then approved website login.html deployment, verify both domains; no release version.json, member policy, token refresh, other table or Worker changes. If needed roll back website first; revoke execute on both functions to stop reporting without deleting data. Do not drop telemetry data without separate authorization.

Example admin SQL (server/SQL editor only):

```sql
select plugin_version, count(*) as accounts, max(last_login_at) as last_login_at
from apcp_telemetry_private.plugin_login_versions group by 1 order by 3 desc;
select count(*) as accounts, max(last_login_at) as last_login_at
from apcp_telemetry_private.plugin_login_versions where plugin_version='2.3.048';
```

Tested: pinned PGlite scratch migration; unauthorized/anonymous/no JWT denied, own RPC works, invalid version denied, direct private table denied, new version replaces prior row, second account independent. Actual hosted HTML isolated browser legacy 2.3.048 and native 2.3.144 one RPC; failing/pending RPC non-blocking, browser/invalid/failed login skip. Existing native logout regression passes. No real account or live DB changed.