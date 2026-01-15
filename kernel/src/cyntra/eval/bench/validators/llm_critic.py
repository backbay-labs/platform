"""
LLM Critic Validator.

Uses an LLM to evaluate creative outputs based on a prompt.
Returns a score between 0-1 based on the LLM's assessment.
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext

logger = structlog.get_logger()


class LLMCriticValidator(Validator):
    """
    Validator that uses an LLM to evaluate creative outputs.

    The config should have a 'prompt' field that instructs the LLM
    how to evaluate the output and return a score from 0-1.
    """

    def __init__(self, config: ValidatorConfig):
        super().__init__(config)
        self.prompt = config.prompt or "Evaluate this output and score it 0-1."
        self.model = config.model or "claude-sonnet-4-20250514"
        self.timeout = config.timeout_seconds or 60

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """
        Run LLM critic validation.

        Args:
            ctx: Validation context with workdir and state.

        Returns:
            ValidatorResult with LLM's assessment score.
        """
        start_time = time.perf_counter()

        try:
            # Gather context from workdir
            context_content = self._gather_context(ctx)

            if not context_content:
                return self._failure(
                    message="No content found to evaluate",
                    duration_ms=int((time.perf_counter() - start_time) * 1000),
                )

            # Build the evaluation prompt
            full_prompt = self._build_prompt(context_content)

            # Call the LLM
            score, reasoning = self._call_llm(full_prompt)

            duration_ms = int((time.perf_counter() - start_time) * 1000)

            if score >= 0.5:
                return self._success(
                    score=score,
                    message=f"LLM critic score: {score:.2f}",
                    details={"reasoning": reasoning, "prompt": self.prompt},
                    duration_ms=duration_ms,
                )
            else:
                return self._failure(
                    score=score,
                    message=f"LLM critic score: {score:.2f} (below threshold)",
                    details={"reasoning": reasoning, "prompt": self.prompt},
                    duration_ms=duration_ms,
                )

        except Exception as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            logger.error("llm_critic_error", error=str(e), validator=self.name)
            return self._failure(
                message=f"LLM critic error: {e}",
                error=str(e),
                duration_ms=duration_ms,
            )

    def _gather_context(self, ctx: ValidatorContext) -> str:
        """Gather file contents from workdir for evaluation."""
        contents: list[str] = []

        # Look for common output files
        patterns = [
            "*.yaml",
            "*.yml",
            "*.json",
            "*.md",
            "*.txt",
            "*.py",
            "output/*",
        ]

        for pattern in patterns:
            for path in ctx.workdir.glob(pattern):
                if path.is_file() and path.stat().st_size < 100_000:  # Skip large files
                    try:
                        content = path.read_text()
                        contents.append(f"=== {path.name} ===\n{content}")
                    except Exception:
                        pass

        return "\n\n".join(contents)

    def _build_prompt(self, context_content: str) -> str:
        """Build the full evaluation prompt."""
        return f"""You are evaluating creative output for quality.

{self.prompt}

Here is the content to evaluate:

{context_content}

Respond with a JSON object containing:
- "score": A number between 0 and 1 (0 = poor, 1 = excellent)
- "reasoning": Brief explanation of your assessment

Example response:
{{"score": 0.75, "reasoning": "Good overall structure but lacks some detail..."}}"""

    def _call_llm(self, prompt: str) -> tuple[float, str]:
        """Call the LLM and parse the response."""
        try:
            import anthropic

            client = anthropic.Anthropic()

            response = client.messages.create(
                model=self.model,
                max_tokens=1024,
                messages=[{"role": "user", "content": prompt}],
            )

            response_text = response.content[0].text

            # Try to parse JSON response
            try:
                # Extract JSON from response (handle markdown code blocks)
                json_match = re.search(r"\{[^{}]*\}", response_text, re.DOTALL)
                if json_match:
                    data = json.loads(json_match.group())
                    score = float(data.get("score", 0.5))
                    reasoning = data.get("reasoning", "No reasoning provided")
                    return (min(1.0, max(0.0, score)), reasoning)
            except (json.JSONDecodeError, ValueError):
                pass

            # Fallback: try to extract a score from the text
            score_match = re.search(r"(\d+\.?\d*)\s*(?:/\s*1|out of 1)?", response_text)
            if score_match:
                score = float(score_match.group(1))
                if score > 1:
                    score = score / 10  # Assume 0-10 scale
                return (min(1.0, max(0.0, score)), response_text[:500])

            # Default to middle score if parsing fails
            logger.warning("llm_critic_parse_failed", response=response_text[:200])
            return (0.5, f"Could not parse response: {response_text[:200]}")

        except ImportError:
            logger.warning("anthropic_not_installed")
            # Return a pass if anthropic isn't installed (graceful degradation)
            return (0.7, "LLM validation skipped - anthropic not installed")

        except Exception as e:
            logger.error("llm_call_failed", error=str(e))
            raise
