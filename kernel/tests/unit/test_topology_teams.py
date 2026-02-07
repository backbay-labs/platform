"""
Unit tests for teams-aware topology compilation (Phase 5).

Tests that the ClaudeCompiler generates correct output when
teams_enabled=True vs False, verifying backward compatibility
and new Agent Teams instructions.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

import pytest

from cyntra.core.topology.claude_compiler import (
    ClaudeCompiler,
    ClaudeOrchestrationPlan,
    ClaudePhaseSpec,
    ClaudeSkillSpec,
    ClaudeTaskSpec,
    ROLE_TO_SUBAGENT,
    ROLE_TO_TEAMMATE,
)
from cyntra.core.topology.schema import (
    AgentSpec,
    ModelTier,
    SynthesisMode,
    TaskTopology,
    TopologyPhase,
)
from cyntra.core.topology.templates import TopologyTemplate


# =============================================================================
# ROLE_TO_TEAMMATE Mapping Tests
# =============================================================================


class TestRoleToTeammateMapping:
    """Tests for the ROLE_TO_TEAMMATE mapping."""

    def test_all_subagent_roles_covered(self):
        """Every role in ROLE_TO_SUBAGENT must also be in ROLE_TO_TEAMMATE."""
        for role in ROLE_TO_SUBAGENT:
            assert role in ROLE_TO_TEAMMATE, (
                f"Role '{role}' is in ROLE_TO_SUBAGENT but missing from ROLE_TO_TEAMMATE"
            )

    def test_teammate_entries_have_required_keys(self):
        """Each ROLE_TO_TEAMMATE entry must have subagent_type and model."""
        for role, info in ROLE_TO_TEAMMATE.items():
            assert "subagent_type" in info, f"Role '{role}' missing subagent_type"
            assert "model" in info, f"Role '{role}' missing model"

    def test_known_roles_present(self):
        """Verify the specific roles listed in the spec are present."""
        expected_roles = [
            "researcher",
            "explorer",
            "implementer",
            "reviewer",
            "planner",
            "writer",
            "executor",
            "critic",
            "synthesizer",
        ]
        for role in expected_roles:
            assert role in ROLE_TO_TEAMMATE, f"Expected role '{role}' not in ROLE_TO_TEAMMATE"

    def test_specific_mappings(self):
        """Spot-check a few specific mappings from the spec."""
        assert ROLE_TO_TEAMMATE["researcher"]["subagent_type"] == "web-researcher"
        assert ROLE_TO_TEAMMATE["explorer"]["subagent_type"] == "Explore"
        assert ROLE_TO_TEAMMATE["explorer"]["model"] == "haiku"
        assert ROLE_TO_TEAMMATE["implementer"]["subagent_type"] == "general-purpose"
        assert ROLE_TO_TEAMMATE["implementer"]["model"] == "opus"
        assert ROLE_TO_TEAMMATE["reviewer"]["subagent_type"] == "superpowers:code-reviewer"
        assert ROLE_TO_TEAMMATE["planner"]["subagent_type"] == "Plan"


# =============================================================================
# Skill Frontmatter Tests
# =============================================================================


class TestSkillFrontmatterTeamsMode:
    """Tests for teams_mode in skill frontmatter."""

    def test_teams_mode_in_frontmatter_when_true(self):
        """Skill with teams_mode=True should include teams_mode: true in YAML."""
        skill = ClaudeSkillSpec(
            name="test-skill",
            description="Test",
            triggers=["/test"],
            content="# Content",
            teams_mode=True,
        )
        md = skill.to_markdown()
        assert "teams_mode: true" in md

    def test_no_teams_mode_in_frontmatter_when_false(self):
        """Skill with teams_mode=False should NOT include teams_mode line."""
        skill = ClaudeSkillSpec(
            name="test-skill",
            description="Test",
            triggers=["/test"],
            content="# Content",
            teams_mode=False,
        )
        md = skill.to_markdown()
        assert "teams_mode" not in md

    def test_teams_mode_default_is_false(self):
        """Default teams_mode should be False."""
        skill = ClaudeSkillSpec(
            name="test-skill",
            description="Test",
            triggers=["/test"],
            content="# Content",
        )
        assert skill.teams_mode is False
        md = skill.to_markdown()
        assert "teams_mode" not in md

    def test_saved_skill_includes_teams_mode(self):
        """When saved to disk, teams_mode should appear in the file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            skill = ClaudeSkillSpec(
                name="teams-skill",
                description="Teams test",
                triggers=["/teams-skill"],
                content="# Teams Content",
                teams_mode=True,
            )
            filepath = skill.save(Path(tmpdir))
            content = filepath.read_text()
            assert "teams_mode: true" in content


