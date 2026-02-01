#!/bin/bash
# Deep Research E2E Launcher
# Usage: ./scripts/deep-research.sh "concept description"
# Example: ./scripts/deep-research.sh "decentralized insurance exchange for healthcare"

set -e

CONCEPT="$1"

if [ -z "$CONCEPT" ]; then
  echo "Usage: ./scripts/deep-research.sh \"concept description\""
  echo "Example: ./scripts/deep-research.sh \"decentralized insurance exchange for healthcare\""
  exit 1
fi

echo "🔬 Launching deep research workflow for: $CONCEPT"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Create the prompt
PROMPT=$(cat <<EOF
/deep-research

Concept: $CONCEPT

Execute the full deep-research-to-plan workflow autonomously:

1. Launch 6 parallel foundational research agents
2. Synthesize findings as they arrive
3. Launch 6 parallel implementation research agents
4. Synthesize findings
5. Launch 5 parallel document synthesis agents
6. Create master implementation plan with workstreams and gates

Do NOT ask for confirmation. Execute all phases to completion.
Save all documents to docs/ directory.
EOF
)

# Run Claude Code with the prompt
# Options:
#   --dangerously-skip-permissions: Skip permission prompts for autonomous execution
#   --max-turns 100: Allow enough turns for full workflow
#   --model opus: Use Opus for best quality

echo "Starting Claude Code..."
echo ""

claude --dangerously-skip-permissions \
       --max-turns 100 \
       --print \
       "$PROMPT"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Deep research workflow complete"
echo ""
echo "Documents created in docs/ directory:"
ls -la docs/*.md docs/specs/*.md 2>/dev/null || echo "Check docs/ for outputs"
