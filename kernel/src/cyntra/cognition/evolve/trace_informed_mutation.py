"""
Trace-Informed Mutation System.

Enhances genome mutations using feedback from trace analysis:
1. Reinforce patterns that correlate with success
2. Remove/modify patterns that correlate with failure
3. Apply LLM-suggested mutations from reflection

This is the key bridge between:
- Trace analysis (what worked/failed)
- Genome mutation (evolving prompts)
"""

from __future__ import annotations

import random
from copy import deepcopy
from typing import Any

from cyntra.cognition.evolve.genome import genome_id_from_data
from cyntra.cognition.evolve.mutation import mutate_genome as base_mutate_genome


# Patterns and their associated instruction reinforcements
PATTERN_TO_INSTRUCTIONS: dict[str, list[str]] = {
    "explicit_planning": [
        "Always start with an explicit plan before implementing changes.",
        "Break down complex tasks into numbered steps before executing.",
        "Document your approach in a ## Plan section at the start.",
    ],
    "runs_tests": [
        "Run tests after making changes to verify correctness.",
        "Use pytest for validation before completing the task.",
        "Verify your changes don't break existing functionality.",
    ],
    "structured_thinking": [
        "Think step-by-step through complex problems.",
        "Use phrases like 'First...', 'Next...' to organize your approach.",
        "Document your reasoning process explicitly.",
    ],
    "verification_step": [
        "Always verify your solution addresses the original requirements.",
        "Check your work before marking the task complete.",
        "Re-read the requirements after implementing to ensure completeness.",
    ],
    "uses_ripgrep": [
        "Use rg (ripgrep) for fast codebase search.",
        "Prefer repo-local commands for file search.",
        "Search the codebase before making assumptions.",
    ],
}

# Failure patterns and instructions to remove/modify
FAILURE_PATTERN_FIXES: dict[str, dict[str, Any]] = {
    "tool_sequence:Edit->Edit->Edit": {
        "remove_instruction_keywords": ["multiple", "several"],
        "add_instructions": ["Make focused, single-purpose edits."],
    },
    "tool_sequence:Bash->Bash->Bash": {
        "add_instructions": ["Prefer combined commands over multiple shell invocations."],
    },
    "high_token_usage": {
        "add_instructions": [
            "Be concise and information-dense.",
            "Avoid unnecessary explanations or verbose output.",
        ],
        "modify_sampling": {"temperature": -0.1},  # Lower temperature for more focus
    },
}


def mutate_genome_with_feedback(
    parent: dict[str, Any],
    rng: random.Random,
    feedback: dict[str, Any] | None = None,
    *,
    mutation_strength: float = 1.0,
    feedback_strength: float = 0.8,
) -> dict[str, Any]:
    """
    Mutate genome using trace feedback to guide evolution.

    This extends base mutation with:
    1. Pattern reinforcement from successful traces
    2. Failure pattern correction
    3. LLM-suggested mutations

    Args:
        parent: Parent genome dictionary.
        rng: Random number generator for determinism.
        feedback: Feedback from EvolutionFeedbackIntegrator (optional).
        mutation_strength: Base mutation strength (0-1).
        feedback_strength: How strongly to apply feedback (0-1).

    Returns:
        Mutated child genome.
    """
    # Start with base mutation
    genome = base_mutate_genome(parent, rng, mutation_strength=mutation_strength)

    if not feedback:
        return genome

    # Apply feedback-driven mutations
    genome = _apply_pattern_reinforcement(genome, feedback, rng, feedback_strength)
    genome = _apply_failure_corrections(genome, feedback, rng, feedback_strength)
    genome = _apply_llm_suggestions(genome, feedback, rng, feedback_strength)

    # Recompute genome ID
    genome["genome_id"] = genome_id_from_data(genome)

    return genome


