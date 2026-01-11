/**
 * Mission module repository.
 * Data access layer for missions (study plans), items, and scheduling.
 */
import type { Prisma } from "../../generated/client";
import { db } from "../../core/db";

interface FindMissionsParams {
  userId: string;
  status?: string;
  skip?: number;
  take?: number;
}

interface FindMissionItemsParams {
  missionId: string;
  status?: string;
  skip?: number;
  take?: number;
}

interface FindScheduledBlocksParams {
  userId: string;
  missionId?: string;
  from?: Date;
  to?: Date;
  status?: string;
  skip?: number;
  take?: number;
}

interface CreateMissionParams {
  userId: string;
  title: string;
  description?: string;
  startDate: Date;
  endDate?: Date;
  mode?: string;
  season?: string;
  priority?: string;
  domainIds: string[];
  objectiveIds: string[];
}

interface CreateMissionItemParams {
  missionId: string;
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

interface CreateScheduledBlockParams {
  userId: string;
  missionId?: string;
  missionItemId?: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  location?: string;
  flexibility?: string;
}

export const missionRepository = {
  // ─────────────────────────────────────────────────────────────
  // Missions (StudyPlan)
  // ─────────────────────────────────────────────────────────────

  async findMissionById(id: string) {
    return db.studyPlan.findUnique({
      where: { id },
      include: {
        sessions: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        missionItems: {
          orderBy: { orderIndex: "asc" },
        },
        scheduledBlocks: {
          orderBy: { startTime: "asc" },
        },
        planDomains: {
          include: { domain: true },
        },
        planObjectives: {
          include: { objective: true },
        },
      },
    });
  },

  async findManyMissions(params: FindMissionsParams) {
    const where: Prisma.StudyPlanWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }

    return db.studyPlan.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            missionItems: true,
            sessions: true,
          },
        },
        planDomains: {
          include: {
            domain: { select: { id: true, name: true, color: true } },
          },
        },
      },
    });
  },

  async countMissions(params: { userId: string; status?: string }) {
    const where: Prisma.StudyPlanWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }

    return db.studyPlan.count({ where });
  },

  async createMission(params: CreateMissionParams) {
    return db.studyPlan.create({
      data: {
        userId: params.userId,
        title: params.title,
        description: params.description,
        startDate: params.startDate,
        endDate: params.endDate,
        mode: params.mode,
        season: params.season,
        priority: params.priority,
        // Legacy fields for backwards compatibility
        domainIds: params.domainIds,
        objectiveIds: params.objectiveIds,
        status: "active",
        // Create normalized links
        planDomains:
          params.domainIds.length > 0
            ? {
                create: params.domainIds.map((domainId, index) => ({
                  domainId,
                  priority: index,
                })),
              }
            : undefined,
        planObjectives:
          params.objectiveIds.length > 0
            ? {
                create: params.objectiveIds.map((objectiveId, index) => ({
                  objectiveId,
                  priority: index,
                })),
              }
            : undefined,
      },
      include: {
        planDomains: { include: { domain: true } },
        planObjectives: { include: { objective: true } },
      },
    });
  },

  async updateMission(id: string, data: Prisma.StudyPlanUpdateInput) {
    return db.studyPlan.update({
      where: { id },
      data,
      include: {
        planDomains: { include: { domain: true } },
        planObjectives: { include: { objective: true } },
      },
    });
  },

  async deleteMission(id: string) {
    return db.studyPlan.delete({ where: { id } });
  },

  async duplicateMission(id: string, userId: string, newTitle: string) {
    const original = await db.studyPlan.findUnique({
      where: { id },
      include: {
        missionItems: true,
        planDomains: true,
        planObjectives: true,
      },
    });

    if (!original) return null;

    return db.studyPlan.create({
      data: {
        userId,
        title: newTitle,
        description: original.description,
        startDate: new Date(),
        mode: original.mode,
        season: original.season,
        priority: original.priority,
        domainIds: original.domainIds,
        objectiveIds: original.objectiveIds,
        status: "active",
        missionItems: {
          create: original.missionItems.map((item) => ({
            type: item.type,
            title: item.title,
            description: item.description,
            orderIndex: item.orderIndex,
            phase: item.phase,
            estimatedMinutes: item.estimatedMinutes,
            isRequired: item.isRequired,
            topicId: item.topicId,
            objectiveId: item.objectiveId,
            status: "PENDING",
          })),
        },
        planDomains: {
          create: original.planDomains.map((pd) => ({
            domainId: pd.domainId,
            priority: pd.priority,
          })),
        },
        planObjectives: {
          create: original.planObjectives.map((po) => ({
            objectiveId: po.objectiveId,
            priority: po.priority,
            targetMastery: po.targetMastery,
          })),
        },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Mission Items (v2)
  // ─────────────────────────────────────────────────────────────

  async findMissionItemById(id: string) {
    return db.missionItem.findUnique({
      where: { id },
      include: {
        mission: true,
        scheduledBlocks: true,
        practiceSessions: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });
  },

  async findManyMissionItems(params: FindMissionItemsParams) {
    const where: Prisma.MissionItemWhereInput = {
      missionId: params.missionId,
    };

    if (params.status) {
      where.status = params.status;
    }

    return db.missionItem.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { orderIndex: "asc" },
    });
  },

  async countMissionItems(params: { missionId: string; status?: string }) {
    const where: Prisma.MissionItemWhereInput = {
      missionId: params.missionId,
    };

    if (params.status) {
      where.status = params.status;
    }

    return db.missionItem.count({ where });
  },

  async createMissionItem(params: CreateMissionItemParams) {
    // Get the current max orderIndex if not provided
    let orderIndex = params.orderIndex;
    if (orderIndex === undefined) {
      const maxItem = await db.missionItem.findFirst({
        where: { missionId: params.missionId },
        orderBy: { orderIndex: "desc" },
        select: { orderIndex: true },
      });
      orderIndex = (maxItem?.orderIndex ?? -1) + 1;
    }

    return db.missionItem.create({
      data: {
        missionId: params.missionId,
        type: params.type,
        title: params.title,
        description: params.description,
        orderIndex,
        phase: params.phase,
        estimatedMinutes: params.estimatedMinutes,
        isRequired: params.isRequired ?? true,
        topicId: params.topicId,
        objectiveId: params.objectiveId,
        status: "PENDING",
      },
    });
  },

  async updateMissionItem(id: string, data: Prisma.MissionItemUpdateInput) {
    return db.missionItem.update({
      where: { id },
      data,
    });
  },

  async deleteMissionItem(id: string) {
    return db.missionItem.delete({ where: { id } });
  },

  async reorderMissionItems(missionId: string, itemIds: string[]) {
    // Update orderIndex for each item
    const updates = itemIds.map((id, index) =>
      db.missionItem.update({
        where: { id },
        data: { orderIndex: index },
      })
    );

    return db.$transaction(updates);
  },

  // ─────────────────────────────────────────────────────────────
  // Scheduled Blocks (v2)
  // ─────────────────────────────────────────────────────────────

  async findScheduledBlockById(id: string) {
    return db.scheduledBlock.findUnique({
      where: { id },
      include: {
        mission: true,
        missionItem: true,
        practiceSessions: true,
      },
    });
  },

  async findManyScheduledBlocks(params: FindScheduledBlocksParams) {
    const where: Prisma.ScheduledBlockWhereInput = {
      userId: params.userId,
    };

    if (params.missionId) {
      where.missionId = params.missionId;
    }
    if (params.status) {
      where.status = params.status;
    }
    if (params.from || params.to) {
      where.startTime = {};
      if (params.from) {
        where.startTime.gte = params.from;
      }
      if (params.to) {
        where.startTime.lte = params.to;
      }
    }

    return db.scheduledBlock.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { startTime: "asc" },
      include: {
        mission: { select: { id: true, title: true } },
        missionItem: { select: { id: true, title: true, type: true } },
      },
    });
  },

  async countScheduledBlocks(params: {
    userId: string;
    missionId?: string;
    status?: string;
  }) {
    const where: Prisma.ScheduledBlockWhereInput = {
      userId: params.userId,
    };

    if (params.missionId) {
      where.missionId = params.missionId;
    }
    if (params.status) {
      where.status = params.status;
    }

    return db.scheduledBlock.count({ where });
  },

  async createScheduledBlock(params: CreateScheduledBlockParams) {
    return db.scheduledBlock.create({
      data: {
        userId: params.userId,
        missionId: params.missionId,
        missionItemId: params.missionItemId,
        title: params.title,
        description: params.description,
        startTime: params.startTime,
        endTime: params.endTime,
        location: params.location,
        flexibility: params.flexibility,
        status: "PLANNED",
      },
      include: {
        mission: { select: { id: true, title: true } },
        missionItem: { select: { id: true, title: true, type: true } },
      },
    });
  },

  async updateScheduledBlock(
    id: string,
    data: Prisma.ScheduledBlockUpdateInput
  ) {
    return db.scheduledBlock.update({
      where: { id },
      data,
      include: {
        mission: { select: { id: true, title: true } },
        missionItem: { select: { id: true, title: true, type: true } },
      },
    });
  },

  async deleteScheduledBlock(id: string) {
    return db.scheduledBlock.delete({ where: { id } });
  },

  async getUpcomingBlocks(userId: string, limit: number = 5) {
    return db.scheduledBlock.findMany({
      where: {
        userId,
        status: "PLANNED",
        startTime: { gte: new Date() },
      },
      orderBy: { startTime: "asc" },
      take: limit,
      include: {
        mission: { select: { id: true, title: true } },
        missionItem: { select: { id: true, title: true, type: true } },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Plan Domains / Plan Objectives (v2 normalized links)
  // ─────────────────────────────────────────────────────────────

  async addDomainToMission(
    missionId: string,
    domainId: string,
    priority?: number
  ) {
    return db.planDomain.create({
      data: {
        planId: missionId,
        domainId,
        priority,
      },
      include: { domain: true },
    });
  },

  async removeDomainFromMission(missionId: string, domainId: string) {
    return db.planDomain.delete({
      where: {
        planId_domainId: { planId: missionId, domainId },
      },
    });
  },

  async addObjectiveToMission(
    missionId: string,
    objectiveId: string,
    priority?: number,
    targetMastery?: number
  ) {
    return db.planObjective.create({
      data: {
        planId: missionId,
        objectiveId,
        priority,
        targetMastery,
      },
      include: { objective: true },
    });
  },

  async removeObjectiveFromMission(missionId: string, objectiveId: string) {
    return db.planObjective.delete({
      where: {
        planId_objectiveId: { planId: missionId, objectiveId },
      },
    });
  },
};
