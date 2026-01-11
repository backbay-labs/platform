import type { CreditsState } from "@oos/contract";
import { db } from "./db";
import { guestLimits, userLimits, type CreditsLimits } from "./credits-config";
import { UsageLimitError } from "./errors";
import type { Identity } from "./identity";
import { logger } from "./logger";

export type UsageDeltas = {
  missions?: number;
  practiceQuestions?: number;
  agentMessages?: number;
  llmCalls?: number;
};

type UsageSnapshot = {
  missionsCreatedCount: number;
  practiceQuestionsCount: number;
  agentMessagesCount: number;
  llmCallsCount: number;
};

const zeroDeltas: Required<UsageDeltas> = {
  missions: 0,
  practiceQuestions: 0,
  agentMessages: 0,
  llmCalls: 0,
};

const pickLimits = (identity: Identity): CreditsLimits =>
  identity.kind === "guest" ? guestLimits : userLimits;

const toCreditsState = (
  usage: UsageSnapshot,
  limits: CreditsLimits
): CreditsState => ({
  missionsRemaining:
    limits.missions === null
      ? null
      : Math.max(limits.missions - usage.missionsCreatedCount, 0),
  questionsRemaining:
    limits.practiceQuestions === null
      ? null
      : Math.max(limits.practiceQuestions - usage.practiceQuestionsCount, 0),
  agentMessagesRemaining:
    limits.agentMessages === null
      ? null
      : Math.max(limits.agentMessages - usage.agentMessagesCount, 0),
});

const wouldExceed = (
  usage: UsageSnapshot,
  deltas: UsageDeltas,
  limits: CreditsLimits
): boolean => {
  const merged = { ...zeroDeltas, ...deltas };
  if (
    limits.missions !== null &&
    usage.missionsCreatedCount + merged.missions > limits.missions
  ) {
    return true;
  }
  if (
    limits.practiceQuestions !== null &&
    usage.practiceQuestionsCount + merged.practiceQuestions >
      limits.practiceQuestions
  ) {
    return true;
  }
  if (
    limits.agentMessages !== null &&
    usage.agentMessagesCount + merged.agentMessages > limits.agentMessages
  ) {
    return true;
  }
  if (
    limits.llmCalls !== null &&
    usage.llmCallsCount + merged.llmCalls > limits.llmCalls
  ) {
    return true;
  }
  return false;
};

export async function getOrCreateUsageCounter(userId: string) {
  return db.usageCounter.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function getCreditsState(identity: Identity): Promise<CreditsState> {
  const usage = await getOrCreateUsageCounter(identity.userId);
  const limits = pickLimits(identity);
  return toCreditsState(usage, limits);
}

export async function incrementUsage(
  userId: string,
  deltas: UsageDeltas = {}
): Promise<UsageSnapshot> {
  const merged = { ...zeroDeltas, ...deltas };
  return db.usageCounter.upsert({
    where: { userId },
    create: {
      userId,
      missionsCreatedCount: merged.missions,
      practiceQuestionsCount: merged.practiceQuestions,
      agentMessagesCount: merged.agentMessages,
      llmCallsCount: merged.llmCalls,
    },
    update: {
      missionsCreatedCount: { increment: merged.missions },
      practiceQuestionsCount: { increment: merged.practiceQuestions },
      agentMessagesCount: { increment: merged.agentMessages },
      llmCallsCount: { increment: merged.llmCalls },
    },
  });
}

export async function consumeUsage(
  identity: Identity,
  deltas: UsageDeltas = {}
): Promise<CreditsState> {
  const limits = pickLimits(identity);
  const merged = { ...zeroDeltas, ...deltas };

  const credits = await db.$transaction(async (tx) => {
    const usage = await tx.usageCounter.upsert({
      where: { userId: identity.userId },
      update: {},
      create: { userId: identity.userId },
    });

    if (wouldExceed(usage, merged, limits)) {
      const remaining = toCreditsState(usage, limits);
      throw new UsageLimitError("Credits exhausted", { credits: remaining });
    }

    const updated = await tx.usageCounter.update({
      where: { userId: identity.userId },
      data: {
        missionsCreatedCount: { increment: merged.missions },
        practiceQuestionsCount: { increment: merged.practiceQuestions },
        agentMessagesCount: { increment: merged.agentMessages },
        llmCallsCount: { increment: merged.llmCalls },
      },
    });

    return toCreditsState(updated, limits);
  });

  logger.debug(
    `Usage consumed: userId=${identity.userId} kind=${identity.kind} deltas=${JSON.stringify(merged)} credits=${JSON.stringify(credits)}`
  );

  return credits;
}

