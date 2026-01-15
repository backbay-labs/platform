/**
 * Mission module service.
 * Business logic for missions (study plans), items, and scheduling.
 */
import { missionRepository } from "./mission.repository";
import { NotFoundError, ForbiddenError, ValidationError } from "../../core/errors";
import type { PaginationParams } from "../../core/types";
import type { MissionStatus } from "@oos/contract";

interface ListMissionsParams extends PaginationParams {
  userId: string;
  status?: MissionStatus;
}

interface CreateMissionParams {
  userId: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  mode?: string;
  season?: string;
  priority?: string;
  domainIds?: string[];
  objectiveIds?: string[];
}

interface UpdateMissionParams {
  title?: string;
  description?: string;
  status?: string;
  endDate?: string;
  mode?: string;
  season?: string;
  priority?: string;
}

interface ListMissionItemsParams extends PaginationParams {
  missionId: string;
  userId: string;
  status?: string;
}

interface CreateMissionItemParams {
  missionId: string;
  userId: string;
  type: string;
  title?: string;
  description?: string;
  orderIndex?: number;
  phase?: string;
  estimatedMinutes?: number;
  isRequired?: boolean;
  topicId?: string;
  objectiveId?: string;
}

interface UpdateMissionItemParams {
  title?: string;
  description?: string;
  status?: string;
  orderIndex?: number;
  phase?: string;
  estimatedMinutes?: number;
  isRequired?: boolean;
}

interface ListScheduledBlocksParams extends PaginationParams {
  userId: string;
  missionId?: string;
  from?: string;
  to?: string;
  status?: string;
}

interface CreateScheduledBlockParams {
  userId: string;
  missionId?: string;
  missionItemId?: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  location?: string;
  flexibility?: string;
}

interface UpdateScheduledBlockParams {
  title?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  status?: string;
  location?: string;
  flexibility?: string;
}

