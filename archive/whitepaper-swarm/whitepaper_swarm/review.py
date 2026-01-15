from __future__ import annotations

import asyncio
import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from rich.console import Console

console = Console()


@dataclass(frozen=True)
class Block:
    block_id: str
    start_line: int
    end_line: int
    heading_path: str
    text: str


@dataclass(frozen=True)
class Reviewer:
    name: str
    instructions: str


def _load_markdown(path: Path) -> list[str]:
    return path.read_text(encoding="utf-8").splitlines()


def _heading_path_for_line(lines: list[str], line_index: int) -> str:
    if not lines:
        return ""

    # Track the most recent heading at each Markdown level up to the target line.
    headings_by_level: dict[int, str] = {}
    capped_index = max(0, min(line_index, len(lines) - 1))
    for line in lines[: capped_index + 1]:
        stripped = line.strip()
        if not stripped.startswith("#"):
            continue
        level = len(stripped) - len(stripped.lstrip("#"))
        header = stripped.lstrip("#").strip()
        if not header:
            continue
        headings_by_level[level] = header
        for deeper_level in [lvl for lvl in headings_by_level if lvl > level]:
            del headings_by_level[deeper_level]

    if not headings_by_level:
        return ""

    return " > ".join(headings_by_level[level] for level in sorted(headings_by_level))


def _split_into_paragraphs(lines: list[str], *, max_paragraphs: int) -> list[Paragraph]:
    # Backwards-compatible wrapper name; we now chunk by markdown section blocks.
    return _split_into_blocks(lines, max_blocks=max_paragraphs)


def _split_into_blocks(lines: list[str], *, max_blocks: int) -> list[Block]:
    blocks: list[Block] = []
    if not lines:
        return blocks

    # Split by level-2 headings ("## ..."). This keeps calls bounded and still enables line-level critique.
    starts: list[int] = []
    for idx, line in enumerate(lines, start=1):
        if line.startswith("## "):
            starts.append(idx)

    # If no H2 headings exist, treat the whole document as one block.
    if not starts:
        return [
            Block(
                block_id="b0001",
                start_line=1,
                end_line=len(lines),
                heading_path=_heading_path_for_line(lines, 0),
                text="\n".join(lines),
            )
        ]

    # Add a preamble block if there is content before the first H2 heading.
    block_counter = 0
    if starts[0] > 1:
        block_counter += 1
        blocks.append(
            Block(
                block_id=f"b{block_counter:04d}",
                start_line=1,
                end_line=starts[0] - 1,
                heading_path=_heading_path_for_line(lines, 0),
                text="\n".join(lines[: starts[0] - 1]).rstrip(),
            )
        )

    for i, start in enumerate(starts):
        if len(blocks) >= max_blocks:
            break
        end = (starts[i + 1] - 1) if i + 1 < len(starts) else len(lines)
        block_counter += 1
        heading_path = _heading_path_for_line(lines, start - 1)
        blocks.append(
            Block(
                block_id=f"b{block_counter:04d}",
                start_line=start,
                end_line=end,
                heading_path=heading_path,
                text="\n".join(lines[start - 1 : end]).rstrip(),
            )
        )

    return blocks


def _numbered_block(lines: list[str], start_line: int, end_line: int) -> str:
    snippet = []
    for line_number in range(start_line, end_line + 1):
        snippet.append(f"L{line_number:04d}: {lines[line_number - 1]}")
    return "\n".join(snippet)


def _reviewers() -> list[Reviewer]:
    return [
        Reviewer(
            name="LineEditor",
            instructions=(
                "You are a meticulous line editor. Improve clarity, rhythm, and precision. "
                "Keep the voice clinical and matter-of-fact (Bitcoin whitepaper vibe). "
                "Avoid hype. Preserve meaning. Do not add new claims. "
                "Return structured comments with exact line ranges and suggested rewrites."
            ),
        ),
        Reviewer(
            name="Skeptic",
            instructions=(
                "You are an adversarial reviewer. Identify unclear claims, missing definitions, "
                "hand-wavy economics, and any place a serious reader would say 'prove it'. "
                "Return structured comments with line ranges and concrete fixes."
            ),
        ),
        Reviewer(
            name="Investor",
            instructions=(
                "You are an investor diligence reviewer. Check the narrative for crispness, "
                "market positioning, and 'what's real today vs roadmap'. Flag anything that reads "
                "like overclaiming. Suggest tighter phrasing and better ordering."
            ),
        ),
        Reviewer(
            name="CryptoEcon",
            instructions=(
                "You review the staking / multichain / risk sections. Look for missing failure modes "
                "(oracle manipulation, liquidation cascades, collusion). Suggest conservative language "
                "and testable mechanisms. Keep it precise."
            ),
        ),
    ]


