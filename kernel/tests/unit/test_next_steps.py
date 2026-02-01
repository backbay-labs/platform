from __future__ import annotations

from cyntra.core.runner.next_steps import generate_next_steps_bundle, render_next_steps_markdown


def test_generate_next_steps_bundle_limits_candidates_per_gate() -> None:
    verification = {
        "all_passed": False,
        "blocking_failures": ["test", "fab-realism"],
        "gates": {
            "test": {"passed": False, "exit_code": 1},
            "fab-realism": {
                "passed": False,
                "next_actions": [
                    {
                        "priority": 1,
                        "fail_code": "FAB_GEOMETRY",
                        "instructions": "Fix non-manifold geometry and re-export.",
                    }
                ],
            },
            "debug_analysis": {
                "debug-specialist": {
                    "diagnostics": [
                        {"gate": "test", "suggestions": ["Re-run failing tests with -x."]},
                        {"gate": "fab-realism", "suggestions": ["Check texture paths."]},
                    ]
                }
            },
        },
    }

    bundle = generate_next_steps_bundle(verification, candidates_per_gate=1, max_steps=50)

    # One candidate per failing gate (in order).
    assert [(c.gate, c.source) for c in bundle.candidates] == [
        ("test", "debug_specialist"),
        ("fab-realism", "gate_next_actions"),
    ]

    # Merged steps should include content from selected candidates.
    merged_text = "\n".join(bundle.merged_steps)
    assert "Re-run failing tests" in merged_text
    assert "Fix non-manifold geometry" in merged_text


def test_render_next_steps_markdown_includes_merged_plan() -> None:
    verification = {
        "all_passed": False,
        "blocking_failures": ["typecheck"],
        "gates": {
            "typecheck": {"passed": False, "exit_code": 1},
            "debug_analysis": {
                "debug-specialist": {
                    "diagnostics": [
                        {"gate": "typecheck", "suggestions": ["Add explicit return type annotations."]}
                    ]
                }
            },
        },
    }

    bundle = generate_next_steps_bundle(verification, candidates_per_gate=2, max_steps=5)
    rendered = render_next_steps_markdown(bundle, attempt=2)

    assert "## Kernel Next Steps (Attempt 2)" in rendered
    assert "### Merged Plan" in rendered
    assert "- [ ] Add explicit return type annotations." in rendered
