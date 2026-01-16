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
  .use(streamRoutes);
