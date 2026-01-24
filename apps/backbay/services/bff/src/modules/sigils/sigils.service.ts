/**
 * BAIA Sigil Service - Business logic for the Living Sigil Network.
 */
import { sigilsRepository } from "./sigils.repository";
import type {
  Sigil,
  SigilWithLineage,
  SigilSearchFilters,
  SigilSearchResult,
  PublishSigilInput,
  RecordViewInput,
  RecordShareInput,
  ExposureMetrics,
  SigilRarity,
} from "./sigils.types";

export const sigilsService = {
  async publish(input: PublishSigilInput): Promise<Sigil> {
    // Verify sigil doesn't already exist
    const existing = await sigilsRepository.getById(input.id);
    if (existing) {
      throw new Error(`Sigil with ID ${input.id} already exists`);
    }

    // If forking, verify parent exists
    if (input.parentId) {
      const parent = await sigilsRepository.getById(input.parentId);
      if (!parent) {
        throw new Error(`Parent sigil ${input.parentId} not found`);
      }
    }

    return sigilsRepository.publish(input);
  },

  async getById(id: string): Promise<Sigil | null> {
    return sigilsRepository.getById(id);
  },

  async getWithLineage(id: string, depth = 3): Promise<SigilWithLineage | null> {
    return sigilsRepository.getWithLineage(id, depth);
  },

  async search(filters: SigilSearchFilters, limit = 20, offset = 0): Promise<SigilSearchResult> {
    return sigilsRepository.search(filters, limit, offset);
  },

  async recordView(input: RecordViewInput): Promise<boolean> {
    const sigil = await sigilsRepository.getById(input.sigilId);
    if (!sigil) {
      throw new Error(`Sigil ${input.sigilId} not found`);
    }

    return sigilsRepository.recordView(input);
  },

  async recordShare(input: RecordShareInput): Promise<boolean> {
    const sigil = await sigilsRepository.getById(input.sigilId);
    if (!sigil) {
      throw new Error(`Sigil ${input.sigilId} not found`);
    }

    return sigilsRepository.recordShare(input);
  },

  async getExposureMetrics(sigilId: string): Promise<ExposureMetrics | null> {
    return sigilsRepository.getExposureMetrics(sigilId);
  },

  async getLineageTree(sigilId: string, depth = 3): Promise<SigilWithLineage | null> {
    return sigilsRepository.getWithLineage(sigilId, depth);
  },

  async fork(
    parentId: string,
    newIntention: string,
    creatorPubkey: string,
    signature: string
  ): Promise<Sigil> {
    const parent = await sigilsRepository.getById(parentId);
    if (!parent) {
      throw new Error(`Parent sigil ${parentId} not found`);
    }

    // Create a new sigil based on the parent
    // The ID should be the content hash of the new sigil
    // For now, generate a deterministic ID based on parent + new intention
    const forkId = `fork-${parent.id}-${Date.now()}`; // In production, use content hash

    const forkInput: PublishSigilInput = {
      id: forkId,
      seed: parent.seed,
      intention: newIntention,
      style: parent.style,
      complexity: parent.complexity,
      rarity: parent.rarity,
      creatorPubkey,
      signature,
      contentHash: `${parent.contentHash}-fork`, // In production, compute proper hash
      epochId: parent.epochId,
      epochStateHash: parent.epochStateHash,
      svgData: parent.svgData, // Start with parent's SVG
      traits: parent.traits,
      parentId: parent.id,
    };

    return sigilsRepository.publish(forkInput);
  },

  async getChildren(parentId: string): Promise<Sigil[]> {
    const parent = await sigilsRepository.getById(parentId);
    if (!parent) {
      throw new Error(`Parent sigil ${parentId} not found`);
    }

    return sigilsRepository.getChildren(parentId);
  },

  async getRecentByEpoch(epochId: string, limit = 100): Promise<Sigil[]> {
    return sigilsRepository.getRecentByEpoch(epochId, limit);
  },

  async getRecentByRarity(rarity: SigilRarity, windowMs: number, limit = 100): Promise<Sigil[]> {
    return sigilsRepository.getRecentByRarity(rarity, windowMs, limit);
  },

  async getRecentCreations(windowMs: number, limit = 100): Promise<Sigil[]> {
    return sigilsRepository.getRecentCreations(windowMs, limit);
  },

  async updateInterpretation(sigilId: string, interpretation: string): Promise<Sigil | null> {
    const sigil = await sigilsRepository.getById(sigilId);
    if (!sigil) {
      throw new Error(`Sigil ${sigilId} not found`);
    }

    return sigilsRepository.updateInterpretation(sigilId, interpretation);
  },
};
