import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { requireIngest } from "../../core/ingest";
import { NotFoundError } from "../../core/errors";
import { success } from "../../core/types";
import {
  AttestReceiptSchema,
  CreateDisputeSchema,
  IngestReceiptSchema,
  PublishReceiptSchema,
  ReceiptIdParamSchema,
  ReceiptsQuerySchema,
} from "./verify.dto";
import { verifyService } from "./verify.service";

export const verifyRoutes = new Elysia({ name: "verify-routes", prefix: "/verify" })
  .use(identityMiddleware)
  .get(
    "/receipts",
    async ({ query }) =>
      success(
        await verifyService.listReceipts({
          status: query.status,
          node_id: query.node_id,
          job_id: query.job_id,
          limit: query.limit,
        })
      ),
    { query: ReceiptsQuerySchema, detail: { tags: ["verify"], summary: "List receipts" } }
  )
  .get(
    "/receipts/:id",
    async ({ params }) => {
      const receipt = await verifyService.getReceipt(params.id);
      if (!receipt) throw new NotFoundError("Receipt", params.id);
      return success(receipt);
    },
    { params: ReceiptIdParamSchema, detail: { tags: ["verify"], summary: "Get receipt" } }
  )
  .get(
    "/disputes",
    async () => success(await verifyService.listDisputes()),
    { detail: { tags: ["verify"], summary: "List disputes" } }
  )
  .post(
    "/disputes",
    async ({ body }) => success(await verifyService.createDispute(body)),
    { body: CreateDisputeSchema, detail: { tags: ["verify"], summary: "Open dispute" } }
  )
  .use(requireIngest)
  .post(
    "/publish",
    async ({ body }) => success(await verifyService.publishReceipt(body.receipt_id)),
    { body: PublishReceiptSchema, detail: { tags: ["verify"], summary: "Publish receipt via Membrane (IPFS + EAS)" } }
  )
  .post(
    "/attest",
    async ({ body }) => success(await verifyService.attestReceipt(body.receipt_id, body.cid)),
    { body: AttestReceiptSchema, detail: { tags: ["verify"], summary: "Attest receipt via Membrane (EAS)" } }
  )
  .post(
    "/receipts/ingest",
    async ({ body }) => success(await verifyService.ingestReceipt(body)),
    { body: IngestReceiptSchema, detail: { tags: ["verify"], summary: "Ingest receipt (kernel)" } }
  );
