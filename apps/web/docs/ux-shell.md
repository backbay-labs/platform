Here’s a concrete plan tailored to how apps/web is structured today.

  Phase 0 – Decide what lives in the “shell”

  - Define the “HUD shell” scope as the studio/social/realms experience, not the whole
    site:
      - In-shell routes (candidate): / (home), /comms, /co-conspirators, /
        syndicates, /discover, /connections, /mission/[id], /outora-library, /astren-
        garden, /lunara-rooftop.
      - Out-of-shell routes (candidate): /episodes, /blog, /about, /lab (or only some
        of them, depending on how “HUD” you want them to feel).
  - Create a route group src/app/(shell)/ and move in-shell pages under it:
      - e.g. src/app/(shell)/page.tsx (home), src/app/(shell)/comms/page.tsx, src/app/
        (shell)/mission/[id]/page.tsx, etc.
      - Keep out-of-shell routes next to src/app/layout.tsx so they bypass the HUD.

  ———

  Phase 1 – Build a persistent shell layout

  - Keep html/body in src/app/layout.tsx (as Next.js expects) and turn it into a thin
    wrapper that only applies fonts, theme, and global CSS:
      - RootLayout continues to render <ThemeProvider> and FloatingNav for non-shell
        pages, and simply renders {children} for all route groups.
  - Add src/app/(shell)/layout.tsx as the actual HUD shell:
      - Mark as client: "use client";.
      - Wrap children with shared providers you want at the HUD level (e.g.
        QueryClientProvider, Rivet or LiveKit providers, future AppProviders).
      - Move the 3D background and HUD frame from src/app/page.tsx into this layout:
          - OutOfScopeScene as a fixed, full-screen background.
          - The left Sidebar (currently built in Home and in /comms), deduped into a
            single sidebar component under src/components/layout/HomeShellSidebar.tsx.
          - NebulaRipple, FocusShelf, DockCapsules, FullViewContainer, and SessionRail
            to form the permanent HUD + dock layer.
      - Introduce a main content slot:
          - Add a main card container in the shell layout (center of the viewport)
            with overflow-y-auto and a stable size; place {children} inside it so only
            that card swaps per route.
  - Refactor src/app/page.tsx:
      - Extract the HUD-shell-specific pieces (sidebar, scene, dock, session rail,
        ripple, etc.) into reusable components the shell layout uses.
      - Reduce Home to just the “hero card” content that sits inside the shell’s main
        region (tagline, realm cards, mission buttons, etc.).

  ———

  Phase 2 – Make HUD + dock state fully global

  - hudStore already exists and is used by Home and a few routes; finish the
    consolidation described in docs/zustand-setup.md:
      - Ensure all shell-wide state is in src/state/hudStore.ts:
          - sidebarOpen, activeRealmId, activeSection.
          - dockShelf, dockCapsules and all capsule actions.
          - hudHoverActive, toast.
      - Remove per-page duplicates:
          - In Home and Comms (and any other shell routes), replace local sidebarOpen,
            shelf/capsule state, and HUD hover flags with useHudStore selectors.
          - Ensure SessionRail, FocusShelf, DockCapsules, and FullViewContainer
            take their data & callbacks from hudStore via the shell layout, not from
            individual pages.
  - Integrate mission/comms stores with the HUD:
      - Use useCommsStore only for comms-specific selection and tabs, but have comms
        UI call hudStore.openCapsule, showToast, etc. when it wants to open HUD
        capsules or show shell-level signals.
      - Same idea for mission: the mission page uses a missionStore (per the design
        doc) for mission-specific HUD mode, but interacts with hudStore for dock
        capsules, global HUD toasts, etc.
  - Add an optional AppProviders component (e.g. src/components/layout/
    AppProviders.tsx) that wraps hudStore-using components with all cross-app
    providers (React Query, LiveKit client, etc.), and use it in (shell)/layout.tsx.

  ———

  Phase 3 – Enforce SPA navigation and prefetch

  - Audit internal navigation:
      - Grep for raw anchors: rg "<a " src/app src/components.
      - For any internal links (href starting with /), replace them with Next’s
        <Link> or ensure they flow through components that already use <Link> (e.g.
        SidebarLink from @oos/ui).
      - Remove window.location.href-style navigation for internal routes and replace
        with useRouter().push.
  - Add manual prefetching for heavier destinations:
      - In the left sidebar and dock capsules that navigate to heavy routes (/
        mission/[id], /outora-library, /comms), add onMouseEnter={() =>
        router.prefetch(target)} on the trigger components.
      - Centralize nav definitions (e.g. in src/data/nav.ts) so you have a single
        source of truth for labels, hrefs, and icons across the shell.

  ———

  Phase 4 – Route transitions with Framer Motion

  - Add an animated layout inside the shell route group:
      - Implement src/app/(shell)/_ShellTransition.tsx (client component)
        that wraps {children} in AnimatePresence + motion.div, using either
        useSelectedLayoutSegments() or usePathname() to create a stable key per route.
      - Use the pattern you sketched (fade + small vertical slide) with a short
        duration so it feels like a HUD card swap, not a full scene change.
  - Wire it into the shell layout:
      - In src/app/(shell)/layout.tsx, wrap the main content card with
        <ShellTransition>{children}</ShellTransition>.
      - Keep the sidebar, background, dock, and session rail outside the animated
        region so they never unmount or animate during page changes.

  ———

  Phase 5 – Keep expensive surfaces mounted and cheap

  - Background / canvas:
      - Ensure the 3D background (OutOfScopeScene) and any PixelatedCanvas/ambient
        effects used by DockSystem live in the shell layout only and are never re-
        created per route.
      - If needed, import them via dynamic(() => import("..."), { ssr: false }) to
        avoid blocking SSR and hydrate them progressively.
  - Media / LiveKit:
      - Centralize LiveKit/Rivet bootstrap (if not already) into a provider under
        AppProviders so joining/leaving rooms doesn’t require remounting the whole
        client.

  - Introduce loading.tsx for major shell sections:
      - src/app/(shell)/comms/loading.tsx, src/app/(shell)/mission/[id]/loading.tsx,
        src/app/(shell)/outora-library/loading.tsx, etc.
      - Each loading.tsx should render a skeleton card inside the same main container
        shape (pane frames, rails, etc.) instead of touching the shell; the shell
        layout remains static.
  - Tune data fetching and caching:
      - For server components, add export const revalidate = N where appropriate to
        get good RSC caching.
      - For client-heavy routes (comms, mission), rely on React Query or SWR inside
        the card content and cache responses so returning to a screen is instant.

  ———

  Phase 7 – UX polish (scroll, highlights, consistency)

  - Scroll behavior:
      - Keep body/shell at overflow-hidden and give the main card overflow-y-auto and
        its own scroll-padding so scroll resets only inside the active surface.
  - Visual consistency:
      - Align root background (bg-background in RootLayout) with the shell background
        (bg-[#02040a] / HUD gradients) to avoid flashes when going to/from non-shell
        pages.
      - Ensure dock/shelf glass tokens (already defined in DockSystem.tsx) are reused
        by any new card-level surfaces so everything reads as one HUD.
  - Nav highlighting:
      - Use useSelectedLayoutSegment() / useSelectedLayoutSegments() in the sidebar
        nav component to derive the “active” state from the current segment, and
        feed that into SidebarLink (or wrap it) so the left rail highlight updates
        instantly without extra local state.
  - Quick checks:
      - Verify that navigating between /, /comms, /mission/[id], /outora-library:
          - keeps the sidebar, 3D background, dock, and session rail mounted,
          - preserves dock capsules and HUD toasts,
          - shows the animated card swap and not a full layout jump.