def _load_reviewers_config(path: Path) -> list[Reviewer]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError("reviewers config must be a JSON array")
    reviewers: list[Reviewer] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        instructions = item.get("instructions")
        if isinstance(name, str) and isinstance(instructions, str) and name.strip() and instructions.strip():
            reviewers.append(Reviewer(name=name.strip(), instructions=instructions.strip()))
    if not reviewers:
        raise ValueError("reviewers config produced no valid reviewers")
    return reviewers


async def _run_reviewer(
    reviewer: Reviewer,
    *,
    model: str,
    numbered_context: str,
    block: Block,
) -> dict[str, Any]:
    from agents import Agent, ModelSettings, Runner, SQLiteSession

    instructions = (
        f"{reviewer.instructions}\n\n"
        "Output MUST be valid JSON with this schema:\n"
        "{\n"
        '  \"reviewer\": string,\n'
        '  \"block_id\": string,\n'
        '  \"heading_path\": string,\n'
        '  \"comments\": [\n'
        "    {\n"
        '      \"line_start\": int,\n'
        '      \"line_end\": int,\n'
        '      \"severity\": \"critical\"|\"major\"|\"minor\"|\"nit\",\n'
        '      \"category\": string,\n'
        '      \"comment\": string,\n'
        '      \"suggested_rewrite\": string\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "Rules:\n"
        "- Reference only lines that appear in the numbered context.\n"
        "- If no changes needed, return an empty comments array.\n"
    )

    agent = Agent(
        name=reviewer.name,
        instructions=instructions,
        model=model,
        model_settings=ModelSettings(temperature=0.2, max_tokens=1200),
    )
    session = SQLiteSession(db_path=":memory:", session_id=f"{reviewer.name}-{block.block_id}")

    prompt = (
        f"Heading path: {block.heading_path}\n"
        f"Block: {block.block_id} (L{block.start_line}-L{block.end_line})\n\n"
        "Numbered context:\n"
        f"{numbered_context}\n"
    )

    result = await Runner.run(agent, prompt, session=session)
    text = str(result.final_output or "")

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        parsed = {
            "reviewer": reviewer.name,
            "block_id": block.block_id,
            "heading_path": block.heading_path,
            "comments": [
                {
                    "line_start": block.start_line,
                    "line_end": block.end_line,
                    "severity": "major",
                    "category": "output_format",
                    "comment": "Model did not return valid JSON; raw output captured in suggested_rewrite.",
                    "suggested_rewrite": text,
                }
            ],
        }

    parsed.setdefault("reviewer", reviewer.name)
    parsed.setdefault("block_id", block.block_id)
    parsed.setdefault("heading_path", block.heading_path)
    parsed.setdefault("comments", [])
    return parsed


def _write_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in records) + "\n", encoding="utf-8")


def _write_summary(path: Path, records: list[dict[str, Any]]) -> None:
    by_block: dict[str, list[dict[str, Any]]] = {}
    for record in records:
        by_block.setdefault(str(record.get("block_id", "")), []).append(record)

    lines: list[str] = []
    lines.append("# Whitepaper Swarm Review Summary")
    lines.append("")
    lines.append(f"- Total reviewer-block passes: {len(records)}")
    total_comments = sum(len(r.get("comments", [])) for r in records)
    lines.append(f"- Total comments: {total_comments}")
    lines.append("")

    for block_id in sorted(by_block.keys()):
        block_records = by_block[block_id]
        block_comments = []
        for record in block_records:
            reviewer = record.get("reviewer", "unknown")
            for comment in record.get("comments", []):
                block_comments.append((reviewer, comment))
        if not block_comments:
            continue

        heading_path = block_records[0].get("heading_path", "")
        lines.append(f"## {block_id} — {heading_path}")
        lines.append("")
        for reviewer, comment in block_comments:
            line_start = comment.get("line_start")
            line_end = comment.get("line_end")
            severity = comment.get("severity")
            category = comment.get("category")
            text = comment.get("comment", "")
            rewrite = comment.get("suggested_rewrite", "")
            lines.append(f"- `{severity}` `{category}` ({reviewer}) L{line_start}-L{line_end}: {text}")
            if rewrite and isinstance(rewrite, str) and rewrite.strip():
                lines.append("")
                lines.append("Suggested rewrite:")
                lines.append("")
                lines.append("```")
                lines.append(rewrite.strip())
                lines.append("```")
                lines.append("")
        lines.append("")

    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


