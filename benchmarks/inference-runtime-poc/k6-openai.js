import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const baseUrl = __ENV.OPENAI_BASE_URL;
if (!baseUrl) {
  throw new Error("OPENAI_BASE_URL is required");
}

const apiKey = __ENV.OPENAI_API_KEY || "";
const path = __ENV.OPENAI_PATH || "/v1/chat/completions";
const payloadFile = __ENV.PAYLOAD_FILE || "payloads/chat-short.json";
const payload = JSON.parse(open(payloadFile));
const model = __ENV.MODEL;
if (model) {
  payload.model = model;
}
const tenantId = __ENV.TENANT_ID || "";
const timeout = __ENV.TIMEOUT || "120s";
const sleepSeconds = parseFloat(__ENV.SLEEP_SECONDS || "1");

export const options = {
  vus: parseInt(__ENV.VUS || "10", 10),
  duration: __ENV.DURATION || "1m",
};

const e2eLatencyMs = new Trend("e2e_latency_ms");
const okRate = new Rate("ok_rate");

export default function () {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (tenantId) {
    headers["x-tenant-id"] = tenantId;
  }

  const res = http.post(`${baseUrl}${path}`, JSON.stringify(payload), {
    headers,
    timeout,
  });

  e2eLatencyMs.add(res.timings.duration);
  okRate.add(res.status >= 200 && res.status < 300);
  check(res, { "status ok": (r) => r.status >= 200 && r.status < 300 });
  if (sleepSeconds > 0) {
    sleep(sleepSeconds);
  }
}
