#!/usr/bin/env python3
"""
Brainstorm Design Skill - Socratic multi-turn design refinement.

Inspired by obra/superpowers brainstorming skill.

Process:
1. UNDERSTAND - Clarify requirements and constraints
2. EXPLORE - Generate multiple design options
3. CRITIQUE - Challenge each option with questions
4. SYNTHESIZE - Combine best elements into final design

Use this BEFORE implementing complex features to avoid false starts.
Progressive disclosure: Start simple, reveal complexity as design matures.
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class DesignOption:
    """A design option to consider."""

    name: str
    approach: str
    complexity: str  # low, medium, high
    trade_offs: str
    score: float = 0.0


@dataclass
class CritiqueQuestion:
    """A critique question for a design option."""

    option_name: str
    question: str
    answer: str = ""
    vulnerability_found: bool = False


@dataclass
class DesignUnderstanding:
    """Clarified understanding of the problem."""

    problem_restatement: str
    constraints: list[str]
    success_criteria: list[str]
    clarifying_questions: list[str] = field(default_factory=list)


# Common design patterns and their trade-offs
DESIGN_PATTERNS = {
    "caching": {
        "options": [
            DesignOption(
                name="Simple TTL cache",
                approach="functools.lru_cache with time-based expiry",
                complexity="low",
                trade_offs="Simple but stale data possible",
            ),
            DesignOption(
                name="Event-driven invalidation",
                approach="In-memory cache with pub/sub invalidation",
                complexity="medium",
                trade_offs="Fresh data but more complex",
            ),
            DesignOption(
                name="Read-through with versioning",
                approach="Cache with version numbers, check on read",
                complexity="high",
                trade_offs="Always fresh but performance overhead",
            ),
        ],
        "critique_questions": [
            "What if TTL is too long/short?",
            "How to handle cache stampede?",
            "What happens at scale?",
        ],
    },
    "async_tasks": {
        "options": [
            DesignOption(
                name="SQLite-backed queue",
                approach="Jobs as rows, workers poll",
                complexity="medium",
                trade_offs="Reliable but polling overhead",
            ),
            DesignOption(
                name="File-based queue",
                approach="Jobs as files, workers watch directory",
                complexity="low",
                trade_offs="Simple but many edge cases",
            ),
            DesignOption(
                name="In-memory with WAL",
                approach="In-memory queue with write-ahead log",
                complexity="high",
                trade_offs="Fast but complex recovery",
            ),
        ],
        "critique_questions": [
            "What happens on process restart?",
            "How to handle job failures?",
            "What about job ordering/priorities?",
        ],
    },
    "authentication": {
        "options": [
            DesignOption(
                name="Session-based auth",
                approach="Server-side sessions with cookies",
                complexity="low",
                trade_offs="Simple but requires session store",
            ),
            DesignOption(
                name="JWT tokens",
                approach="Stateless JWT with refresh tokens",
                complexity="medium",
                trade_offs="Scalable but token revocation hard",
            ),
            DesignOption(
                name="OAuth 2.0",
                approach="Third-party OAuth providers",
                complexity="high",
                trade_offs="Powerful but complex setup",
            ),
        ],
        "critique_questions": [
            "How to handle token revocation?",
            "What about refresh token security?",
            "How to handle multiple devices?",
        ],
    },
}

# Keywords to match problem to patterns
PATTERN_KEYWORDS = {
    "caching": ["cache", "slow", "repeated", "query", "performance", "fast"],
    "async_tasks": ["background", "job", "task", "queue", "async", "worker"],
    "authentication": ["auth", "login", "user", "session", "token", "oauth"],
}


def understand_phase(
    problem_statement: str,
    constraints: list[str] | None = None,
    existing_patterns: list[dict[str, Any]] | None = None,
) -> DesignUnderstanding:
    """
    Phase 1: UNDERSTAND - Clarify requirements and constraints.

    Restate the problem, identify constraints, define success criteria.
    """
    # Restate problem
    problem_restatement = problem_statement

    # Identify constraints
    all_constraints = list(constraints or [])

    # Generate clarifying questions
    clarifying_questions = []
    if not constraints:
        clarifying_questions.append("What technical constraints exist?")
    if "performance" in problem_statement.lower():
        clarifying_questions.append("What are the latency requirements?")
    if "scale" in problem_statement.lower():
        clarifying_questions.append("What scale are we targeting?")

    # Define success criteria
    success_criteria = [
        "Solution solves the stated problem",
        "Implementation is maintainable",
        "Complexity is appropriate for the problem",
    ]

    return DesignUnderstanding(
        problem_restatement=problem_restatement,
        constraints=all_constraints,
        success_criteria=success_criteria,
        clarifying_questions=clarifying_questions,
    )


def explore_phase(
    understanding: DesignUnderstanding,
    anti_patterns: list[dict[str, Any]] | None = None,
    min_options: int = 2,
) -> list[DesignOption]:
    """
    Phase 2: EXPLORE - Generate multiple design options.

    Generate DISTINCT options including boring and interesting approaches.
    """
    options: list[DesignOption] = []

    # Try to match problem to known patterns
    problem_lower = understanding.problem_restatement.lower()
    matched_pattern = None

    for pattern_name, keywords in PATTERN_KEYWORDS.items():
        if any(kw in problem_lower for kw in keywords):
            matched_pattern = pattern_name
            break

    if matched_pattern and matched_pattern in DESIGN_PATTERNS:
        pattern_info = DESIGN_PATTERNS[matched_pattern]
        options.extend(pattern_info["options"])
    else:
        # Generate generic options
        options = [
            DesignOption(
                name="Simple direct approach",
                approach="Implement straightforward solution",
                complexity="low",
                trade_offs="Quick to implement but may not scale",
            ),
            DesignOption(
                name="Abstracted solution",
                approach="Create abstraction layer for flexibility",
                complexity="medium",
                trade_offs="More flexible but added complexity",
            ),
        ]

    # Filter out anti-patterns
    if anti_patterns:
        anti_keywords = []
        for ap in anti_patterns:
            anti_keywords.extend(ap.get("keywords", []))

        options = [
            opt
            for opt in options
            if not any(kw.lower() in opt.name.lower() for kw in anti_keywords)
        ]

    # Ensure minimum options
    while len(options) < min_options:
        options.append(
            DesignOption(
                name=f"Alternative approach {len(options) + 1}",
                approach="Custom solution based on requirements",
                complexity="medium",
                trade_offs="Tailored but requires design work",
            )
        )

    return options[:4]  # Max 4 options


def critique_phase(
    options: list[DesignOption],
    understanding: DesignUnderstanding,
    critique_rounds: int = 1,
) -> list[CritiqueQuestion]:
    """
    Phase 3: CRITIQUE - Challenge each option with questions.

    Act as devil's advocate and challenge assumptions.
    """
    critiques: list[CritiqueQuestion] = []

    # Standard critique questions
    standard_questions = [
        "What could go wrong with this approach?",
        "What happens at scale?",
        "What happens when requirements change?",
    ]

    for option in options:
        for _i, question in enumerate(standard_questions[:critique_rounds]):
            # Generate simulated answer
            answer = f"Consideration for {option.name}: {option.trade_offs}"

            critiques.append(
                CritiqueQuestion(
                    option_name=option.name,
                    question=question,
                    answer=answer,
                    vulnerability_found=option.complexity == "high",
                )
            )

    return critiques


def synthesize_phase(
    options: list[DesignOption],
    critiques: list[CritiqueQuestion],
    understanding: DesignUnderstanding,
) -> tuple[DesignOption, str, list[str]]:
    """
    Phase 4: SYNTHESIZE - Combine best elements into final design.

    Select best option or combine elements from multiple options.
    """
    # Score options based on complexity and vulnerabilities
    for option in options:
        score = 100.0

        # Penalize complexity
        complexity_penalty = {"low": 0, "medium": 10, "high": 25}.get(option.complexity, 15)
        score -= complexity_penalty

        # Penalize vulnerabilities found in critique
        vulnerabilities = sum(
            1 for c in critiques if c.option_name == option.name and c.vulnerability_found
        )
        score -= vulnerabilities * 10

        option.score = score

    # Select best option
    best_option = max(options, key=lambda o: o.score)

    # Generate rationale
    rationale = f"Selected '{best_option.name}' because: "
    rationale += f"Complexity is {best_option.complexity}. "
    rationale += f"Trade-offs: {best_option.trade_offs}."

    # Generate implementation plan
    implementation_plan = [
        f"1. Implement core {best_option.name} approach",
        "2. Add error handling and edge cases",
        "3. Write tests for key scenarios",
        "4. Review against constraints",
    ]

    return best_option, rationale, implementation_plan


def execute(
    problem_statement: str,
    constraints: list[str] | None = None,
    existing_patterns: list[dict[str, Any]] | None = None,
    anti_patterns: list[dict[str, Any]] | None = None,
    disclosure_level: int = 2,
    time_budget: str = "moderate",
) -> dict[str, Any]:
    """
    Execute brainstorm design workflow.

    Args:
        problem_statement: What problem are we solving?
        constraints: Technical or business constraints
        existing_patterns: Patterns already used in codebase
        anti_patterns: Anti-patterns to avoid
        disclosure_level: 1-3, higher = more thorough
        time_budget: quick/moderate/thorough

    Returns:
        {
            "success": bool,
            "understanding": {...},
            "design_options": [...],
            "critique_log": [...],
            "final_design": {...},
            "implementation_plan": [...],
            "decision_rationale": str
        }
    """
    # Configure based on disclosure level
    config = {
        1: {"min_options": 2, "critique_rounds": 1},
        2: {"min_options": 3, "critique_rounds": 2},
        3: {"min_options": 4, "critique_rounds": 3},
    }.get(disclosure_level, {"min_options": 2, "critique_rounds": 1})

    # Adjust for time budget
    if time_budget == "quick":
        config["min_options"] = min(config["min_options"], 2)
        config["critique_rounds"] = 1

    # Phase 1: Understand
    understanding = understand_phase(
        problem_statement=problem_statement,
        constraints=constraints,
        existing_patterns=existing_patterns,
    )

    # Phase 2: Explore
    options = explore_phase(
        understanding=understanding,
        anti_patterns=anti_patterns,
        min_options=config["min_options"],
    )

    # Phase 3: Critique
    critiques = critique_phase(
        options=options,
        understanding=understanding,
        critique_rounds=config["critique_rounds"],
    )

    # Phase 4: Synthesize
    final_design, rationale, implementation_plan = synthesize_phase(
        options=options,
        critiques=critiques,
        understanding=understanding,
    )

    return {
        "success": True,
        "understanding": {
            "problem": understanding.problem_restatement,
            "constraints": understanding.constraints,
            "success_criteria": understanding.success_criteria,
            "clarifying_questions": understanding.clarifying_questions,
        },
        "design_options": [
            {
                "name": opt.name,
                "approach": opt.approach,
                "complexity": opt.complexity,
                "trade_offs": opt.trade_offs,
            }
            for opt in options
        ],
        "critique_log": [
            {
                "option": c.option_name,
                "question": c.question,
                "answer": c.answer,
            }
            for c in critiques
        ],
        "final_design": {
            "name": final_design.name,
            "approach": final_design.approach,
            "complexity": final_design.complexity,
        },
        "implementation_plan": implementation_plan,
        "decision_rationale": rationale,
    }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Brainstorm design - Socratic design refinement")
    parser.add_argument(
        "problem_statement",
        help="Description of the problem to solve",
    )
    parser.add_argument(
        "--constraints",
        nargs="*",
        help="Technical or business constraints",
    )
    parser.add_argument(
        "--level",
        type=int,
        default=2,
        choices=[1, 2, 3],
        help="Disclosure level (1=quick, 2=moderate, 3=thorough)",
    )
    parser.add_argument(
        "--time",
        choices=["quick", "moderate", "thorough"],
        default="moderate",
        help="Time budget",
    )
    parser.add_argument(
        "--output",
        "-o",
        help="Output file (default: stdout)",
    )

    args = parser.parse_args()

    result = execute(
        problem_statement=args.problem_statement,
        constraints=args.constraints,
        disclosure_level=args.level,
        time_budget=args.time,
    )

    output = json.dumps(result, indent=2)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)


if __name__ == "__main__":
    main()
