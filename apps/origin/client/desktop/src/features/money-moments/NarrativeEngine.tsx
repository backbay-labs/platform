/**
 * NarrativeEngine - AI-generated stories from financial activity
 *
 * Creates personalized narrative experiences from Money Moments:
 * - Weekly/monthly chapter summaries
 * - Story arcs from transaction patterns
 * - Character-driven narratives (companions as narrators)
 * - Achievement milestone narratives
 *
 * Inspired by Spotify Wrapped, but for financial activity in your Realm.
 */

import { useRef, useCallback, useEffect, useState, useMemo } from "react";
import type { MoneyMoment, MoneyMomentType } from "./types";
import { useMoneyMoments } from "./MoneyMomentsContext";

// =============================================================================
// TYPES
// =============================================================================

export interface NarrativeChapter {
  id: string;
  /** Chapter details */
  title: string;
  subtitle?: string;
  type: ChapterType;
  /** Time period */
  period: {
    start: string;
    end: string;
    label: string;
  };
  /** Content */
  segments: NarrativeSegment[];
  highlights: NarrativeHighlight[];
  /** Statistics */
  stats: ChapterStats;
  /** Visual */
  coverImageUrl?: string;
  theme: NarrativeTheme;
  /** Metadata */
  generatedAt: string;
  viewedAt?: string;
  sharedAt?: string;
}

export type ChapterType =
  | "weekly"      // Weekly summary
  | "monthly"     // Monthly recap
  | "quarterly"   // Quarterly review
  | "milestone"   // Achievement-triggered
  | "anniversary" // Platform anniversary
  | "custom";     // User-requested

export interface NarrativeSegment {
  id: string;
  type: SegmentType;
  /** Content */
  heading?: string;
  body: string;
  /** Supporting data */
  data?: SegmentData;
  /** Visual */
  layout: SegmentLayout;
  animation?: SegmentAnimation;
}

export type SegmentType =
  | "intro"           // Chapter opening
  | "stat_highlight"  // Key statistic
  | "moment_replay"   // Featured moment
  | "trend_insight"   // Pattern observation
  | "companion_quote" // Companion commentary
  | "comparison"      // vs previous period
  | "prediction"      // Future outlook
  | "outro";          // Chapter closing

export type SegmentLayout = "full" | "split" | "card" | "quote" | "stat";
export type SegmentAnimation = "fade" | "slide" | "zoom" | "typewriter" | "none";

export interface SegmentData {
  /** For stat_highlight */
  statValue?: string | number;
  statLabel?: string;
  statChange?: number;
  statChangeLabel?: string;
  /** For moment_replay */
  moment?: MoneyMoment;
  momentIndex?: number;
  /** For comparison */
  currentValue?: number;
  previousValue?: number;
  percentChange?: number;
  /** For companion_quote */
  companionId?: string;
  companionName?: string;
  companionArchetype?: string;
}

export interface NarrativeHighlight {
  id: string;
  type: HighlightType;
  title: string;
  value: string | number;
  context?: string;
  rank?: number; // For "top N" highlights
}

export type HighlightType =
  | "biggest_moment"
  | "most_active_day"
  | "longest_streak"
  | "new_milestone"
  | "category_leader"
  | "surprise_stat"
  | "growth_indicator";

export interface ChapterStats {
  totalMoments: number;
  totalValueCents: number;
  uniqueDays: number;
  momentsByType: Record<MoneyMomentType, number>;
  peakDay: { date: string; count: number };
  averagePerDay: number;
  comparedToPrevious: {
    totalMoments: number;
    totalValue: number;
    percentChange: number;
  };
}

export type NarrativeTheme =
  | "growth"      // Positive trajectory
  | "exploration" // Trying new things
  | "consistency" // Steady activity
  | "comeback"    // Recovery after dip
  | "milestone"   // Achievement focus
  | "social"      // Team/bridge activity
  | "creator";    // Creator economy focus

export interface NarrativeState {
  chapters: NarrativeChapter[];
  currentChapter: NarrativeChapter | null;
  isGenerating: boolean;
  preferredNarrator: string | null;
  readingProgress: Map<string, number>; // chapter ID -> segment index
}

