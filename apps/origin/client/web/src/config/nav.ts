import type { LucideIcon } from "lucide-react";
import {
  Archive,
  Backpack,
  Compass,
  Flower,
  Globe,
  Group,
  Hammer,
  LayoutGrid,
  Link2,
  Map,
  MessageSquare,
  Orbit,
  Radio,
  Repeat,
  Rocket,
  Settings,
  Sparkles,
  Store,
  Users,
  Wrench,
  Zap,
} from "lucide-react";

// ============================================================================
// TYPES
// ============================================================================

export type NavAccent =
  | "cyan"
  | "moonlit_orchid"
  | "teal"
  | "violet"
  | "amber"
  | "emerald"
  | "rose";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Route prefixes that should mark this item as active */
  matchers?: string[];
  hasActivity?: boolean;
  /** Show badge count */
  badgeCount?: number;
  /** Child routes for expandable sections */
  children?: NavItem[];
  /** Role required to view this item */
  requiresRole?: "creator" | "admin";
  /** Custom visibility function */
  visibleIf?: (user: NavUserContext | undefined) => boolean;
}

export interface NavSection {
  id: string;
  title: string;
  accent: NavAccent;
  items: NavItem[];
  /** Collapsible section */
  collapsible?: boolean;
  /** Initially collapsed */
  defaultCollapsed?: boolean;
  /** Role required to view entire section */
  requiresRole?: "creator" | "admin";
}

export interface NavUserContext {
  role?: "user" | "creator" | "admin";
  flags?: {
    canCreate?: boolean;
    canBroadcast?: boolean;
  };
}

export interface RealmConfig {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  href: string;
  subtitle: string;
  pixelColors: string[];
  accentColor: NavAccent;
  isLocked: boolean;
  icon?: LucideIcon;
}

// ============================================================================
// NAV SECTIONS - UNIVERSE DOCK IA
// ============================================================================

export const navSections: NavSection[] = [
  // UNIVERSE - Core navigation
  {
    id: "universe",
    title: "Universe",
    accent: "cyan",
    items: [
      {
        id: "portal",
        label: "Portal",
        href: "/portal",
        icon: Globe,
        matchers: ["/portal"],
      },
      {
        id: "map",
        label: "Map",
        href: "/map",
        icon: Map,
        matchers: ["/map"],
      },
      {
        id: "discover",
        label: "Discover",
        href: "/discover",
        icon: Compass,
        matchers: ["/discover"],
        children: [
          {
            id: "discover-realms",
            label: "Realms",
            href: "/discover/realms",
            icon: Orbit,
          },
          {
            id: "discover-missions",
            label: "Missions",
            href: "/discover/missions",
            icon: Rocket,
          },
          {
            id: "discover-pods",
            label: "Pods",
            href: "/discover/pods",
            icon: Group,
          },
          {
            id: "discover-creators",
            label: "Creators",
            href: "/discover/creators",
            icon: Users,
          },
        ],
      },
    ],
  },

  // YOUR DOCK - Personal workspace
  {
    id: "your-dock",
    title: "Your Dock",
    accent: "cyan",
    items: [
      {
        id: "missions",
        label: "Missions",
        href: "/missions",
        icon: Rocket,
        matchers: ["/missions", "/mission"],
        hasActivity: true,
        children: [
          {
            id: "missions-active",
            label: "Active",
            href: "/missions/active",
            icon: Zap,
          },
          {
            id: "missions-templates",
            label: "Templates",
            href: "/missions/templates",
            icon: LayoutGrid,
          },
        ],
      },
      {
        id: "loop",
        label: "Loop",
        href: "/loop",
        icon: Repeat,
        matchers: ["/loop", "/lab"],
      },
      {
        id: "inventory",
        label: "Inventory",
        href: "/inventory",
        icon: Backpack,
        matchers: ["/inventory"],
      },
    ],
  },

  // SOCIAL - Community features
  {
    id: "social",
    title: "Social",
    accent: "moonlit_orchid",
    items: [
      {
        id: "pods",
        label: "Pods",
        href: "/pods",
        icon: Group,
        matchers: ["/pods", "/syndicates"],
        children: [
          {
            id: "pods-lobby",
            label: "Lobby",
            href: "/pods/lobby",
            icon: Users,
          },
        ],
      },
      {
        id: "comms",
        label: "Comms",
        href: "/comms",
        icon: MessageSquare,
        matchers: ["/comms"],
        hasActivity: true,
      },
    ],
  },

  // FORGE - Creation tools
  {
    id: "forge",
    title: "Forge",
    accent: "amber",
    collapsible: true,
    items: [
      {
        id: "forge",
        label: "Forge",
        href: "/forge",
        icon: Hammer,
        matchers: ["/forge"],
        children: [
          {
            id: "forge-loadouts",
            label: "Loadouts",
            href: "/forge/loadouts",
            icon: Archive,
          },
          {
            id: "forge-widgets",
            label: "Widgets",
            href: "/forge/widgets",
            icon: Sparkles,
          },
          {
            id: "forge-blueprints",
            label: "Blueprints",
            href: "/forge/blueprints",
            icon: LayoutGrid,
          },
          {
            id: "forge-market",
            label: "Market",
            href: "/forge/market",
            icon: Store,
          },
        ],
      },
    ],
  },

  // STUDIO - Creator-only
  {
    id: "studio",
    title: "Studio",
    accent: "violet",
    requiresRole: "creator",
    items: [
      {
        id: "broadcasts",
        label: "Broadcasts",
        href: "/broadcasts",
        icon: Radio,
        matchers: ["/broadcasts", "/episodes"],
      },
      {
        id: "creator-lab",
        label: "Creator Lab",
        href: "/studio",
        icon: Wrench,
        matchers: ["/studio"],
      },
    ],
  },

  // SYSTEM - Settings & connections
  {
    id: "system",
    title: "System",
    accent: "cyan",
    items: [
      {
        id: "connections",
        label: "Connections",
        href: "/connections",
        icon: Link2,
        matchers: ["/connections"],
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings",
        icon: Settings,
        matchers: ["/settings"],
      },
    ],
  },
];