export const missionService = {
  // ─────────────────────────────────────────────────────────────
  // Missions
  // ─────────────────────────────────────────────────────────────

  /**
   * List missions for a user.
   */
  async listMissions(params: ListMissionsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      missionRepository.findManyMissions({
        userId: params.userId,
        status: params.status,
        skip,
        take: pageSize,
      }),
      missionRepository.countMissions({
        userId: params.userId,
        status: params.status,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single mission by ID.
   */
  async getMission(id: string, userId: string) {
    const mission = await missionRepository.findMissionById(id);
    if (!mission) {
      throw new NotFoundError("Mission", id);
    }
    if (mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }
    return mission;
  },

  /**
   * Create a new mission.
   */
  async createMission(params: CreateMissionParams) {
    return missionRepository.createMission({
      userId: params.userId,
      title: params.title,
      description: params.description,
      startDate: new Date(params.startDate),
      endDate: params.endDate ? new Date(params.endDate) : undefined,
      mode: params.mode,
      season: params.season,
      priority: params.priority,
      domainIds: params.domainIds ?? [],
      objectiveIds: params.objectiveIds ?? [],
    });
  },

  /**
   * Update an existing mission.
   */
  async updateMission(id: string, userId: string, params: UpdateMissionParams) {
    const mission = await missionRepository.findMissionById(id);
    if (!mission) {
      throw new NotFoundError("Mission", id);
    }
    if (mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    return missionRepository.updateMission(id, {
      title: params.title,
      description: params.description,
      status: params.status,
      endDate: params.endDate ? new Date(params.endDate) : undefined,
      mode: params.mode,
      season: params.season,
      priority: params.priority,
    });
  },

  /**
   * Duplicate a mission (creates a copy).
   */
  async duplicateMission(id: string, userId: string, newTitle?: string) {
    const mission = await missionRepository.findMissionById(id);
    if (!mission) {
      throw new NotFoundError("Mission", id);
    }
    if (mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    const title = newTitle ?? `${mission.title} (Copy)`;
    const duplicated = await missionRepository.duplicateMission(id, userId, title);

    if (!duplicated) {
      throw new NotFoundError("Mission", id);
    }

    return duplicated;
  },

  /**
   * Archive a mission.
   */
  async archiveMission(id: string, userId: string) {
    const mission = await missionRepository.findMissionById(id);
    if (!mission) {
      throw new NotFoundError("Mission", id);
    }
    if (mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    return missionRepository.updateMission(id, {
      status: "archived",
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Mission Items
  // ─────────────────────────────────────────────────────────────

  /**
   * List mission items for a mission.
   */
  async listMissionItems(params: ListMissionItemsParams) {
    // Verify user has access to the mission
    const mission = await missionRepository.findMissionById(params.missionId);
    if (!mission) {
      throw new NotFoundError("Mission", params.missionId);
    }
    if (mission.userId !== params.userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 50;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      missionRepository.findManyMissionItems({
        missionId: params.missionId,
        status: params.status,
        skip,
        take: pageSize,
      }),
      missionRepository.countMissionItems({
        missionId: params.missionId,
        status: params.status,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single mission item by ID.
   */
  async getMissionItem(id: string, userId: string) {
    const item = await missionRepository.findMissionItemById(id);
    if (!item) {
      throw new NotFoundError("Mission Item", id);
    }

    // Verify user has access to the parent mission
    const mission = await missionRepository.findMissionById(item.missionId);
    if (!mission || mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission item");
    }

    return item;
  },

  /**
   * Create a mission item.
   */
  async createMissionItem(params: CreateMissionItemParams) {
    // Verify user has access to the mission
    const mission = await missionRepository.findMissionById(params.missionId);
    if (!mission) {
      throw new NotFoundError("Mission", params.missionId);
    }
    if (mission.userId !== params.userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    return missionRepository.createMissionItem({
      missionId: params.missionId,
      type: params.type,
      title: params.title,
      description: params.description,
      orderIndex: params.orderIndex,
      phase: params.phase,
      estimatedMinutes: params.estimatedMinutes,
      isRequired: params.isRequired,
      topicId: params.topicId,
      objectiveId: params.objectiveId,
    });
  },

  /**
   * Update a mission item.
   */
  async updateMissionItem(id: string, userId: string, params: UpdateMissionItemParams) {
    const item = await missionRepository.findMissionItemById(id);
    if (!item) {
      throw new NotFoundError("Mission Item", id);
    }

    // Verify user has access to the parent mission
    const mission = await missionRepository.findMissionById(item.missionId);
    if (!mission || mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission item");
    }

    return missionRepository.updateMissionItem(id, {
      title: params.title,
      description: params.description,
      status: params.status,
      orderIndex: params.orderIndex,
      phase: params.phase,
      estimatedMinutes: params.estimatedMinutes,
      isRequired: params.isRequired,
    });
  },

  /**
   * Delete a mission item.
   */
  async deleteMissionItem(id: string, userId: string) {
    const item = await missionRepository.findMissionItemById(id);
    if (!item) {
      throw new NotFoundError("Mission Item", id);
    }

    // Verify user has access to the parent mission
    const mission = await missionRepository.findMissionById(item.missionId);
    if (!mission || mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission item");
    }

    return missionRepository.deleteMissionItem(id);
  },

  /**
   * Reorder mission items.
   */
  async reorderMissionItems(missionId: string, userId: string, itemIds: string[]) {
    const mission = await missionRepository.findMissionById(missionId);
    if (!mission) {
      throw new NotFoundError("Mission", missionId);
    }
    if (mission.userId !== userId) {
      throw new ForbiddenError("You do not have access to this mission");
    }

    return missionRepository.reorderMissionItems(missionId, itemIds);
  },

  // ─────────────────────────────────────────────────────────────
  // Scheduled Blocks
  // ─────────────────────────────────────────────────────────────

  /**
   * List scheduled blocks for a user.
   */
  async listScheduledBlocks(params: ListScheduledBlocksParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 50;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      missionRepository.findManyScheduledBlocks({
        userId: params.userId,
        missionId: params.missionId,
        from: params.from ? new Date(params.from) : undefined,
        to: params.to ? new Date(params.to) : undefined,
        status: params.status,
        skip,
        take: pageSize,
      }),
      missionRepository.countScheduledBlocks({
        userId: params.userId,
        missionId: params.missionId,
        status: params.status,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single scheduled block.
   */
  async getScheduledBlock(id: string, userId: string) {
    const block = await missionRepository.findScheduledBlockById(id);
    if (!block) {
      throw new NotFoundError("Scheduled Block", id);
    }
    if (block.userId !== userId) {
      throw new ForbiddenError("You do not have access to this scheduled block");
    }
    return block;
  },

  /**
   * Create a scheduled block.
   */
  async createScheduledBlock(params: CreateScheduledBlockParams) {
    const startTime = new Date(params.startTime);
    const endTime = new Date(params.endTime);

    if (endTime <= startTime) {
      throw new ValidationError("End time must be after start time");
    }

    // Verify mission access if missionId provided
    if (params.missionId) {
      const mission = await missionRepository.findMissionById(params.missionId);
      if (!mission) {
        throw new NotFoundError("Mission", params.missionId);
      }
      if (mission.userId !== params.userId) {
        throw new ForbiddenError("You do not have access to this mission");
      }
    }

    return missionRepository.createScheduledBlock({
      userId: params.userId,
      missionId: params.missionId,
      missionItemId: params.missionItemId,
      title: params.title,
      description: params.description,
      startTime,
      endTime,
      location: params.location,
      flexibility: params.flexibility,
    });
  },

  /**
   * Update a scheduled block.
   */
  async updateScheduledBlock(id: string, userId: string, params: UpdateScheduledBlockParams) {
    const block = await missionRepository.findScheduledBlockById(id);
    if (!block) {
      throw new NotFoundError("Scheduled Block", id);
    }
    if (block.userId !== userId) {
      throw new ForbiddenError("You do not have access to this scheduled block");
    }

    // Validate times if both are provided
    if (params.startTime && params.endTime) {
      const startTime = new Date(params.startTime);
      const endTime = new Date(params.endTime);
      if (endTime <= startTime) {
        throw new ValidationError("End time must be after start time");
      }
    }

    return missionRepository.updateScheduledBlock(id, {
      title: params.title,
      description: params.description,
      startTime: params.startTime ? new Date(params.startTime) : undefined,
      endTime: params.endTime ? new Date(params.endTime) : undefined,
      status: params.status,
      location: params.location,
      flexibility: params.flexibility,
    });
  },

  /**
   * Delete a scheduled block.
   */
  async deleteScheduledBlock(id: string, userId: string) {
    const block = await missionRepository.findScheduledBlockById(id);
    if (!block) {
      throw new NotFoundError("Scheduled Block", id);
    }
    if (block.userId !== userId) {
      throw new ForbiddenError("You do not have access to this scheduled block");
    }

    return missionRepository.deleteScheduledBlock(id);
  },

  /**
   * Get upcoming scheduled blocks for a user.
   */
  async getUpcomingBlocks(userId: string, limit?: number) {
    return missionRepository.getUpcomingBlocks(userId, limit ?? 5);
  },
};
