import type { LucideIcon } from "lucide-react";
import {
  Compass,
  Flower,
  Group,
  Link2,
  Radio,
  Users,
  Zap,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon?: LucideIcon;
  hasActivity?: boolean;
  prefetch?: boolean; // Heavy routes that benefit from prefetching
}

export interface NavGroup {
  title: string;
  accent: "cyan" | "moonlit_orchid" | "teal" | "violet" | "amber";
  items: NavItem[];
}

export interface RealmConfig {
  id: string;
  name: string;
  shortName: string;
  href: string;
  subtitle: string;
  pixelColors: string[];
  accentColor: string;
  isLocked: boolean;
}

// Shell sidebar navigation groups
export const shellNavGroups: NavGroup[] = [
  {
    title: "Studio",
    accent: "cyan",
    items: [
      { label: "Hyperfocus Lab", href: "/lab", hasActivity: true, prefetch: true },
      { label: "Broadcasts", href: "/episodes", hasActivity: false },
      { label: "Connections", href: "/connections", hasActivity: false },
    ],
  },
  {
    title: "Social",
    accent: "moonlit_orchid",
    items: [
      { label: "Co-Conspirators", href: "/co-conspirators", hasActivity: false },
      { label: "Syndicates", href: "/syndicates", hasActivity: false },
      { label: "Comms", href: "/comms", hasActivity: true, prefetch: true },
      { label: "Discover", href: "/discover", hasActivity: false },
    ],
  },
];

// Realm configurations
export const realms: RealmConfig[] = [
  {
    id: "outora",
    name: "Outora Library",
    shortName: "OUTORA",
    href: "/outora-library",
    subtitle: "Your sanctuary of wisdom and discoveries.",
    pixelColors: ["#0f766e", "#14b8a6", "#2dd4bf", "#99f6e4"],
    accentColor: "#14b8a6",
    isLocked: false,
  },
  {
    id: "astren",
    name: "Astren Garden",
    shortName: "ASTREN",
    href: "/astren-garden",
    subtitle: "Cultivate habits that bloom.",
    pixelColors: ["#7c3aed", "#8b5cf6", "#a78bfa", "#c4b5fd"],
    accentColor: "#8b5cf6",
    isLocked: true,
  },
  {
    id: "lunara",
    name: "Lunara Rooftop",
    shortName: "LUNARA",
    href: "/lunara-rooftop",
    subtitle: "Reflect under the night sky.",
    pixelColors: ["#b45309", "#d97706", "#f59e0b", "#fbbf24"],
    accentColor: "#f59e0b",
    isLocked: true,
  },
];

// Routes that should be prefetched on hover (heavy routes)
export const heavyRoutes = [
  "/mission",
  "/comms",
  "/outora-library",
  "/lab",
];

// Public navigation items (for FloatingNav)
export const publicNavItems = [
  { name: "Home", link: "/" },
  { name: "Episodes", link: "/episodes" },
  { name: "Blog", link: "/blog" },
  { name: "About", link: "/about" },
  { name: "Lab", link: "/lab" },
  { name: "Sign in", link: "/auth" },
];

