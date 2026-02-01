/**
 * Synchronicity Engine Service - Detect meaningful coincidences between sigil creators.
 *
 * Detects:
 * 1. same_element: Multiple creators generating sigils with matching geometric elements
 * 2. same_rarity: Multiple rare+ sigils created within a time window
 * 3. semantic_match: Sigils with semantically similar intentions
 * 4. fork_convergence: Fork lineages that converge on similar traits
 */
import { synchronicityRepository } from "./synchronicity.repository";
import { sigilsRepository } from "../sigils/sigils.repository";
import type {
  SynchronicityEvent,
  SynchronicityType,
  SynchronicityNotification,
  DetectionResult,
  DetectionConfig,
  DEFAULT_DETECTION_CONFIG,
} from "./synchronicity.types";
import type { Sigil, SigilTraits } from "../sigils/sigils.types";

// Simple semantic similarity using Jaccard similarity on tokenized intentions
function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  const intersection = new Set([...a].filter((x) => b.has(x)));
  const union = new Set([...a, ...b]);
  return union.size > 0 ? intersection.size / union.size : 0;
}

function getElementsFromTraits(traits: SigilTraits | null): string[] {
  if (!traits) return [];
  const elements: string[] = [];

  elements.push(`symmetry:${traits.symmetry}`);
  if (traits.hasInnerCircle) elements.push("inner_circle");
  if (traits.hasOuterRing) elements.push("outer_ring");
  if (traits.hasRunicMarks) elements.push("runic_marks");
  if (traits.concentricRings > 0) elements.push(`rings:${traits.concentricRings}`);
  elements.push(...traits.specialElements);

  return elements;
}

function findCommonElements(sigils: Sigil[]): string[] {
  if (sigils.length < 2) return [];

  const elementSets = sigils.map((s) => new Set(getElementsFromTraits(s.traits)));
  const commonElements = [...elementSets[0]].filter((el) =>
    elementSets.slice(1).every((set) => set.has(el))
  );

  return commonElements;
}