// =============================================================================
// CONSTANTS
// =============================================================================

const NARRATIVE_TEMPLATES: Record<NarrativeTheme, string[]> = {
  growth: [
    "Your Realm has been flourishing this {period}.",
    "The winds of prosperity blow through your islands.",
    "This {period} marks a new chapter in your journey.",
  ],
  exploration: [
    "You've been charting new territories this {period}.",
    "Adventure called, and you answered.",
    "New horizons await as you explore the platform.",
  ],
  consistency: [
    "Steady hands build lasting Realms.",
    "Your dedication shines through this {period}.",
    "Consistency is the foundation of your success.",
  ],
  comeback: [
    "From the ashes, your Realm rises stronger.",
    "Every great story has its valleys before peaks.",
    "This {period} marks your triumphant return.",
  ],
  milestone: [
    "A moment to remember: you've achieved something remarkable.",
    "Your journey reaches a new pinnacle.",
    "Let's celebrate what you've accomplished.",
  ],
  social: [
    "Your bridges are thriving this {period}.",
    "Community makes the Realm stronger.",
    "Together, we build greater things.",
  ],
  creator: [
    "Your creative spirit shines this {period}.",
    "From imagination to revenue - your story unfolds.",
    "The creator economy welcomes your contribution.",
  ],
};

const COMPANION_VOICES: Record<string, { style: string; phrases: string[] }> = {
  mentor: {
    style: "wise and encouraging",
    phrases: [
      "I've watched you grow, and this {period} shows real progress.",
      "Remember, every master was once a beginner.",
      "Your journey teaches us all something valuable.",
    ],
  },
  optimistic: {
    style: "cheerful and supportive",
    phrases: [
      "Look at everything you've accomplished!",
      "I'm so proud of what we've achieved together!",
      "The best is yet to come, I just know it!",
    ],
  },
  analytical: {
    style: "data-driven and precise",
    phrases: [
      "The numbers tell an interesting story this {period}.",
      "Let's examine the patterns in your activity.",
      "Data suggests strong positive trends.",
    ],
  },
  celebratory: {
    style: "enthusiastic and exciting",
    phrases: [
      "AMAZING! What a {period} this has been!",
      "Let's celebrate every single win!",
      "You're on fire! 🔥",
    ],
  },
  cautious: {
    style: "thoughtful and measured",
    phrases: [
      "Let's take a moment to reflect on this {period}.",
      "There's wisdom in looking at both sides.",
      "A balanced view of your journey...",
    ],
  },
  guardian: {
    style: "protective and watchful",
    phrases: [
      "I've been keeping an eye on your progress.",
      "Your Realm remains secure and growing.",
      "Together, we've navigated this {period} well.",
    ],
  },
};

// =============================================================================
// NARRATIVE GENERATION
// =============================================================================

function determineTheme(stats: ChapterStats, moments: MoneyMoment[]): NarrativeTheme {
  const { comparedToPrevious, momentsByType } = stats;

  // Check for growth
  if (comparedToPrevious.percentChange > 20) return "growth";

  // Check for comeback
  if (comparedToPrevious.percentChange > 0 && comparedToPrevious.percentChange < 10) {
    return "comeback";
  }

  // Check for creator focus
  const creatorMoments =
    (momentsByType.first_creator_sale || 0) + (momentsByType.work_order_completed || 0);
  if (creatorMoments > stats.totalMoments * 0.3) return "creator";

  // Check for social focus
  const socialMoments = momentsByType.team_invite_accepted || 0;
  if (socialMoments > 0) return "social";

  // Check for consistency
  if (stats.uniqueDays > 20) return "consistency";

  // Default to exploration
  return "exploration";
}