async def _rewrite_document(
    *,
    model: str,
    original_text: str,
    critique_records: list[dict[str, Any]],
) -> str:
    from agents import Agent, ModelSettings, Runner, SQLiteSession

    editor_instructions = (
        "You are an editor. Produce a revised version of the provided Markdown document.\n"
        "Constraints:\n"
        "- Keep the voice clinical and precise (Bitcoin whitepaper vibe).\n"
        "- Preserve section structure and intent.\n"
        "- Incorporate critique items where valid.\n"
        "- Do not introduce new factual claims that require external citations.\n"
        "- Keep Markdown formatting valid.\n"
        "Output ONLY the revised Markdown document, no preface.\n"
    )
    agent = Agent(
        name="Editor",
        instructions=editor_instructions,
        model=model,
        model_settings=ModelSettings(temperature=0.2, max_tokens=6000),
    )
    session = SQLiteSession(db_path=":memory:", session_id="whitepaper-editor")

    critique_json = json.dumps(critique_records, ensure_ascii=False)
    prompt = (
        "Original document:\n"
        "```markdown\n"
        f"{original_text}\n"
        "```\n\n"
        "Critique records (JSON):\n"
        "```json\n"
        f"{critique_json}\n"
        "```\n"
    )

    result = await Runner.run(agent, prompt, session=session)
    return str(result.final_output or "")


def _strip_wrapping_code_fence(text: str) -> str:
    """Remove accidental outer ```markdown fences around an otherwise-Markdown output."""
    stripped = text.strip()
    if not stripped.startswith("```"):
        return text.rstrip()

    lines = stripped.splitlines()
    if not lines:
        return ""

    opening = lines[0].strip().lower()
    if not opening.startswith("```"):
        return text.rstrip()

    # If the model wrapped the whole response in a fence, strip it.
    if len(lines) >= 2 and lines[-1].strip() == "```":
        return "\n".join(lines[1:-1]).rstrip()

    # If the model started a fence but didn't close it (truncation), drop the opening fence line.
    if opening in {"```", "```markdown", "```md"}:
        return "\n".join(lines[1:]).rstrip()

    return text.rstrip()


async def _rewrite_block(
    *,
    model: str,
    block: Block,
    critique_records: list[dict[str, Any]],
) -> str:
    from agents import Agent, ModelSettings, Runner, SQLiteSession

    editor_instructions = (
        "You are an editor. Produce a revised version of the provided Markdown block.\n"
        "Constraints:\n"
        "- Keep the voice clinical and precise (Bitcoin whitepaper vibe).\n"
        "- Preserve the block's heading (if present) and structure.\n"
        "- Incorporate critique items where valid.\n"
        "- Do not introduce new factual claims that require external citations.\n"
        "- Keep Markdown formatting valid.\n"
        "Output ONLY the revised Markdown block, no preface.\n"
    )
    agent = Agent(
        name=f"Editor-{block.block_id}",
        instructions=editor_instructions,
        model=model,
        model_settings=ModelSettings(temperature=0.2, max_tokens=3500),
    )
    session = SQLiteSession(db_path=":memory:", session_id=f"whitepaper-editor-{block.block_id}")

    critique_json = json.dumps(critique_records, ensure_ascii=False)
    prompt = (
        f"Block id: {block.block_id}\n"
        f"Heading path: {block.heading_path}\n\n"
        "Original block:\n"
        "```markdown\n"
        f"{block.text}\n"
        "```\n\n"
        "Critique records for this block (JSON):\n"
        "```json\n"
        f"{critique_json}\n"
        "```\n"
    )

    result = await Runner.run(agent, prompt, session=session)
    return _strip_wrapping_code_fence(str(result.final_output or ""))


