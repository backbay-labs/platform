/**
 * RealmTourismSystem - Visit and spectate other users' Realms
 *
 * Social feature allowing users to:
 * - Browse public Realms in a gallery
 * - Visit featured/trending Realms
 * - Spectate live Money Moments
 * - Leave reactions/kudos
 * - Request tours from Realm owners
 *
 * Monetization: Premium users get featured placement, analytics
 */

import { useRef, useCallback, useEffect, useState, useMemo } from "react";
import type { MoneyMoment, MoneyMomentType } from "./types";

// =============================================================================
// TYPES
// =============================================================================

export interface PublicRealm {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar?: string;
  /** Realm info */
  name: string;
  description?: string;
  theme: string;
  /** Statistics */
  stats: RealmStats;
  /** Discovery */
  tags: string[];
  category: RealmCategory;
  featuredUntil?: string;
  /** Access */
  visibility: "public" | "friends" | "private";
  allowSpectating: boolean;
  allowReactions: boolean;
  /** Visual preview */
  thumbnailUrl?: string;
  previewImageUrls?: string[];
  /** Last update */
  lastActivityAt: string;
  createdAt: string;
}

export interface RealmStats {
  islandCount: number;
  companionCount: number;
  structureCount: number;
  constellationStars: number;
  totalMoments: number;
  lifetimeRevenue?: number; // Only shown if owner enables
  visitorCount: number;
  reactionCount: number;
  averageVisitDuration: number;
}

export type RealmCategory =
  | "creator"     // Active creator sales
  | "builder"     // Many structures/islands
  | "trader"      // High transaction volume
  | "social"      // Many bridges
  | "collector"   // Many companions
  | "veteran"     // Long-time user
  | "rising";     // Recent growth

export interface RealmVisit {
  id: string;
  visitorId: string;
  realmId: string;
  realmOwnerId: string;
  /** Visit details */
  startedAt: string;
  endedAt?: string;
  durationMs: number;
  /** Actions during visit */
  reactionsGiven: VisitorReaction[];
  momentsSeen: string[]; // Moment IDs witnessed
  screenshotsTaken: number;
  /** Source */
  source: "gallery" | "bridge" | "featured" | "search" | "direct";
}

export interface VisitorReaction {
  id: string;
  type: ReactionType;
  targetType: "realm" | "structure" | "companion" | "moment";
  targetId: string;
  createdAt: string;
  message?: string;
}

export type ReactionType =
  | "wow"        // Impressed
  | "love"       // Love it
  | "fire"       // On fire/trending
  | "sparkle"    // Beautiful
  | "clap"       // Applause
  | "wave";      // Greeting

export interface TourRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  realmId: string;
  realmOwnerId: string;
  /** Request details */
  message?: string;
  status: "pending" | "accepted" | "declined" | "expired";
  scheduledFor?: string;
  /** Response */
  responseMessage?: string;
  respondedAt?: string;
  /** Metadata */
  createdAt: string;
  expiresAt: string;
}

export interface SpectatorState {
  isSpectating: boolean;
  currentRealm: PublicRealm | null;
  currentVisit: RealmVisit | null;
  spectatorCount: number; // Others watching same Realm
  liveMoments: MoneyMoment[];
  canReact: boolean;
}

export interface TourismState {
  /** Discovery */
  featuredRealms: PublicRealm[];
  trendingRealms: PublicRealm[];
  recentlyVisited: PublicRealm[];
  searchResults: PublicRealm[];
  /** Current spectating */
  spectator: SpectatorState;
  /** Visits */
  visitHistory: RealmVisit[];
  /** Tours */
  incomingTourRequests: TourRequest[];
  outgoingTourRequests: TourRequest[];
  /** Own realm settings */
  ownRealmSettings: RealmVisibilitySettings;
}

