# @backbay/bb-ui

> An open-source standard and component library for building agent-native web applications.

[![npm version](https://img.shields.io/npm/v/@backbay/bb-ui.svg)](https://www.npmjs.com/package/@backbay/bb-ui)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

## The Problem

The web has no standard for AI agent interaction:

| Layer | Human Web | Agent Web (Missing) |
|-------|-----------|---------------------|
| Discovery | `sitemap.xml`, `robots.txt` | What can an agent *do* here? |
| Execution | Click, type, scroll | How does an agent *reliably* act? |
| Feedback | Visual UI, loading states | How does an agent know it *worked*? |

## The Solution

**bb-ui** provides two parallel pillars:

```
┌─────────────────────────────────────────────────────────────┐
│                         bb-ui                               │
├─────────────────────────────┬───────────────────────────────┤
│       bb-protocol           │       bb-components           │
│  (Discovery + Execution)    │    (Agentic UI Primitives)    │
├─────────────────────────────┼───────────────────────────────┤
│  • bb-manifest.json         │  • <BBProvider>               │
│  • data-bb-* attributes     │  • <SyncDocument>             │
│  • Capability schemas       │  • <AgentPanel>               │
│  • Entity extraction        │  • <PlaySession>              │
│  • Safety constraints       │  • useSync, useAgentRun       │
└─────────────────────────────┴───────────────────────────────┘
```

## Installation

```bash
npm install @backbay/bb-ui
# or
bun add @backbay/bb-ui
```

## Quick Start

### Level 1: Add a Manifest (5 minutes)

Create `public/bb-manifest.json`:

```json
{
  "version": "1.0",
  "name": "My App",
  "description": "A sample agent-native application",
  "capabilities": [
    {
      "id": "search-products",
      "type": "query",
      "description": "Search for products by keyword",
      "selector": "[data-bb-action='search']",
      "inputs": [
        { "name": "query", "type": "string", "required": true }
      ]
    }
  ]
}
```

### Level 2: Add DOM Annotations (10 minutes)

```tsx
<button
  data-bb-action="search"
  data-bb-description="Search for products"
>
  Search
</button>

<div data-bb-entity="product" data-bb-entity-id="123">
  <span data-bb-field="name">Widget Pro</span>
  <span data-bb-field="price">$99</span>
</div>
```

### Level 3: Full Integration (30 minutes)

```tsx
import { BBProvider, SyncDocument, useAgentRun } from '@backbay/bb-ui';

function App() {
  return (
    <BBProvider
      manifestUrl="/bb-manifest.json"
      apiEndpoint="/api/agent"
    >
      <MyAgentApp />
    </BBProvider>
  );
}

function MyAgentApp() {
  const { execute, status, cost } = useAgentRun();

  return (
    <SyncDocument
      docId="my-document"
      render={({ data, update, conflict }) => (
        <div>
          {conflict && <ConflictResolver conflict={conflict} />}
          <Editor
            content={data.content}
            onChange={(content) => update({ content })}
          />
          <button onClick={() => execute('summarize', { text: data.content })}>
            Summarize ({cost.estimate})
          </button>
        </div>
      )}
    />
  );
}
```

## Exports

The package provides multiple entry points for tree-shaking:

```tsx
// Everything
import { BBProvider, useSync, findAction } from '@backbay/bb-ui';

// Protocol only (discovery + DOM utilities)
import { BBManifestSchema, findAction, extractEntity } from '@backbay/bb-ui/protocol';

// Hooks only
import { useSync, useAgentRun, useRunStream } from '@backbay/bb-ui/hooks';

// Components only
import { BBProvider, SyncDocument, AgentPanel } from '@backbay/bb-ui/components';

// Workspace (agent-composable UI)
import { WorkspaceRenderer, getRegistry } from '@backbay/bb-ui/workspace';

// UI Primitives
import { GlowButton, GlassPanel, Graph3D } from '@backbay/bb-ui/primitives';

// Theme system
import { UiThemeProvider, useColorTokens } from '@backbay/bb-ui/theme';
```

## Core Concepts

### 1. Progressive Enhancement

Works at any adoption level:
- **Level 0**: No bb-ui → Agents use vision/DOM heuristics
- **Level 1**: Manifest only → Agents know what's possible
- **Level 2**: Manifest + DOM annotations → Agents can reliably execute
- **Level 3**: Full bb-components → Rich agentic experiences

### 2. Agents Are Metered Services

Every agent interaction has:
- **Cost**: USD estimate, token count
- **Latency**: Expected response time
- **Risk**: Low/medium/high classification

### 3. Offline-First, Conflict-Aware

Local state is canonical until sync completes. Conflicts surface explicitly with resolution options: `keep_local`, `use_remote`, `create_copy`.

### 4. Human-in-the-Loop by Default

High-risk actions require human confirmation with timeout behavior.

## API Reference

### Protocol

#### `BBManifestSchema`
Zod schema for validating manifest files.

```tsx
import { BBManifestSchema } from '@backbay/bb-ui/protocol';

const result = BBManifestSchema.safeParse(manifestData);
if (result.success) {
  console.log(result.data.capabilities);
}
```

#### `findAction(selector: string)`
Find an action element in the DOM.

```tsx
import { findAction } from '@backbay/bb-ui/protocol';

const button = findAction('search-products');
button?.click();
```

#### `extractEntity(element: Element)`
Extract structured entity data from annotated DOM.

```tsx
import { extractEntity } from '@backbay/bb-ui/protocol';

const productEl = document.querySelector('[data-bb-entity="product"]');
const product = extractEntity(productEl);
// { type: 'product', id: '123', fields: { name: 'Widget', price: '$99' } }
```

### Hooks

#### `useSync<T>(key: string, options?)`
Offline-first data sync with conflict detection.

```tsx
const { data, update, sync, status, conflict } = useSync<Document>('doc-123', {
  debounceMs: 1000,
  onConflict: 'prompt'
});
```

#### `useAgentRun()`
Execute agent capabilities with cost tracking.

```tsx
const { execute, status, latency, cost, cancel } = useAgentRun();

await execute('summarize', { text: content });
console.log(`Cost: $${cost.usd}, Latency: ${latency}ms`);
```

#### `useRunStream(runId: string)`
Stream run status updates in real-time.

```tsx
const { status, progress, output, error } = useRunStream(runId);
```

### Components

#### `<BBProvider>`
Root provider for agent context.

```tsx
<BBProvider
  manifestUrl="/bb-manifest.json"
  apiEndpoint="/api/agent"
  onRunStart={(run) => analytics.track('agent_run', run)}
  onRunComplete={(run) => analytics.track('agent_complete', run)}
>
  {children}
</BBProvider>
```

#### `<SyncDocument>`
Render-prop component for synced documents.

```tsx
<SyncDocument
  docId="my-doc"
  render={({ data, update, sync, conflict, status }) => (
    <Editor content={data} onChange={update} />
  )}
/>
```

### Workspace

#### `WorkspaceRenderer`
Render agent-composed UI from a WorkspaceSpec.

```tsx
import { WorkspaceRenderer } from '@backbay/bb-ui/workspace';

const spec: WorkspaceSpec = {
  id: 'dashboard',
  name: 'Agent Dashboard',
  layout: {
    type: 'split',
    direction: 'horizontal',
    children: [
      { type: 'panel', component: 'agent-panel' },
      { type: 'panel', component: 'chat-view' }
    ]
  }
};

<WorkspaceRenderer spec={spec} />
```

## DOM Annotations Reference

| Attribute | Purpose | Example |
|-----------|---------|---------|
| `data-bb-action` | Action trigger | `data-bb-action="submit-order"` |
| `data-bb-entity` | Entity container | `data-bb-entity="product"` |
| `data-bb-entity-id` | Entity identifier | `data-bb-entity-id="sku-123"` |
| `data-bb-field` | Entity field | `data-bb-field="price"` |
| `data-bb-state` | Current state | `data-bb-state="loading"` |
| `data-bb-input` | Input binding | `data-bb-input="search-query"` |
| `data-bb-description` | Human/LLM description | `data-bb-description="Add to cart"` |

## TypeScript

Full TypeScript support with exported types:

```tsx
import type {
  BBManifest,
  Capability,
  EntitySchema,
  WorkspaceSpec,
  LayoutNode,
  AgentId,
  RunId,
} from '@backbay/bb-ui';
```

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup and guidelines.

## License

MIT