// ============================================================================
// REALMS
// ============================================================================

export const realmConfigs: RealmConfig[] = [
  {
    id: "outora",
    slug: "outora-library",
    name: "Outora Library",
    shortName: "OUTORA",
    href: "/r/outora-library",
    subtitle: "Your sanctuary of wisdom and discoveries.",
    pixelColors: ["#0f766e", "#14b8a6", "#2dd4bf", "#99f6e4"],
    accentColor: "teal",
    isLocked: false,
    icon: Compass,
  },
  {
    id: "astren",
    slug: "astren-garden",
    name: "Astren Garden",
    shortName: "ASTREN",
    href: "/r/astren-garden",
    subtitle: "Cultivate habits that bloom.",
    pixelColors: ["#7c3aed", "#8b5cf6", "#a78bfa", "#c4b5fd"],
    accentColor: "violet",
    isLocked: true,
    icon: Flower,
  },
  {
    id: "lunara",
    slug: "lunara-rooftop",
    name: "Lunara Rooftop",
    shortName: "LUNARA",
    href: "/r/lunara-rooftop",
    subtitle: "Reflect under the night sky.",
    pixelColors: ["#b45309", "#d97706", "#f59e0b", "#fbbf24"],
    accentColor: "amber",
    isLocked: true,
  },
];

// ============================================================================
// REDIRECTS (old → new)
// ============================================================================

export const routeRedirects: Record<string, string> = {
  "/lab": "/loop",
  "/syndicates": "/pods",
  "/co-conspirators": "/discover/creators",
  "/episodes": "/broadcasts",
  // Realm shortcuts (legacy direct paths)
  "/outora-library": "/r/outora-library",
  "/astren-garden": "/r/astren-garden",
  "/lunara-rooftop": "/r/lunara-rooftop",
};

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Check if a nav item should be visible for the given user context
 */
export function isNavItemVisible(
  item: NavItem,
  user: NavUserContext | undefined
): boolean {
  // Custom visibility function takes precedence
  if (item.visibleIf) {
    return item.visibleIf(user);
  }

  // Role check
  if (item.requiresRole) {
    if (!user) return false;
    if (item.requiresRole === "creator") {
      return user.role === "creator" || user.role === "admin" || user.flags?.canCreate === true;
    }
    if (item.requiresRole === "admin") {
      return user.role === "admin";
    }
  }

  return true;
}

/**
 * Check if a nav section should be visible for the given user context
 */
export function isNavSectionVisible(
  section: NavSection,
  user: NavUserContext | undefined
): boolean {
  if (section.requiresRole) {
    if (!user) return false;
    if (section.requiresRole === "creator") {
      return user.role === "creator" || user.role === "admin" || user.flags?.canCreate === true;
    }
    if (section.requiresRole === "admin") {
      return user.role === "admin";
    }
  }

  return true;
}

/**
 * Check if a path matches a nav item (for active state)
 */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  // Direct match
  if (pathname === item.href) return true;

  // Matcher patterns
  if (item.matchers) {
    return item.matchers.some((matcher) => pathname.startsWith(matcher));
  }

  // Default: prefix match
  return pathname.startsWith(item.href);
}

/**
 * Get visible nav sections for a user
 */
export function getVisibleNavSections(
  user: NavUserContext | undefined
): NavSection[] {
  return navSections
    .filter((section) => isNavSectionVisible(section, user))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isNavItemVisible(item, user)),
    }))
    .filter((section) => section.items.length > 0);
}

/**
 * Find the active nav item for a given pathname
 */
export function findActiveNavItem(
  pathname: string
): { section: NavSection; item: NavItem; child?: NavItem } | null {
  for (const section of navSections) {
    for (const item of section.items) {
      // Check children first (more specific)
      if (item.children) {
        for (const child of item.children) {
          if (isNavItemActive(child, pathname)) {
            return { section, item, child };
          }
        }
      }
      // Then check parent
      if (isNavItemActive(item, pathname)) {
        return { section, item };
      }
    }
  }
  return null;
}

// ============================================================================
// HEAVY ROUTES (for prefetching)
// ============================================================================

export const heavyRoutes = [
  "/missions",
  "/comms",
  "/loop",
  "/portal",
  "/map",
];

// ============================================================================
// PUBLIC NAV (for landing pages)
// ============================================================================

export const publicNavItems = [
  { name: "Home", link: "/" },
  { name: "Broadcasts", link: "/broadcasts" },
  { name: "Blog", link: "/blog" },
  { name: "About", link: "/about" },
  { name: "Portal", link: "/portal" },
  { name: "Sign in", link: "/auth" },
];
