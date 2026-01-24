#!/bin/bash
# Create a lightweight worktree for BAIA development
# Uses sparse checkout to exclude heavy directories

set -e

PHASE=$1
if [ -z "$PHASE" ]; then
  echo "Usage: ./scripts/create-baia-worktree.sh <phase-number>"
  echo "Example: ./scripts/create-baia-worktree.sh 1"
  exit 1
fi

WORKTREE_DIR=".worktrees/baia-phase-$PHASE"
BRANCH="feature/baia-phase$PHASE"

# Check if worktree already exists
if [ -d "$WORKTREE_DIR" ]; then
  echo "Worktree already exists at $WORKTREE_DIR"
  exit 0
fi

echo "Creating lightweight worktree for Phase $PHASE..."

# Create worktree with new branch
git worktree add "$WORKTREE_DIR" -b "$BRANCH" main 2>/dev/null || \
git worktree add "$WORKTREE_DIR" "$BRANCH"

cd "$WORKTREE_DIR"

# Enable sparse checkout
git sparse-checkout init --cone

# Set sparse patterns based on phase
case $PHASE in
  1|2|3)
    # Phase 1-3: Client + BFF focused
    git sparse-checkout set \
      apps/backbay/client/web \
      apps/backbay/services/bff \
      packages \
      docs/plans
    ;;
  4)
    # Phase 4: Game integration
    git sparse-checkout set \
      apps/backbay/client/web \
      apps/backbay/services/bff \
      apps/backbay/game/scripts \
      apps/backbay/game/project.godot \
      fab/sigils \
      kernel/src/cyntra/core/adapters \
      packages \
      docs/plans
    ;;
esac

# Install only needed deps (if bun available)
if command -v bun &> /dev/null; then
  echo "Installing dependencies..."
  cd apps/backbay/client/web && bun install --ignore-scripts 2>/dev/null || true
fi

echo ""
echo "Worktree created at: $WORKTREE_DIR"
echo "Branch: $BRANCH"
echo ""
du -sh "$WORKTREE_DIR" 2>/dev/null || true
