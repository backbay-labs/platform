import autocannon from 'autocannon';

const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const DURATION = Number(process.env.DURATION || 15);
const CONNECTIONS = Number(process.env.CONNECTIONS || 12);
const PIPELINING = Number(process.env.PIPELINING || 1);
const AUTH_TOKEN = process.env.AUTH_TOKEN || null;
const REALM_ID = process.env.REALM_ID || null;

const headers = AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {};

const scenarios = [
  {
    name: 'vault-realms',
    url: `${API_BASE}/api/v1/vault/realms`,
    method: 'GET',
    headers,
  },
  {
    name: 'vault-proposals',
    url: `${API_BASE}/api/v1/vault/council/proposals`,
    method: 'GET',
    headers,
  },
];

if (REALM_ID) {
  scenarios.push(
    {
      name: 'vault-realm-manifest',
      url: `${API_BASE}/api/v1/vault/realms/${REALM_ID}`,
      method: 'GET',
      headers,
    },
    {
      name: 'vault-realm-members',
      url: `${API_BASE}/api/v1/vault/realms/${REALM_ID}/members`,
      method: 'GET',
      headers,
    },
    {
      name: 'vault-realm-audit',
      url: `${API_BASE}/api/v1/vault/realms/${REALM_ID}/audit?limit=50`,
      method: 'GET',
      headers,
    }
  );
}

const runScenario = (scenario) =>
  new Promise((resolve, reject) => {
    autocannon(
      {
        url: scenario.url,
        method: scenario.method,
        headers: scenario.headers,
        duration: DURATION,
        connections: CONNECTIONS,
        pipelining: PIPELINING,
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({ scenario, result });
      }
    );
  });

const summarize = ({ scenario, result }) => {
  const statusCodes = result.statusCodeStats || {};
  const totalStatuses = Object.values(statusCodes).reduce((sum, value) => sum + value, 0);
  const non2xx = Object.entries(statusCodes)
    .filter(([code]) => !code.startsWith('2'))
    .reduce((sum, [, value]) => sum + value, 0);

  return {
    scenario: scenario.name,
    url: scenario.url,
    rps: Math.round(result.requests.average),
    latencyMs: Math.round(result.latency.average),
    p95Ms: Math.round(result.latency.p95),
    throughputKb: Math.round(result.throughput.average / 1024),
    errors: result.errors,
    non2xx: non2xx,
    totalResponses: totalStatuses,
  };
};

const main = async () => {
  if (!AUTH_TOKEN) {
    console.warn('[perf] AUTH_TOKEN is not set; auth-protected endpoints may return 401.');
  }

  console.log(`[perf] API base: ${API_BASE}`);
  console.log(`[perf] duration=${DURATION}s connections=${CONNECTIONS} pipelining=${PIPELINING}`);

  const results = [];
  for (const scenario of scenarios) {
    console.log(`\n[perf] running ${scenario.name}...`);
    // eslint-disable-next-line no-await-in-loop
    const payload = await runScenario(scenario);
    results.push(summarize(payload));
  }

  console.log('\n[perf] summary');
  for (const item of results) {
    console.log(
      `- ${item.scenario}: ${item.rps} rps, ${item.latencyMs}ms avg (${item.p95Ms}ms p95), ` +
        `${item.throughputKb}kb/s, non2xx=${item.non2xx}/${item.totalResponses}, errors=${item.errors}`
    );
  }
};

main().catch((error) => {
  console.error('[perf] failed to run load test:', error);
  process.exit(1);
});
