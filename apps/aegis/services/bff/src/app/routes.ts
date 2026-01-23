/**
 * Module router aggregator.
 * Mounts all domain module routes under /api/v1.
 */
import { Elysia } from "elysia";

// Module routers
import { systemRoutes } from "../modules/system/system.routes";
import { authRoutes } from "../modules/auth/auth.routes";
import { meRoutes } from "../modules/me/me.routes";
import { userRoutes } from "../modules/user/user.routes";
import { contentRoutes } from "../modules/content/content.routes";
import {
  missionRoutes,
  missionItemRoutes,
  scheduleRoutes,
} from "../modules/mission/mission.routes";
import { practiceRoutes } from "../modules/practice/practice.routes";
import { progressRoutes } from "../modules/progress/progress.routes";
import { agentRoutes } from "../modules/agent/agent.routes";
import { notesRoutes } from "../modules/notes/notes.routes";
import { agentUiRoutes } from "../modules/agent_ui/agent_ui.routes";
import { cyntraRoutes } from "../modules/cyntra/cyntra.routes";
import { kernelRoutes } from "../modules/kernel/kernel.routes";

/**
 * All module routes mounted under /api/v1.
 */
export const moduleRoutes = new Elysia({
  name: "module-routes",
  prefix: "/api/v1",
})
  // System module (health, metrics, websocket)
  .use(systemRoutes)
  // Auth module
  .use(authRoutes)
  // Identity / me module
  .use(meRoutes)
  // User module
  .use(userRoutes)
  // Content module (domains, topics, objectives, questions, resources)
  .use(contentRoutes)
  // Mission module (study plans, mission items)
  .use(missionRoutes)
  // Mission items (standalone operations)
  .use(missionItemRoutes)
  // Schedule module (scheduled blocks)
  .use(scheduleRoutes)
  // Practice module (sessions, answers, events)
  .use(practiceRoutes)
  // Progress module (metrics, streaks, milestones)
  .use(progressRoutes)
  // Agent module (conversations, messages, recommendations)
  .use(agentRoutes)
  // Agent UI (AG-UI) module (SSE streams)
  .use(agentUiRoutes)
  // Notes module (PKM, wiki-links, backlinks)
  .use(notesRoutes)
  // Cyntra module (projects, sync, fab worlds)
  .use(cyntraRoutes)
  // Kernel bridge routes
  .use(kernelRoutes);