export const synchronicityService = {
  async detectSameElement(windowMs: number, minMatches = 2): Promise<DetectionResult> {
    const recentSigils = await sigilsRepository.getRecentCreations(windowMs, 500);
    const events: SynchronicityEvent[] = [];

    // Group by creator
    const byCreator = new Map<string, Sigil[]>();
    for (const sigil of recentSigils) {
      const existing = byCreator.get(sigil.creatorPubkey) ?? [];
      existing.push(sigil);
      byCreator.set(sigil.creatorPubkey, existing);
    }

    // Find sigils from different creators with matching elements
    const creators = Array.from(byCreator.keys());
    for (let i = 0; i < creators.length; i++) {
      for (let j = i + 1; j < creators.length; j++) {
        const sigilsA = byCreator.get(creators[i])!;
        const sigilsB = byCreator.get(creators[j])!;

        for (const sigA of sigilsA) {
          for (const sigB of sigilsB) {
            const commonElements = findCommonElements([sigA, sigB]);
            if (commonElements.length >= minMatches) {
              // Check if event already exists
              const existing = await synchronicityRepository.findExistingEvent(
                "same_element",
                [sigA.id, sigB.id],
                windowMs
              );
              if (!existing) {
                const strength = commonElements.length / 10; // Normalize to 0-1
                const event = await synchronicityRepository.create(
                  "same_element",
                  [sigA.id, sigB.id],
                  [sigA.creatorPubkey, sigB.creatorPubkey],
                  Math.min(strength, 1),
                  { commonElements }
                );
                events.push(event);
              }
            }
          }
        }
      }
    }

    return { eventsDetected: events.length, events };
  },

  async detectSameRarity(
    windowMs: number,
    targetRarities: string[] = ["rare", "legendary", "mythic"],
    minMatches = 3
  ): Promise<DetectionResult> {
    const events: SynchronicityEvent[] = [];

    for (const rarity of targetRarities) {
      const sigils = await sigilsRepository.getRecentByRarity(
        rarity as "common" | "uncommon" | "rare" | "legendary" | "mythic",
        windowMs,
        100
      );

      // Group by unique creators
      const uniqueCreators = new Map<string, Sigil>();
      for (const sigil of sigils) {
        if (!uniqueCreators.has(sigil.creatorPubkey)) {
          uniqueCreators.set(sigil.creatorPubkey, sigil);
        }
      }

      if (uniqueCreators.size >= minMatches) {
        const sigilIds = Array.from(uniqueCreators.values()).map((s) => s.id);
        const creatorPubkeys = Array.from(uniqueCreators.keys());

        // Check if event already exists
        const existing = await synchronicityRepository.findExistingEvent(
          "same_rarity",
          sigilIds,
          windowMs
        );

        if (!existing) {
          const strength = Math.min(uniqueCreators.size / 10, 1);
          const event = await synchronicityRepository.create(
            "same_rarity",
            sigilIds,
            creatorPubkeys,
            strength,
            { rarity, count: uniqueCreators.size }
          );
          events.push(event);
        }
      }
    }

    return { eventsDetected: events.length, events };
  },

  async detectSemanticMatch(windowMs: number, minSimilarity = 0.6): Promise<DetectionResult> {
    const recentSigils = await sigilsRepository.getRecentCreations(windowMs, 200);
    const events: SynchronicityEvent[] = [];

    // Tokenize intentions
    const sigilsWithTokens = recentSigils.map((s) => ({
      sigil: s,
      tokens: tokenize(s.intention),
    }));

    // Compare pairs from different creators
    for (let i = 0; i < sigilsWithTokens.length; i++) {
      for (let j = i + 1; j < sigilsWithTokens.length; j++) {
        const a = sigilsWithTokens[i];
        const b = sigilsWithTokens[j];

        // Skip same creator
        if (a.sigil.creatorPubkey === b.sigil.creatorPubkey) continue;

        const similarity = jaccardSimilarity(a.tokens, b.tokens);
        if (similarity >= minSimilarity) {
          // Check if event already exists
          const existing = await synchronicityRepository.findExistingEvent(
            "semantic_match",
            [a.sigil.id, b.sigil.id],
            windowMs
          );

          if (!existing) {
            const event = await synchronicityRepository.create(
              "semantic_match",
              [a.sigil.id, b.sigil.id],
              [a.sigil.creatorPubkey, b.sigil.creatorPubkey],
              similarity,
              { similarity, intentionA: a.sigil.intention, intentionB: b.sigil.intention }
            );
            events.push(event);
          }
        }
      }
    }

    return { eventsDetected: events.length, events };
  },

  async detectForkConvergence(maxDepth = 5): Promise<DetectionResult> {
    // Find sigils that share a common ancestor but were forked by different creators
    // and ended up with similar traits
    const events: SynchronicityEvent[] = [];

    // Get all sigils with parents (forks)
    const { sigils: forks } = await sigilsRepository.search({ parentId: undefined }, 500, 0);
    const forkedSigils = forks.filter((s) => s.parentId !== null);

    // Group by root ancestor
    const rootMap = new Map<string, Sigil[]>();
    for (const sigil of forkedSigils) {
      let currentId = sigil.parentId;
      let depth = 0;
      let rootId = currentId;

      while (currentId && depth < maxDepth) {
        const parent = await sigilsRepository.getById(currentId);
        if (!parent || !parent.parentId) {
          rootId = currentId;
          break;
        }
        currentId = parent.parentId;
        depth++;
      }

      if (rootId) {
        const existing = rootMap.get(rootId) ?? [];
        existing.push(sigil);
        rootMap.set(rootId, existing);
      }
    }

    // Check for convergence within each lineage
    for (const [rootId, descendants] of rootMap) {
      if (descendants.length < 2) continue;

      // Find pairs from different creators with similar traits
      for (let i = 0; i < descendants.length; i++) {
        for (let j = i + 1; j < descendants.length; j++) {
          const a = descendants[i];
          const b = descendants[j];

          if (a.creatorPubkey === b.creatorPubkey) continue;

          const commonElements = findCommonElements([a, b]);
          if (commonElements.length >= 3) {
            const existing = await synchronicityRepository.findExistingEvent(
              "fork_convergence",
              [a.id, b.id],
              24 * 60 * 60 * 1000 // 24 hour window
            );

            if (!existing) {
              const strength = commonElements.length / 10;
              const event = await synchronicityRepository.create(
                "fork_convergence",
                [a.id, b.id],
                [a.creatorPubkey, b.creatorPubkey],
                Math.min(strength, 1),
                { rootId, commonElements }
              );
              events.push(event);
            }
          }
        }
      }
    }

    return { eventsDetected: events.length, events };
  },

  async runFullDetection(config?: Partial<DetectionConfig>): Promise<DetectionResult> {
    const defaultConfig: DetectionConfig = {
      sameElement: { enabled: true, windowMs: 5 * 60 * 1000, minMatches: 2 },
      sameRarity: {
        enabled: true,
        windowMs: 15 * 60 * 1000,
        minMatches: 3,
        targetRarities: ["rare", "legendary", "mythic"],
      },
      semanticMatch: { enabled: true, windowMs: 60 * 60 * 1000, minSimilarity: 0.6 },
      forkConvergence: { enabled: true, maxDepth: 5 },
    };

    const cfg = { ...defaultConfig, ...config };
    const allEvents: SynchronicityEvent[] = [];

    if (cfg.sameElement.enabled) {
      const result = await this.detectSameElement(
        cfg.sameElement.windowMs,
        cfg.sameElement.minMatches
      );
      allEvents.push(...result.events);
    }

    if (cfg.sameRarity.enabled) {
      const result = await this.detectSameRarity(
        cfg.sameRarity.windowMs,
        cfg.sameRarity.targetRarities,
        cfg.sameRarity.minMatches
      );
      allEvents.push(...result.events);
    }

    if (cfg.semanticMatch.enabled) {
      const result = await this.detectSemanticMatch(
        cfg.semanticMatch.windowMs,
        cfg.semanticMatch.minSimilarity
      );
      allEvents.push(...result.events);
    }

    if (cfg.forkConvergence.enabled) {
      const result = await this.detectForkConvergence(cfg.forkConvergence.maxDepth);
      allEvents.push(...result.events);
    }

    return { eventsDetected: allEvents.length, events: allEvents };
  },

  async getById(id: string): Promise<SynchronicityEvent | null> {
    return synchronicityRepository.getById(id);
  },

  async list(params: {
    type?: SynchronicityType;
    creatorPubkey?: string;
    sigilId?: string;
    notified?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<SynchronicityEvent[]> {
    return synchronicityRepository.list(params);
  },

  async getNotificationsForCreator(
    creatorPubkey: string,
    limit = 10
  ): Promise<SynchronicityNotification[]> {
    const events = await synchronicityRepository.getUnnotifiedForCreator(creatorPubkey, limit);

    return events.map((event) => ({
      eventId: event.id,
      type: event.type,
      message: this.generateNotificationMessage(event),
      sigilIds: event.sigilIds,
      creatorPubkeys: event.creatorPubkeys,
      strength: event.strength,
      detectedAt: event.detectedAt,
    }));
  },

  generateNotificationMessage(event: SynchronicityEvent): string {
    switch (event.type) {
      case "same_element":
        return `A synchronicity has been detected: Another creator manifested a sigil with matching elements at the same moment.`;
      case "same_rarity":
        return `A rare convergence: Multiple creators have manifested ${(event.metadata as { rarity: string })?.rarity ?? "rare"} sigils in alignment.`;
      case "semantic_match":
        return `Your intentions resonate with another creator's sigil. The universe speaks in parallel.`;
      case "fork_convergence":
        return `A lineage has converged: Sigils from a shared ancestor have evolved to similar forms through different creators.`;
      default:
        return `A synchronicity event has been detected.`;
    }
  },

  async markNotified(eventId: string): Promise<SynchronicityEvent | null> {
    return synchronicityRepository.markNotified(eventId);
  },
};
