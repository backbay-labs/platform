"""
Fab - Asset Creation & Realism Gate Subsystem

This module provides deterministic asset evaluation through:
- Canonical headless renders via Blender
- Multi-signal critics (category, alignment, realism, geometry)
- Gate decision logic with iterate-until-pass repair loops
"""

from pathlib import Path

# Core API (optional - requires stages which may have missing dependencies)
try:
    from .api import WorldRunner
    from .core import PipelineOrchestrator, StageContext, StageSpec, StageTypeRegistry
    _HAS_CORE_API = True
except ImportError:
    _HAS_CORE_API = False
    WorldRunner = None  # type: ignore
    PipelineOrchestrator = None  # type: ignore
    StageContext = None  # type: ignore
    StageSpec = None  # type: ignore
    StageTypeRegistry = None  # type: ignore

from .config import GateConfig, find_gate_config, load_gate_config
from .gate import GateResult, run_gate
from .iteration import (
    IterationManager,
    IterationState,
    RepairIssue,
    create_repair_context,
    should_create_repair_issue,
)
from .multi_category import (
    MultiCategoryGateRouter,
    detect_category_from_tags,
    list_supported_categories,
    route_to_gate,
)
from .render import RenderResult, run_render_harness
from .templates import (
    TemplateAdherenceResult,
    TemplateChecker,
    TemplateManifest,
    TemplateRegistry,
    check_template_adherence,
    get_template_registry,
)
from .vault import (
    AddonEntry,
    TemplateEntry,
    VaultRegistry,
    copy_template,
    get_addon,
    get_template,
    get_vault_registry,
    install_addon,
)
from .vote_pack import (
    VotePackConfig,
    VotePackResult,
    VotePackRunner,
    run_vote_pack_if_needed,
)

# Critics (optional - require ML dependencies)
try:
    from .critics import (
        AlignmentCritic,
        AlignmentResult,
        CategoryCritic,
        CategoryResult,
        GeometryCritic,
        GeometryResult,
        RealismCritic,
        RealismResult,
    )

    _HAS_CRITICS = True
except ImportError:
    _HAS_CRITICS = False
    CategoryCritic = None  # type: ignore
    CategoryResult = None  # type: ignore
    AlignmentCritic = None  # type: ignore
    AlignmentResult = None  # type: ignore
    RealismCritic = None  # type: ignore
    RealismResult = None  # type: ignore
    GeometryCritic = None  # type: ignore
    GeometryResult = None  # type: ignore

# RunPod managers for WorldPlay and Gen3R (optional - require async/httpx)
try:
    from .worldplay_runpod import (
        WorldPlayEndpoint,
        WorldPlayPodConfig,
        WorldPlayRunPodManager,
        get_worldplay_endpoint,
    )
    from .gen3r_runpod import (
        Gen3REndpoint,
        Gen3RPodConfig,
        Gen3RRunPodManager,
        get_gen3r_endpoint,
    )

    _HAS_RUNPOD_MANAGERS = True
except ImportError:
    _HAS_RUNPOD_MANAGERS = False
    WorldPlayEndpoint = None  # type: ignore
    WorldPlayPodConfig = None  # type: ignore
    WorldPlayRunPodManager = None  # type: ignore
    get_worldplay_endpoint = None  # type: ignore
    Gen3REndpoint = None  # type: ignore
    Gen3RPodConfig = None  # type: ignore
    Gen3RRunPodManager = None  # type: ignore
    get_gen3r_endpoint = None  # type: ignore

# Point cloud processing (optional - requires open3d)
try:
    from .point_cloud import (
        MeshBackend as PointCloudMeshBackend,
        MeshResult as PointCloudMeshResult,
        PointCloudConverter,
        PointCloudInfo,
        ply_to_glb,
        ply_to_mesh,
    )

    _HAS_POINT_CLOUD = True
except ImportError:
    _HAS_POINT_CLOUD = False
    PointCloudMeshBackend = None  # type: ignore
    PointCloudMeshResult = None  # type: ignore
    PointCloudConverter = None  # type: ignore
    PointCloudInfo = None  # type: ignore
    ply_to_glb = None  # type: ignore
    ply_to_mesh = None  # type: ignore

__version__ = "0.1.0"

# Module paths
FAB_ROOT = Path(__file__).parent
SCHEMAS_ROOT = FAB_ROOT.parent.parent.parent / "schemas" / "fab"

__all__ = [
    "__version__",
    "FAB_ROOT",
    "SCHEMAS_ROOT",
    # Core API
    "WorldRunner",
    "PipelineOrchestrator",
    "StageContext",
    "StageSpec",
    "StageTypeRegistry",
    # Config
    "GateConfig",
    "load_gate_config",
    "find_gate_config",
    # Gate
    "run_gate",
    "GateResult",
    # Render
    "run_render_harness",
    "RenderResult",
    # Templates
    "TemplateRegistry",
    "TemplateManifest",
    "TemplateChecker",
    "TemplateAdherenceResult",
    "get_template_registry",
    "check_template_adherence",
    # Iteration
    "IterationManager",
    "IterationState",
    "RepairIssue",
    "should_create_repair_issue",
    "create_repair_context",
    # Vote Pack
    "VotePackRunner",
    "VotePackConfig",
    "VotePackResult",
    "run_vote_pack_if_needed",
    # Multi-category
    "MultiCategoryGateRouter",
    "route_to_gate",
    "list_supported_categories",
    "detect_category_from_tags",
    # Vault
    "VaultRegistry",
    "AddonEntry",
    "TemplateEntry",
    "get_vault_registry",
    "get_addon",
    "get_template",
    "install_addon",
    "copy_template",
    # Critics
    "CategoryCritic",
    "CategoryResult",
    "AlignmentCritic",
    "AlignmentResult",
    "RealismCritic",
    "RealismResult",
    "GeometryCritic",
    "GeometryResult",
    # RunPod managers (WorldPlay + Gen3R)
    "WorldPlayRunPodManager",
    "WorldPlayEndpoint",
    "WorldPlayPodConfig",
    "get_worldplay_endpoint",
    "Gen3RRunPodManager",
    "Gen3REndpoint",
    "Gen3RPodConfig",
    "get_gen3r_endpoint",
    # Point cloud processing
    "PointCloudConverter",
    "PointCloudInfo",
    "PointCloudMeshBackend",
    "PointCloudMeshResult",
    "ply_to_glb",
    "ply_to_mesh",
]
