import { t } from "elysia";

export const ReceiptIdParamSchema = t.Object({ id: t.String() });

export const ReceiptStatusSchema = t.Union([
  t.Literal("pending"),
  t.Literal("passed"),
  t.Literal("failed"),
]);

export const ReceiptsQuerySchema = t.Object({
  status: t.Optional(ReceiptStatusSchema),
  node_id: t.Optional(t.String()),
  job_id: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 500 })),
});

export const PolicyVerificationSchema = t.Object({
  policy_id: t.String(),
  verified: t.Boolean(),
});

export const GateOutcomeSchema = t.Object({
  gate_name: t.String(),
  result: t.Union([t.Literal("pass"), t.Literal("fail")]),
  score: t.Optional(t.Union([t.Number(), t.String()])),
  threshold: t.Optional(t.Union([t.Number(), t.String()])),
});

export const AnchorSchema = t.Object({
  provider: t.Union([t.Literal("ipfs"), t.Literal("arweave")]),
  uri: t.String(),
  anchored_at: t.String(),
});

export const ReceiptHashesSchema = t.Object({
  input: t.String(),
  output: t.String(),
  proof: t.String(),
});

export const IngestReceiptSchema = t.Object({
  id: t.String(),
  job_id: t.String(),
  node_id: t.String(),
  status: ReceiptStatusSchema,
  created_at: t.String(),
  hashes: ReceiptHashesSchema,
  policies: t.Array(PolicyVerificationSchema),
  gates: t.Array(GateOutcomeSchema),
  anchors: t.Array(AnchorSchema),
  receipt_hash: t.Optional(t.String()),
  bundle_uri: t.Optional(t.String()),
  ipfs_cid: t.Optional(t.String()),
  eas_uid: t.Optional(t.String()),
  canonical: t.Optional(t.Any()),
});

export const PublishReceiptSchema = t.Object({
  receipt_id: t.String(),
});

export const AttestReceiptSchema = t.Object({
  receipt_id: t.String(),
  cid: t.Optional(t.String()),
});

export const CreateDisputeSchema = t.Object({
  id: t.Optional(t.String()),
  receipt_id: t.String(),
  reason: t.String(),
});
