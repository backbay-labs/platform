/**
 * BAIA Sigil Repository - Database operations for the Living Sigil Network.
 */
import { randomUUID } from "crypto";
import { db } from "../../core/db";
import type { Sigil as PrismaSigil, SigilView, SigilShare } from "../../generated/prisma/client";
import type {
  Sigil,
  SigilWithLineage,
  SigilSearchFilters,
  SigilSearchResult,
  PublishSigilInput,
  RecordViewInput,
  RecordShareInput,
  ExposureMetrics,
  SigilTraits,
} from "./sigils.types";

// In-memory storage for scaffold mode
const memorySigils = new Map<string, Sigil>();
const memoryViews: { sigilId: string; viewerId: string | null; ipHash: string | null; createdAt: string }[] = [];
const memoryShares: { sigilId: string; sharerId: string | null; format: string; platform: string | null; createdAt: string }[] = [];

const VIEW_DEBOUNCE_MS = 5 * 60 * 1000; // 5 minutes
const VIRAL_THRESHOLD = 10000;

function toSigil(row: PrismaSigil): Sigil {
  return {
    id: row.id,
    seed: row.seed,
    intention: row.intention,
    style: row.style,
    complexity: row.complexity,
    rarity: row.rarity,
    creatorPubkey: row.creatorPubkey,
    signature: row.signature,
    contentHash: row.contentHash,
    epochId: row.epochId,
    epochStateHash: row.epochStateHash,
    svgData: row.svgData,
    traits: row.traits as SigilTraits | null,
    parentId: row.parentId,
    views: row.views,
    uniqueViewers: row.uniqueViewers,
    shares: row.shares,
    forks: row.forks,
    interpretation: row.interpretation,
    interpretedAt: row.interpretedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function calculateReach(sigil: Sigil): number {
  // Reach score based on views, shares, and forks with weighted factors
  const viewWeight = 1;
  const shareWeight = 10;
  const forkWeight = 50;
  return (sigil.views * viewWeight) + (sigil.shares * shareWeight) + (sigil.forks * forkWeight);
}

export const sigilsRepository = {
  async publish(input: PublishSigilInput): Promise<Sigil> {
    if (!db) {
      const sigil: Sigil = {
        id: input.id,
        seed: input.seed,
        intention: input.intention,
        style: input.style,
        complexity: input.complexity,
        rarity: input.rarity,
        creatorPubkey: input.creatorPubkey,
        signature: input.signature,
        contentHash: input.contentHash,
        epochId: input.epochId,
        epochStateHash: input.epochStateHash ?? null,
        svgData: input.svgData ?? null,
        traits: input.traits ?? null,
        parentId: input.parentId ?? null,
        views: 0,
        uniqueViewers: 0,
        shares: 0,
        forks: 0,
        interpretation: null,
        interpretedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      memorySigils.set(sigil.id, sigil);

      // If forked, increment parent's fork count
      if (input.parentId) {
        const parent = memorySigils.get(input.parentId);
        if (parent) {
          memorySigils.set(input.parentId, { ...parent, forks: parent.forks + 1 });
        }
      }

      return sigil;
    }

    const row = await db.sigil.create({
      data: {
        id: input.id,
        seed: input.seed,
        intention: input.intention,
        style: input.style,
        complexity: input.complexity,
        rarity: input.rarity,
        creatorPubkey: input.creatorPubkey,
        signature: input.signature,
        contentHash: input.contentHash,
        epochId: input.epochId,
        epochStateHash: input.epochStateHash ?? null,
        svgData: input.svgData ?? null,
        traits: input.traits ?? undefined,
        parentId: input.parentId ?? null,
      },
    });

    // Increment parent's fork count if this is a fork
    if (input.parentId) {
      await db.sigil.update({
        where: { id: input.parentId },
        data: { forks: { increment: 1 } },
      });
    }

    return toSigil(row);
  },

  async getById(id: string): Promise<Sigil | null> {
    if (!db) {
      return memorySigils.get(id) ?? null;
    }

    const row = await db.sigil.findUnique({ where: { id } });
    return row ? toSigil(row) : null;
  },

  async getWithLineage(id: string, depth = 3): Promise<SigilWithLineage | null> {
    const sigil = await this.getById(id);
    if (!sigil) return null;

    let parent: Sigil | null = null;
    if (sigil.parentId) {
      parent = await this.getById(sigil.parentId);
    }

    const children = await this.getChildren(id, depth - 1);

    return {
      ...sigil,
      parent,
      children,
    };
  },

  async getChildren(parentId: string, depth = 1): Promise<Sigil[]> {
    if (!db) {
      return Array.from(memorySigils.values()).filter((s) => s.parentId === parentId);
    }

    const rows = await db.sigil.findMany({
      where: { parentId },
      orderBy: { createdAt: "desc" },
    });

    return rows.map(toSigil);
  },

  async search(filters: SigilSearchFilters, limit = 20, offset = 0): Promise<SigilSearchResult> {
    if (!db) {
      let sigils = Array.from(memorySigils.values());

      if (filters.creatorPubkey) {
        sigils = sigils.filter((s) => s.creatorPubkey === filters.creatorPubkey);
      }
      if (filters.epochId) {
        sigils = sigils.filter((s) => s.epochId === filters.epochId);
      }
      if (filters.rarity) {
        sigils = sigils.filter((s) => s.rarity === filters.rarity);
      }
      if (filters.style) {
        sigils = sigils.filter((s) => s.style === filters.style);
      }
      if (filters.parentId !== undefined) {
        sigils = sigils.filter((s) => s.parentId === filters.parentId);
      }
      if (filters.minComplexity !== undefined) {
        sigils = sigils.filter((s) => s.complexity >= filters.minComplexity!);
      }
      if (filters.maxComplexity !== undefined) {
        sigils = sigils.filter((s) => s.complexity <= filters.maxComplexity!);
      }
      if (filters.query) {
        const q = filters.query.toLowerCase();
        sigils = sigils.filter(
          (s) =>
            s.intention.toLowerCase().includes(q) ||
            s.creatorPubkey.toLowerCase().includes(q)
        );
      }

      sigils.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const total = sigils.length;
      const sliced = sigils.slice(offset, offset + limit);

      return {
        sigils: sliced,
        total,
        hasMore: offset + limit < total,
      };
    }

    const where: Record<string, unknown> = {};

    if (filters.creatorPubkey) where.creatorPubkey = filters.creatorPubkey;
    if (filters.epochId) where.epochId = filters.epochId;
    if (filters.rarity) where.rarity = filters.rarity;
    if (filters.style) where.style = filters.style;
    if (filters.parentId !== undefined) where.parentId = filters.parentId;
    if (filters.minComplexity !== undefined || filters.maxComplexity !== undefined) {
      where.complexity = {};
      if (filters.minComplexity !== undefined) {
        (where.complexity as Record<string, number>).gte = filters.minComplexity;
      }
      if (filters.maxComplexity !== undefined) {
        (where.complexity as Record<string, number>).lte = filters.maxComplexity;
      }
    }
    if (filters.query) {
      where.OR = [
        { intention: { contains: filters.query, mode: "insensitive" } },
        { creatorPubkey: { contains: filters.query, mode: "insensitive" } },
      ];
    }

    const [rows, total] = await Promise.all([
      db.sigil.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
      }),
      db.sigil.count({ where }),
    ]);

    return {
      sigils: rows.map(toSigil),
      total,
      hasMore: offset + limit < total,
    };
  },

  async recordView(input: RecordViewInput): Promise<boolean> {
    const now = Date.now();

    if (!db) {
      const sigil = memorySigils.get(input.sigilId);
      if (!sigil) return false;

      // Check for recent view by same viewer/IP (debounce)
      const recentView = memoryViews.find(
        (v) =>
          v.sigilId === input.sigilId &&
          ((v.viewerId && v.viewerId === input.viewerId) ||
            (v.ipHash && v.ipHash === input.ipHash)) &&
          now - new Date(v.createdAt).getTime() < VIEW_DEBOUNCE_MS
      );

      if (recentView) return false;

      // Check if unique viewer
      const isUnique = !memoryViews.some(
        (v) =>
          v.sigilId === input.sigilId &&
          ((v.viewerId && v.viewerId === input.viewerId) ||
            (v.ipHash && v.ipHash === input.ipHash))
      );

      memoryViews.push({
        sigilId: input.sigilId,
        viewerId: input.viewerId ?? null,
        ipHash: input.ipHash ?? null,
        createdAt: new Date().toISOString(),
      });

      memorySigils.set(input.sigilId, {
        ...sigil,
        views: sigil.views + 1,
        uniqueViewers: sigil.uniqueViewers + (isUnique ? 1 : 0),
      });

      return true;
    }

    // Check for recent view (debounce)
    const debounceTime = new Date(now - VIEW_DEBOUNCE_MS);
    const recentView = await db.sigilView.findFirst({
      where: {
        sigilId: input.sigilId,
        createdAt: { gte: debounceTime },
        OR: [
          { viewerId: input.viewerId ?? undefined },
          { ipHash: input.ipHash ?? undefined },
        ].filter((cond) => Object.values(cond).some((v) => v !== undefined)),
      },
    });

    if (recentView) return false;

    // Check if unique viewer
    const isUnique = input.viewerId || input.ipHash
      ? !(await db.sigilView.findFirst({
          where: {
            sigilId: input.sigilId,
            OR: [
              input.viewerId ? { viewerId: input.viewerId } : undefined,
              input.ipHash ? { ipHash: input.ipHash } : undefined,
            ].filter(Boolean) as Array<{ viewerId: string } | { ipHash: string }>,
          },
        }))
      : true;

    await db.$transaction([
      db.sigilView.create({
        data: {
          sigilId: input.sigilId,
          viewerId: input.viewerId ?? null,
          ipHash: input.ipHash ?? null,
        },
      }),
      db.sigil.update({
        where: { id: input.sigilId },
        data: {
          views: { increment: 1 },
          uniqueViewers: { increment: isUnique ? 1 : 0 },
        },
      }),
    ]);

    return true;
  },

  async recordShare(input: RecordShareInput): Promise<boolean> {
    if (!db) {
      const sigil = memorySigils.get(input.sigilId);
      if (!sigil) return false;

      memoryShares.push({
        sigilId: input.sigilId,
        sharerId: input.sharerId ?? null,
        format: input.format,
        platform: input.platform ?? null,
        createdAt: new Date().toISOString(),
      });

      memorySigils.set(input.sigilId, {
        ...sigil,
        shares: sigil.shares + 1,
      });

      return true;
    }

    await db.$transaction([
      db.sigilShare.create({
        data: {
          sigilId: input.sigilId,
          sharerId: input.sharerId ?? null,
          format: input.format,
          platform: input.platform ?? null,
        },
      }),
      db.sigil.update({
        where: { id: input.sigilId },
        data: { shares: { increment: 1 } },
      }),
    ]);

    return true;
  },

  async getExposureMetrics(sigilId: string): Promise<ExposureMetrics | null> {
    const sigil = await this.getById(sigilId);
    if (!sigil) return null;

    const embedViews = !db
      ? memoryViews.filter((v) => v.sigilId === sigilId).length
      : await db.sigilView.count({ where: { sigilId } });

    return {
      views: sigil.views,
      uniqueViewers: sigil.uniqueViewers,
      shares: sigil.shares,
      embedViews,
      viralThreshold: VIRAL_THRESHOLD,
      reach: calculateReach(sigil),
    };
  },

  async updateInterpretation(sigilId: string, interpretation: string): Promise<Sigil | null> {
    if (!db) {
      const sigil = memorySigils.get(sigilId);
      if (!sigil) return null;

      const updated = {
        ...sigil,
        interpretation,
        interpretedAt: new Date().toISOString(),
      };
      memorySigils.set(sigilId, updated);
      return updated;
    }

    const row = await db.sigil.update({
      where: { id: sigilId },
      data: {
        interpretation,
        interpretedAt: new Date(),
      },
    });

    return toSigil(row);
  },

  async getRecentByEpoch(epochId: string, limit = 100): Promise<Sigil[]> {
    if (!db) {
      return Array.from(memorySigils.values())
        .filter((s) => s.epochId === epochId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
    }

    const rows = await db.sigil.findMany({
      where: { epochId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return rows.map(toSigil);
  },

  async getRecentByRarity(rarity: string, windowMs: number, limit = 100): Promise<Sigil[]> {
    const since = new Date(Date.now() - windowMs);

    if (!db) {
      return Array.from(memorySigils.values())
        .filter((s) => s.rarity === rarity && new Date(s.createdAt) >= since)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
    }

    const rows = await db.sigil.findMany({
      where: {
        rarity: rarity as "common" | "uncommon" | "rare" | "legendary" | "mythic",
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return rows.map(toSigil);
  },

  async getRecentCreations(windowMs: number, limit = 100): Promise<Sigil[]> {
    const since = new Date(Date.now() - windowMs);

    if (!db) {
      return Array.from(memorySigils.values())
        .filter((s) => new Date(s.createdAt) >= since)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
    }

    const rows = await db.sigil.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return rows.map(toSigil);
  },
};
