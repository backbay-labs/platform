  • Overview:
  We’ll treat guests as “lightweight users” in the existing User table (flagged as guests),
  track quotas via a separate usage table, and expose /me + claim-guest flows through the
  BFF, @oos/contract, @oos/api-client, and Next.js route handlers. The home page stays
  visually stable; guest vs logged-in is mostly behavior, quotas, and microcopy.
  
  ## Phase 1 – Solidify Current Flows and Identity Touchpoints

  Goal: Confirm how identity and APIs work today and define exactly where guest/user logic
  will plug in.

  - Audit identity in web
      - Files: apps/web/src/lib/supabaseClient.ts, apps/web/src/lib/server-api.ts, apps/web/
        src/lib/currentUser.ts.
      - Tasks:
          - Note how createSupabaseServerClient and getSupabaseUser work and how session
            tokens are obtained.
          - Enumerate all uses of getCurrentUser() and what they’re used for (Rivet, mock
            missions, etc.).
  - Audit identity and auth in BFF
      - Files: apps/bff/src/core/auth.ts, apps/bff/src/app/routes.ts, apps/bff/src/modules/
        **.
      - Tasks:
          - Confirm where requireAuth and optionalAuth are in use (mission, practice, agent,
            user, progress).
          - Note that today only Supabase JWT-based UserContext exists (no guest branch).
  - Map heavy operations
      - Files: apps/bff/src/modules/mission/*.routes.ts, apps/bff/src/modules/practice/
        *.routes.ts, apps/bff/src/modules/agent/*.routes.ts.
      - Tasks:
          - List “heavy/LLM-touching” endpoints (create mission, start practice session, send
            agent message, etc.).
  - Check server client & contracts
      - Files: packages/oos-api-client/src/server.ts, packages/oos-contract/src/*.ts.
      - Tasks:
          - Map current endpoints and DTOs that will later carry credits state and structured
            errors.

  ———

  ## Phase 2 – Unified Identity Model with Guest-Users

  Goal: Introduce an identity model that treats guests as users stored in the User table with
  isGuest=true, plus a runtime union for application logic.

  - DB: Mark guest users
      - File: apps/bff/prisma/schema.prisma.
      - Tasks:
          - Add isGuest Boolean @default(false) to the User model (and optional guestMetadata
            Json? if useful later).
          - Run Prisma migration and regenerate client (using existing scripts).
  - BFF: Identity union & guest cookie
      - File: apps/bff/src/core/auth.ts (or new core/identity.ts and imported from there).
      - Tasks:
          - Define runtime identity type:

            type Identity =
              | { kind: "user"; userId: string; isGuest: false; role: string; /* ... */ }
              | { kind: "guest"; userId: string; isGuest: true; role: "guest"; /* ... */ };
          - Add helper to:
              - For requests with Supabase JWT:
                  - Use sub as userId, ensure a User row exists with id = sub, isGuest=false.
              - For requests without JWT:
                  - Read a signed guest_user_id cookie.
                  - If missing, create a User row with id = cuid(), isGuest=true, and set
                    cookie.
          - Expose a derivation middleware (e.g. identityMiddleware) that combines existing
            authMiddleware with guest creation/lookup and attaches identity: Identity to
            the context.
  - Contracts: Shared types for identity & credits
      - Files: packages/oos-contract/src/identity.ts (new), packages/oos-contract/src/
        common.ts or system.ts, packages/oos-contract/src/index.ts.
      - Tasks:
          - Add:
              - export type UserKind = "guest" | "user";
              - export type CreditsState = { missionsRemaining: number | null;
                questionsRemaining: number | null; agentMessagesRemaining: number | null; };
              - export interface UserProfile { id: string; email?: string; firstName?:
                string; lastName?: string; avatarUrl?: string; }.
  - Web: AppUser shape
      - Files: apps/web/src/types/appUser.ts (new).
      - Tasks:
          - Define:

            type AppUser =
              | { kind: "guest"; credits: CreditsState }
              | { kind: "user"; profile: UserProfile; credits: CreditsState };
          - Export for use in hooks/components later.

  ———

  ## Phase 3 – Usage Tracking and Configurable Quotas in BFF

  Goal: Track usage per identity and enforce configurable quotas on heavy operations.

  - DB: Usage counters
      - File: apps/bff/prisma/schema.prisma.
      - Tasks:
          - Add UsageCounter model:
              - id: String @id @default(cuid())
              - userId: String @db.Text (FK to User.id)
              - Counter fields: missionsCreatedCount, practiceQuestionsCount,
                agentMessagesCount, llmCallsCount, timestamps.
              - Relation: user User @relation(fields: [userId], references: [id]).
          - Migrate and regenerate Prisma client.
  - Configurable quotas
      - Files: apps/bff/src/lib/env.ts or new apps/bff/src/core/credits-config.ts.
      - Tasks:
          - Add env-driven numeric limits (no hard-coded values):
              - GUEST_MAX_MISSIONS, GUEST_MAX_PRACTICE_QUESTIONS, GUEST_MAX_AGENT_MESSAGES,
                etc.
              - USER_MAX_* equivalents, defaulting to null/“no limit”.
  - Usage service
      - Files: apps/bff/src/core/usage.ts (new).
      - Tasks:
          - Implement helpers:
              - getOrCreateUsageCounter(userId: string).
              - getCreditsState(identity: Identity): CreditsState using UsageCounter +
                config.
              - incrementUsage(userId: string, deltas: { missions?: number;
                practiceQuestions?: number; agentMessages?: number; }).
  - Contracts: Structured usage errors
      - Files: packages/oos-contract/src/identity.ts or common.ts.
      - Tasks:
          - Add:
              - export type UsageErrorCode = "CREDITS_EXHAUSTED";
              - export interface UsageError { code: UsageErrorCode; message: string;
                credits?: CreditsState; }.
  - Enforce quotas on heavy endpoints
      - Files: relevant BFF modules:
          - Missions: apps/bff/src/modules/mission/mission.routes.ts and service.
          - Practice: apps/bff/src/modules/practice/practice.routes.ts.
          - Agent: apps/bff/src/modules/agent/agent.routes.ts.
      - Tasks:
          - Wire identityMiddleware into these routes.
          - For each heavy operation:
              - Load Identity, derive userId (guest-users and real users both use User.id).
              - Compute current CreditsState; if limit reached for guests (or users if
                desired):
                  - Return error response with code: "CREDITS_EXHAUSTED" and credits.
              - Otherwise perform operation and incrementUsage accordingly.
  - Checks
      - Run BFF tests/typecheck and manually call endpoints with/without auth to verify
        counters and limits.

  ———

  ## Phase 4 – /api/v1/me and POST /api/v1/auth/claim-guest

  Goal: Expose identity + credits info and provide a server-side path to merge guest-user
  data into a real user after login.

  - GET /api/v1/me
      - Files:
          - apps/bff/src/modules/me/me.routes.ts (new).
          - apps/bff/src/app/routes.ts (mount .use(meRoutes)).
      - Tasks:
          - Use identityMiddleware to get Identity.
          - If identity.kind === "user" and isGuest === false:
              - Load User profile via userService (or directly via repo).
              - Compute CreditsState via usage service.
              - Return MeResponse:
                  - { userKind: "user", profile, credits }.
          - If guest-user (isGuest === true):
              - Compute credits via usage.
              - Return { userKind: "guest", credits }.
  - Contracts: MeResponse
      - Files: packages/oos-contract/src/identity.ts, packages/oos-contract/src/index.ts.
      - Tasks:
          - Add:

            export interface MeResponse {
              userKind: UserKind;
              profile?: UserProfile;
              credits: CreditsState;
            }
  - POST /api/v1/auth/claim-guest
      - Files:
          - apps/bff/src/modules/auth/auth.routes.ts and possibly auth.service.ts.
      - Tasks:
          - Middleware:
              - Require Supabase auth (requireAuth) to get real supabaseUserId.
              - Also read guest cookie (guest_user_id) to identify guest-user User.id (if
                present).
          - Service logic:
              - If no guest cookie → no-op response (nothing to claim).
              - Ensure:
                  - A real-user User row exists with id = supabaseUserId, isGuest = false
                    (create if needed).
              - Migrate ownership:
                  - For all tables that reference User.id (missions/study plans, practice
                    sessions, conversations, progress, usage counters):
                      - Update userId from guestUserId → supabaseUserId in a transaction.
              - Delete guest User row after migration or mark as archived.
              - Clear guest_user_id cookie in response.
  - Contracts + API client
      - Files:
          - packages/oos-contract/src/identity.ts: add ClaimGuestResponse (e.g. { success:
            true }).
          - packages/oos-api-client/src/server.ts: add methods:
              - auth.me(): Promise<MeResponse>.
              - auth.claimGuest(): Promise<ClaimGuestResponse>.
  - Checks
      - Call /api/v1/me as guest and as authenticated user.
      - Call /api/v1/auth/claim-guest after simulating guest usage, verify records are re-
        keyed.

  ———

  ## Phase 5 – Next.js API Proxies and AppUser Wiring

  Goal: Expose /me and claim-guest via Next.js route handlers and wire a unified AppUser
  abstraction on the web side.

  - Route handlers in Next.js
      - Files:
          - apps/web/src/app/api/me/route.ts (new).
          - apps/web/src/app/api/auth/claim-guest/route.ts (new).
      - Tasks:
          - Use apps/web/src/lib/server-api.ts to call BFF:
              - GET /api/me → api().auth.me() and return MeResponse.
              - POST /api/auth/claim-guest → api().auth.claimGuest(); ensure request is
                wrapped in createSupabaseServerClient so Supabase cookies are valid.
  - Server-side AppUser helper
      - File: apps/web/src/lib/appUser.ts (new).
      - Tasks:
          - getAppUser():
              - In server context, call api().auth.me() or fetch /api/me.
              - Convert MeResponse to local AppUser type.
  - Client-side hook
      - File: apps/web/src/hooks/useAppUser.ts (new).
      - Tasks:
          - Implement a hook using fetch("/api/me") + SWR/React Query or a simple useEffect
            to hydrate AppUser on the client.
          - Return AppUser | undefined, loading, and error.
  - Integration with layout
      - File: apps/web/src/app/layout.tsx.
      - Tasks:
          - Optionally add an AppUserProvider to hydrate initial user state server-side and
            provide it via context to client components.
  - Migrating away from currentUser
      - Files: all getCurrentUser call sites and apps/web/src/lib/currentUser.ts.
      - Tasks:
          - Replace usage with getAppUser (server) or useAppUser (client).
          - Leave currentUser.ts as a thin wrapper for now, but mark as deprecated.

  ———

  ## Phase 6 – Email/Password Supabase Auth UI & Claim Flow

  Goal: Implement email/password login and registration, and call claim-guest after
  successful login.

  - Auth screens and components
      - Files:
          - apps/web/src/app/auth/page.tsx (new).
          - Possibly apps/web/src/components/core/AuthForm.tsx and AuthModal.tsx.
      - Tasks:
          - Use Supabase JS client on the client side or server actions to implement:
              - Email/password sign-up.
              - Email/password login.
          - On success:
              - Ensure Supabase sets auth cookies (handled by Supabase library).
  - Post-login claim behavior
      - Files: auth UI components / page above.
      - Tasks:
          - After a successful login:
              - Call /api/auth/claim-guest (Next.js route).
              - Then refetch /api/me (or invalidate SWR/React Query) to update AppUser.
  - Header/nav integration
      - Files: header/nav components under apps/web/src/components.
      - Tasks:
          - Use useAppUser to show:
              - “Sign in” CTA if guest.
              - User avatar / email if logged-in.
          - Keep visual design of home unchanged (only microcopy/CTAs differ).

  ———

  ## Phase 7 – Guest Mode UX, Credits Surfacing, and Soft-Walls

  Goal: Make guest mode visible, show remaining credits, and introduce soft-walls to nudge
  sign-up when limits are hit.

  - Credits and guest indicators
      - Files: core UI components in apps/web/src/components/core and route-specific
        components under:
          - apps/web/src/app/mission/**,
          - apps/web/src/app/practice/**,
          - apps/web/src/app/comms/** (or equivalent).
      - Tasks:
          - Use useAppUser to show:
              - “Guest mode” pill when kind === "guest".
              - Remaining credits badges (e.g. missionsRemaining).
  - Soft-wall component
      - File: apps/web/src/components/core/SoftWall.tsx (new).
      - Tasks:
          - Render:
              - Summary of what the guest has done (approximate, not necessarily full
                history).
              - CTA buttons: “Create an account to continue” (opens auth) and optionally
                “Not now”.
  - Handling CREDITS_EXHAUSTED
      - Files: code that calls heavy operations in:
          - apps/web/src/app/mission/actions.ts and related actions.
          - apps/web/src/app/practice/** actions/components.
          - apps/web/src/app/comms/** agent message triggers.
      - Tasks:
          - On API error, map structured usage error:
              - If code === "CREDITS_EXHAUSTED", show the soft-wall instead of a generic
                error.
          - Optionally pre-check AppUser.credits in UI to disable buttons when 0 remaining.
  - Microcopy tweaks (home page stable)
      - File: apps/web/src/app/page.tsx.
      - Tasks:
          - Condition CTAs based on AppUser.kind:
              - Guest: “Start a demo mission”.
              - User: “Continue your missions”.
          - Keep layout and hero visuals unchanged.

  ———

  ## Phase 8 – Cleanup, Observability, and Final Polish

  Goal: Remove legacy paths, ensure logs and metrics give visibility into guest vs user, and
  finalize docs.

  - Cleanup identity paths
      - Files: apps/web/src/lib/currentUser.ts and remaining usage sites.
      - Tasks:
          - Remove or refactor currentUser once all call sites use AppUser.
          - Ensure no new code hits BFF directly with bare fetch; prefer server-api.ts +
            @oos/api-client.
  - Logging/metrics
      - Files: apps/bff/src/core/logger.ts, new usage/identity modules.
      - Tasks:
          - Log:
              - Guest-user creation (with isGuest=true).
              - claim-guest successes/failures.
              - Quota hits (CREDITS_EXHAUSTED) with userKind and remaining credits.
  - Docs
      - Files:
          - docs/OOS_API_INTEGRATION.md.
          - apps/bff/README.md, apps/web/README.md (if present).
      - Tasks:
          - Document:
              - Identity model (guest-user vs Supabase user).
              - /api/v1/me and /api/v1/auth/claim-guest.
              - Quota configuration env vars and error semantics.
  - Final checks
      - Run moon run typecheck and moon run test (or per-app commands).
      - Manual smoke tests:
          - Guest flows, hitting limits, seeing soft-wall.
          - Signing up via email/password, claim-guest, and seeing continuity of missions/
            practice/agent history.
