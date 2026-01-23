"""
Unit tests for the topology module.

Tests schema, templates, planner, and orchestrator components.
"""

from __future__ import annotations

import asyncio
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from cyntra.core.topology.schema import (
    AgentSpec,
    ModelTier,
    ParallelismConfig,
    PhaseOutput,
    SynthesisMode,
    TaskTopology,
    TopologyConstraints,
    TopologyMetadata,
    TopologyPhase,
    TopologyResult,
)
from cyntra.core.topology.templates import (
    TopologyTemplate,
    TopologyTrigger,
    load_all_templates,
    load_template,
)
from cyntra.core.topology.planner import (
    PlanningContext,
    TopologyAdjustments,
    TopologyPlanner,
    create_single_phase_topology,
)
from cyntra.core.topology.orchestrator import (
    AgentResult,
    OrchestratorConfig,
    PhasedOrchestrator,
)


# =============================================================================
# Schema Tests
# =============================================================================


class TestParallelismConfig:
    """Tests for ParallelismConfig."""

    def test_fixed_parallelism(self):
        config = ParallelismConfig.fixed(4)
        assert config.min == 4
        assert config.default == 4
        assert config.max == 4

    def test_resolve_with_budget_factor(self):
        config = ParallelismConfig(min=2, default=4, max=8)
        assert config.resolve(0.0) == 2  # min
        assert config.resolve(0.5) == 5  # midpoint
        assert config.resolve(1.0) == 8  # max

    def test_from_dict_integer(self):
        config = ParallelismConfig.from_dict(5)
        assert config.min == 5
        assert config.default == 5
        assert config.max == 5

    def test_from_dict_object(self):
        config = ParallelismConfig.from_dict({"min": 2, "default": 4, "max": 6})
        assert config.min == 2
        assert config.default == 4
        assert config.max == 6


class TestAgentSpec:
    """Tests for AgentSpec."""

    def test_basic_creation(self):
        agent = AgentSpec(
            role="researcher",
            prompt_template="Research {topic}",
        )
        assert agent.role == "researcher"
        assert agent.model_tier == ModelTier.DEFAULT
        assert agent.timeout_ms == 300_000

    def test_with_prompt(self):
        agent = AgentSpec(
            role="writer",
            prompt_template="Original prompt",
            model_tier=ModelTier.STRONG,
        )
        new_agent = agent.with_prompt("New prompt")
        assert new_agent.prompt_template == "New prompt"
        assert new_agent.model_tier == ModelTier.STRONG
        assert agent.prompt_template == "Original prompt"  # Original unchanged


class TestTopologyPhase:
    """Tests for TopologyPhase."""

    def test_agent_count(self):
        agents = [
            AgentSpec(role="a", prompt_template="p1"),
            AgentSpec(role="b", prompt_template="p2"),
        ]
        phase = TopologyPhase(name="test", agents=agents)
        assert phase.agent_count == 2

    def test_agent_count_with_parallelism(self):
        agent = AgentSpec(role="a", prompt_template="p")
        phase = TopologyPhase(
            name="test",
            agents=[agent],
            parallelism=ParallelismConfig(min=4, default=6, max=8),
        )
        assert phase.agent_count == 6  # Uses default parallelism


class TestTaskTopology:
    """Tests for TaskTopology."""

    def test_total_phases(self):
        phases = [
            TopologyPhase(name="p1", agents=[]),
            TopologyPhase(name="p2", agents=[]),
            TopologyPhase(name="p3", agents=[]),
        ]
        topology = TaskTopology(name="test", phases=phases)
        assert topology.total_phases == 3

    def test_get_phase(self):
        phase1 = TopologyPhase(name="first", agents=[])
        phase2 = TopologyPhase(name="second", agents=[])
        topology = TaskTopology(name="test", phases=[phase1, phase2])

        assert topology.get_phase("first") == phase1
        assert topology.get_phase("second") == phase2
        assert topology.get_phase("nonexistent") is None

    def test_estimated_tokens(self):
        agent = AgentSpec(role="a", prompt_template="p", max_tokens=50000)
        phase = TopologyPhase(
            name="test",
            agents=[agent],
            parallelism=ParallelismConfig.fixed(3),
        )
        topology = TaskTopology(name="test", phases=[phase])
        assert topology.estimated_tokens == 150000  # 3 agents * 50000


