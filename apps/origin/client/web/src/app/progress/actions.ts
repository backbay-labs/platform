"use server";

import { api } from "@/lib/server-api";
import type {
  ProgressOverview,
  DomainProgress,
  ObjectiveProgress,
  StreaksResponse,
  Milestone,
} from "@backbay/contract";

export async function getProgressOverview(): Promise<ProgressOverview> {
  const client = api();
  return client.progress.overview.get();
}

export async function getDomainProgress(): Promise<DomainProgress[]> {
  const client = api();
  return client.progress.domains.list();
}

export async function getObjectiveProgress(query?: {
  domainId?: string;
}): Promise<ObjectiveProgress[]> {
  const client = api();
  return client.progress.objectives.list(query);
}

export async function getStreaks(): Promise<StreaksResponse> {
  const client = api();
  return client.progress.streaks.get();
}

export async function getMilestones(): Promise<Milestone[]> {
  const client = api();
  return client.progress.milestones.list();
}

