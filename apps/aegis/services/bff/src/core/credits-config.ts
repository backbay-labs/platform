import { env } from "../lib/env";

export type CreditsLimits = {
  missions: number | null;
  practiceQuestions: number | null;
  agentMessages: number | null;
  llmCalls: number | null;
};

const normalize = (value?: number): number | null =>
  value === undefined ? null : value;

export const guestLimits: CreditsLimits = {
  missions: normalize(env.GUEST_MAX_MISSIONS),
  practiceQuestions: normalize(env.GUEST_MAX_PRACTICE_QUESTIONS),
  agentMessages: normalize(env.GUEST_MAX_AGENT_MESSAGES),
  llmCalls: normalize(env.GUEST_MAX_LLM_CALLS),
};

export const userLimits: CreditsLimits = {
  missions: normalize(env.USER_MAX_MISSIONS),
  practiceQuestions: normalize(env.USER_MAX_PRACTICE_QUESTIONS),
  agentMessages: normalize(env.USER_MAX_AGENT_MESSAGES),
  llmCalls: normalize(env.USER_MAX_LLM_CALLS),
};