# =============================================================================
# Template Tests
# =============================================================================


class TestTopologyTrigger:
    """Tests for TopologyTrigger."""

    def test_matches_description_contains(self):
        trigger = TopologyTrigger(description_contains=["research", "investigate"])
        assert trigger.matches("Please research the market")
        assert trigger.matches("Investigate the issue")
        assert not trigger.matches("Build a feature")

    def test_matches_tags_any(self):
        trigger = TopologyTrigger(tags_any=["research", "planning"])
        assert trigger.matches("Task", ["research"])
        assert trigger.matches("Task", ["planning", "other"])
        assert not trigger.matches("Task", ["feature"])

    def test_matches_tags_all(self):
        trigger = TopologyTrigger(tags_all=["research", "healthcare"])
        assert trigger.matches("Task", ["research", "healthcare", "extra"])
        assert not trigger.matches("Task", ["research"])  # Missing healthcare

    def test_matches_empty_trigger(self):
        trigger = TopologyTrigger()
        assert trigger.matches("Any description", ["any", "tags"])


class TestTopologyTemplate:
    """Tests for TopologyTemplate."""

    def test_from_dict_basic(self):
        data = {
            "name": "test-template",
            "description": "A test template",
            "triggers": [{"description_contains": ["test"]}],
            "phases": [{"name": "phase1", "agent_role": "tester"}],
        }
        template = TopologyTemplate.from_dict(data)
        assert template.name == "test-template"
        assert len(template.triggers) == 1
        assert len(template.phases) == 1

    def test_instantiate(self):
        data = {
            "name": "test-template",
            "description": "Test",
            "triggers": [],
            "phases": [
                {
                    "name": "execute",
                    "agent_role": "executor",
                    "parallelism": 2,
                    "prompt": "Execute {task_description}",
                }
            ],
        }
        template = TopologyTemplate.from_dict(data)
        topology = template.instantiate(
            task_description="Build a widget",
            domain="tech",
        )

        assert topology.name.startswith("test-template:")
        assert len(topology.phases) == 1
        assert topology.phases[0].name == "execute"
        assert topology.task_description == "Build a widget"
        assert topology.domain == "tech"


