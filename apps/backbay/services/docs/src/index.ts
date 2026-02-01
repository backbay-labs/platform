/**
 * Backbay Industries - Unified API Documentation Portal
 *
 * Aggregates OpenAPI specs from all services into a single Scalar UI.
 */
import { Elysia } from "elysia";

// =============================================================================
// Configuration
// =============================================================================

const PORT = process.env.DOCS_PORT || 8090;

interface ServiceSpec {
  name: string;
  url: string;
  description?: string;
}

const services: ServiceSpec[] = [
  {
    name: "Backbay BFF",
    url: "http://localhost:8081/docs/json",
    description: "Backend-for-frontend API for Backbay OS",
  },
  // Add more services as needed:
  // {
  //   name: "Aegis",
  //   url: "http://localhost:8082/docs/json",
  //   description: "Security and authentication service",
  // },
  // {
  //   name: "Origin",
  //   url: "http://localhost:8083/docs/json",
  //   description: "Core platform services",
  // },
];

// =============================================================================
// Backbay Industries Theme
// =============================================================================

const backbayTheme = `
:root {
  --scalar-background-1: #0a0a0a;
  --scalar-background-2: #111111;
  --scalar-background-3: #1a1a1a;
  --scalar-background-accent: #d4a84b15;
  --scalar-color-1: #ffffff;
  --scalar-color-2: #cccccc;
  --scalar-color-3: #888888;
  --scalar-color-accent: #d4a84b;
  --scalar-color-green: #4a6fa5;
  --scalar-color-red: #dc143c;
  --scalar-color-yellow: #d4a84b;
  --scalar-color-blue: #4a6fa5;
  --scalar-color-orange: #a67c35;
  --scalar-color-purple: #6b8cbe;
  --scalar-border-color: #222222;
  --scalar-scrollbar-color: #333333;
  --scalar-sidebar-background-1: #0a0a0a;
  --scalar-sidebar-color-1: #cccccc;
  --scalar-sidebar-color-2: #888888;
  --scalar-sidebar-color-active: #d4a84b;
  --scalar-button-1: #d4a84b;
  --scalar-button-1-hover: #a67c35;
  --scalar-button-1-color: #0a0a0a;
}

@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Rajdhani:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

body {
  font-family: 'Rajdhani', -apple-system, sans-serif;
}

h1, h2, h3, h4, h5, h6 {
  font-family: 'Cinzel', serif;
  letter-spacing: 0.05em;
}

code, pre, .cm-editor {
  font-family: 'JetBrains Mono', monospace;
}

/* Header styling */
.scalar-api-reference header {
  background: linear-gradient(180deg, rgba(8, 8, 12, 0.96) 0%, rgba(4, 4, 8, 0.98) 100%);
  border-bottom: 1px solid #222222;
}

/* Sidebar styling */
.sidebar {
  background: #0a0a0a;
  border-right: 1px solid #222222;
}

/* Card styling */
.scalar-card {
  background: #111111;
  border: 1px solid #222222;
}

/* Method badges */
.http-method--get { background: #4a6fa5; }
.http-method--post { background: #d4a84b; color: #0a0a0a; }
.http-method--put { background: #a67c35; }
.http-method--delete { background: #dc143c; }
.http-method--patch { background: #6b8cbe; }
`;

// =============================================================================
// HTML Template
// =============================================================================