def _apply_pattern_reinforcement(
    genome: dict[str, Any],
    feedback: dict[str, Any],
    rng: random.Random,
    strength: float,
) -> dict[str, Any]:
    """Add instructions for successful patterns."""
    patterns_to_keep = feedback.get("patterns_to_reinforce", [])

    if not patterns_to_keep:
        return genome

    blocks = genome.get("instruction_blocks", [])
    if not isinstance(blocks, list):
        blocks = []

    for pattern in patterns_to_keep:
        if pattern not in PATTERN_TO_INSTRUCTIONS:
            continue

        # Probabilistically add instruction for this pattern
        if rng.random() < strength:
            candidates = PATTERN_TO_INSTRUCTIONS[pattern]
            instruction = rng.choice(candidates)

            # Check if similar instruction already exists
            instruction_lower = instruction.lower()
            already_has = any(
                isinstance(b, str) and instruction_lower[:30] in b.lower()
                for b in blocks
            )

            if not already_has:
                blocks.append(instruction)

    genome["instruction_blocks"] = blocks
    return genome


def _apply_failure_corrections(
    genome: dict[str, Any],
    feedback: dict[str, Any],
    rng: random.Random,
    strength: float,
) -> dict[str, Any]:
    """Correct genome based on failure patterns."""
    failure_patterns = feedback.get("failure_patterns", [])
    transfer_insights = feedback.get("transfer_insights", [])

    # Check for high token usage insight
    if any("more tokens" in insight.lower() for insight in transfer_insights):
        failure_patterns.append("high_token_usage")

    if not failure_patterns:
        return genome

    blocks = genome.get("instruction_blocks", [])
    if not isinstance(blocks, list):
        blocks = []

    sampling = genome.get("sampling", {})
    if not isinstance(sampling, dict):
        sampling = {}

    for pattern in failure_patterns:
        fix = FAILURE_PATTERN_FIXES.get(pattern)
        if not fix:
            continue

        if rng.random() > strength:
            continue

        # Remove instructions with certain keywords
        keywords_to_remove = fix.get("remove_instruction_keywords", [])
        if keywords_to_remove:
            blocks = [
                b for b in blocks
                if not any(kw.lower() in str(b).lower() for kw in keywords_to_remove)
            ]

        # Add corrective instructions
        for instruction in fix.get("add_instructions", []):
            if instruction not in blocks:
                blocks.append(instruction)

        # Modify sampling parameters
        sampling_mods = fix.get("modify_sampling", {})
        for param, delta in sampling_mods.items():
            current = sampling.get(param, 0.5)
            if isinstance(current, (int, float)) and isinstance(delta, (int, float)):
                new_val = max(0.0, min(1.0, current + delta))
                sampling[param] = round(new_val, 3)

    genome["instruction_blocks"] = blocks
    genome["sampling"] = sampling
    return genome


def _apply_llm_suggestions(
    genome: dict[str, Any],
    feedback: dict[str, Any],
    rng: random.Random,
    strength: float,
) -> dict[str, Any]:
    """Apply LLM-generated mutation suggestions."""
    suggestions = feedback.get("prompt_mutations", [])

    if not suggestions:
        return genome

    blocks = genome.get("instruction_blocks", [])
    if not isinstance(blocks, list):
        blocks = []

    system_prompt = genome.get("system_prompt", "")
    if not isinstance(system_prompt, str):
        system_prompt = ""

    for suggestion in suggestions:
        if rng.random() > strength:
            continue

        suggestion_type = suggestion.get("type")
        target = suggestion.get("target")
        text = suggestion.get("suggestion", "")

        if suggestion_type == "reinforce":
            if target == "system_prompt":
                # Append to system prompt if not already present
                if text and text not in system_prompt:
                    system_prompt = f"{system_prompt}\n\n{text}".strip()

            elif target == "instruction_blocks":
                # Add as instruction block
                if text and text not in blocks:
                    blocks.append(text)

        elif suggestion_type == "remove":
            if target == "instruction_blocks":
                # Remove matching instruction
                keyword = text.lower()
                blocks = [b for b in blocks if keyword not in str(b).lower()]

        elif suggestion_type == "modify":
            # More complex modifications - placeholder for future
            pass

    genome["instruction_blocks"] = blocks
    genome["system_prompt"] = system_prompt
    return genome


def create_feedback_aware_mutator(
    feedback: dict[str, Any] | None = None,
    feedback_strength: float = 0.8,
):
    """
    Factory to create a mutation function that includes feedback.

    Use this to pass to the evolution harness.
    """
    def mutator(parent: dict[str, Any], rng: random.Random, **kwargs) -> dict[str, Any]:
        return mutate_genome_with_feedback(
            parent,
            rng,
            feedback=feedback,
            feedback_strength=feedback_strength,
            **kwargs,
        )

    return mutator
