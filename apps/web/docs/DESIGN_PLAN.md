here’s a **practical, code-first plan** to build the “neo-academic cyberpunk” UI + the supporting API. I’ll keep it laser-focused: **phases you can execute**, **tickets**, and **drop-in code** for the design system + shell + a few hero components (HUD ring, quest log, timeline node, tutor panel). You’ll be able to spin this up and _see the vibe_ right away.

---

## Identity & Auth alignment

- Supabase is now the source of truth for user identity in Out-of-Scope. Server routes resolve users through `getSupabaseUser()` in `src/lib/supabaseClient.ts`, using Supabase auth cookies.
- Rivet proxying (`src/app/api/rivet/[...all]/route.ts`) injects `SupabaseUser.id` into actor headers; unauthenticated requests receive `401`.
- LiveKit media joins (`src/app/api/media/join/route.ts`) use `SupabaseUser.id` as the LiveKit token `identity` and refuse to issue tokens without a Supabase session.
- The legacy `getCurrentUser()` mock helper is deprecated and should not be used for new endpoints or surfaces.

## LiveKit configuration

- Env vars:
  - `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`: server-only secrets for token creation.
  - `LIVEKIT_WS_URL`: server-side LiveKit WebSocket URL.
  - `NEXT_PUBLIC_LIVEKIT_WS_URL`: public WebSocket URL for clients.
- Helpers:
  - Server code should use `getLivekitServerConfig()` (or the individual getters) from `src/lib/media/livekitConfig.ts`.
  - Client code should use `getLivekitClientUrl()` from the same helper.

## LiveKit Cloud – Local Development Setup

- Prereqs: create a LiveKit Cloud project and copy its API Key, API Secret, and project WebSocket URL from the dashboard.
- Local env: set the following in `apps/web/.env.local` (or your dev env file):

  ```bash
  LIVEKIT_API_KEY=lkc_xxx
  LIVEKIT_API_SECRET=lk_secret_xxx
  LIVEKIT_WS_URL=wss://your-instance.livekit.cloud
  NEXT_PUBLIC_LIVEKIT_WS_URL=${LIVEKIT_WS_URL}
  ```

  `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` remain server-only; frontend code should only read `getLivekitClientUrl()`.

- Run locally: install deps, ensure env vars are loaded, then `cd apps/web && yarn dev`. Hitting media features (e.g., `/comms` Call tab or `/mission/[id]` console huddles) will trigger `/api/media/join` to issue LiveKit tokens against your Cloud project.
- Troubleshooting: `401` ⇒ missing Supabase session; `500` ⇒ check that all `LIVEKIT_*` env vars are set and reachable. Use browser devtools and `[media]` logs for quick diagnostics.

## Migration to Self-Hosted LiveKit (DigitalOcean)

- Infra prereqs:
  - LiveKit server running on a Droplet or Kubernetes cluster, exposed with TLS at e.g. `wss://livekit.your-domain.com`.
  - Matching LiveKit API key + secret configured in that deployment.
- Out-of-scope config changes (no UI code edits):

  ```bash
  LIVEKIT_API_KEY=<self-hosted-key>
  LIVEKIT_API_SECRET=<self-hosted-secret>
  LIVEKIT_WS_URL=wss://livekit.your-domain.com
  NEXT_PUBLIC_LIVEKIT_WS_URL=${LIVEKIT_WS_URL}
  ```

  These flow through `livekitConfig.ts`, `/api/media/join`, `useMediaRoom`, and the LiveKit adapter.
- Token endpoint placement:
  - Dev: `/api/media/join` in this app is fine.
  - Prod: prefer issuing tokens from a BFF (`apps/bff`) and calling that from Out-of-Scope (see PR 7 plan).
  - Ensure HTTPS + correct CORS for the token issuer if it moves out of Next.js.

# Phase Plan (with shippable milestones)
# Phase Plan (with shippable milestones)

## Phase 0 — Foundations (Day 0)

- Next.js app w/ Tailwind, shadcn/ui, dark mode baseline
- Global tokens (CSS vars), grid overlay, neon/glass utilities
- App shell (left nav, top command bar, content)

**Tickets**