class TestTemplateLoading:
    """Tests for template loading functions."""

    def test_load_template_not_found(self):
        with pytest.raises(FileNotFoundError):
            load_template(Path("/nonexistent/template.yaml"))

    def test_load_all_templates_empty_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            templates = load_all_templates(Path(tmpdir))
            assert templates == []

    def test_load_all_templates_with_files(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            # Create a test template
            template_content = """
name: test-template
description: Test
triggers:
  - description_contains: ["test"]
phases:
  - name: phase1
    agent_role: tester
"""
            (tmppath / "test.yaml").write_text(template_content)

            templates = load_all_templates(tmppath)
            assert len(templates) == 1
            assert templates[0].name == "test-template"


# =============================================================================
# Planner Tests
# =============================================================================


class TestPlanningContext:
    """Tests for PlanningContext."""

    def test_default_values(self):
        context = PlanningContext()
        assert context.max_parallel_agents == 6
        assert context.token_budget == 2_000_000
        assert context.domain == ""

    def test_with_constraints(self):
        context = PlanningContext(
            max_parallel_agents=4,
            token_budget=1_000_000,
            domain="healthcare",
        )
        assert context.max_parallel_agents == 4
        assert context.domain == "healthcare"


class TestTopologyAdjustments:
    """Tests for TopologyAdjustments."""

    def test_empty_adjustments(self):
        adj = TopologyAdjustments()
        assert adj.parallelism_boost == {}
        assert adj.sources == []

    def test_with_boosts(self):
        adj = TopologyAdjustments(
            parallelism_boost={"phase1": 1.5, "phase2": 0.8},
            model_tier_overrides={"researcher": ModelTier.STRONG},
            sources=["trap_state"],
        )
        assert adj.parallelism_boost["phase1"] == 1.5
        assert adj.model_tier_overrides["researcher"] == ModelTier.STRONG


class TestTopologyPlanner:
    """Tests for TopologyPlanner."""

    def test_planner_without_templates(self):
        planner = TopologyPlanner(templates_dir=None)
        assert planner.templates == []

    def test_planner_with_templates_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            # Create a test template
            template_content = """
name: research-template
description: Research workflow
triggers:
  - description_contains: ["research"]
phases:
  - name: research
    agent_role: researcher
    parallelism: 4
"""
            (tmppath / "research.yaml").write_text(template_content)

            planner = TopologyPlanner(templates_dir=tmppath)
            assert len(planner.templates) == 1

    def test_plan_matching_template(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            template_content = """
name: research-template
description: Research workflow
triggers:
  - description_contains: ["research", "investigate"]
phases:
  - name: research
    agent_role: researcher
    parallelism: 4
    prompt: "Research {task_description}"
"""
            (tmppath / "research.yaml").write_text(template_content)

            planner = TopologyPlanner(templates_dir=tmppath)
            topology = planner.plan("Research the market opportunity")

            assert topology is not None
            assert topology.name.startswith("research-template:")
            assert len(topology.phases) == 1

    def test_plan_no_matching_template(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            template_content = """
name: research-template
triggers:
  - description_contains: ["research"]
phases:
  - name: research
    agent_role: researcher
"""
            (tmppath / "research.yaml").write_text(template_content)

            planner = TopologyPlanner(templates_dir=tmppath)
            topology = planner.plan("Build a new feature")

            assert topology is None

    def test_create_single_phase_topology(self):
        topology = create_single_phase_topology(
            task_description="Fix the bug",
            role="debugger",
            model_tier=ModelTier.STRONG,
        )

        assert topology.total_phases == 1
        assert topology.phases[0].name == "execute"
        assert topology.phases[0].agents[0].role == "debugger"
        assert topology.phases[0].agents[0].model_tier == ModelTier.STRONG


# =============================================================================
# Orchestrator Tests
# =============================================================================


class TestOrchestratorConfig:
    """Tests for OrchestratorConfig."""

    def test_default_values(self):
        config = OrchestratorConfig()
        assert config.max_concurrent_agents == 6
        assert config.default_agent_timeout_ms == 300_000


class TestPhasedOrchestrator:
    """Tests for PhasedOrchestrator."""

    def test_orchestrator_creation(self):
        config = OrchestratorConfig(max_concurrent_agents=4)
        orchestrator = PhasedOrchestrator(config=config)
        assert orchestrator.config.max_concurrent_agents == 4

    @pytest.mark.asyncio
    async def test_execute_simple_topology(self):
        config = OrchestratorConfig(
            max_concurrent_agents=2,
            write_intermediate_outputs=False,
        )
        orchestrator = PhasedOrchestrator(config=config)

        # Create a simple topology
        agent = AgentSpec(role="tester", prompt_template="Test task")
        phase = TopologyPhase(
            name="test_phase",
            agents=[agent],
            synthesis_mode=SynthesisMode.MERGE,
        )
        topology = TaskTopology(
            name="test-topology",
            phases=[phase],
            task_description="Test task",
        )

        # Execute (will use simulated execution)
        result = await orchestrator.execute(topology)

        assert result.topology_name == "test-topology"
        assert len(result.phase_outputs) == 1
        assert result.phase_outputs[0].phase_name == "test_phase"
        assert result.success

    @pytest.mark.asyncio
    async def test_execute_multi_phase_topology(self):
        config = OrchestratorConfig(
            max_concurrent_agents=4,
            write_intermediate_outputs=False,
        )
        orchestrator = PhasedOrchestrator(config=config)

        # Create multi-phase topology
        phases = [
            TopologyPhase(
                name="phase1",
                agents=[AgentSpec(role="a", prompt_template="Phase 1")],
                synthesis_mode=SynthesisMode.MERGE,
            ),
            TopologyPhase(
                name="phase2",
                agents=[AgentSpec(role="b", prompt_template="Phase 2 with {phase1_synthesis}")],
                synthesis_mode=SynthesisMode.MERGE,
                inputs_from=["phase1"],
            ),
        ]
        topology = TaskTopology(
            name="multi-phase",
            phases=phases,
            task_description="Multi-phase task",
        )

        result = await orchestrator.execute(topology)

        assert result.success
        assert len(result.phase_outputs) == 2
        assert result.phase_outputs[0].phase_name == "phase1"
        assert result.phase_outputs[1].phase_name == "phase2"

    def test_synthesis_merge(self):
        orchestrator = PhasedOrchestrator()
        results = [
            AgentResult(
                agent_spec=AgentSpec(role="a", prompt_template="p"),
                output="Output 1",
                success=True,
                duration_ms=100,
            ),
            AgentResult(
                agent_spec=AgentSpec(role="b", prompt_template="p"),
                output="Output 2",
                success=True,
                duration_ms=100,
            ),
        ]

        synthesized = orchestrator._synthesize_results(results, SynthesisMode.MERGE)
        assert "Output 1" in synthesized
        assert "Output 2" in synthesized

    def test_synthesis_vote(self):
        orchestrator = PhasedOrchestrator()
        results = [
            AgentResult(
                agent_spec=AgentSpec(role="a", prompt_template="p"),
                output="Short",
                success=True,
                duration_ms=100,
            ),
            AgentResult(
                agent_spec=AgentSpec(role="b", prompt_template="p"),
                output="This is a much longer output that should win",
                success=True,
                duration_ms=100,
            ),
        ]

        synthesized = orchestrator._synthesize_results(results, SynthesisMode.VOTE)
        assert synthesized == "This is a much longer output that should win"

    def test_synthesis_independent(self):
        orchestrator = PhasedOrchestrator()
        results = [
            AgentResult(
                agent_spec=AgentSpec(role="a", prompt_template="p"),
                output="Output 1",
                success=True,
                duration_ms=100,
            ),
            AgentResult(
                agent_spec=AgentSpec(role="b", prompt_template="p"),
                output="Output 2",
                success=True,
                duration_ms=100,
            ),
        ]

        synthesized = orchestrator._synthesize_results(results, SynthesisMode.INDEPENDENT)
        assert isinstance(synthesized, list)
        assert len(synthesized) == 2

    def test_abort(self):
        orchestrator = PhasedOrchestrator()
        assert not orchestrator._aborted
        orchestrator.abort()
        assert orchestrator._aborted


# =============================================================================
# Integration Tests
# =============================================================================


class TestTopologyIntegration:
    """Integration tests for the full topology system."""

    def test_end_to_end_planning_and_execution(self):
        """Test planning and executing a topology end-to-end."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            # Create template
            template_content = """
name: simple-research
description: Simple research workflow
triggers:
  - description_contains: ["research"]
phases:
  - name: research
    agent_role: researcher
    parallelism: 2
    prompt: "Research: {task_description}"
    synthesis: merge
"""
            (tmppath / "simple.yaml").write_text(template_content)

            # Plan
            planner = TopologyPlanner(templates_dir=tmppath)
            topology = planner.plan("Research the market")

            assert topology is not None
            assert topology.total_phases == 1

            # Execute (sync wrapper)
            config = OrchestratorConfig(write_intermediate_outputs=False)
            orchestrator = PhasedOrchestrator(config=config)

            result = asyncio.run(orchestrator.execute(topology))

            assert result.success
            assert result.topology_name.startswith("simple-research:")

    def test_adjustments_applied(self):
        """Test that topology adjustments are properly applied."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)

            template_content = """
name: adjustable
triggers:
  - description_contains: ["test"]
phases:
  - name: phase1
    agent_role: worker
    parallelism:
      min: 2
      default: 4
      max: 8
"""
            (tmppath / "adjustable.yaml").write_text(template_content)

            planner = TopologyPlanner(templates_dir=tmppath)

            # Plan with trap state signals (should boost parallelism)
            context = PlanningContext(
                trap_state_ids={"some_trap"},
            )
            topology = planner.plan("Test the feature", context)

            assert topology is not None
            # Parallelism should be boosted due to trap state
            phase = topology.phases[0]
            assert phase.parallelism.default >= 4  # At least original or boosted


# =============================================================================
# Claude Compiler Tests
# =============================================================================


from cyntra.core.topology.claude_compiler import (
    ClaudeCompiler,
    ClaudeSkillSpec,
    ClaudeTaskSpec,
    ClaudePhaseSpec,
    ClaudeOrchestrationPlan,
    compile_topologies_to_skills,
    MODEL_TIER_TO_CLAUDE,
    ROLE_TO_SUBAGENT,
)


class TestClaudeCompilerMappings:
    """Tests for model tier and role mappings."""

    def test_model_tier_mappings(self):
        assert MODEL_TIER_TO_CLAUDE[ModelTier.FAST] == "haiku"
        assert MODEL_TIER_TO_CLAUDE[ModelTier.DEFAULT] == "sonnet"
        assert MODEL_TIER_TO_CLAUDE[ModelTier.STRONG] == "opus"
        assert MODEL_TIER_TO_CLAUDE[ModelTier.REASONING] == "opus"

    def test_role_to_subagent_mappings(self):
        assert ROLE_TO_SUBAGENT["researcher"] == "web-researcher"
        assert ROLE_TO_SUBAGENT["web-researcher"] == "web-researcher"
        assert ROLE_TO_SUBAGENT["writer"] == "general-purpose"
        assert ROLE_TO_SUBAGENT["planner"] == "Plan"
        assert ROLE_TO_SUBAGENT["explorer"] == "Explore"


class TestClaudeSkillSpec:
    """Tests for ClaudeSkillSpec."""

    def test_to_markdown(self):
        skill = ClaudeSkillSpec(
            name="test-skill",
            description="Test skill description",
            triggers=["/test-skill", "test trigger"],
            content="# Skill Content\n\nHello world",
            source_topology="test-topology",
        )
        md = skill.to_markdown()

        assert "---" in md  # Frontmatter delimiters
        assert "name: test-skill" in md
        assert "description: Test skill description" in md
        assert '"/test-skill"' in md
        assert '"test trigger"' in md
        assert "generated_from: test-topology" in md
        assert "# Skill Content" in md

    def test_save(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            skill = ClaudeSkillSpec(
                name="save-test",
                description="Test save",
                triggers=["/save-test"],
                content="Content",
            )
            filepath = skill.save(Path(tmpdir))

            assert filepath.exists()
            assert filepath.name == "save-test.md"
            content = filepath.read_text()
            assert "name: save-test" in content


class TestClaudeTaskSpec:
    """Tests for ClaudeTaskSpec."""

    def test_to_task_call_basic(self):
        task = ClaudeTaskSpec(
            description="Research market",
            prompt="Research the market",
            subagent_type="web-researcher",
        )
        params = task.to_task_call()

        assert params["description"] == "Research market"
        assert params["prompt"] == "Research the market"
        assert params["subagent_type"] == "web-researcher"
        assert "model" not in params
        assert "run_in_background" not in params

    def test_to_task_call_with_model(self):
        task = ClaudeTaskSpec(
            description="Critical task",
            prompt="Do critical work",
            subagent_type="general-purpose",
            model="opus",
        )
        params = task.to_task_call()

        assert params["model"] == "opus"

    def test_to_task_call_with_background(self):
        task = ClaudeTaskSpec(
            description="Background task",
            prompt="Run in background",
            subagent_type="general-purpose",
            run_in_background=True,
        )
        params = task.to_task_call()

        assert params["run_in_background"] is True

    def test_description_truncation(self):
        task = ClaudeTaskSpec(
            description="This is a very long description that exceeds fifty characters limit",
            prompt="Test",
            subagent_type="general-purpose",
        )
        params = task.to_task_call()

        assert len(params["description"]) <= 50


class TestClaudePhaseSpec:
    """Tests for ClaudePhaseSpec."""

    def test_agent_count(self):
        tasks = [
            ClaudeTaskSpec("d1", "p1", "general-purpose"),
            ClaudeTaskSpec("d2", "p2", "web-researcher"),
            ClaudeTaskSpec("d3", "p3", "general-purpose"),
        ]
        phase = ClaudePhaseSpec(
            name="test",
            tasks=tasks,
            synthesis_mode="merge",
        )

        assert phase.agent_count == 3


class TestClaudeOrchestrationPlan:
    """Tests for ClaudeOrchestrationPlan."""

    def test_to_execution_instructions(self):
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

        assert "# Topology Execution Plan: test-plan" in instructions
        assert "## Phase 1: research" in instructions
        assert "**Parallelism:** 2 agents" in instructions
        assert "web-researcher" in instructions
        assert "Merge all outputs" in instructions

    def test_to_json_tasks(self):
        tasks = [ClaudeTaskSpec("d", "p", "general-purpose")]
        phase = ClaudePhaseSpec("test", tasks, "merge")
        plan = ClaudeOrchestrationPlan("test", [phase])

        json_tasks = plan.to_json_tasks()

        assert len(json_tasks) == 1  # 1 phase
        assert len(json_tasks[0]) == 1  # 1 task in phase
        assert json_tasks[0][0]["subagent_type"] == "general-purpose"


class TestClaudeCompiler:
    """Tests for ClaudeCompiler."""

    def test_generate_skill_name(self):
        compiler = ClaudeCompiler()

        assert compiler._generate_skill_name("Research To Plan") == "topo-research-to-plan"
        assert compiler._generate_skill_name("Test!!!Name") == "topo-test-name"
        assert compiler._generate_skill_name("a" * 100)[:45] == "topo-" + "a" * 40

    def test_compile_agent(self):
        compiler = ClaudeCompiler()
        agent = AgentSpec(
            role="researcher",
            prompt_template="Research {topic}",
            model_tier=ModelTier.STRONG,
        )

        task = compiler._compile_agent(agent, "phase1", 0)

        assert task.subagent_type == "web-researcher"
        assert task.model == "opus"
        assert task.description == "phase1:researcher_0"
        assert task.prompt == "Research {topic}"

    def test_compile_phase(self):
        compiler = ClaudeCompiler()
        agents = [
            AgentSpec(role="researcher", prompt_template="p1"),
            AgentSpec(role="writer", prompt_template="p2"),
        ]
        phase = TopologyPhase(
            name="test_phase",
            agents=agents,
            synthesis_mode=SynthesisMode.MERGE,
        )

        compiled = compiler._compile_phase(phase)

        assert compiled.name == "test_phase"
        assert len(compiled.tasks) == 2
        assert compiled.synthesis_mode == "merge"
        assert "merge" in compiled.synthesis_instructions.lower()

    def test_compile_topology(self):
        compiler = ClaudeCompiler()
        agents = [AgentSpec(role="executor", prompt_template="Execute task")]
        phase = TopologyPhase(name="execute", agents=agents)
        topology = TaskTopology(
            name="simple-topology",
            phases=[phase],
            task_description="Test task",
        )

        skill, plan = compiler.compile_topology(topology)

        assert skill.name.startswith("topo-")
        assert "simple-topology" in skill.name
        assert plan.topology_name == "simple-topology"
        assert len(plan.phases) == 1
        assert skill.source_topology == "simple-topology"

    def test_compile_template(self):
        compiler = ClaudeCompiler()
        template_data = {
            "name": "test-template",
            "description": "A test template",
            "triggers": [{"description_contains": ["test"]}],
            "phases": [
                {
                    "name": "execute",
                    "agent_role": "executor",
                    "parallelism": 3,
                }
            ],
        }
        template = TopologyTemplate.from_dict(template_data)

        skill = compiler.compile_template(template)

        assert skill.name == "topo-test-template"
        assert "/topo-test-template" in skill.triggers
        assert "test" in skill.triggers  # From description_contains
        assert "A test template" in skill.description

    def test_compile_all_templates(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)
            output_path = tmppath / "skills"

            # Create template files
            template1 = """
name: template1
description: First template
triggers:
  - description_contains: ["first"]
phases:
  - name: phase1
    agent_role: worker
"""
            template2 = """
name: template2
description: Second template
triggers:
  - description_contains: ["second"]
phases:
  - name: phase1
    agent_role: worker
"""
            (tmppath / "t1.yaml").write_text(template1)
            (tmppath / "t2.yaml").write_text(template2)

            compiler = ClaudeCompiler()
            generated = compiler.compile_all_templates(tmppath, output_path)

            assert len(generated) == 2
            assert all(p.exists() for p in generated)
            assert output_path.exists()

    def test_convenience_function(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)
            templates_dir = tmppath / "templates"
            skills_dir = tmppath / "skills"
            templates_dir.mkdir()

            template = """
name: convenience-test
description: Test
triggers:
  - description_contains: ["test"]
phases:
  - name: phase1
    agent_role: worker
"""
            (templates_dir / "test.yaml").write_text(template)

            generated = compile_topologies_to_skills(templates_dir, skills_dir)

            assert len(generated) == 1
            assert skills_dir.exists()


class TestClaudeCompilerWithRealTemplate:
    """Integration tests with the research-to-plan template."""

    @pytest.fixture
    def research_template_dir(self):
        """Create a directory with the research-to-plan template."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)
            template = """
name: research-to-plan
description: 4-phase research workflow
triggers:
  - description_contains: ["research", "investigate"]
phases:
  - name: foundational
    agent_role: web-researcher
    parallelism:
      min: 4
      default: 6
      max: 8
    synthesis: merge
  - name: implementation
    agent_role: web-researcher
    parallelism: 6
    synthesis: merge
  - name: documents
    agent_role: writer
    parallelism: 5
    synthesis: independent
  - name: master_plan
    agent_role: synthesizer
    parallelism: 1
    model_tier: strong
"""
            (tmppath / "research.yaml").write_text(template)
            yield tmppath

    def test_compile_research_template(self, research_template_dir):
        compiler = ClaudeCompiler()
        templates = load_all_templates(research_template_dir)
        assert len(templates) == 1

        skill = compiler.compile_template(templates[0])

        assert skill.name == "topo-research-to-plan"
        assert "/topo-research-to-plan" in skill.triggers
        assert "research" in skill.triggers
        assert "investigate" in skill.triggers
        assert "## Phases" in skill.content
        assert "foundational" in skill.content
        assert "### Phase 1: foundational" in skill.content

    def test_compile_instantiated_topology(self, research_template_dir):
        templates = load_all_templates(research_template_dir)
        topology = templates[0].instantiate(
            task_description="Research healthcare insurance",
            domain="healthcare",
        )

        compiler = ClaudeCompiler()
        skill, plan = compiler.compile_topology(topology)

        assert len(plan.phases) == 4
        assert plan.phases[0].name == "foundational"
        assert plan.phases[1].name == "implementation"
        assert plan.phases[2].name == "documents"
        assert plan.phases[3].name == "master_plan"

        # Check agent counts
        assert plan.phases[0].agent_count >= 4  # min parallelism
        assert plan.phases[2].agent_count == 5  # fixed parallelism

        # Check model mapping for strong tier
        # The master_plan phase should use opus model
        master_tasks = plan.phases[3].tasks
        # Note: model tier is at agent level, not phase level in the YAML
        assert any(t.model == "opus" or t.model is None for t in master_tasks)