function generateIntroSegment(
  theme: NarrativeTheme,
  period: NarrativeChapter["period"],
  narrator?: string
): NarrativeSegment {
  const templates = NARRATIVE_TEMPLATES[theme];
  const template = templates[Math.floor(Math.random() * templates.length)];
  const body = template.replace("{period}", period.label);

  const narratorVoice = narrator ? COMPANION_VOICES[narrator] : null;
  const narratorPhrase = narratorVoice
    ? narratorVoice.phrases[Math.floor(Math.random() * narratorVoice.phrases.length)].replace(
        "{period}",
        period.label
      )
    : null;

  return {
    id: `intro-${Date.now()}`,
    type: "intro",
    heading: `Your ${period.label} Story`,
    body: narratorPhrase || body,
    layout: "full",
    animation: "fade",
  };
}

function generateStatSegments(stats: ChapterStats): NarrativeSegment[] {
  const segments: NarrativeSegment[] = [];

  // Total moments
  segments.push({
    id: `stat-moments-${Date.now()}`,
    type: "stat_highlight",
    heading: "Total Activity",
    body: `You completed ${stats.totalMoments} moments this period.`,
    data: {
      statValue: stats.totalMoments,
      statLabel: "Moments",
      statChange: stats.comparedToPrevious.totalMoments,
      statChangeLabel: "vs previous",
    },
    layout: "stat",
    animation: "slide",
  });

  // Total value
  const totalDollars = stats.totalValueCents / 100;
  segments.push({
    id: `stat-value-${Date.now()}`,
    type: "stat_highlight",
    heading: "Total Value",
    body: `A total of $${totalDollars.toFixed(2)} flowed through your Realm.`,
    data: {
      statValue: `$${totalDollars.toFixed(2)}`,
      statLabel: "Total Value",
      statChange: stats.comparedToPrevious.totalValue,
    },
    layout: "stat",
    animation: "slide",
  });

  // Peak day
  segments.push({
    id: `stat-peak-${Date.now()}`,
    type: "stat_highlight",
    heading: "Peak Activity",
    body: `Your busiest day was ${new Date(stats.peakDay.date).toLocaleDateString()} with ${stats.peakDay.count} moments.`,
    data: {
      statValue: stats.peakDay.count,
      statLabel: "Peak Day",
    },
    layout: "stat",
    animation: "zoom",
  });

  return segments;
}

function generateMomentReplaySegment(moment: MoneyMoment, index: number): NarrativeSegment {
  const descriptions: Partial<Record<MoneyMomentType, string>> = {
    marketplace_purchase: "You discovered something wonderful in the marketplace.",
    first_creator_sale: "A landmark moment - your first creator sale!",
    work_order_completed: "Another work order successfully delivered.",
    subscription_upgraded: "You leveled up your experience.",
    team_invite_accepted: "Your team grew stronger.",
    achievement_unlocked: "An achievement worth celebrating!",
  };

  return {
    id: `moment-${index}-${Date.now()}`,
    type: "moment_replay",
    heading: "Featured Moment",
    body: descriptions[moment.type] || "A moment to remember.",
    data: {
      moment,
      momentIndex: index,
    },
    layout: "card",
    animation: "zoom",
  };
}

function generateCompanionQuoteSegment(
  archetype: string,
  stats: ChapterStats
): NarrativeSegment {
  const voice = COMPANION_VOICES[archetype] || COMPANION_VOICES.optimistic;
  const phrase = voice.phrases[Math.floor(Math.random() * voice.phrases.length)];

  // Customize based on stats
  let contextualComment = "";
  if (stats.comparedToPrevious.percentChange > 50) {
    contextualComment = " Your growth has been remarkable!";
  } else if (stats.totalMoments > 100) {
    contextualComment = " Such dedication is rare.";
  }

  return {
    id: `companion-${Date.now()}`,
    type: "companion_quote",
    body: phrase.replace("{period}", "period") + contextualComment,
    data: {
      companionArchetype: archetype,
    },
    layout: "quote",
    animation: "typewriter",
  };
}

function generateOutroSegment(theme: NarrativeTheme): NarrativeSegment {
  const outros: Record<NarrativeTheme, string> = {
    growth: "The sky's the limit. Keep reaching for the stars.",
    exploration: "New adventures await. Your journey continues.",
    consistency: "Your steady hand guides you forward.",
    comeback: "The best chapters are written after the hardest ones.",
    milestone: "Treasure this achievement. More await.",
    social: "Together, we are stronger.",
    creator: "Your creativity knows no bounds.",
  };

  return {
    id: `outro-${Date.now()}`,
    type: "outro",
    heading: "Looking Ahead",
    body: outros[theme],
    layout: "full",
    animation: "fade",
  };
}