- FE-001 Init Next app, Tailwind, shadcn
- FE-002 Add theme tokens + neon/glass utils
- FE-003 Build AppShell (Sidebar + Topbar + Content grid)

## Phase 1 — Design System (Day 1–2)

- Color palette, type scale, spacing, shadows
- shadcn primitives themed: Button, Card, Tabs, Input, Badge, Tooltip, Toast
- Motion: keyframes for glow, pulse, glitch; reduced motion guard

**Tickets**

- FE-010 Tailwind theme + tokens
- FE-011 Component tokens + shadcn overrides
- FE-012 Motion utilities + prefers-reduced-motion

## Phase 2 — Dashboard (Day 2–4)

- **HUD Readiness Ring**, **Quest Log**, **Stat Chips**
- “Days to MCAT” + “Weakest Domain” tiles
- Live data via API `/v1/progress/summary`

**Tickets**

- FE-020 HUDRing component
- FE-021 QuestCard list
- FE-022 StatsGrid
- API-020 Elysia route `/progress/summary` (proxy to backend)

## Phase 3 — Study Plan (Day 4–6)

- Timeline view with **glowing nodes** → expandable DayDrawer
- Filters (domain, difficulty)
- API: `/v1/study/plan` (GET) + `/v1/study/session` (POST start)

**Tickets**

- FE-030 Timeline
- FE-031 DayDrawer
- API-030 `/study/plan`
- API-031 `/study/session`

## Phase 4 — Practice Flow (Day 6–8)

- Immersive question view, focus ring, explanation cards
- Keyboard nav, “Calm Mode”
- API: `/v1/practice/next`, `/v1/practice/answer`

**Tickets**

- FE-040 QuestionView
- FE-041 ExplanationCard
- FE-042 CalmMode toggle
- API-040 practice routes

## Phase 5 — Tutor (Day 8–10)

- **Agent Panel** (dockable), card-based responses (graphs, steps, flashcards)
- History, slash commands
- API: `/v1/tutor/ask` → backend agents

**Tickets**

- FE-050 AgentPanel
- FE-051 ResponseCard types
- API-050 `/tutor/ask`

---

# Commands (one-time)

```bash
# in apps/web
yarn dlx create-next-app@latest . --ts --eslint --src-dir --no-tailwind --app --use-yarn
yarn add tailwindcss postcss autoprefixer next-themes clsx lucide-react
yarn add -D prettier prettier-plugin-tailwindcss @types/node @types/react @types/react-dom vitest jsdom @types/jsdom

# tailwind
npx tailwindcss init -p

# shadcn
yarn dlx shadcn-ui@latest init
yarn dlx shadcn-ui@latest add button card input badge tabs tooltip toast skeleton dropdown-menu
```

---

# Design System: Tailwind + tokens + motion

**`tailwind.config.ts`**

```ts
import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1.25rem" },
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"],
        display: ["Inter Tight", "Inter", "ui-sans-serif"],
        serif: ["Spectral", "serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--bg))",
        foreground: "hsl(var(--fg))",
        muted: "hsl(var(--muted))",
        card: "hsl(var(--card))",
        ring: "hsl(var(--ring))",
        // neon accents
        cyan: { neon: "hsl(var(--cyan-neon))" },
        magenta: { neon: "hsl(var(--magenta-neon))" },
        emerald: { neon: "hsl(var(--emerald-neon))" },
      },
      boxShadow: {
        glass: "0 0 0 1px hsl(var(--glass-border))/40%, 0 6px 30px -12px rgba(0,0,0,.55)",
        glow: "0 0 24px 2px hsl(var(--glow))",
      },
      backgroundImage: {
        grid: "linear-gradient(to right, hsl(var(--grid))/12% 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--grid))/12% 1px, transparent 1px)",
      },
      backgroundSize: { grid: "32px 32px" },
      keyframes: {
        "soft-glow": {
          "0%,100%": { filter: "drop-shadow(0 0 0px hsl(var(--glow)))" },
          "50%": { filter: "drop-shadow(0 0 8px hsl(var(--glow)))" },
        },
        "hud-sweep": { "0%": { strokeDashoffset: 380 }, "100%": { strokeDashoffset: 0 } },
        glitch: {
          "0%": { transform: "translate(0)" },
          "20%": { transform: "translate(-1px,1px)" },
          "40%": { transform: "translate(1px,-1px)" },
          "60%": { transform: "translate(-1px,0)" },
          "80%": { transform: "translate(1px,1px)" },
          "100%": { transform: "translate(0)" },
        },
      },
      animation: {
        "soft-glow": "soft-glow 2.4s ease-in-out infinite",
        "hud-sweep": "hud-sweep 1.6s ease forwards",
        glitch: "glitch .4s steps(2,end)",
      },
    },
  },
  plugins: [],
} satisfies Config;
```

