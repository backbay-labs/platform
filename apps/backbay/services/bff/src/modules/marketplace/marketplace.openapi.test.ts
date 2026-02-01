import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import Ajv from "ajv";
import YAML from "yaml";
import { findRepoRoot } from "../../lib/paths";
import { createApp } from "../../app";

type OpenAPISpec = {
  paths: Record<string, Record<string, unknown>>;
  components?: {
    schemas?: Record<string, unknown>;
  };
};

function loadSpec(): OpenAPISpec {
  const repoRoot = findRepoRoot();
  const specPath = path.join(repoRoot, "docs", "specs", "openapi", "aegis-marketplace.yaml");
  const raw = fs.readFileSync(specPath, "utf8");
  return YAML.parse(raw) as OpenAPISpec;
}

function deref(schema: any, spec: OpenAPISpec, seen = new Set<any>()): any {
  if (!schema || typeof schema !== "object") return schema;
  if (seen.has(schema)) return schema;
  seen.add(schema);

  if (typeof schema.$ref === "string") {
    const ref = schema.$ref as string;
    const prefix = "#/components/schemas/";
    if (!ref.startsWith(prefix)) throw new Error(`Unsupported $ref: ${ref}`);
    const name = ref.slice(prefix.length);
    const target = spec.components?.schemas?.[name];
    if (!target) throw new Error(`Missing schema: ${name}`);
    return deref(target, spec, seen);
  }

  if (schema.type === "array" && schema.items) {
    return { ...schema, items: deref(schema.items, spec, seen) };
  }

  if (schema.type === "object" || schema.properties) {
    const props = schema.properties ?? {};
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
      next[key] = deref(value, spec, seen);
    }
    return { ...schema, properties: next };
  }

  return schema;
}

function responseSchema(spec: OpenAPISpec, p: string, method: string, status: string): any {
  const pathItem = (spec.paths as any)[p];
  if (!pathItem) throw new Error(`Missing path: ${p}`);
  const op = pathItem[method.toLowerCase()];
  if (!op) throw new Error(`Missing operation: ${method} ${p}`);
  const res = op.responses?.[status];
  if (!res) throw new Error(`Missing response: ${status} ${method} ${p}`);
  const schema = res.content?.["application/json"]?.schema;
  if (!schema) throw new Error(`Missing response schema: ${status} ${method} ${p}`);
  return deref(schema, spec);
}