function generateHighlights(stats: ChapterStats, moments: MoneyMoment[]): NarrativeHighlight[] {
  const highlights: NarrativeHighlight[] = [];

  // Biggest moment
  const sortedByValue = [...moments].sort((a, b) => {
    const aValue = getMomentValue(a);
    const bValue = getMomentValue(b);
    return bValue - aValue;
  });

  if (sortedByValue.length > 0) {
    const biggest = sortedByValue[0];
    highlights.push({
      id: "biggest",
      type: "biggest_moment",
      title: "Biggest Moment",
      value: `$${(getMomentValue(biggest) / 100).toFixed(2)}`,
      context: biggest.type,
    });
  }

  // Most active day
  highlights.push({
    id: "peak",
    type: "most_active_day",
    title: "Most Active Day",
    value: stats.peakDay.count,
    context: new Date(stats.peakDay.date).toLocaleDateString(),
  });

  // Growth indicator
  if (stats.comparedToPrevious.percentChange !== 0) {
    highlights.push({
      id: "growth",
      type: "growth_indicator",
      title: stats.comparedToPrevious.percentChange > 0 ? "Growth" : "Change",
      value: `${stats.comparedToPrevious.percentChange > 0 ? "+" : ""}${stats.comparedToPrevious.percentChange.toFixed(1)}%`,
      context: "vs previous period",
    });
  }

  return highlights;
}

function getMomentValue(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    default:
      return 0;
  }
}

export function generateChapter(
  type: ChapterType,
  moments: MoneyMoment[],
  period: NarrativeChapter["period"],
  previousStats?: ChapterStats,
  narrator?: string
): NarrativeChapter {
  // Calculate stats
  const momentsByType: Record<string, number> = {};
  let totalValueCents = 0;
  const momentDates = new Set<string>();

  for (const moment of moments) {
    momentsByType[moment.type] = (momentsByType[moment.type] || 0) + 1;
    totalValueCents += getMomentValue(moment);
    // In real implementation, moments would have timestamps
    momentDates.add(new Date().toDateString());
  }

  const stats: ChapterStats = {
    totalMoments: moments.length,
    totalValueCents,
    uniqueDays: momentDates.size,
    momentsByType: momentsByType as Record<MoneyMomentType, number>,
    peakDay: { date: new Date().toISOString(), count: moments.length },
    averagePerDay: moments.length / Math.max(1, momentDates.size),
    comparedToPrevious: previousStats
      ? {
          totalMoments: moments.length - previousStats.totalMoments,
          totalValue: totalValueCents - previousStats.totalValueCents,
          percentChange:
            previousStats.totalMoments > 0
              ? ((moments.length - previousStats.totalMoments) / previousStats.totalMoments) * 100
              : 100,
        }
      : { totalMoments: 0, totalValue: 0, percentChange: 0 },
  };

  // Determine theme
  const theme = determineTheme(stats, moments);

  // Generate segments
  const segments: NarrativeSegment[] = [
    generateIntroSegment(theme, period, narrator),
    ...generateStatSegments(stats),
  ];

  // Add featured moments (top 3)
  const topMoments = moments.slice(0, 3);
  topMoments.forEach((moment, index) => {
    segments.push(generateMomentReplaySegment(moment, index));
  });

  // Add companion quote
  if (narrator) {
    segments.push(generateCompanionQuoteSegment(narrator, stats));
  }

  // Add outro
  segments.push(generateOutroSegment(theme));

  return {
    id: `chapter-${type}-${Date.now()}`,
    title: `Your ${period.label} Story`,
    subtitle: getTitleForTheme(theme),
    type,
    period,
    segments,
    highlights: generateHighlights(stats, moments),
    stats,
    theme,
    generatedAt: new Date().toISOString(),
  };
}