**`src/styles/globals.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

/* Theme tokens (dark default) */
:root {
  --bg: 0 0% 100%;
  --fg: 222 47% 11%;
  --muted: 217 24% 90%;
  --card: 0 0% 100%;
  --border: 214 32% 91%;
  --ring: 215 20% 65%;
  --grid: 215 20% 65%;
  --glass-border: 220 10% 60%;
  --glow: 180 100% 60%;
  --cyan-neon: 185 100% 64%;
  --magenta-neon: 310 100% 64%;
  --emerald-neon: 160 100% 50%;
}

.dark {
  --bg: 222 47% 7%;
  --fg: 210 40% 98%;
  --muted: 215 27% 16%;
  --card: 222 45% 6%;
  --border: 215 27% 16%;
  --ring: 200 100% 60%;
  --grid: 198 16% 18%;
  --glass-border: 210 8% 35%;
  --glow: 180 100% 60%;
  --cyan-neon: 185 100% 64%;
  --magenta-neon: 310 100% 64%;
  --emerald-neon: 160 100% 50%;
}

/* Utilities */
.neon {
  @apply text-cyan-neon drop-shadow-[0_0_8px_hsl(var(--cyan-neon))];
}
.glass {
  @apply bg-card/40 shadow-glass border border-border/40 backdrop-blur-md;
}
.grid-bg {
  background-image:
    radial-gradient(transparent 60%, rgba(255, 255, 255, 0.02) 60%), var(--tw-gradient-to),
    var(--tw-gradient-from), var(--tw-gradient-stops);
}
.holo {
  @apply via-magenta-500/10 bg-gradient-to-r from-cyan-500/10 to-emerald-500/10;
}

/* Reduced motion */
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}
```

---

# App Shell (Sidebar + Top bar + Grid)

**`src/app/layout.tsx`**

```tsx
import "./styles/globals.css";
import { ThemeProvider } from "next-themes";
import { Sidebar } from "@/components/core/Sidebar";
import { Topbar } from "@/components/core/Topbar";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-background text-foreground">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <div className="bg-grid bg-grid-size-grid grid min-h-screen grid-cols-[280px_1fr] grid-rows-[64px_1fr]">
            <aside className="border-border/50 glass row-span-2 border-r">
              <Sidebar />
            </aside>
            <header className="border-border/50 glass border-b">
              <Topbar />
            </header>
            <main className="p-6">{children}</main>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
```

**`src/components/core/Sidebar.tsx`**

```tsx
import Link from "next/link";
import { GraduationCap, BookOpen, Brain, LineChart, MessageSquare } from "lucide-react";
const nav = [
  { href: "/", label: "Dashboard", icon: GraduationCap },
  { href: "/study", label: "Study Plan", icon: BookOpen },
  { href: "/practice", label: "Practice", icon: Brain },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/tutor", label: "Tutor", icon: MessageSquare },
];

export function Sidebar() {
  return (
    <div className="h-full space-y-6 p-4">
      <div className="font-display neon text-xl">Segrada Medica</div>
      <nav className="space-y-1">
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/5"
          >
            <n.icon className="text-cyan-neon size-5" />
            <span className="text-sm">{n.label}</span>
          </Link>
        ))}
      </nav>
      <div className="text-muted mt-auto text-xs">v0.1</div>
    </div>
  );
}
```

**`src/components/core/Topbar.tsx`**

