# Mio — Private access and identity migration plan

Status: audit and design only. No production deployment, Supabase DDL, RLS, Storage policy, Auth user, or data mutation is authorized by this document.

## Product invariant

Mio is a private internal workspace for one owner. It is not a public SaaS:
- no public signup, password login, email confirmation, or password recovery in the final experience;
- access is protected by Vercel SSO;
- all Mio data and documents remain private;
- preserve existing memories, conversations, files, IDs, and ownership;
- do not merge Mio infrastructure, credentials, or data with Benchmark, EnterOS, EduConnect, Léo, or WA Business AI.

## Verified repository state (branch: mio-logical-isolation)

- `src/app/mio/page.tsx` still calls `supabase.auth.getUser()`, subscribes to `onAuthStateChange`, offers `signInWithPassword`, and signs out through Supabase Auth.
- `src/lib/mio/repository.ts` uses the browser Supabase client, requires an authenticated user, and scopes cloud records by `owner_id = user.id`.
- `src/app/api/mio/assist/route.ts` and `src/app/api/mio/conversations/route.ts` call `getSupabaseServerClient()`, then require `supabase.auth.getUser()`. They also scope records by the authenticated user's ID.
- `src/lib/supabase/server.ts` currently creates a cookie-based Supabase SSR client with the publishable key. It is not a privileged server-only client.
- `src/lib/supabase/mio-config.ts` currently reads `NEXT_PUBLIC_MIO_SUPABASE_URL`, `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`, and `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`. The publishable key is intentionally public.
- Earlier database audit: ten Mio tables have RLS enabled and owner-scoped policies based on `auth.uid()`; private bucket `mio-private-documents` has owner/path-based Storage policies.
- Earlier project audit: PostgREST exposes `mio`, `public`, and `graphql_public`. Benchmark and EnterOS objects share the Supabase project and are out of scope.

## Vercel protection findings

The Vercel project `genesis-benchmark` initially had SSO protection set to `all_except_custom_domains`. A live domain inventory found the verified custom domain `genesis.1saz.com`; this was a real exposure gap relative to the private-workspace requirement. The project SSO protection was changed to `deploymentType: all` and then re-read successfully. The domain inventory still lists `genesis.1saz.com` and `genesis-benchmark.vercel.app`. This confirms the Vercel project setting, but not yet an external HTTP challenge test on each hostname/API route. Do not weaken this setting or add a protection bypass. Re-test access on every production/preview alias and every API route before calling the deployment fully verified.

The latest preview deployment for commit `27e94d9a2ef2d3caa6a98db138cd262e03872621` reports READY. The project is not marked live and this is not a production release. GitHub Actions returned no workflow runs for that commit for either push or pull_request; CI status is therefore unverified, not passed.

## Security constraints

- Never place a Supabase secret/service-role key in a `NEXT_PUBLIC_*` variable, browser bundle, source control, URL, chat, or logs.
- Vercel SSO is the outer access gate, not a substitute for server-side authorization on data operations.
- A Supabase secret key bypasses RLS. If used, every route must authenticate the trusted Vercel identity first, reject untrusted requests, enforce CSRF/origin protections for state-changing requests, validate inputs, and access only the `mio` schema. Never use a broad admin client without those controls.
- Do not assume a Vercel identity header is trustworthy unless its origin, signature/verification method, and deployment protection behavior are confirmed from current Vercel documentation and live tests.
- Do not change existing `owner_id` values or RLS/Storage policies until a stable internal owner identity has been selected and a complete migration/rollback plan is reviewed.
- Do not grant the Mio runtime access to Benchmark/EnterOS tables or public RPCs.


## Important clarification: SSO is not yet an application identity API

The current Vercel documentation distinguishes deployment protection (which gates access to a deployment) from Vercel Passport (which exposes a verified visitor identity to server functions). The Passport documentation describes `getIdentity()` / `verify_identity()`, but the browser-authentication guide states that `@vercel/passport` requires an Enterprise plan. Do not assume this capability is available on the current account, and do not add the dependency or rely on unsigned request headers.

Therefore the identity bridge remains an explicit blocker: confirm the account's entitlement and the exact supported identity-verification mechanism before coding the authless workspace. If Passport is unavailable, evaluate a minimal private identity broker/OIDC flow compatible with the current Vercel plan, or retain Supabase Auth until an acceptable alternative is approved. A bypass token is for automation access to protected deployments, not a substitute for authenticating the human workspace owner.

## Migration sequence (must remain ordered)