# =============================================================================
# Orchestration Plan Teams Instructions Tests
# =============================================================================


class TestOrchestrationPlanTeamsInstructions:
    """Tests for ClaudeOrchestrationPlan teams-aware execution instructions."""

    @pytest.fixture
    def simple_plan(self) -> ClaudeOrchestrationPlan:
        """A simple plan with one phase and two tasks."""
        tasks = [
            ClaudeTaskSpec("research:researcher_0", "Research the topic", "web-researcher", "sonnet"),
            ClaudeTaskSpec("research:writer_0", "Write a summary", "general-purpose", "sonnet"),
        ]
        phase = ClaudePhaseSpec(
            name="research",
            tasks=tasks,
            synthesis_mode="merge",
            synthesis_instructions="Merge all research findings.",
        )
        return ClaudeOrchestrationPlan(
            topology_name="test-plan",
            phases=[phase],
        )

    @pytest.fixture
    def multi_phase_plan(self) -> ClaudeOrchestrationPlan:
        """A plan with two phases."""
        phase1_tasks = [
            ClaudeTaskSpec("explore:researcher_0", "Explore codebase", "web-researcher"),
        ]
        phase2_tasks = [
            ClaudeTaskSpec("implement:executor_0", "Implement changes", "general-purpose", "opus"),
        ]
        phase1 = ClaudePhaseSpec(
            name="explore",
            tasks=phase1_tasks,
            synthesis_mode="merge",
            synthesis_instructions="Summarize exploration.",
        )
        phase2 = ClaudePhaseSpec(
            name="implement",
            tasks=phase2_tasks,
            synthesis_mode="cascade",
        )
        return ClaudeOrchestrationPlan(
            topology_name="explore-implement",
            phases=[phase1, phase2],
        )

    def test_teams_disabled_produces_subagent_instructions(self, simple_plan: ClaudeOrchestrationPlan):
        """teams_enabled=False should produce the original subagent instructions."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=False)

        assert "# Topology Execution Plan: test-plan" in instructions
        assert "Agents to Launch (ALL in one message)" in instructions
        assert "Agent 1:" in instructions
        assert "Agent 2:" in instructions
        # Should NOT contain teams-specific keywords
        assert "Agent Teams" not in instructions
        assert "TaskCreate" not in instructions
        assert "SendMessage" not in instructions
        assert "shutdown_request" not in instructions

    def test_teams_enabled_produces_teams_instructions(self, simple_plan: ClaudeOrchestrationPlan):
        """teams_enabled=True should produce Agent Teams instructions."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=True)

        assert "# Topology Execution Plan: test-plan" in instructions
        assert "Agent Teams" in instructions
        assert "TaskCreate" in instructions
        assert "SendMessage" in instructions
        assert "shutdown_request" in instructions
        assert "Teammates to Spawn" in instructions

    def test_teams_instructions_contain_phase_coordination(self, simple_plan: ClaudeOrchestrationPlan):
        """Teams instructions should include coordination section per phase."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=True)

        assert "### Coordination" in instructions
        assert "Spawn each teammate" in instructions
        assert "Wait for all teammates" in instructions

    def test_teams_instructions_contain_synthesis(self, simple_plan: ClaudeOrchestrationPlan):
        """Teams instructions should include synthesis instructions when present."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=True)

        assert "### Synthesis (after all teammates complete)" in instructions
        assert "Merge all research findings." in instructions

    def test_teams_instructions_contain_cleanup(self, simple_plan: ClaudeOrchestrationPlan):
        """Teams instructions should include cleanup section."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=True)

        assert "## Cleanup" in instructions
        assert "TaskUpdate" in instructions
        assert "shutdown_request" in instructions

    def test_teams_instructions_multi_phase(self, multi_phase_plan: ClaudeOrchestrationPlan):
        """Multi-phase plans should have per-phase sections in teams mode."""
        instructions = multi_phase_plan.to_execution_instructions(teams_enabled=True)

        assert "## Phase 1: explore" in instructions
        assert "## Phase 2: implement" in instructions
        assert "explore-implement" in instructions

    def test_default_is_subagent_mode(self, simple_plan: ClaudeOrchestrationPlan):
        """Calling to_execution_instructions() with no args should produce subagent output."""
        default_instructions = simple_plan.to_execution_instructions()
        explicit_false = simple_plan.to_execution_instructions(teams_enabled=False)
        assert default_instructions == explicit_false

    def test_teams_instructions_use_teammate_table(self, simple_plan: ClaudeOrchestrationPlan):
        """Teams instructions should render a markdown table of teammates."""
        instructions = simple_plan.to_execution_instructions(teams_enabled=True)

        assert "| # | Role | Subagent Type | Model |" in instructions
        assert "|---|------|---------------|-------|" in instructions


# =============================================================================
# Compiler compile_topology Teams Tests
# =============================================================================


class TestCompileTopologyTeams:
    """Tests for ClaudeCompiler.compile_topology with teams_enabled."""

    @pytest.fixture
    def simple_topology(self) -> TaskTopology:
        """A simple topology with one phase."""
        agents = [
            AgentSpec(role="researcher", prompt_template="Research the topic"),
            AgentSpec(role="writer", prompt_template="Write the summary"),
        ]
        phase = TopologyPhase(
            name="research",
            agents=agents,
            synthesis_mode=SynthesisMode.MERGE,
        )
        return TaskTopology(
            name="simple-topo",
            phases=[phase],
            task_description="Test task",
        )

    def test_compile_topology_teams_false_backward_compat(self, simple_topology: TaskTopology):
        """compile_topology with teams_enabled=False should match original behavior."""
        compiler = ClaudeCompiler()

        # Default (no kwarg) behavior
        skill_default, plan_default = compiler.compile_topology(simple_topology)
        # Explicit False
        skill_false, plan_false = compiler.compile_topology(simple_topology, teams_enabled=False)

        # Both should produce identical non-teams content
        assert skill_default.teams_mode is False
        assert skill_false.teams_mode is False
        assert "teams_mode" not in skill_default.to_markdown()
        assert "teams_mode" not in skill_false.to_markdown()
        assert "Agent Teams" not in skill_default.content
        assert "Programmatic Usage" in skill_default.content

    def test_compile_topology_teams_true(self, simple_topology: TaskTopology):
        """compile_topology with teams_enabled=True should produce teams output."""
        compiler = ClaudeCompiler()
        skill, plan = compiler.compile_topology(simple_topology, teams_enabled=True)

        assert skill.teams_mode is True
        assert "teams_mode: true" in skill.to_markdown()
        assert "Agent Teams" in skill.content
        assert "Teams Orchestration" in skill.content
        assert "Execution Mode:** Agent Teams" in skill.content

    def test_compile_topology_teams_uses_teammate_mapping(self, simple_topology: TaskTopology):
        """Teams mode should use ROLE_TO_TEAMMATE for role/model in phase tables."""
        compiler = ClaudeCompiler()
        skill, _ = compiler.compile_topology(simple_topology, teams_enabled=True)

        # Researcher should map to web-researcher / sonnet from ROLE_TO_TEAMMATE
        assert "web-researcher" in skill.content
        # Writer should map to general-purpose / sonnet
        assert "sonnet" in skill.content

    def test_compile_topology_teams_false_uses_subagent_mapping(self, simple_topology: TaskTopology):
        """Non-teams mode should use ROLE_TO_SUBAGENT for role/model in phase tables."""
        compiler = ClaudeCompiler()
        skill, _ = compiler.compile_topology(simple_topology, teams_enabled=False)

        # Should have Programmatic Usage section, not Teams Orchestration
        assert "Programmatic Usage" in skill.content
        assert "Teams Orchestration" not in skill.content


# =============================================================================
# Compiler compile_template Teams Tests
# =============================================================================


class TestCompileTemplateTeams:
    """Tests for ClaudeCompiler.compile_template with teams_enabled."""

    @pytest.fixture
    def template(self) -> TopologyTemplate:
        """A simple template."""
        return TopologyTemplate.from_dict({
            "name": "test-template",
            "description": "A test template",
            "triggers": [{"description_contains": ["test"]}],
            "phases": [
                {
                    "name": "explore",
                    "agent_role": "researcher",
                    "parallelism": 3,
                },
                {
                    "name": "implement",
                    "agent_role": "executor",
                    "parallelism": 1,
                },
            ],
        })

    def test_compile_template_teams_false(self, template: TopologyTemplate):
        """Template compiled without teams should not have teams markers."""
        compiler = ClaudeCompiler()
        skill = compiler.compile_template(template, teams_enabled=False)

        assert skill.teams_mode is False
        assert "teams_mode" not in skill.to_markdown()
        assert "Agent Teams" not in skill.content
        assert "Teammate" not in skill.content

    def test_compile_template_teams_true(self, template: TopologyTemplate):
        """Template compiled with teams should have teams markers and teammate info."""
        compiler = ClaudeCompiler()
        skill = compiler.compile_template(template, teams_enabled=True)

        assert skill.teams_mode is True
        assert "teams_mode: true" in skill.to_markdown()
        assert "Agent Teams" in skill.content
        # Should include teammate info for researcher role
        assert "Teammate" in skill.content
        assert "`web-researcher`" in skill.content

    def test_compile_template_default_is_no_teams(self, template: TopologyTemplate):
        """Default compile_template should not enable teams."""
        compiler = ClaudeCompiler()
        skill = compiler.compile_template(template)

        assert skill.teams_mode is False
        assert "teams_mode" not in skill.to_markdown()


# =============================================================================
# _teams_instructions Method Tests
# =============================================================================


class TestTeamsInstructionsMethod:
    """Tests for the _teams_instructions method on ClaudeOrchestrationPlan."""

    def test_generates_valid_markdown(self):
        """The generated teams instructions should be valid markdown."""
        tasks = [
            ClaudeTaskSpec("phase:researcher_0", "Research", "web-researcher", "sonnet"),
        ]
        phase = ClaudePhaseSpec(
            name="research",
            tasks=tasks,
            synthesis_mode="merge",
            synthesis_instructions="Merge outputs.",
        )
        plan = ClaudeOrchestrationPlan(
            topology_name="md-test",
            phases=[phase],
        )
        instructions = plan._teams_instructions()

        # Should start with a heading
        assert instructions.startswith("# Topology Execution Plan:")
        # Should have proper markdown table delimiters
        assert "|---|" in instructions
        # All sections should be present
        assert "## Setup" in instructions
        assert "## Phase 1:" in instructions
        assert "## Cleanup" in instructions

    def test_references_task_create(self):
        """Instructions should reference TaskCreate for task tracking."""
        tasks = [ClaudeTaskSpec("p:r_0", "R", "general-purpose")]
        phase = ClaudePhaseSpec("p", tasks, "merge")
        plan = ClaudeOrchestrationPlan("test", [phase])

        instructions = plan._teams_instructions()
        assert "TaskCreate" in instructions

    def test_references_send_message(self):
        """Instructions should reference SendMessage for coordination."""
        tasks = [ClaudeTaskSpec("p:r_0", "R", "general-purpose")]
        phase = ClaudePhaseSpec(
            "p", tasks, "merge",
            synthesis_instructions="Merge results.",
        )
        plan = ClaudeOrchestrationPlan("test", [phase])

        instructions = plan._teams_instructions()
        assert "SendMessage" in instructions

    def test_references_shutdown_request(self):
        """Instructions should reference shutdown_request in cleanup."""
        tasks = [ClaudeTaskSpec("p:r_0", "R", "general-purpose")]
        phase = ClaudePhaseSpec("p", tasks, "merge")
        plan = ClaudeOrchestrationPlan("test", [phase])

        instructions = plan._teams_instructions()
        assert "shutdown_request" in instructions

    def test_includes_teammate_count(self):
        """Should show correct number of teammates."""
        tasks = [
            ClaudeTaskSpec("p:a_0", "A", "general-purpose"),
            ClaudeTaskSpec("p:b_0", "B", "web-researcher"),
            ClaudeTaskSpec("p:c_0", "C", "general-purpose"),
        ]
        phase = ClaudePhaseSpec("p", tasks, "merge")
        plan = ClaudeOrchestrationPlan("test", [phase])

        instructions = plan._teams_instructions()
        assert "**Parallelism:** 3 teammates" in instructions


# =============================================================================
# Backward Compatibility Tests
# =============================================================================


class TestBackwardCompatibility:
    """Verify teams_enabled=False produces identical output to the pre-teams code."""

    def test_orchestration_plan_default_unchanged(self):
        """to_execution_instructions() default output should be unchanged."""
        tasks = [
            ClaudeTaskSpec("task1", "prompt1", "web-researcher"),
            ClaudeTaskSpec("task2", "prompt2", "general-purpose"),
        ]
        phase = ClaudePhaseSpec(
            name="research",
            tasks=tasks,
            synthesis_mode="merge",
            synthesis_instructions="Merge all outputs",
        )
        plan = ClaudeOrchestrationPlan(
            topology_name="test-plan",
            phases=[phase],
        )

        instructions = plan.to_execution_instructions()

        # These exact strings were asserted in the original test suite
        assert "# Topology Execution Plan: test-plan" in instructions
        assert "## Phase 1: research" in instructions
        assert "**Parallelism:** 2 agents" in instructions
        assert "web-researcher" in instructions
        assert "Merge all outputs" in instructions
        # Original format used "Agents to Launch" heading
        assert "Agents to Launch (ALL in one message)" in instructions

    def test_skill_spec_default_markdown_unchanged(self):
        """ClaudeSkillSpec with default teams_mode should produce same frontmatter."""
        skill = ClaudeSkillSpec(
            name="test-skill",
            description="Test skill description",
            triggers=["/test-skill", "test trigger"],
            content="# Skill Content\n\nHello world",
            source_topology="test-topology",
        )
        md = skill.to_markdown()

        # Original assertions from test suite
        assert "---" in md
        assert "name: test-skill" in md
        assert "description: Test skill description" in md
        assert '"/test-skill"' in md
        assert '"test trigger"' in md
        assert "generated_from: test-topology" in md
        assert "# Skill Content" in md
        # Must NOT have teams_mode
        assert "teams_mode" not in md

    def test_compile_topology_default_identical(self):
        """compile_topology() with no teams_enabled should match old behavior."""
        compiler = ClaudeCompiler()
        agents = [AgentSpec(role="executor", prompt_template="Execute task")]
        phase = TopologyPhase(name="execute", agents=agents)
        topology = TaskTopology(
            name="simple-topology",
            phases=[phase],
            task_description="Test task",
        )

        skill, plan = compiler.compile_topology(topology)

        # Original assertions
        assert skill.name.startswith("topo-")
        assert "simple-topology" in skill.name
        assert plan.topology_name == "simple-topology"
        assert len(plan.phases) == 1
        assert skill.source_topology == "simple-topology"
        # Must not have teams markers
        assert skill.teams_mode is False
        assert "Agent Teams" not in skill.content