```tsx
"use client";
import { useTheme } from "next-themes";
import { Sun, MoonStar } from "lucide-react";

export function Topbar() {
  const { theme, setTheme } = useTheme();
  const toggle = () => setTheme(theme === "dark" ? "light" : "dark");
  return (
    <div className="flex h-full items-center justify-between px-4">
      <div className="text-muted text-sm">132 days until MCAT</div>
      <button onClick={toggle} className="rounded-lg px-3 py-2 hover:bg-white/5">
        {theme === "dark" ? <Sun className="size-4" /> : <MoonStar className="size-4" />}
      </button>
    </div>
  );
}
```

---

# Hero Components

### 1) HUD Readiness Ring

**`src/components/dashboard/HUDRing.tsx`**

```tsx
type Props = { value: number; label?: string };
export function HUDRing({ value, label = "Readiness" }: Props) {
  const r = 56,
    c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, value));
  const dash = c * p;
  return (
    <div className="relative h-[160px] w-[160px]">
      <svg viewBox="0 0 140 140" className="h-full w-full">
        <defs>
          <linearGradient id="g" x1="0" x2="1">
            <stop offset="0%" stopColor="hsl(var(--cyan-neon))" />
            <stop offset="50%" stopColor="hsl(var(--magenta-neon))" />
            <stop offset="100%" stopColor="hsl(var(--emerald-neon))" />
          </linearGradient>
        </defs>
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke="hsl(var(--grid))"
          strokeOpacity=".3"
          strokeWidth="10"
        />
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke="url(#g)"
          strokeWidth="10"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeLinecap="round"
          style={{ transform: "rotate(-90deg)", transformOrigin: "70px 70px" }}
          className="animate-[hud-sweep_1.2s_ease]"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="font-display text-3xl">{Math.round(p * 100)}%</div>
          <div className="text-muted text-xs">{label}</div>
        </div>
      </div>
    </div>
  );
}
```

### 2) Quest Card (Mission log)

**`src/components/dashboard/QuestCard.tsx`**

```tsx
type Quest = { title: string; domain: string; duration: string; difficulty: "E" | "M" | "H" };
export function QuestCard({ q }: { q: Quest }) {
  const badge =
    q.difficulty === "H"
      ? "text-magenta-neon"
      : q.difficulty === "M"
        ? "text-cyan-neon"
        : "text-emerald-neon";
  return (
    <div className="glass hover:shadow-glow rounded-2xl p-4 transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-medium">{q.title}</div>
          <div className="text-muted mt-1 text-xs">
            {q.domain} • {q.duration}
          </div>
        </div>
        <div className={`text-xs ${badge}`}>{q.difficulty}</div>
      </div>
    </div>
  );
}
```

### 3) Timeline Node

**`src/components/study/TimelineNode.tsx`**

```tsx
type NodeProps = { day: string; active?: boolean; onClick?: () => void };
export function TimelineNode({ day, active, onClick }: NodeProps) {
  return (
    <button
      onClick={onClick}
      className={`glass group relative grid h-24 w-24 place-items-center rounded-2xl ${active ? "shadow-glow" : ""}`}
    >
      <span className="text-sm">{day}</span>
      <span className="ring-cyan-neon/30 group-hover:ring-cyan-neon/70 pointer-events-none absolute inset-0 rounded-2xl ring-1 transition-all" />
    </button>
  );
}
```

### 4) Agent Panel (dockable)

**`src/components/tutor/AgentPanel.tsx`**

```tsx
"use client";
import { useState } from "react";

export function AgentPanel() {
  const [open, setOpen] = useState(true);
  return (
    <div
      className={`glass fixed bottom-4 right-4 max-h-[70vh] w-[420px] overflow-hidden rounded-2xl transition-transform ${open ? "" : "translate-y-[calc(100%+1rem)]"}`}
    >
      <header className="border-border/50 flex items-center justify-between border-b px-3 py-2">
        <div className="neon text-sm">AI Tutor</div>
        <button onClick={() => setOpen(false)} className="text-muted hover:neon text-xs">
          Hide
        </button>
      </header>
      <div className="space-y-3 overflow-y-auto p-3">
        {/* response cards stream here */}
        <div className="text-muted text-sm">Ask me about acids/bases, renal, or psych/soc.</div>
      </div>
      <form className="border-border/50 border-t p-3">
        <input
          className="w-full bg-transparent text-sm outline-none"
          placeholder="Ask your tutor..."
        />
      </form>
    </div>
  );
}
```