1. **Access boundary audit** — verify SSO behavior on the canonical Preview URL, generated aliases, and every route including API endpoints; establish which Vercel identity signal is securely available to server functions. No code changes until verified.
2. **Owner identity inventory** — read-only inventory of existing Mio owner IDs across all ten tables and Storage object paths; identify the single current owner without printing sensitive values. Confirm that every dataset belongs to the intended workspace.
3. **Server-only data layer** — design a server-only Supabase client using a secret key stored only in Vercel server environment. Add a narrow repository/service layer that pins `db.schema = 'mio'`, validates the trusted internal identity, and binds every query to the preserved owner ID. Never send the key to the browser.
4. **Route migration** — move workspace reads/writes, conversations, assistant requests, memory, and document operations behind authenticated server routes. Add request-size limits, method checks, origin/CSRF controls for mutations, safe error handling, and rate limits where appropriate.
5. **Storage migration** — preserve the private bucket and all objects. Replace direct browser Storage access with server-mediated signed upload/download/delete flows only after authorization and ownership checks are implemented and tested.
6. **RLS and grants** — decide whether to retain Auth-backed RLS as defense in depth or move to a dedicated non-public server-only access model. Any SQL change requires explicit reviewed migration and rollback; do not use `service_role` as a shortcut.
7. **UI transition** — only after the server path is proven end-to-end, remove the login state and Auth-dependent browser code. Preserve local workspace recovery and existing cloud data.
8. **Regression and security tests** — test owner isolation, unauthorized requests, cross-origin mutations, API access without SSO, all CRUD flows, memory, conversation history, document upload/download/delete, and preview behavior. Confirm Benchmark/EnterOS data and functions remain untouched.
9. **Release gate** — keep PR #16 draft until all checks pass. No merge or production deployment without explicit user approval.

## Current blockers

- No server-side Supabase secret key is configured for Mio Preview.
- The trusted Vercel identity contract for server-side authorization has not yet been established and tested.
- No complete owner-ID and Storage object-path inventory has been produced.
- API, memory, and document end-to-end regression tests have not been run.
- GitHub Actions has no run recorded for the latest commit.

## Supabase key guidance

Current Supabase documentation distinguishes publishable keys (safe for browser use) from secret keys (backend only, elevated access, bypass RLS). If a server-only secret key is eventually used, it must be stored as a non-public Vercel environment variable and never returned to the client. Prefer the current `sb_secret_*` key format where supported. A privileged key alone is not an authorization system.

## Decision log

- Keep the current Auth-backed experience until the replacement path is fully implemented and verified.
- Do not change shared Supabase schema, RLS, Storage, Auth, Benchmark, or EnterOS objects during the preparation phase.
- No paid project, branch, or AI provider usage.
- No merge, custom-domain change, or production deployment.

## Change log — 2027-01-01

- Closed the custom-domain SSO exclusion by setting Vercel SSO protection to `all`; a subsequent project read confirmed `enabled: true` and `deploymentType: all`.
- Re-read the Vercel domain inventory: verified `genesis.1saz.com` and `genesis-benchmark.vercel.app` remain attached.
- Re-read Preview environment variables for branch `mio-logical-isolation`: only the three expected public Mio Supabase configuration variables are present. No server-only Supabase secret is configured there.
- Confirmed the app still intentionally relies on Supabase Auth in the browser and server routes. This remains in place until a verified internal identity bridge and server-only data layer exist.
- No Supabase SQL, RLS, Storage policy, Auth user, data, Production deployment, or merge operation was performed. GitHub commits automatically triggered Preview builds; the latest build for this documentation update is being monitored separately.

## Read-only owner and document inventory — 2027-01-01

A read-only query against the existing Supabase project inspected all ten Mio tables that contain `owner_id` (`activity`, `conversation_messages`, `conversations`, `documents`, `dossiers`, `memories`, `profiles`, `projects`, `sources`, and `work_items`). At the time of the query:
- total rows across those ten tables: **0**;
- distinct owner IDs: **0**;
- rows with null owner IDs: **0**;
- objects in private bucket `mio-private-documents`: **0**.

This means no existing cloud owner UUID or cloud document path needs migration at this snapshot. It does **not** prove that the browser's localStorage workspace is empty or that no other copies/backups exist. Preserve local browser data and do not reset or overwrite it. Repeat the inventory immediately before any future migration because data may be added after this audit.

## Validation follow-up — 2027-01-01 20:33 UTC

Latest branch commit: `31f2ba707975bde2c215023cb5c979b58715a0fd` (`docs(mio): record read-only owner and storage inventory`).

- GitHub Actions push run **53195620772**: completed successfully. All 12 workflow steps passed, including TypeScript, all six Mio/document test suites, and the Next.js production build.
- GitHub Actions pull-request run **53195627438**: completed successfully. The same 12 workflow steps passed.
- Vercel Preview deployment for the exact commit: **READY**, target `null` (Preview only); no Production deployment was made.
- Vercel project protection was re-read: SSO enabled with `deploymentType: all`; verified project domains are `genesis.1saz.com` and `genesis-benchmark.vercel.app`.
- The PR remains open and draft, base branch `mio-core`, head `31f2ba707975bde2c215023cb5c979b58715a0fd`. It has not been merged.
- An unauthenticated external HTTP challenge test could not be completed from this execution environment. Vercel's configured SSO policy is verified, but do not represent per-host/API HTTP denial as independently tested.

This validation confirms repository tests and Preview build only. It does not validate the Supabase Auth-to-private-identity migration, browser localStorage recovery, document Storage CRUD, or production access. Keep the existing Auth flow until those independent gates are passed.

## API boundary regression gate — 2027-01-01

A static regression suite was added at `scripts/test-mio-api-auth.mjs` and wired into `npm run test:mio-api-auth` and the `Validate application` workflow.

It checks that the assistant, conversation GET/POST, and document extraction endpoints obtain the server-side Supabase client, validate the authenticated user, and reject missing/invalid sessions with HTTP 401 before protected operations. It also checks that the public connection-readiness endpoint does not expose user identity or privileged credentials, and that the Mio server client remains scoped to schema `mio` without a service-role credential.

