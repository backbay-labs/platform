/**
 * Module router aggregator.
 */
import { Elysia } from "elysia";
import { liveRoutes } from "../modules/live/live.routes";
import { meRoutes } from "../modules/me/me.routes";
import { nodesRoutes } from "../modules/nodes/nodes.routes";
import { opsRoutes } from "../modules/ops/ops.routes";
import { streamRoutes } from "../modules/stream";
import { systemRoutes } from "../modules/system/system.routes";
import { verifyRoutes } from "../modules/verify/verify.routes";
import { vaultRoutes } from "../modules/vault/vault.routes";

// Creator Suite modules
import { workspacesRoutes } from "../modules/workspaces/workspaces.routes";
import { projectsRoutes, workspaceProjectsRoutes } from "../modules/projects/projects.routes";
import { artifactsRoutes, projectArtifactsRoutes } from "../modules/artifacts/artifacts.routes";
import { runsRoutes, projectRunsRoutes } from "../modules/runs/runs.routes";
import { listingsRoutes } from "../modules/listings/listings.routes";
import { agentsRoutes } from "../modules/agents/agents.routes";
import { consecrateRoutes } from "../modules/consecrate/consecrate.routes";
import { collaborationRoutes } from "../modules/collaboration/collaboration.routes";
import { jobsRoutes } from "../modules/jobs/jobs.routes";
import { terminalRoutes } from "../modules/terminal/terminal.routes";
import { agentRoutes } from "../modules/agent/agent.routes";
import { avatarRoutes } from "../modules/avatar/avatar.routes";

// Providence marketplace
import { providenceRoutes } from "../modules/providence/providence.routes";

// Market data (Atlas)
import { marketRoutes } from "../modules/market/market.routes";

// Industry management (Terminal)
import { industryRoutes } from "../modules/industry/industry.routes";

// BAIA Epoch Engine
import { epochRoutes } from "../modules/epoch/epoch.routes";

// BAIA Living Sigil Network
import { sigilsRoutes } from "../modules/sigils/sigils.routes";
import { synchronicityRoutes } from "../modules/synchronicity/synchronicity.routes";
import { ritualsRoutes } from "../modules/rituals/rituals.routes";
import { interpretationRoutes } from "../modules/interpretation/interpretation.routes";

// NPC.tv – External agent channel streaming
import { npctvRoutes } from "../modules/npctv/npctv.routes";

export const moduleRoutes = new Elysia({
  name: "module-routes",
  prefix: "/api/v1",
})
  .use(systemRoutes)
  .use(meRoutes)
  .use(liveRoutes)
  .use(nodesRoutes)
  .use(opsRoutes)
  .use(verifyRoutes)
  .use(streamRoutes)
  // Creator Suite routes
  .use(workspacesRoutes)
  .use(projectsRoutes)
  .use(workspaceProjectsRoutes)
  .use(artifactsRoutes)
  .use(projectArtifactsRoutes)
  .use(runsRoutes)
  .use(projectRunsRoutes)
  .use(listingsRoutes)
  .use(agentsRoutes)
  .use(consecrateRoutes)
  .use(collaborationRoutes)
  .use(jobsRoutes)
  .use(terminalRoutes)
  .use(agentRoutes)
  // Avatar motion streaming
  .use(avatarRoutes)
  // Providence marketplace
  .use(providenceRoutes)
  // Market data (Atlas Production Desk)
  .use(marketRoutes)
  // Industry management (Terminal)
  .use(industryRoutes)
  .use(vaultRoutes)
  // BAIA Epoch Engine
  .use(epochRoutes)
  // BAIA Living Sigil Network
  .use(sigilsRoutes)
  .use(synchronicityRoutes)
  .use(ritualsRoutes)
  .use(interpretationRoutes)
  // NPC.tv agent channel streaming
  .use(npctvRoutes);
