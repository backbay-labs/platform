# `whitepaper-swarm`

Swarm-style editorial + diligence review for a Markdown document, powered by the OpenAI Agents SDK.

## Setup

Requires:

- Python `>=3.11`
- `OPENAI_API_KEY` set in your environment

Install deps (choose one):

```bash
# uv (recommended)
uv run --project tools/whitepaper-swarm whitepaper-swarm --help
```

```bash
# pip
python -m pip install -e tools/whitepaper-swarm
```

## Usage

Review the Aegis Net whitepaper:

```bash
whitepaper-swarm review \
  --input research/aegis-net-agentic-fabs/whitepaper.md \
  --outdir .cyntra/whitepaper_swarm \
  --model gpt-4.1 \
  --editor-model gpt-4.1
```

Outputs:

- `comments.jsonl` — structured critiques with line ranges
- `summary.md` — human-readable summary
- `revised.md` — revised full document (optional; enabled by default)

Notes:

- This tool performs multiple passes using different reviewer personas, then runs an editor pass to produce a consolidated revision.
- Use `--no-rewrite` to generate critique output only.
- Default rewrite strategy is block-based (`--rewrite-mode blocks`) to avoid truncation on longer documents.

## Custom reviewer personas

Define reviewers in a JSON file:

```json
[
  {"name": "LineEditor", "instructions": "…"},
  {"name": "Skeptic", "instructions": "…"}
]
```

Then run:

```bash
whitepaper-swarm review --reviewers-config reviewers.json
```