Validation for commit `f621e29a7a449d3e6a4c8d55bc9c177ae985d981`:
- push run **53196291398**: success;
- pull-request run **53196293369**: success;
- Vercel Preview deployment **dpl_7yptdtYZVAHznnAUnDLN2hi4PS2G**: READY, Preview only.

This is a source-level regression guard, not an HTTP penetration test or a real Supabase Auth integration test. The current browser repository still directly uses the authenticated Supabase browser client. The Auth-to-private-identity migration therefore remains blocked until a server-only identity/credential is configured and browser data access is moved behind authenticated private server routes. Do not introduce a service-role key into browser code, and do not remove Supabase Auth yet.

## Live access and frontend dependency audit — 2027-01-01

### Verified account and deployment facts

- Vercel team plan: **Hobby**. Vercel Passport is not available on this plan; Passport requires Enterprise.
- Vercel Deployment Protection is enabled on the Mio-linked project for **All Deployments** (`ssoProtection.enabled = true`, `deploymentType = all`). Vercel documents that deployment protection authenticates every request, including requests reaching Routing Middleware.
- The Vercel team currently has **one confirmed member**, with the OWNER role. This reduces the current workspace audience to one team member, but it does not by itself prove that no shareable deployment link or separately granted external access exists.
- Preview branch environment inventory contains only the three public Mio Supabase configuration variables (`NEXT_PUBLIC_MIO_SUPABASE_URL`, `NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF`, `NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY`). No server-only credential or internal session secret is configured for this branch.
- The deployment's project name is still the historical `genesis-benchmark`; the repository is Mio. Do not rename or relink it as part of this security migration.

### Verified Supabase identity and schema constraints

A read-only query found exactly one row in `auth.users` and zero rows in `auth.sessions`. The exact user identifier was deliberately not copied into this document. The ten Mio tables remain empty at the latest read-only inventory, and all owner-bearing data tables retain foreign-key constraints to `auth.users`; the schema inventory reported 24 owner-related FK constraints. Existing RLS policies remain based on the authenticated owner identity.

This existing Auth user is a possible stable owner anchor for a private internal workspace. Do not fabricate a user, delete the existing Auth user, change foreign keys, or alter RLS until the server identity mechanism and rollback are tested.

### Browser data-access inventory

The UI is not yet server-only:
- `src/app/mio/page.tsx` uses browser Supabase Auth, password sign-in/sign-out, localStorage snapshots, and fetches conversation/assistant APIs.
- `src/lib/mio/repository.ts` performs direct browser-side Mio table reads/writes/deletes for projects, work items, and activity.
- `src/components/mio/knowledge-workspace.tsx` directly accesses all knowledge tables and the private Storage bucket for uploads, signed downloads, and deletes.
- `src/app/api/mio/assist/route.ts`, `conversations/route.ts`, and `documents/extract/route.ts` already use a server-side Supabase SSR client and call `auth.getUser()`; these routes must be adapted without weakening their owner checks.
- `src/app/api/mio/connection/route.ts` currently reports Supabase Auth readiness and must be updated with the new private-session health contract only after that contract is implemented.

The local workspace and per-user preserved snapshots in localStorage are separate from the cloud tables. They must be exported/preserved and explicitly reconciled before changing the UI's auth state machine.

### Architecture candidate — not yet implemented or approved as a final release

Because Passport is unavailable, the only currently verified identity boundary is Vercel Deployment Protection (Vercel Authentication) acting as a network perimeter. A candidate for this single-owner private workspace is:

1. Keep All Deployments protection enabled. Confirm and remove any unintended shareable links or external access grants before enabling the new route model.
2. Let Vercel's edge protection authenticate access before the app's middleware/routes. Do not read or trust arbitrary visitor identity headers.
3. Have the application mint a short-lived, HttpOnly, Secure, SameSite=Strict, HMAC-signed internal session cookie only after a request has passed the Vercel protection layer. Verify the cookie on every private API route, enforce expiry/rotation, and reject missing or invalid cookies. Never expose the signing secret to the browser.
4. Bind the private workspace to the one already-existing Supabase Auth user as its stable `owner_id`, subject to a fresh read-only identity check. Keep the Auth user and owner foreign keys intact.
5. Use a server-only data gateway scoped to schema `mio`. Prefer a narrowly privileged database role and explicit RLS policies if feasible. If Storage requires elevated server credentials, isolate those operations in a separate server-only adapter with strict path/owner checks and never return the credential.
6. Migrate every direct browser table and Storage operation to server APIs, with CSRF/origin checks on mutations and strict input/size validation.
7. Keep Supabase Auth enabled as a rollback path until all CRUD, conversation, assistant, and Storage flows pass real Preview E2E tests.

Important limitation: Vercel Authentication is an access gate, not a signed per-visitor identity API. The internal-cookie proposal relies on the deployment's edge gate being applied to every path and on the deployment audience remaining controlled. It must be tested against the canonical Preview URL, generated aliases, API routes, and any protection-bypass/shareable-link configuration before any privileged backend credential is introduced. If that perimeter cannot be proven, retain Supabase Auth or use a real OIDC provider; do not implement the proposal.

### Updated blockers and next checks

