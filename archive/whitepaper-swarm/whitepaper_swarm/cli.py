from __future__ import annotations

import argparse
from pathlib import Path

from whitepaper_swarm.review import review_whitepaper


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="whitepaper-swarm")
    subparsers = parser.add_subparsers(dest="command", required=True)

    review = subparsers.add_parser("review", help="Run swarm review on a Markdown document")
    review.add_argument(
        "--input",
        default="research/aegis-net-agentic-fabs/whitepaper.md",
        help="Path to input Markdown file",
    )
    review.add_argument(
        "--outdir",
        default=".cyntra/whitepaper_swarm",
        help="Output directory for reports and revised doc",
    )
    review.add_argument(
        "--model",
        default="gpt-4.1",
        help="Model to use for reviewer agents (default: gpt-4.1)",
    )
    review.add_argument(
        "--editor-model",
        default=None,
        help="Optional model to use for the final rewrite pass (defaults to --model)",
    )
    review.add_argument(
        "--max-blocks",
        "--max-paragraphs",
        dest="max_blocks",
        type=int,
        default=80,
        help="Max markdown blocks to critique (cost/safety bound)",
    )
    review.add_argument(
        "--max-concurrency",
        type=int,
        default=4,
        help="Max concurrent agent runs",
    )
    review.add_argument(
        "--reviewers-config",
        default=None,
        help="Optional path to JSON file defining reviewer personas",
    )
    review.add_argument(
        "--no-rewrite",
        action="store_true",
        help="Only produce critique outputs (do not generate revised doc)",
    )
    review.add_argument(
        "--rewrite-mode",
        choices=("blocks", "full"),
        default="blocks",
        help="Rewrite strategy (default: blocks). 'blocks' rewrites each H2 section; 'full' rewrites in one pass.",
    )

    return parser


def main() -> int:
    parser = _build_parser()
    args = parser.parse_args()

    if args.command == "review":
        review_whitepaper(
            input_path=Path(args.input),
            outdir=Path(args.outdir),
            model=args.model,
            editor_model=str(args.editor_model) if args.editor_model else None,
            max_blocks=args.max_blocks,
            max_concurrency=args.max_concurrency,
            rewrite=not args.no_rewrite,
            rewrite_mode=str(args.rewrite_mode),
            reviewers_config=Path(args.reviewers_config)
            if args.reviewers_config
            else None,
        )
        return 0

    parser.error(f"Unknown command: {args.command}")
    return 2
