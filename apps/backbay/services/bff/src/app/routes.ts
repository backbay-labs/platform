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

// Providence marketplace
import { providenceRoutes } from "../modules/providence/providence.routes";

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
  // Providence marketplace
  .use(providenceRoutes)
  .use(vaultRoutes);