async def _rewrite_document_by_blocks(
    *,
    model: str,
    blocks: list[Block],
    critique_records: list[dict[str, Any]],
    max_concurrency: int,
) -> str:
    critiques_by_block: dict[str, list[dict[str, Any]]] = {}
    for record in critique_records:
        block_id = str(record.get("block_id", "")).strip()
        if not block_id:
            continue
        if record.get("comments"):
            critiques_by_block.setdefault(block_id, []).append(record)

    semaphore = asyncio.Semaphore(max_concurrency)

    async def run_one(block: Block) -> tuple[str, str]:
        async with semaphore:
            revised = await _rewrite_block(
                model=model,
                block=block,
                critique_records=critiques_by_block.get(block.block_id, []),
            )
            return block.block_id, revised

    tasks = [asyncio.create_task(run_one(block)) for block in blocks]
    results: dict[str, str] = {}
    for task in asyncio.as_completed(tasks):
        block_id, revised = await task
        results[block_id] = revised

    stitched: list[str] = []
    for block in blocks:
        text = results.get(block.block_id, block.text).rstrip()
        if text:
            stitched.append(text)

    return "\n\n".join(stitched).rstrip() + "\n"


def review_whitepaper(
    *,
    input_path: Path,
    outdir: Path,
    model: str,
    editor_model: str | None,
    max_blocks: int,
    max_concurrency: int,
    rewrite: bool,
    rewrite_mode: str,
    reviewers_config: Path | None,
) -> None:
    if not input_path.exists():
        raise FileNotFoundError(f"Input not found: {input_path}")

    _maybe_load_dotenv(Path.cwd() / ".env")

    lines = _load_markdown(input_path)
    blocks = _split_into_blocks(lines, max_blocks=max_blocks)
    if reviewers_config is not None:
        reviewers = _load_reviewers_config(reviewers_config)
        console.print(f"[bold]Reviewers config:[/bold] {reviewers_config}")
    else:
        reviewers = _reviewers()

    outdir.mkdir(parents=True, exist_ok=True)
    comments_path = outdir / "comments.jsonl"
    summary_path = outdir / "summary.md"
    revised_path = outdir / "revised.md"

    console.print(f"[bold]Input:[/bold] {input_path}")
    console.print(f"[bold]Blocks:[/bold] {len(blocks)} (cap {max_blocks})")
    console.print(f"[bold]Reviewers:[/bold] {', '.join(r.name for r in reviewers)}")
    console.print(f"[bold]Model:[/bold] {model}")
    if editor_model:
        console.print(f"[bold]Editor model:[/bold] {editor_model}")
    console.print(f"[bold]Outdir:[/bold] {outdir}")

    async def run_all() -> list[dict[str, Any]]:
        semaphore = asyncio.Semaphore(max_concurrency)

        async def run_one(reviewer: Reviewer, block: Block) -> dict[str, Any]:
            async with semaphore:
                numbered = _numbered_block(lines, block.start_line, block.end_line)
                return await _run_reviewer(
                    reviewer,
                    model=model,
                    numbered_context=numbered,
                    block=block,
                )

        tasks = [
            asyncio.create_task(run_one(reviewer, block))
            for block in blocks
            for reviewer in reviewers
        ]
        results: list[dict[str, Any]] = []
        for task in asyncio.as_completed(tasks):
            results.append(await task)
        return results

    critique_records = asyncio.run(run_all())

    _write_jsonl(comments_path, critique_records)
    _write_summary(summary_path, critique_records)
    console.print(f"[green]Wrote[/green] {comments_path}")
    console.print(f"[green]Wrote[/green] {summary_path}")

    if not rewrite:
        console.print("[yellow]Rewrite disabled[/yellow] (--no-rewrite)")
        return

    if rewrite_mode not in {"blocks", "full"}:
        raise ValueError(f"Unsupported rewrite mode: {rewrite_mode}")

    if rewrite_mode == "full":
        original_text = "\n".join(lines)
        revised_text = asyncio.run(
            _rewrite_document(
                model=editor_model or model,
                original_text=original_text,
                critique_records=critique_records,
            )
        )
        revised_text = _strip_wrapping_code_fence(revised_text)
    else:
        revised_text = asyncio.run(
            _rewrite_document_by_blocks(
                model=editor_model or model,
                blocks=blocks,
                critique_records=critique_records,
                max_concurrency=max_concurrency,
            )
        )

    revised_path.write_text(revised_text.rstrip() + "\n", encoding="utf-8")
    console.print(f"[green]Wrote[/green] {revised_path}")


def _maybe_load_dotenv(path: Path) -> None:
    """Best-effort .env loader for OPENAI_API_KEY and similar vars.

    This is intentionally minimal and does not override existing environment variables.
    """
    if "OPENAI_API_KEY" in os.environ:
        return
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line.removeprefix("export ").strip()
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if not key or key in os.environ:
            continue
        os.environ[key] = value