- Inspect Vercel shareable links, granted external access, and protection-bypass settings; verify there is no unintended external path into the workspace.
- Establish an independent unauthenticated HTTP denial test against Preview HTML and each API route.
- Design and test the internal session cookie in isolation before wiring any database credential.
- Audit all Storage object ownership/path semantics and define upload/download/delete API contracts.
- Add end-to-end browser tests proving localStorage recovery and no data loss during the transition.
- Repeat the Supabase table/user/session/Storage inventory immediately before migration.
- No Supabase Auth, RLS, Storage, schema, user, environment-secret, production, or merge changes have been made during this audit.


## Architecture decision record — private single-owner workspace (design v1, 2027-01-01)

Status: **proposed design only**. This section does not authorize implementation, secret creation, SQL changes, Auth changes, or deployment changes.

### 1. Security objectives and non-goals

The target is one private workspace for one controlled owner, not a multi-tenant public product. The design must:
- deny anonymous access to every HTML page, server action, API route, file operation, and generated deployment alias;
- preserve the current owner UUID, all records, local browser snapshots, and private document semantics;
- keep all Supabase credentials and session-signing material server-only;
- prevent the Mio runtime from reading or invoking Benchmark/EnterOS data and functions;
- remain reversible until real Preview end-to-end tests pass.

The design does not attempt to create a general-purpose identity provider, public registration, or a new user-management system.

### 2. Proposed request and trust flow

**Layer A — Vercel edge perimeter**
- Vercel Deployment Protection remains enabled for All Deployments.
- A request must pass Vercel Authentication before it reaches application middleware or route handlers.
- The permitted Vercel audience must be explicitly reviewed. A single team OWNER is not enough evidence: shareable links, granted external users, automation bypasses, and deployment-specific overrides must also be inspected.
- No app code may infer identity from an arbitrary `x-vercel-*`, forwarded, email, or username header. On the current Hobby plan there is no verified Passport identity token available to this app.

**Layer B — application session**
- A narrowly scoped bootstrap endpoint may issue an application session only after the edge perimeter has admitted the request. It must not accept an owner ID, role, email, or identity claim from the client.
- The session is a proof that the caller reached the protected deployment and completed the bootstrap flow; it is **not** an independent proof of a human identity. This distinction must remain explicit in code comments and documentation.
- Cookie target: opaque/versioned token, HMAC-SHA-256 signature, short absolute lifetime (initial design target 15 minutes), HttpOnly, Secure, SameSite=Strict, Path=/, no Domain attribute. Rotate the signing secret; support a short overlap window for key rotation; reject unknown versions, malformed payloads, expired/future-issued tokens, and invalid signatures using constant-time comparison.
- The cookie must not contain Supabase credentials or sensitive user data. If it contains an owner reference, that reference is server-selected and must match the server-side configured owner; never accept it from request input.
- The bootstrap response must be non-cacheable. Do not log cookies, signatures, secrets, or complete authorization headers.
- Every private API route must validate the session independently. Middleware may provide early rejection but is not the only authorization control.
- State-changing requests must additionally enforce exact same-origin checks against the configured canonical origin, reject cross-site Fetch Metadata, validate content type and payload size, and use a CSRF token if browser flows require cross-origin-compatible behavior. SameSite is defense in depth, not the only CSRF control.
- Session issuance must be rate-limited where supported. No long-lived localStorage token, URL token, or JavaScript-readable authentication cookie is permitted.

**Critical gate:** this design is viable only if Vercel's edge protection is confirmed to cover every hostname, deployment alias, and API path, and if no shareable link, external grant, or leaked bypass credential provides an unintended route. The application session must not be implemented as a way to paper over an unverified perimeter.

### 3. Stable owner binding

- Re-run the read-only inventory immediately before implementation.
- Resolve the single intended existing Supabase Auth user through an authorized, read-only administrative check. Keep the UUID out of source control, client responses, documentation, logs, and chat.
- Configure the owner binding only as a server-side environment value (for example, `MIO_OWNER_ID`) after verifying it against the current database state.
- Reject startup/health checks if the configured owner is absent, ambiguous, malformed, or inconsistent with the existing ownership inventory.
- Never create a replacement Auth user, fabricate `auth.uid()`, delete the existing Auth user, or rewrite owner foreign keys as part of this phase.
- Because the current ten Mio tables and private bucket were empty at the latest inventory, there is no cloud content to migrate at that snapshot; this is not permission to clear localStorage or skip the pre-migration re-inventory.

### 4. Server-only data access — unresolved implementation choice

All browser-side database and Storage calls must be removed before the final no-login UI is declared complete. The browser should call typed, narrow Mio APIs only.

Evaluate these backend options in order:

**Option A — retain Supabase Auth as the data identity (preferred until proven otherwise).**
Keep the existing Supabase Auth session and RLS owner checks while removing only unnecessary visible account UX where a safe, supported session bootstrap exists. This is the safest rollback-compatible path, but it may not satisfy the desired no-login experience and must not be disguised as authless access.

**Option B — private server gateway with elevated Supabase credential (conditional, higher risk).**
If the Vercel audience boundary is independently proven and no least-privilege non-bypass credential is feasible, a server-only Supabase secret may be evaluated. It must never enter a browser bundle or public environment variable. Because this credential bypasses RLS, the gateway must:
- pin the schema to `mio` for every query;
- use a fixed, server-configured owner binding and add `owner_id = MIO_OWNER_ID` to every read, update, and delete;
- inject `owner_id` on inserts rather than accepting it from the client;
- expose explicit repository methods, not a generic table/query proxy;
- validate row IDs, relations, enums, lengths, pagination, and payload sizes;
- deny unknown tables, columns, RPCs, schemas, and Storage buckets by construction;
- keep Storage in a separate adapter with bucket/path/owner validation and short-lived signed URLs;
- return sanitized errors and never reveal SQL, secrets, internal IDs, or provider details.
A service credential is not itself an authorization design. Do not configure one until the perimeter and route tests below pass.

