# Glia Coach – ChatGPT App

A ChatGPT App (Apps SDK) that brings Glia's study intelligence natively into ChatGPT.

## Architecture

```
apps/chatgpt/
├── server/          # MCP server (Python/FastAPI)
│   ├── src/
│   │   ├── config.py      # Environment configuration
│   │   ├── schemas.py     # Pydantic schemas for tools
│   │   ├── mock_data.py   # Mock data generators
│   │   ├── tools.py       # Tool implementations
│   │   ├── server.py      # MCP stdio server
│   │   └── http_server.py # HTTP transport layer
│   ├── main.py            # Entry point
│   └── pyproject.toml
│
├── web/             # React widget UI (Vite)
│   ├── src/
│   │   ├── components/    # UI components
│   │   ├── lib/           # OpenAI bridge utilities
│   │   ├── types.ts       # TypeScript types
│   │   └── App.tsx        # Main app
│   └── package.json
│
└── README.md
```

## Quick Start

### Prerequisites

- Python 3.11+ with `uv`
- Node.js 20+ with `bun`
- ngrok or Cloudflare Tunnel (for ChatGPT connection)

### 1. Start the MCP Server

```bash
cd apps/chatgpt/server
uv sync
uv run python main.py
```

Server runs at `http://localhost:8000`. Test it:

```bash
# Health check
curl http://localhost:8000/health

# List tools
curl -X POST http://localhost:8000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### 2. Start the Web UI

```bash
cd apps/chatgpt/web
bun install
bun run dev
```

UI runs at `http://localhost:5173`. Open in browser to test components.

### 3. Expose via Tunnel (for ChatGPT)

ChatGPT requires HTTPS. Use ngrok (requires paid plan for 2 simultaneous tunnels):

```bash
# Terminal 1: Tunnel for MCP server
moon run chatgpt:tunnel-server
# or: ngrok http 8000

# Terminal 2: Tunnel for Web UI  
moon run chatgpt:tunnel-web
# or: ngrok http 5173
```

> **Note:** Free ngrok only allows 1 tunnel. Consider [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/) for free multi-tunnel support.

Update `.env` in `server/`:

```env
WEB_UI_URL=https://your-web-ui-tunnel.ngrok.io
```

Restart the server to pick up the new URL.

### 4. Connect from ChatGPT

1. Open ChatGPT in Developer Mode
2. Go to Settings → Apps → Add MCP App
3. Enter your server tunnel URL: `https://your-server-tunnel.ngrok.io/mcp`
4. Test with: "Show my study progress for the last 7 days"

## Tools Reference

### `glia.get_progress_summary`

Get study progress summary with stats, weak concepts, and recommendations.

**Input:**
```json
{
  "timeframe": "today" | "7d" | "30d",
  "deckIds": [1, 2, 3]  // optional
}
```

**Output (structuredContent):**
```json
{
  "headline": "🔥 Strong week! 156 reviews...",
  "stats": { "reviews": 156, "minutes": 89, "streakDays": 12 },
  "weakest": [{ "tag": "nephrology", "score": 0.42, "evidence": "..." }],
  "recommendedNext": [{ "label": "Drill nephrology", "action": "create_mission", "args": {...} }]
}
```

### `glia.list_mistake_clusters`

List patterns in recent mistakes.

**Input:**
```json
{
  "timeframe": "7d" | "30d",
  "limit": 10  // optional
}
```

**Output:**
```json
{
  "clusters": [
    { "id": "cluster_0", "title": "Electrolyte Imbalances", "count": 12, "summary": "..." }
  ]
}
```

### `glia.create_mission_proposals`

Generate personalized study mission proposals.

**Input:**
```json
{
  "timeBudgetMin": 30,
  "focusTags": ["nephrology"],  // optional
  "mood": "chill" | "locked_in",  // optional
  "difficulty": "mixed" | "hard"  // optional
}
```

