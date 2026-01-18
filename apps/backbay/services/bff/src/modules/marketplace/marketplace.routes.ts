import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import {
  AttestationSchema,
  DecryptGrantSchema,
  IncidentCreateSchema,
  IncidentIdParamSchema,
  IncidentVerifySchema,
  OfferListQuerySchema,
  OfferCreateSchema,
  OfferIdParamSchema,
  TaskClaimSchema,
  TaskCompleteSchema,
  TaskCreateSchema,
  TaskIdParamSchema,
  VerifierTasksQuerySchema,
} from "./marketplace.dto";
import { marketplaceService } from "./marketplace.service";

export const marketplaceRoutes = new Elysia({ name: "marketplace-routes", prefix: "/api/market" })
  .use(identityMiddleware)
  .get(
    "/offers",
    async ({ query }) => marketplaceService.listOffers(query.type),
    { query: OfferListQuerySchema, detail: { tags: ["marketplace"], summary: "List offers" } }
  )
  .post(
    "/offers",
    async ({ identity, body, set }) => {
      set.status = 201;
      return marketplaceService.createOffer(identity, body);
    },
    { body: OfferCreateSchema, detail: { tags: ["marketplace"], summary: "Create offer" } }
  )
  .get(
    "/offers/:offer_id",
    async ({ params }) => marketplaceService.getOffer(params.offer_id),
    { params: OfferIdParamSchema, detail: { tags: ["marketplace"], summary: "Get offer" } }
  )
  .post(
    "/tasks",
    async ({ identity, body, set }) => {
      set.status = 201;
      return marketplaceService.createTask(identity, body);
    },
    { body: TaskCreateSchema, detail: { tags: ["marketplace"], summary: "Create task" } }
  )
  .get(
    "/tasks/:task_id",
    async ({ params }) => marketplaceService.getTask(params.task_id),
    { params: TaskIdParamSchema, detail: { tags: ["marketplace"], summary: "Get task" } }
  )
  .post(
    "/tasks/:task_id/claim",
    async ({ params, body }) => marketplaceService.claimTask(params.task_id, body.claimer),
    { params: TaskIdParamSchema, body: TaskClaimSchema, detail: { tags: ["marketplace"], summary: "Claim task" } }
  )
  .post(
    "/tasks/:task_id/complete",
    async ({ params, body }) =>
      marketplaceService.completeTask(params.task_id, body),
    { params: TaskIdParamSchema, body: TaskCompleteSchema, detail: { tags: ["marketplace"], summary: "Complete task" } }
  )
  .get(
    "/verifier/tasks",
    async ({ query }) => marketplaceService.listVerifierTasks(query.status),
    { query: VerifierTasksQuerySchema, detail: { tags: ["marketplace"], summary: "List verifier tasks" } }
  )
  .post(
    "/verifier/tasks/:task_id/attest",
    async ({ identity, params, body }) =>
      marketplaceService.attestTask(params.task_id, body, identity.userId),
    { params: TaskIdParamSchema, body: AttestationSchema, detail: { tags: ["marketplace"], summary: "Attest task" } }
  )
  .post(
    "/incidents",
    async ({ identity, body, set }) => {
      set.status = 201;
      return marketplaceService.reportIncident(identity, body);
    },
    { body: IncidentCreateSchema, detail: { tags: ["marketplace"], summary: "Report incident" } }
  )
  .get(
    "/incidents/:incident_id",
    async ({ params }) => marketplaceService.getIncident(params.incident_id),
    { params: IncidentIdParamSchema, detail: { tags: ["marketplace"], summary: "Get incident" } }
  )
  .post(
    "/incidents/:incident_id/verify",
    async ({ identity, params, body }) =>
      marketplaceService.verifyIncident(params.incident_id, body, identity.userId),
    { params: IncidentIdParamSchema, body: IncidentVerifySchema, detail: { tags: ["marketplace"], summary: "Verify incident" } }
  )
  .post(
    "/incidents/:incident_id/decrypt-grant",
    async ({ params, body }) => marketplaceService.grantDecrypt(params.incident_id, body),
    { params: IncidentIdParamSchema, body: DecryptGrantSchema, detail: { tags: ["marketplace"], summary: "Grant decrypt access" } }
  );