export interface RealmVisibilitySettings {
  visibility: "public" | "friends" | "private";
  allowSpectating: boolean;
  allowReactions: boolean;
  showStats: boolean;
  showRevenue: boolean;
  allowTourRequests: boolean;
  featuredBoosted: boolean;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const MAX_REACTIONS_PER_VISIT = 20;
const VISIT_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout
const TOUR_REQUEST_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const REACTION_EMOJIS: Record<ReactionType, string> = {
  wow: "🤩",
  love: "❤️",
  fire: "🔥",
  sparkle: "✨",
  clap: "👏",
  wave: "👋",
};

const CATEGORY_LABELS: Record<RealmCategory, string> = {
  creator: "Creator Economy",
  builder: "Master Builder",
  trader: "Active Trader",
  social: "Social Connector",
  collector: "Companion Collector",
  veteran: "Platform Veteran",
  rising: "Rising Star",
};

// =============================================================================
// MOCK DATA GENERATORS
// =============================================================================

function generateMockPublicRealm(index: number): PublicRealm {
  const categories: RealmCategory[] = ["creator", "builder", "trader", "social", "collector", "veteran", "rising"];
  const themes = ["cosmic", "nature", "tech", "fantasy", "minimal"];

  return {
    id: `realm-${index}`,
    ownerId: `user-${index}`,
    ownerName: `Creator ${index}`,
    name: `Realm of ${["Wonder", "Dreams", "Code", "Art", "Music"][index % 5]}`,
    description: "A unique realm filled with creative moments",
    theme: themes[index % themes.length],
    stats: {
      islandCount: Math.floor(Math.random() * 10) + 1,
      companionCount: Math.floor(Math.random() * 5) + 1,
      structureCount: Math.floor(Math.random() * 20) + 5,
      constellationStars: Math.floor(Math.random() * 100),
      totalMoments: Math.floor(Math.random() * 500) + 50,
      visitorCount: Math.floor(Math.random() * 1000),
      reactionCount: Math.floor(Math.random() * 500),
      averageVisitDuration: Math.floor(Math.random() * 300) + 60,
    },
    tags: ["creative", "active", themes[index % themes.length]],
    category: categories[index % categories.length],
    visibility: "public",
    allowSpectating: true,
    allowReactions: true,
    lastActivityAt: new Date(Date.now() - Math.random() * 86400000).toISOString(),
    createdAt: new Date(Date.now() - Math.random() * 30 * 86400000).toISOString(),
  };
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface UseRealmTourismOptions {
  /** Enable tourism features */
  enabled?: boolean;
  /** Current user ID */
  userId?: string;
  /** Callback when entering a realm */
  onRealmEnter?: (realm: PublicRealm) => void;
  /** Callback when leaving a realm */
  onRealmLeave?: (visit: RealmVisit) => void;
  /** Callback when witnessing a live moment */
  onLiveMoment?: (moment: MoneyMoment, realm: PublicRealm) => void;
  /** Callback when receiving a tour request */
  onTourRequest?: (request: TourRequest) => void;
}

export function useRealmTourism(options: UseRealmTourismOptions = {}) {
  const {
    enabled = true,
    userId = "current-user",
    onRealmEnter,
    onRealmLeave,
    onLiveMoment,
    onTourRequest,
  } = options;

  // State
  const [tourismState, setTourismState] = useState<TourismState>(() => ({
    featuredRealms: Array.from({ length: 6 }, (_, i) => generateMockPublicRealm(i)),
    trendingRealms: Array.from({ length: 10 }, (_, i) => generateMockPublicRealm(i + 10)),
    recentlyVisited: [],
    searchResults: [],
    spectator: {
      isSpectating: false,
      currentRealm: null,
      currentVisit: null,
      spectatorCount: 0,
      liveMoments: [],
      canReact: true,
    },
    visitHistory: [],
    incomingTourRequests: [],
    outgoingTourRequests: [],
    ownRealmSettings: {
      visibility: "public",
      allowSpectating: true,
      allowReactions: true,
      showStats: true,
      showRevenue: false,
      allowTourRequests: true,
      featuredBoosted: false,
    },
  }));

  const visitStartTimeRef = useRef<number | null>(null);
  const visitIdRef = useRef<string | null>(null);
  const activityTimerRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Enter spectator mode for a realm
   */
  const enterRealm = useCallback(
    (realm: PublicRealm, source: RealmVisit["source"] = "gallery") => {
      if (!enabled || !realm.allowSpectating) return;

      // End current visit if any
      if (tourismState.spectator.isSpectating) {
        leaveRealm();
      }

      const visitId = `visit-${Date.now()}`;
      const now = Date.now();

      visitStartTimeRef.current = now;
      visitIdRef.current = visitId;

      const visit: RealmVisit = {
        id: visitId,
        visitorId: userId,
        realmId: realm.id,
        realmOwnerId: realm.ownerId,
        startedAt: new Date(now).toISOString(),
        durationMs: 0,
        reactionsGiven: [],
        momentsSeen: [],
        screenshotsTaken: 0,
        source,
      };

      setTourismState((prev) => ({
        ...prev,
        spectator: {
          isSpectating: true,
          currentRealm: realm,
          currentVisit: visit,
          spectatorCount: Math.floor(Math.random() * 10) + 1, // Mock
          liveMoments: [],
          canReact: realm.allowReactions,
        },
        recentlyVisited: [
          realm,
          ...prev.recentlyVisited.filter((r) => r.id !== realm.id).slice(0, 9),
        ],
      }));

      onRealmEnter?.(realm);

      // Set up activity timeout
      activityTimerRef.current = setTimeout(() => {
        leaveRealm();
      }, VISIT_TIMEOUT_MS);
    },
    [enabled, userId, tourismState.spectator.isSpectating, onRealmEnter]
  );

  /**
   * Leave current realm
   */
  const leaveRealm = useCallback(() => {
    if (!tourismState.spectator.currentVisit) return;

    // Clear timeout
    if (activityTimerRef.current) {
      clearTimeout(activityTimerRef.current);
      activityTimerRef.current = null;
    }

    const endTime = Date.now();
    const visit: RealmVisit = {
      ...tourismState.spectator.currentVisit,
      endedAt: new Date(endTime).toISOString(),
      durationMs: endTime - (visitStartTimeRef.current || endTime),
    };

    setTourismState((prev) => ({
      ...prev,
      spectator: {
        isSpectating: false,
        currentRealm: null,
        currentVisit: null,
        spectatorCount: 0,
        liveMoments: [],
        canReact: true,
      },
      visitHistory: [visit, ...prev.visitHistory.slice(0, 49)],
    }));

    visitStartTimeRef.current = null;
    visitIdRef.current = null;

    onRealmLeave?.(visit);
  }, [tourismState.spectator.currentVisit, onRealmLeave]);

  /**
   * Send a reaction while spectating
   */
  const sendReaction = useCallback(
    (
      type: ReactionType,
      targetType: VisitorReaction["targetType"],
      targetId: string,
      message?: string
    ) => {
      if (!tourismState.spectator.canReact) return;
      if (!tourismState.spectator.currentVisit) return;

      const reactionsGiven = tourismState.spectator.currentVisit.reactionsGiven.length;
      if (reactionsGiven >= MAX_REACTIONS_PER_VISIT) return;

      const reaction: VisitorReaction = {
        id: `reaction-${Date.now()}`,
        type,
        targetType,
        targetId,
        createdAt: new Date().toISOString(),
        message,
      };

      setTourismState((prev) => {
        if (!prev.spectator.currentVisit) return prev;

        return {
          ...prev,
          spectator: {
            ...prev.spectator,
            currentVisit: {
              ...prev.spectator.currentVisit,
              reactionsGiven: [...prev.spectator.currentVisit.reactionsGiven, reaction],
            },
          },
        };
      });

      // Reset activity timeout
      if (activityTimerRef.current) {
        clearTimeout(activityTimerRef.current);
        activityTimerRef.current = setTimeout(() => {
          leaveRealm();
        }, VISIT_TIMEOUT_MS);
      }

      return reaction;
    },
    [tourismState.spectator, leaveRealm]
  );

  /**
   * Search for public realms
   */
  const searchRealms = useCallback(
    (query: string, filters?: { category?: RealmCategory; tags?: string[] }) => {
      // In production, this would be an API call
      const allRealms = [...tourismState.featuredRealms, ...tourismState.trendingRealms];

      const results = allRealms.filter((realm) => {
        const matchesQuery =
          realm.name.toLowerCase().includes(query.toLowerCase()) ||
          realm.ownerName.toLowerCase().includes(query.toLowerCase()) ||
          realm.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()));

        const matchesCategory = !filters?.category || realm.category === filters.category;
        const matchesTags =
          !filters?.tags || filters.tags.some((t) => realm.tags.includes(t));

        return matchesQuery && matchesCategory && matchesTags;
      });

      setTourismState((prev) => ({
        ...prev,
        searchResults: results,
      }));

      return results;
    },
    [tourismState.featuredRealms, tourismState.trendingRealms]
  );