function getTitleForTheme(theme: NarrativeTheme): string {
  const titles: Record<NarrativeTheme, string> = {
    growth: "A Season of Growth",
    exploration: "New Horizons",
    consistency: "Steady Progress",
    comeback: "Rising Again",
    milestone: "Achievement Unlocked",
    social: "Stronger Together",
    creator: "Creative Journey",
  };
  return titles[theme];
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface UseNarrativeEngineOptions {
  /** Enable narrative generation */
  enabled?: boolean;
  /** Preferred narrator companion archetype */
  preferredNarrator?: string;
  /** Callback when chapter is generated */
  onChapterGenerated?: (chapter: NarrativeChapter) => void;
  /** Callback when chapter is viewed */
  onChapterViewed?: (chapter: NarrativeChapter) => void;
}

export function useNarrativeEngine(options: UseNarrativeEngineOptions = {}) {
  const { enabled = true, preferredNarrator, onChapterGenerated, onChapterViewed } = options;

  const { state: momentsState } = useMoneyMoments();

  // State
  const [narrativeState, setNarrativeState] = useState<NarrativeState>({
    chapters: [],
    currentChapter: null,
    isGenerating: false,
    preferredNarrator: preferredNarrator || null,
    readingProgress: new Map(),
  });

  const momentHistoryRef = useRef<MoneyMoment[]>([]);
  const lastGenerationRef = useRef<string | null>(null);

  // Track moments
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    momentHistoryRef.current = [latestMoment, ...momentHistoryRef.current.slice(0, 999)];
  }, [enabled, momentsState.pendingMoments]);

  /**
   * Generate a chapter for a time period
   */
  const generateChapterForPeriod = useCallback(
    async (type: ChapterType = "weekly") => {
      if (!enabled) return null;

      setNarrativeState((prev) => ({ ...prev, isGenerating: true }));

      // Calculate period
      const now = new Date();
      let start: Date;
      let label: string;

      switch (type) {
        case "weekly":
          start = new Date(now);
          start.setDate(start.getDate() - 7);
          label = "Week";
          break;
        case "monthly":
          start = new Date(now);
          start.setMonth(start.getMonth() - 1);
          label = "Month";
          break;
        case "quarterly":
          start = new Date(now);
          start.setMonth(start.getMonth() - 3);
          label = "Quarter";
          break;
        default:
          start = new Date(now);
          start.setDate(start.getDate() - 7);
          label = "Period";
      }

      const period = {
        start: start.toISOString(),
        end: now.toISOString(),
        label,
      };

      // Filter moments for period
      const periodMoments = momentHistoryRef.current.slice(0, 50); // Use recent moments

      // Get previous stats for comparison
      const previousStats = narrativeState.chapters[0]?.stats;

      // Generate chapter
      const chapter = generateChapter(
        type,
        periodMoments,
        period,
        previousStats,
        narrativeState.preferredNarrator || undefined
      );

      setNarrativeState((prev) => ({
        ...prev,
        chapters: [chapter, ...prev.chapters.slice(0, 19)], // Keep last 20 chapters
        currentChapter: chapter,
        isGenerating: false,
      }));

      lastGenerationRef.current = chapter.id;
      onChapterGenerated?.(chapter);

      return chapter;
    },
    [enabled, narrativeState.chapters, narrativeState.preferredNarrator, onChapterGenerated]
  );

  /**
   * View a chapter
   */
  const viewChapter = useCallback(
    (chapterId: string) => {
      const chapter = narrativeState.chapters.find((c) => c.id === chapterId);
      if (!chapter) return;

      setNarrativeState((prev) => ({
        ...prev,
        currentChapter: chapter,
        chapters: prev.chapters.map((c) =>
          c.id === chapterId ? { ...c, viewedAt: new Date().toISOString() } : c
        ),
      }));

      onChapterViewed?.(chapter);
    },
    [narrativeState.chapters, onChapterViewed]
  );

  /**
   * Update reading progress
   */
  const updateReadingProgress = useCallback((chapterId: string, segmentIndex: number) => {
    setNarrativeState((prev) => {
      const newProgress = new Map(prev.readingProgress);
      newProgress.set(chapterId, segmentIndex);
      return { ...prev, readingProgress: newProgress };
    });
  }, []);

  /**
   * Set preferred narrator
   */
  const setNarrator = useCallback((archetype: string | null) => {
    setNarrativeState((prev) => ({
      ...prev,
      preferredNarrator: archetype,
    }));
  }, []);

  /**
   * Share a chapter
   */
  const shareChapter = useCallback((chapterId: string) => {
    setNarrativeState((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === chapterId ? { ...c, sharedAt: new Date().toISOString() } : c
      ),
    }));

    // In production, this would generate shareable content
    const chapter = narrativeState.chapters.find((c) => c.id === chapterId);
    return chapter ? { shareUrl: `realm://story/${chapterId}`, chapter } : null;
  }, [narrativeState.chapters]);

  // Check for auto-generation triggers
  useEffect(() => {
    if (!enabled) return;

    // Auto-generate weekly on Monday
    const checkAutoGenerate = () => {
      const now = new Date();
      const isMonday = now.getDay() === 1;
      const hour = now.getHours();

      if (isMonday && hour === 9) {
        // Monday 9 AM
        const lastWeekChapter = narrativeState.chapters.find((c) => c.type === "weekly");
        const daysSinceLastGeneration = lastWeekChapter
          ? (now.getTime() - new Date(lastWeekChapter.generatedAt).getTime()) / (1000 * 60 * 60 * 24)
          : Infinity;

        if (daysSinceLastGeneration >= 6) {
          generateChapterForPeriod("weekly");
        }
      }
    };

    const interval = setInterval(checkAutoGenerate, 3600000); // Check hourly
    return () => clearInterval(interval);
  }, [enabled, narrativeState.chapters, generateChapterForPeriod]);

  return {
    /** Current narrative state */
    narrativeState,
    /** All chapters */
    chapters: narrativeState.chapters,
    /** Currently viewing chapter */
    currentChapter: narrativeState.currentChapter,
    /** Is generating */
    isGenerating: narrativeState.isGenerating,
    /** Preferred narrator */
    preferredNarrator: narrativeState.preferredNarrator,
    /** Available narrator archetypes */
    availableNarrators: Object.keys(COMPANION_VOICES),

    /** Generate a new chapter */
    generateChapter: generateChapterForPeriod,
    /** View a chapter */
    viewChapter,
    /** Update reading progress */
    updateReadingProgress,
    /** Set preferred narrator */
    setNarrator,
    /** Share a chapter */
    shareChapter,
    /** Get reading progress */
    getReadingProgress: (chapterId: string) => narrativeState.readingProgress.get(chapterId) || 0,
    /** Get unread chapters */
    getUnreadChapters: () => narrativeState.chapters.filter((c) => !c.viewedAt),
  };
}