**Option C — dedicated restricted database role or verified Supabase JWT identity.**
Investigate whether the existing Supabase/PostgREST configuration can support a genuinely least-privilege server identity scoped to the Mio schema and fixed owner without weakening other projects. Document exact grants, RLS semantics, signing-key custody, and rollback before choosing it. Do not assume a custom database role automatically works with `auth.uid()`, or that a JWT can be minted safely without understanding the project's signing-key mode. No SQL or Auth signing configuration changes in the design phase.

No option is selected for production yet. Option A remains active until an implementation proof establishes a safer and acceptable replacement.

### 5. API and repository boundaries

Target internal modules (names are conceptual; confirm existing project conventions before creating files):
- `src/lib/mio/server/session.ts`: issue/verify/revoke internal session; server-only.
- `src/lib/mio/server/owner.ts`: resolve and validate the fixed owner binding.
- `src/lib/mio/server/data-client.ts`: server-only client factory with explicit Mio schema selection.
- `src/lib/mio/server/repositories/*`: typed repositories for projects, work items, activity, conversations, memories, sources, dossiers, documents, and profiles.
- `src/lib/mio/server/storage.ts`: private document operations with path and owner checks.
- `src/app/api/mio/*`: thin route handlers that validate session, request, origin, and payload before calling repositories.

Do not expose a generic `/api/query`, arbitrary table name, arbitrary RPC name, raw SQL endpoint, or client-controlled owner selector. Assistant/provider calls remain disabled unless separately approved; no paid AI provider is introduced by this migration.

### 6. Frontend transition and preservation

- Keep the current Auth-based frontend working while server endpoints are built in parallel.
- Export and verify localStorage snapshots before changing the auth state machine. Preserve keys and data; do not clear storage on logout, failed bootstrap, or migration.
- Move repository and knowledge-workspace operations to typed APIs one domain at a time. During transition, avoid dual-writing the same entity from browser and server.
- Keep a temporary feature flag for the new private session path in Preview only. A failed bootstrap must fail closed for cloud operations while retaining a recoverable local workspace.
- Remove password/login/signup/recovery UI only after the replacement flow is proven and a rollback path is documented. Do not remove Supabase Auth itself in this stage.
- Connection health must report only coarse readiness states; never expose owner UUID, session contents, key presence details beyond safe booleans, or provider credentials.

### 7. Required verification matrix

Before enabling the private-session path:
1. Unauthenticated request to canonical Preview HTML: denied by Vercel before application response.
2. Unauthenticated request to each API route: denied, with no data or route-specific information leak.
3. Repeat 1–2 for every generated deployment alias and custom domain.
4. Confirm shareable links, external access grants, and protection-bypass configuration; record evidence. If account permissions prevent verification, this gate remains open.
5. Session bootstrap cannot be reached outside the protected perimeter; client-supplied owner/role claims are ignored.
6. Cookie tests: valid, missing, tampered, expired, future-issued, wrong-version, rotated-key, replay-after-expiry, and cookie-scope attributes.
7. API tests: owner binding, cross-owner IDs, invalid methods, malformed JSON, oversized body, unsupported content type, origin mismatch, cross-site Fetch Metadata, rate-limit behavior, sanitized errors.
8. Data tests: CRUD for each repository, no arbitrary schema/table/RPC access, and explicit proof that Benchmark/EnterOS objects are untouched and inaccessible through Mio repositories.
9. Storage tests: upload, signed download, delete, wrong-owner path, traversal-like path, unsupported MIME, oversized file, expired URL, and private-bucket behavior.
10. Browser E2E: local snapshot recovery, refresh, multiple tabs, expired session, bootstrap failure, network failure, and no data loss.
11. Regression: all existing CI suites, TypeScript, production build, and the current Auth-backed rollback path.
12. Preview-only acceptance by the owner; no Production deployment or PR merge without explicit approval.

### 8. Rollback and release gates

- Keep Supabase Auth, current RLS policies, current Storage policies, and current owner foreign keys intact through the entire Preview proof.
- Keep PR #16 draft and branch `mio-logical-isolation` unmerged.
- The new path must be disable-able by a Preview-only feature flag without changing database state.
- On any access-boundary uncertainty, session verification failure, ownership mismatch, data discrepancy, or regression: disable the new path and return to the current Auth-backed implementation.
- Only after all verification-matrix items pass may a separate change propose removal of visible login UX. Auth removal, schema changes, key changes, production release, and merge each require their own review and explicit approval.

### 9. Open blockers — must be resolved before implementation

- Vercel access-group listing returned HTTP 403 with the current integration. The absence of external grants/shareable links is therefore **not verified**.
- An independent unauthenticated HTTP denial test has not yet been completed; generic URL-fetch failure is not evidence of an access denial.
- The current Vercel Hobby plan does not provide Passport's verified per-user identity contract.
- No server-only credential or session-signing secret is configured, by design.
- A true least-privilege Supabase server identity compatible with the current owner RLS model has not yet been proven.
- Real browser and Storage end-to-end tests remain outstanding.