  /**
   * Request a tour from a realm owner
   */
  const requestTour = useCallback(
    (realmId: string, message?: string) => {
      const realm = [...tourismState.featuredRealms, ...tourismState.trendingRealms].find(
        (r) => r.id === realmId
      );

      if (!realm) return null;

      const request: TourRequest = {
        id: `tour-${Date.now()}`,
        requesterId: userId,
        requesterName: "You", // Would come from auth
        realmId,
        realmOwnerId: realm.ownerId,
        message,
        status: "pending",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + TOUR_REQUEST_EXPIRY_MS).toISOString(),
      };

      setTourismState((prev) => ({
        ...prev,
        outgoingTourRequests: [request, ...prev.outgoingTourRequests],
      }));

      return request;
    },
    [userId, tourismState.featuredRealms, tourismState.trendingRealms]
  );

  /**
   * Respond to a tour request (for realm owners)
   */
  const respondToTourRequest = useCallback(
    (requestId: string, accept: boolean, responseMessage?: string, scheduledFor?: string) => {
      setTourismState((prev) => ({
        ...prev,
        incomingTourRequests: prev.incomingTourRequests.map((req) => {
          if (req.id !== requestId) return req;

          return {
            ...req,
            status: accept ? "accepted" : "declined",
            responseMessage,
            scheduledFor: accept ? scheduledFor : undefined,
            respondedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    []
  );

  /**
   * Update own realm visibility settings
   */
  const updateRealmSettings = useCallback((settings: Partial<RealmVisibilitySettings>) => {
    setTourismState((prev) => ({
      ...prev,
      ownRealmSettings: {
        ...prev.ownRealmSettings,
        ...settings,
      },
    }));
  }, []);

  // Simulate receiving live moments while spectating
  useEffect(() => {
    if (!tourismState.spectator.isSpectating) return;

    const momentInterval = setInterval(() => {
      // Randomly generate a "live" moment (in production, this would be WebSocket)
      if (Math.random() > 0.7) {
        const momentTypes: MoneyMomentType[] = [
          "marketplace_purchase",
          "work_order_completed",
          "compute_job_completed",
        ];
        const type = momentTypes[Math.floor(Math.random() * momentTypes.length)];

        const mockMoment: MoneyMoment = {
          type: "marketplace_purchase",
          itemId: `item-${Date.now()}`,
          itemName: "Example Item",
          itemType: "asset",
          priceCents: Math.floor(Math.random() * 10000) + 100,
        };

        setTourismState((prev) => ({
          ...prev,
          spectator: {
            ...prev.spectator,
            liveMoments: [mockMoment, ...prev.spectator.liveMoments.slice(0, 9)],
          },
        }));

        onLiveMoment?.(mockMoment, tourismState.spectator.currentRealm!);
      }
    }, 5000);

    return () => clearInterval(momentInterval);
  }, [tourismState.spectator.isSpectating, tourismState.spectator.currentRealm, onLiveMoment]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (activityTimerRef.current) {
        clearTimeout(activityTimerRef.current);
      }
    };
  }, []);

  return {
    /** Current tourism state */
    tourismState,
    /** Featured realms */
    featuredRealms: tourismState.featuredRealms,
    /** Trending realms */
    trendingRealms: tourismState.trendingRealms,
    /** Recently visited realms */
    recentlyVisited: tourismState.recentlyVisited,
    /** Search results */
    searchResults: tourismState.searchResults,
    /** Spectator state */
    spectator: tourismState.spectator,
    /** Is currently spectating */
    isSpectating: tourismState.spectator.isSpectating,
    /** Current realm being viewed */
    currentRealm: tourismState.spectator.currentRealm,
    /** Visit history */
    visitHistory: tourismState.visitHistory,
    /** Tour requests */
    incomingTourRequests: tourismState.incomingTourRequests,
    outgoingTourRequests: tourismState.outgoingTourRequests,
    /** Own realm settings */
    ownRealmSettings: tourismState.ownRealmSettings,

    /** Enter a realm as spectator */
    enterRealm,
    /** Leave current realm */
    leaveRealm,
    /** Send a reaction */
    sendReaction,
    /** Search for realms */
    searchRealms,
    /** Request a tour */
    requestTour,
    /** Respond to tour request */
    respondToTourRequest,
    /** Update own realm settings */
    updateRealmSettings,
    /** Get realm by ID */
    getRealmById: (id: string) =>
      [...tourismState.featuredRealms, ...tourismState.trendingRealms].find((r) => r.id === id),
  };
}

// =============================================================================
// UI HELPERS
// =============================================================================

/**
 * Get display info for a reaction type
 */
export function getReactionInfo(type: ReactionType): {
  emoji: string;
  label: string;
  color: string;
} {
  const info: Record<ReactionType, { emoji: string; label: string; color: string }> = {
    wow: { emoji: "🤩", label: "Wow!", color: "#FFD700" },
    love: { emoji: "❤️", label: "Love it", color: "#FF6B6B" },
    fire: { emoji: "🔥", label: "On fire", color: "#FF8C00" },
    sparkle: { emoji: "✨", label: "Beautiful", color: "#9370DB" },
    clap: { emoji: "👏", label: "Applause", color: "#4CAF50" },
    wave: { emoji: "👋", label: "Hello!", color: "#2196F3" },
  };

  return info[type];
}

/**
 * Get display info for a category
 */
export function getCategoryInfo(category: RealmCategory): {
  label: string;
  icon: string;
  color: string;
} {
  const info: Record<RealmCategory, { label: string; icon: string; color: string }> = {
    creator: { label: "Creator Economy", icon: "palette", color: "#9C27B0" },
    builder: { label: "Master Builder", icon: "building", color: "#795548" },
    trader: { label: "Active Trader", icon: "trending-up", color: "#4CAF50" },
    social: { label: "Social Connector", icon: "users", color: "#2196F3" },
    collector: { label: "Companion Collector", icon: "heart", color: "#E91E63" },
    veteran: { label: "Platform Veteran", icon: "award", color: "#FFD700" },
    rising: { label: "Rising Star", icon: "star", color: "#FF9800" },
  };

  return info[category];
}

/**
 * Format visit duration for display
 */
export function formatVisitDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}