function generateDocsHtml(specs: { name: string; spec: object }[]): string {
  const specConfigs = specs.map((s, i) => ({
    ...s,
    id: `spec-${i}`,
  }));

  // For single spec, render directly. For multiple, use tabs with iframes.
  const singleSpec = specConfigs.length === 1;

  if (singleSpec) {
    const spec = specConfigs[0];
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Backbay Industries - API Documentation</title>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Rajdhani:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>${backbayTheme}</style>
</head>
<body>
  <script id="api-reference" type="application/json">${JSON.stringify(spec.spec)}</script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body>
</html>`;
  }

  // Multiple specs - render tabs
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Backbay Industries - API Documentation</title>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Rajdhani:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    ${backbayTheme}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0a0a0a; color: #cccccc; min-height: 100vh; }
    .docs-header {
      background: linear-gradient(180deg, rgba(8, 8, 12, 0.96) 0%, rgba(4, 4, 8, 0.98) 100%);
      border-bottom: 1px solid #222222;
      padding: 12px 24px;
      display: flex;
      align-items: center;
      gap: 24px;
      height: 56px;
    }
    .docs-logo { font-family: 'Cinzel', serif; font-size: 1.1rem; color: #d4a84b; letter-spacing: 0.1em; text-transform: uppercase; }
    .docs-subtitle { font-family: 'Rajdhani', sans-serif; font-size: 0.7rem; color: #888888; letter-spacing: 0.15em; text-transform: uppercase; }
    .spec-tabs { display: flex; gap: 4px; margin-left: auto; }
    .spec-tab {
      padding: 6px 14px;
      background: transparent;
      border: 1px solid #333333;
      border-radius: 4px;
      color: #888888;
      font-family: 'Rajdhani', sans-serif;
      font-size: 0.8rem;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .spec-tab:hover { border-color: #d4a84b; color: #cccccc; }
    .spec-tab.active { background: #d4a84b15; border-color: #d4a84b; color: #d4a84b; }
    .spec-frame { display: none; width: 100%; height: calc(100vh - 56px); border: none; }
    .spec-frame.active { display: block; }
  </style>
</head>
<body>
  <div class="docs-header">
    <div>
      <div class="docs-logo">Backbay Industries</div>
      <div class="docs-subtitle">API Documentation</div>
    </div>
    <div class="spec-tabs">
      ${specConfigs.map((s, i) => `<button class="spec-tab ${i === 0 ? 'active' : ''}" data-spec="${s.id}">${s.name}</button>`).join('')}
    </div>
  </div>
  ${specConfigs.map((s, i) => `<iframe id="${s.id}" class="spec-frame ${i === 0 ? 'active' : ''}" src="/spec/${i}"></iframe>`).join('')}
  <script>
    document.querySelectorAll('.spec-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const specId = tab.dataset.spec;
        document.querySelectorAll('.spec-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.spec-frame').forEach(f => f.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(specId).classList.add('active');
      });
    });
  </script>
</body>
</html>`;
}

// =============================================================================
// Server
// =============================================================================

async function fetchSpec(service: ServiceSpec): Promise<{ name: string; spec: object } | null> {
  try {
    const response = await fetch(service.url, {
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      console.warn(`Failed to fetch spec from ${service.name}: ${response.status}`);
      return null;
    }
    const spec = await response.json();
    return { name: service.name, spec };
  } catch (error) {
    console.warn(`Error fetching spec from ${service.name}:`, error);
    return null;
  }
}

// Cache specs for 30 seconds
let specsCache: { name: string; spec: object }[] | null = null;
let specsCacheTime = 0;
const CACHE_TTL = 30000;

async function getSpecs(): Promise<{ name: string; spec: object }[]> {
  const now = Date.now();
  if (specsCache && now - specsCacheTime < CACHE_TTL) {
    return specsCache;
  }
  const specs = await Promise.all(services.map(fetchSpec));
  specsCache = specs.filter((s): s is { name: string; spec: object } => s !== null);
  specsCacheTime = now;
  return specsCache;
}

function generateSingleSpecHtml(spec: object): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>API Documentation</title>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Rajdhani:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>${backbayTheme}</style>
</head>
<body>
  <script id="api-reference" type="application/json">${JSON.stringify(spec)}</script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body>
</html>`;
}

const app = new Elysia()
  .get("/", async () => {
    const validSpecs = await getSpecs();

    if (validSpecs.length === 0) {
      return new Response(
        `<html><body style="background:#0a0a0a;color:#dc143c;font-family:sans-serif;padding:40px;">
          <h1>No API specs available</h1>
          <p>Could not fetch OpenAPI specifications from any configured service.</p>
          <p>Configured services:</p>
          <ul>${services.map(s => `<li>${s.name}: ${s.url}</li>`).join('')}</ul>
        </body></html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    return new Response(generateDocsHtml(validSpecs), {
      headers: { "Content-Type": "text/html" },
    });
  })
  .get("/spec/:index", async ({ params }) => {
    const validSpecs = await getSpecs();
    const index = parseInt(params.index, 10);

    if (isNaN(index) || index < 0 || index >= validSpecs.length) {
      return new Response("Spec not found", { status: 404 });
    }

    return new Response(generateSingleSpecHtml(validSpecs[index].spec), {
      headers: { "Content-Type": "text/html" },
    });
  })
  .get("/health", () => ({ status: "ok", services: services.length }))
  .get("/specs", async () => getSpecs())
  .listen(PORT);

console.log(`
╔════════════════════════════════════════════════════════════════╗
║                                                                ║
║   B A C K B A Y   I N D U S T R I E S                         ║
║   API Documentation Portal                                     ║
║                                                                ║
║   http://localhost:${PORT}                                        ║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝
`);
