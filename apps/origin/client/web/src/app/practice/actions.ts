"use server";

import { api } from "@/lib/server-api";
import type {
  PracticeSession,
  Answer,
  StartSessionRequest,
  SubmitAnswerRequest,
  PaginatedResponse,
} from "@backbay/contract";

export async function listSessions(query?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResponse<PracticeSession>> {
  const client = api();
  return client.practice.sessions.list(query);
}

export async function getSession(id: string): Promise<PracticeSession> {
  const client = api();
  return client.practice.sessions.get(id);
}

export async function startSession(
  request: StartSessionRequest
): Promise<PracticeSession> {
  const client = api();
  return client.practice.sessions.start(request);
}

export async function completeSession(id: string): Promise<PracticeSession> {
  const client = api();
  return client.practice.sessions.complete(id);
}

export async function abandonSession(id: string): Promise<PracticeSession> {
  const client = api();
  return client.practice.sessions.abandon(id);
}

export async function submitAnswer(
  sessionId: string,
  answer: SubmitAnswerRequest
): Promise<Answer> {
  const client = api();
  return client.practice.answers.submit(sessionId, answer);
}