describe("Aegis Marketplace OpenAPI contract (/api/market/*)", () => {
  const spec = loadSpec();
  const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
  const app = createApp();

  async function requestJson(pathname: string, init?: RequestInit): Promise<{ res: Response; json: any }> {
    const url = new URL(pathname, "http://localhost");
    const res = await app.handle(new Request(url, init));
    const json = await res.json();
    return { res, json };
  }

  it("implements offers/tasks/verifier/incidents endpoints", async () => {
    // Offers: create
    const offerCreateBody = {
      offer_type: "builder",
      price_model: "fixed",
      price: 100,
      sla_latency_seconds: 30,
      max_runtime_seconds: 3600,
      policy_hashes_allowed: ["POL-001"],
    };
    const offerCreated = await requestJson("/api/market/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(offerCreateBody),
    });

    expect(offerCreated.res.status).toBe(201);
    const offerSchema = responseSchema(spec, "/api/market/offers", "post", "201");
    const validateOffer = ajv.compile(offerSchema);
    expect(validateOffer(offerCreated.json)).toBe(true);

    const offerId = offerCreated.json.offer_id as string;
    expect(typeof offerId).toBe("string");

    // Offers: list
    const offersListed = await requestJson("/api/market/offers", { method: "GET" });
    expect(offersListed.res.status).toBe(200);
    const offersSchema = responseSchema(spec, "/api/market/offers", "get", "200");
    const validateOffers = ajv.compile(offersSchema);
    expect(validateOffers(offersListed.json)).toBe(true);

    // Offers: get
    const offerFetched = await requestJson(`/api/market/offers/${encodeURIComponent(offerId)}`, { method: "GET" });
    expect(offerFetched.res.status).toBe(200);
    expect(validateOffer(offerFetched.json)).toBe(true);

    // Tasks: create
    const taskCreateBody = {
      offer_id: offerId,
      manifest_hash: "0x" + "a".repeat(64),
      policy_hash: "0x" + "b".repeat(64),
      deadline_ts: Math.floor(Date.now() / 1000) + 3600,
      escrow_amount: 1,
      verifier_quorum: 2,
    };
    const taskCreated = await requestJson("/api/market/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(taskCreateBody),
    });
    expect(taskCreated.res.status).toBe(201);
    const taskSchema = responseSchema(spec, "/api/market/tasks", "post", "201");
    const validateTask = ajv.compile(taskSchema);
    expect(validateTask(taskCreated.json)).toBe(true);
    const taskId = taskCreated.json.task_id as string;

    // Tasks: get
    const taskFetched = await requestJson(`/api/market/tasks/${encodeURIComponent(taskId)}`, { method: "GET" });
    expect(taskFetched.res.status).toBe(200);
    expect(validateTask(taskFetched.json)).toBe(true);

    // Tasks: claim
    const taskClaimed = await requestJson(`/api/market/tasks/${encodeURIComponent(taskId)}/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claimer: "NODE-001" }),
    });
    expect(taskClaimed.res.status).toBe(200);
    const taskClaimSchema = responseSchema(spec, "/api/market/tasks/{task_id}/claim", "post", "200");
    expect(ajv.compile(taskClaimSchema)(taskClaimed.json)).toBe(true);

    // Tasks: complete
    const taskCompleted = await requestJson(`/api/market/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receipt_hash: "0x" + "c".repeat(64), bundle_uri: "ipfs://bafy..." }),
    });
    expect(taskCompleted.res.status).toBe(200);
    const taskCompleteSchema = responseSchema(spec, "/api/market/tasks/{task_id}/complete", "post", "200");
    expect(ajv.compile(taskCompleteSchema)(taskCompleted.json)).toBe(true);

    // Verifier: list completed tasks
    const verifierTasks = await requestJson("/api/market/verifier/tasks?status=completed", { method: "GET" });
    expect(verifierTasks.res.status).toBe(200);
    const verifierListSchema = responseSchema(spec, "/api/market/verifier/tasks", "get", "200");
    expect(ajv.compile(verifierListSchema)(verifierTasks.json)).toBe(true);

    // Verifier: attest
    const attested = await requestJson(`/api/market/verifier/tasks/${encodeURIComponent(taskId)}/attest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verdict: "approve", signature: "sig", proof_pointer: "ipfs://proof" }),
    });
    expect(attested.res.status).toBe(200);
    const attestationSchema = responseSchema(spec, "/api/market/verifier/tasks/{task_id}/attest", "post", "200");
    expect(ajv.compile(attestationSchema)(attested.json)).toBe(true);

    // Incidents: create
    const incidentCreated = await requestJson("/api/market/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        severity: "medium",
        category: "policy_violation",
        bundle_hash: "0x" + "d".repeat(64),
        bundle_uri: "ipfs://bafy-incident",
        bounty: 10,
      }),
    });
    expect(incidentCreated.res.status).toBe(201);
    const incidentSchema = responseSchema(spec, "/api/market/incidents", "post", "201");
    const validateIncident = ajv.compile(incidentSchema);
    expect(validateIncident(incidentCreated.json)).toBe(true);

    const incidentId = incidentCreated.json.incident_id as string;

    // Incidents: get
    const incidentFetched = await requestJson(`/api/market/incidents/${encodeURIComponent(incidentId)}`, { method: "GET" });
    expect(incidentFetched.res.status).toBe(200);
    const incidentGetSchema = responseSchema(spec, "/api/market/incidents/{incident_id}", "get", "200");
    expect(ajv.compile(incidentGetSchema)(incidentFetched.json)).toBe(true);

    // Incidents: verify
    const incidentVerified = await requestJson(`/api/market/incidents/${encodeURIComponent(incidentId)}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verdict: "confirm", notes: "confirmed" }),
    });
    expect(incidentVerified.res.status).toBe(200);
    const incidentVerifySchema = responseSchema(spec, "/api/market/incidents/{incident_id}/verify", "post", "200");
    expect(ajv.compile(incidentVerifySchema)(incidentVerified.json)).toBe(true);

    // Incidents: decrypt grant
    const incidentGranted = await requestJson(`/api/market/incidents/${encodeURIComponent(incidentId)}/decrypt-grant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: "0x" + "1".repeat(40), expires_at: Math.floor(Date.now() / 1000) + 3600 }),
    });
    expect(incidentGranted.res.status).toBe(200);
    const incidentGrantSchema = responseSchema(spec, "/api/market/incidents/{incident_id}/decrypt-grant", "post", "200");
    expect(ajv.compile(incidentGrantSchema)(incidentGranted.json)).toBe(true);
  });
});