// =============================================================================
// UI HELPERS
// =============================================================================

/**
 * Get theme color for chapter
 */
export function getThemeColor(theme: NarrativeTheme): string {
  const colors: Record<NarrativeTheme, string> = {
    growth: "#4CAF50",
    exploration: "#2196F3",
    consistency: "#9E9E9E",
    comeback: "#FF9800",
    milestone: "#FFD700",
    social: "#E91E63",
    creator: "#9C27B0",
  };
  return colors[theme];
}

/**
 * Get animation CSS for segment
 */
export function getSegmentAnimationCSS(animation?: SegmentAnimation): React.CSSProperties {
  switch (animation) {
    case "fade":
      return { animation: "fadeIn 0.5s ease-out" };
    case "slide":
      return { animation: "slideIn 0.5s ease-out" };
    case "zoom":
      return { animation: "zoomIn 0.5s ease-out" };
    case "typewriter":
      return { animation: "typewriter 2s steps(40)" };
    default:
      return {};
  }
}

/**
 * Estimate reading time for chapter
 */
export function estimateReadingTime(chapter: NarrativeChapter): number {
  const totalWords = chapter.segments.reduce((sum, seg) => {
    return sum + (seg.body?.split(" ").length || 0) + (seg.heading?.split(" ").length || 0);
  }, 0);

  return Math.ceil(totalWords / 200); // ~200 words per minute
}