**Decision:** proceed with design and isolated tests only. Do not implement session issuance, configure a Supabase secret, change Auth/RLS/Storage, remove login UX, merge, or deploy to Production until every applicable blocker is closed.


## Design follow-up — perimeter recheck and validation (2027-01-01)

Latest design commit: `278a0264a8aab63db59b30caa6eb6fc280ae0ba6`.

### Validation result
- GitHub Actions push run **53197575810** (#321): completed successfully.
- Vercel deployment **dpl_CAYsYy6UrsW9Eoacg8xgg5X8JRok** for the exact commit: **READY**, Preview only (`target: null`); no Production release.
- Project protection was re-read after deployment: SSO remains enabled for **All Deployments**. Project remains `live: false`.
- Preview canonical deployment root, its connection API, and generated branch alias connection API were probed through the available external page-fetch path. All returned a generic “URL is not accessible” tool error. This is **inconclusive**: it does not distinguish Vercel SSO denial from the fetcher being unable to access Vercel, and is not counted as a successful HTTP denial test.
- Read-only Vercel system Firewall bypass inventory returned **402 payment_required** because IP Bypass inventory is unavailable on the current Hobby plan. No firewall setting was changed. This does not prove there are no other bypass paths.
- Vercel Access Group listing previously returned **403 Forbidden**. No evidence was obtained to establish absence of external access grants or shareable links.
- The tool that creates/reuses a shareable deployment URL was deliberately **not** used: creating such a link would widen access and compromise the privacy audit.

### Decision after recheck
The Vercel edge gate is configured, but its effective audience and all bypass paths cannot yet be independently proven with current account permissions/plan and available HTTP probe. Therefore the proposed internal HMAC session is **not safe to implement yet**. Do not create a signing secret, session endpoint, server-only Supabase credential, or remove Supabase Auth.

### Next admissible actions
1. Owner reviews Vercel project/team access and Deployment Protection settings in the Vercel dashboard; verify no shareable links, user-scoped grants, or automation bypasses are active or distributed. Revoke unintended access manually after reviewing impact.
2. If the dashboard does not expose sufficient evidence on Hobby, obtain an authenticated, independent HTTP test from a client without Vercel team cookies against the exact Preview root, branch alias, custom domain, and each Mio API route. Capture status code and redirect chain, not only a generic fetch error.
3. Reconfirm the Vercel team member list and project/team access groups through an account with sufficient read permissions. Do not infer “none” from a 403.
4. Only after those gates close, implement a standalone session cryptography test module with no database credential and no production side effects; test tampering, expiry, future-issued tokens, key rotation, cookie flags, and constant-time signature verification. Then run route-level Preview tests before any data-layer migration.

No app source, Supabase object, Auth user, RLS policy, Storage policy, secret, environment variable, Production deployment, or PR merge was changed in this follow-up.


## Follow-up — browser data boundary regression and access review (2027-01-01)

Latest implementation commit: `f7ed4031d60168a1e582fa7d266a1ad7a5d2293a`.

### Access review update
- The owner reviewed Vercel Deployment Protection and confirmed the Shareable Links section now reports **No active shareable links**. The previously listed external shareable link has been revoked.
- Vercel Authentication remains enabled for All Deployments.
- The Vercel team inventory previously returned one OWNER member.
- The dashboard showed the Protection Bypass for Automation setup prompt ("Add a secret"); the Preview environment inventory contains no `VERCEL_AUTOMATION_BYPASS_SECRET`. Do not treat this as proof that no bypass credential has ever been distributed elsewhere.
- Trusted Sources still lists this project as a source, with development tokens allowed to access Preview. This is a configured service-to-service trust relationship, not proof of an external human identity. Keep it under review; do not revoke it without checking whether a build or local workflow depends on it.
- Vercel Access Group enumeration remains unavailable to the current integration (403). External user-scoped grants therefore remain unverified.
- The current account is Hobby; Trusted IP restrictions and Vercel Passport identity are unavailable on this plan. Independent unauthenticated HTTP denial tests against all deployment hostnames and API routes remain outstanding.

### Browser data boundary audit
- `src/lib/mio/repository.ts` continues to access the `mio` schema directly from the browser, but requires `auth.getUser()` and explicitly filters rows by the authenticated `owner_id`.
- `src/components/mio/knowledge-workspace.tsx` also performs direct browser-side Mio database operations and direct private-bucket Storage upload, signed-download, and delete operations. It listens for Auth changes, uses the dedicated `mio-private-documents` bucket, and applies a 10 MB client-side upload limit.
- `src/app/api/mio/assist/route.ts`, `conversations/route.ts`, and `documents/extract/route.ts` remain server routes protected by Supabase Auth and owner-scoped queries.
- The current static route test does not prove HTTP authorization behavior, and the current browser data path has not had real Storage API upload/download/delete E2E testing.
- API request hardening review found no common explicit Origin/Fetch-Metadata enforcement, request-body byte cap, or rate limiter on the current protected routes. The assistant has a 12,000-character message limit and document extraction has a 10 MB file limit, but those do not replace a bounded HTTP request body. These are follow-up hardening items; do not introduce a new auth model until the perimeter and identity gates are resolved.

### Regression test extension and validation
- Extended `scripts/test-mio-api-auth.mjs` to guard the existing authenticated browser repository, knowledge-workspace schema/owner scope, private bucket operations, upload-size limit, and preservation of the Auth rollback path.
- GitHub Actions push run **53199734049** (#325): completed successfully. TypeScript, all Mio/document test suites, and the Next.js production build passed.
- Vercel Preview deployment **dpl_GKQrcYSHA1w7WuYvC1xGmWfv9RSB** for the exact commit: **READY**, target `null` (Preview only).
- PR #16 remains open and draft; no merge or Production deployment occurred.
- No Supabase SQL, RLS, Storage policy, Auth user, data, secret, environment variable, or production resource was changed.

### Next safe sequence
1. Close the remaining Vercel audience/bypass evidence gaps, including external grants and independent unauthenticated HTTP tests.
2. Complete a fresh read-only owner/RLS/Storage inventory immediately before any migration.
3. Harden the existing Auth-protected API request boundary (content type, bounded body reads, Origin/Fetch Metadata, safe rate limiting) and add HTTP-level tests.
4. Design and validate a private server identity without a privileged credential first; do not implement until a trusted identity contract is demonstrably available.
5. Move browser repository and knowledge-workspace CRUD/Storage operations to narrow typed server APIs only after the identity and rollback model is proven.
6. Run real Preview E2E for Auth, data CRUD, Storage CRUD, account/session transitions, local snapshot recovery, and cross-owner denial.
7. Keep Supabase Auth active, PR #16 draft, and Production untouched until all gates pass.


## API request boundary hardening — 2027-01-01

A separate draft change is being prepared on branch `fix/harden-the-existing-supabase-authenticated-mio`, stacked on the logical-isolation work above.

- Added exact same-origin validation for Mio state-changing routes. The request Origin must match the actual request origin and an explicitly configured production, Preview, or local development origin; cross-site Fetch Metadata is rejected.
- Added a bounded JSON stream reader that checks Content-Type, validates Content-Length when present, and independently enforces the byte ceiling while reading the stream. The stream limit is enforced even when Content-Length is absent or understated.
- Applied request limits: 96 KiB for Mio assistant messages, 8 KiB for conversation creation, and 4 KiB for document extraction metadata. The 10 MB private document upload/storage limit remains separate and unchanged.
- Preserved Supabase Auth, per-owner query filters, assistant request replay/idempotency behavior, browser login UI, and document extraction behavior.
- Added regression tests for allowed same-origin requests, missing/mismatched Origin, cross-site Fetch Metadata, bounded JSON, over-limit bodies, understated Content-Length, malformed JSON, and unsupported content types.
- First CI attempt identified a syntax issue in the initial helper implementation. The helper and test assertions were corrected in subsequent commits; a fresh CI run on the corrected head is required before this work can be considered validated.
- Vercel Preview for corrected head `9e189b5343bc49024b7f2c7444eab41b941714ba` reached READY. This is a Preview build only, not a Production deployment or HTTP authorization test.
- No Supabase schema, RLS, Storage policy, Auth user, data, secret, environment variable, Production deployment, or merge was changed.
- PR #17 remains draft and is stacked on PR #16. Keep both unmerged until all checks pass.


## Latest access and migration recheck — 2027-01-01 (current head 565d3d5)

This section supersedes stale deployment/PR references in earlier historical notes; those notes are retained as an audit trail.

### Current repository and deployment state

- Working branch: `mio-logical-isolation`; current head: `565d3d5df194b1919a003783482bba010591e2df`.
- PR #16 remains open, draft, and unmerged. The duplicate PR #17 was closed; its changes were consolidated into PR #16.
- Latest Vercel Preview deployment `dpl_2XRudVxtnxBrSFCAsyZSf6L2ybkB` is READY for the exact head above. It remains Preview-only; no Production deployment was made.
- Vercel project name remains `genesis-benchmark`, even though the source repository is Mio. Do not rename, relink, or reuse its Production environment as part of this migration.
- Verified project domains include `genesis.1saz.com` and `genesis-benchmark.vercel.app`; the latest deployment has a generated branch alias. SSO remains enabled for All Deployments.

### New read-only access findings

- The Vercel team member inventory currently returns exactly one confirmed OWNER member. No other team member was listed.
- The owner previously confirmed that Vercel's Shareable Links panel reports no active shareable links and that the prior link was revoked.
- The current Preview environment inventory contains no `VERCEL_AUTOMATION_BYPASS_SECRET` and no `MIO_INTERNAL_SESSION_SECRET`.
- Trusted Sources had previously been observed with development tokens allowed to access Preview. This service-to-service trust relationship still requires owner review; it is not a verified human identity and must not be treated as one.
- Access Group enumeration still returns HTTP 403. Therefore absence of separately granted external access groups/user-scoped grants is not proven.
- The Vercel system Firewall IP-bypass inventory returns HTTP 402 on the Hobby plan. This is a plan limitation on that separate Firewall feature; it is not evidence that deployment-protection bypasses are absent.
- No bypass was created, no access group changed, and no security setting was weakened.

### Confirmed remaining application migration scope

The latest source inventory confirms direct browser data access remains in:
- `src/lib/mio/repository.ts`: project/work-item/activity reads, inserts, updates, deletes, transfer preview and verification.
- `src/components/mio/knowledge-workspace.tsx`: dossiers, memories, sources, documents, activity, private Storage upload, signed download, delete, and metadata updates.
- `src/app/mio/page.tsx`: Supabase browser Auth state, password sign-in/sign-out, local snapshots, and conversation/assistant API calls.

The existing API routes for assistant, conversations, and document extraction remain Supabase-Auth-backed and owner-scoped. The existing server Supabase client uses the public publishable key; it is not a privileged server-only client.

### Migration gate decision

The Vercel SSO configuration and single-member team are positive perimeter evidence, but they do not close the complete access proof: Access Groups cannot be enumerated by the current integration, and Trusted Sources development-token access remains to be reviewed. Do not mint the private application session or introduce a privileged database credential until those items are explicitly resolved and the unauthenticated HTTP denial test is independently completed.

A second hard prerequisite is a dedicated server-only credential for the Mio Supabase project. The current Mio Preview branch has only public URL/project-ref/publishable-key variables. Production secrets visible in the Vercel project belong to a different deployment environment and must not be reused or copied into Mio Preview.

### Next concrete actions

1. Owner reviews Trusted Sources and confirms whether any development token can reach the Mio Preview outside the owner's control; revoke only after checking workflow dependencies.
2. Owner verifies there are no external user-scoped grants/shareable links in the Vercel dashboard; Access Groups remain unverified by the integration.
3. Perform independent unauthenticated HTTP checks against the canonical Preview URL, generated branch alias, custom domain, and every Mio API route.
4. Obtain the dedicated Mio Supabase server credential from the existing Supabase project and add it only as a sensitive, Preview-only Vercel environment variable scoped to `mio-logical-isolation`. Never use the historical project's Production secret.
5. Re-run the read-only owner/RLS/Storage inventory, then implement the HMAC session and server-only repository behind the proven perimeter. Keep Supabase Auth as rollback until complete E2E validation.

No application source behavior, Supabase SQL/schema/RLS/Storage/Auth/data, secrets, environment variables, Production deployment, PR merge, or access settings were changed by this recheck.


## Direct browser data-access inventory — 2027-01-01 (follow-up)

A source-level inventory was performed against the current `mio-logical-isolation` branch. This is a code inspection, not a runtime test.

### Confirmed browser-side Supabase dependencies

- `src/components/mio/knowledge-workspace.tsx` (528 lines):
  - Reads: `projects`, `dossiers`, `memories`, `sources`, `documents`, `work_items`, `activity`.
  - Writes: activity logging; dossier/memory/source creation; memory status update; document/source creation and recovery/cleanup; document/dossier/memory/source deletion; dossier/memory/source updates.
  - Storage: direct upload, cleanup/remove, and signed URL creation in `mio-private-documents`.
  - Identity: `auth.getUser()` and `onAuthStateChange()` are used to populate and clear the workspace identity.
  - Important risk: the current component contains a dynamic table update path (`db.from(type)`). Before server migration, replace this with an explicit allowlisted operation map; never expose a generic table-name or query proxy from an API route.
- `src/lib/mio/repository.ts` (338 lines):
  - Identity: `auth.getUser()` supplies the current owner.
  - Reads: `projects`, `work_items`, and existence checks on `dossiers`, `memories`, `sources`, `documents`, `activity`.
  - Writes: project/work-item import, create, update, delete, cascading work-item deletion when deleting a project, and activity logging.
  - Also contains local synchronization/version caches and transfer preview logic; preserve its conflict/version semantics when moving persistence behind APIs.
- `src/app/mio/page.tsx`:
  - Uses Auth get-user/state subscription, password sign-in, and sign-out. Keep these intact until the replacement identity boundary is independently proven and all routes have migrated.

### Migration domains and dependency order

1. **Identity/session boundary first**: no implementation until Vercel's trusted identity contract is confirmed. Do not treat SSO protection alone or unsigned headers as an application identity.
2. **Typed server repository**: fixed schema `mio`, fixed internal owner identity, explicit table/column/operation allowlists, owner predicates on every read/update/delete, server-injected owner on inserts, and sanitized errors. No caller-controlled schema/table/RPC names.
3. **Core workspace domain**: projects and work_items, preserving optimistic synchronization, transfer preview, version checks, activity ordering, and delete semantics.
4. **Knowledge domain**: dossiers, memories, sources, and activity, preserving project-link validation, memory history/status semantics, and audit logging.
5. **Document metadata domain**: documents and extraction metadata, preserving extraction limits, ownership/path checks, and failure recovery.
6. **Storage adapter last**: authenticated upload/download/signed URL/delete endpoints with strict owner-prefixed path validation, MIME/size limits, and compensation/cleanup behavior. Never return arbitrary Storage paths or expose a generic bucket proxy.
7. **UI cutover only after parity**: switch each domain to typed APIs while keeping Auth enabled; then run complete Preview E2E tests. Remove browser Supabase access and Auth UI only after all tests and rollback/recovery checks pass.

### Explicitly deferred

- No code or database mutation was made by this inventory.
- No direct browser Supabase operation has yet been migrated.
- No server-only secret or private identity mechanism is assumed to exist.
- No RLS, Storage policies, Auth users, Production settings, or Benchmark/EnterOS objects were changed.
- PR #16 remains a draft and must not be merged as part of this audit.