**Output:**
```json
{
  "proposals": [
    {
      "id": "prop_abc123",
      "title": "Balanced Review",
      "durationMin": 25,
      "steps": [{ "label": "Warm-up", "min": 5, "kind": "review" }],
      "whyThis": "Covers your weakest area..."
    }
  ]
}
```

### `glia.commit_mission` ⚠️ Write Action

Start a selected mission. **Requires user confirmation.**

**Input:**
```json
{
  "proposalId": "prop_abc123"
}
```

**Output:**
```json
{
  "runId": "run_xyz789",
  "startedAt": 1734220800
}
```

### `glia.get_concept_graph`

Get knowledge graph of studied concepts.

**Input:**
```json
{
  "scope": "focus" | "full",
  "focusTags": ["cardiology"]  // for focus scope
}
```

## Golden Prompts (Testing)

Use these prompts to verify tool selection and behavior:

### Progress Lens
- ✅ "How's my studying going this week?"
- ✅ "Show me my study stats for the last 30 days"
- ✅ "What topics am I struggling with?"

### Mission Builder
- ✅ "I have 45 minutes to study. What should I do?"
- ✅ "Create a chill study session for 20 minutes"
- ✅ "I want to focus on cardiology. Give me a hard drill session."

### Mistake Museum
- ✅ "What mistakes am I making repeatedly?"
- ✅ "Show me my error patterns from the last week"

### Negative Prompts (should NOT trigger tools)
- ❌ "Tell me about the heart" (general knowledge, not Glia-specific)
- ❌ "What's the weather?" (unrelated)
- ❌ "Delete my account" (not a supported action)

## Authentication

### Dev Mode (default)

For local development, auth is optional. Set in `server/.env`:

```env
AUTH_MODE=dev
DEV_API_KEY=your-secret-key
```

Pass the key as Bearer token:
```bash
curl -H "Authorization: Bearer your-secret-key" ...
```

### OAuth 2.1 (Production)

For production, implement full OAuth 2.1 per MCP spec:

1. Configure OAuth provider in `.env`:
   ```env
   AUTH_MODE=oauth
   OAUTH_ISSUER=https://auth.glia.study
   OAUTH_CLIENT_ID=...
   OAUTH_CLIENT_SECRET=...
   ```

2. The server exposes OAuth metadata endpoints:
   - `/.well-known/oauth-authorization-server`
   - `/.well-known/oauth-protected-resource`

3. Implement the authorization and token endpoints (scaffolded but not complete).

## Development

### Testing with MCP Inspector

```bash
npx @modelcontextprotocol/inspector@latest
```

Connect to `http://localhost:8000/mcp` and test tools interactively.

### Type Checking

```bash
# Server
cd server && uv run mypy src/

# Web
cd web && bun run typecheck
```

### Linting

```bash
# Server
cd server && uv run ruff check .

# Web
cd web && bun run lint
```

## UI Components

| Component | Description | Viewport |
|-----------|-------------|----------|
| `ProgressLens` | Stats, weak spots, CTAs | inline |
| `MissionProposals` | Carousel of mission options | inline |
| `MissionRun` | Fullscreen timer & checklist | fullscreen |
| `MistakeMuseum` | Mistake pattern list | inline |

## Troubleshooting

### "Tool not found" in ChatGPT
- Verify server is running and accessible via tunnel
- Check `/mcp` endpoint responds to `tools/list`
- Ensure tunnel URL is HTTPS

### UI not rendering
- Check `WEB_UI_URL` in server `.env` matches your web tunnel
- Verify web dev server is running
- Check browser console for CORS errors

### Auth errors
- In dev mode, ensure `AUTH_MODE=dev`
- Check `DEV_API_KEY` matches your request header

### Mock data only
- Currently uses mock data generators
- To connect to real Glia API, implement `GliaClient` in `server/src/glia_client.py`

## Roadmap

- [ ] Connect to real Glia API (replace mock data)
- [ ] Implement full OAuth 2.1 flow
- [ ] Add Pods integration (team study)
- [ ] Add Anki sync status
- [ ] Add spaced repetition predictions