---

# Example Pages (Dashboard + Study)

**`src/app/page.tsx` (Dashboard)**

```tsx
import { HUDRing } from "@/components/dashboard/HUDRing";
import { QuestCard } from "@/components/dashboard/QuestCard";

export default function Dashboard() {
  const quests = [
    { title: "Fluids & Circulation", domain: "Bio/Biochem", duration: "45 min", difficulty: "M" },
    { title: "Acids/Bases Set A", domain: "Chem/Phys", duration: "30 min", difficulty: "H" },
    { title: "Operant Conditioning", domain: "Psych/Soc", duration: "20 min", difficulty: "E" },
  ] as const;

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <div className="glass flex items-center justify-center rounded-2xl p-6 md:col-span-1">
        <HUDRing value={0.63} />
      </div>
      <div className="glass rounded-2xl p-6 md:col-span-2">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl">Today’s Missions</h2>
          <span className="text-muted text-xs">auto-generated</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {quests.map((q, i) => (
            <QuestCard key={i} q={q} />
          ))}
        </div>
      </div>
    </div>
  );
}
```

**`src/app/study/page.tsx` (Study Plan)**

```tsx
"use client";
import { TimelineNode } from "@/components/study/TimelineNode";
import { useState } from "react";

export default function StudyPlan() {
  const [active, setActive] = useState(2);
  return (
    <div className="space-y-6">
      <h2 className="font-display mb-2 text-xl">Study Plan Timeline</h2>
      <div className="flex flex-wrap gap-4">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <TimelineNode key={d} day={d} active={i === active} onClick={() => setActive(i)} />
        ))}
      </div>
    </div>
  );
}
```

---

# API (Bun + Elysia): Contracts that power the UI

**Route sketch (apps/bff/src/routes)**

- `GET /v1/progress/summary` → `{ readinessPct, daysToExam, weakestDomain, streak }`
- `GET /v1/study/plan` → `[ { day, tasks: [{title,domain,difficulty,duration}] } ]`
- `POST /v1/practice/next` → `{ questionId, stem, choices: [...], topic, domain }`
- `POST /v1/practice/answer` → `{ correct, explanation, nextHint? }`
- `POST /v1/tutor/ask` → `{ messages:[{role,content}] } -> { cards:[{type,content}], text }`

**Minimal Elysia route (progress)**

```ts
// apps/bff/src/routes/progress.ts
import { Elysia } from "elysia";
export default new Elysia({ prefix: "/v1/progress" }).get("/summary", () => ({
  readinessPct: 0.63,
  daysToExam: 132,
  weakestDomain: "Acids & Bases",
  streak: 4,
}));
```

Wire in your existing `routes/index.ts` and the `server.ts` previously outlined.

---

# Developer Ergonomics

- **Design Tokens** live in CSS vars → fast to tweak theme without code churn.
- **Component Playgrounds**: add a `/playground` route to iterate on visuals.
- **Storybook (optional)**: if you want pixel-perfect review loops, add Storybook later.

---

# What you can ship _today_

1. Drop Tailwind config + `globals.css` from above.
2. Add AppShell components and 2–3 hero components.
3. Add the `/v1/progress/summary` route in API and wire dashboard to fetch it next.

## Media / LiveKit (reference)

- See `media-livekit-plan.md` for the phased LiveKit integration plan (pods, missions, lobbies).
- New env vars for media: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`, `NEXT_PUBLIC_LIVEKIT_WS_URL`.
- Phase 5 notes (runbook):
  - LiveKit Cloud: set the env vars above and use `/api/media/join` for tokens; no SFU infra needed.
  - Self-host: deploy LiveKit server, update `LIVEKIT_WS_URL`/`NEXT_PUBLIC_LIVEKIT_WS_URL` to your wss endpoint, rotate API key/secret, and ensure `/api/media/join` runs server-side only.
  - Reconnection: `useMediaRoom` exposes `retry()` to recover from token/connect failures; toggles for mic/camera/screen share rely on the shared LiveKit adapter.
  - Roam focus: lobby actor/state now tracks `activeMediaRoomId`, `currentPresenterId`, and `roamFocus` for screen-share focus; mission HUD shows a “Now presenting” indicator when roam focus is set.
