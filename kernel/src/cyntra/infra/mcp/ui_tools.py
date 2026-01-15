"""
UI MCP Tools

Provides MCP tools for agents to discover, compose, and manage UI workspaces.
These tools enable generative UI capabilities in the Cyntra system.
"""

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

# ============================================================================
# Component Registry (mirrors TypeScript registry)
# ============================================================================

@dataclass
class ComponentManifest:
    """Component manifest for agent understanding."""
    id: str
    name: str
    category: str
    purpose: list[str]
    description: str
    best_for: list[str]
    avoid: list[str]
    props: dict[str, Any]
    styles: list[str]
    tags: list[str]
    examples: list[dict[str, Any]] = field(default_factory=list)


# Pre-defined component manifests (synced from TypeScript)
COMPONENT_MANIFESTS: dict[str, ComponentManifest] = {
    "glow-button": ComponentManifest(
        id="glow-button",
        name="GlowButton",
        category="atoms",
        purpose=["call-to-action", "confirmation"],
        description="Animated button with glowing border effect. Creates visual emphasis for primary actions.",
        best_for=["Primary form submissions", "Key call-to-action buttons", "Hero section CTAs"],
        avoid=["Secondary actions", "Destructive actions", "Dense button groups"],
        props={
            "children": {"type": "ReactNode", "required": True},
            "variant": {"type": "enum", "enum": ["primary", "secondary", "ghost", "destructive"]},
            "size": {"type": "enum", "enum": ["sm", "md", "lg"]},
            "disabled": {"type": "boolean"},
            "glowColor": {"type": "string"},
        },
        styles=["neon", "animated", "gradient"],
        tags=["button", "cta", "glow", "animated"],
        examples=[
            {"name": "Primary CTA", "props": {"variant": "primary", "children": "Get Started"}},
        ],
    ),
    "hud-progress-ring": ComponentManifest(
        id="hud-progress-ring",
        name="HUDProgressRing",
        category="atoms",
        purpose=["progress-feedback", "status-indicator", "data-display"],
        description="Circular progress indicator with HUD-style aesthetics.",
        best_for=["Task completion", "Loading states", "Skill displays", "Dashboard KPIs"],
        avoid=["Indeterminate loading", "Very small sizes"],
        props={
            "value": {"type": "number", "required": True},
            "size": {"type": "number"},
            "color": {"type": "string"},
            "showValue": {"type": "boolean"},
            "label": {"type": "string"},
        },
        styles=["cyberpunk", "animated"],
        tags=["progress", "ring", "circular", "hud"],
    ),
    "glass-panel": ComponentManifest(
        id="glass-panel",
        name="GlassPanel",
        category="organisms",
        purpose=["container", "overlay"],
        description="Glassmorphism container with backdrop blur and optional glow.",
        best_for=["Card containers", "Modal overlays", "Sidebar panels"],
        avoid=["Dense content areas", "Low-end devices"],
        props={
            "children": {"type": "ReactNode", "required": True},
            "variant": {"type": "enum", "enum": ["light", "medium", "heavy"]},
            "blur": {"type": "number"},
            "glow": {"type": "boolean"},
            "padding": {"type": "enum", "enum": ["none", "sm", "md", "lg"]},
        },
        styles=["glassmorphism", "minimal"],
        tags=["glass", "panel", "container", "blur"],
    ),
    "bento-grid": ComponentManifest(
        id="bento-grid",
        name="BentoGrid",
        category="organisms",
        purpose=["grid-layout", "container"],
        description="Responsive bento-style grid layout.",
        best_for=["Feature grids", "Dashboard layouts", "Portfolio displays"],
        avoid=["Simple linear content", "Dense data tables"],
        props={
            "children": {"type": "ReactNode", "required": True},
            "columns": {"type": "number"},
            "gap": {"type": "number"},
        },
        styles=["minimal"],
        tags=["grid", "bento", "layout", "responsive"],
    ),
    "command-palette": ComponentManifest(
        id="command-palette",
        name="CommandPalette",
        category="organisms",
        purpose=["navigation", "selection"],
        description="Keyboard-driven command palette (cmd+k style).",
        best_for=["Application commands", "Quick navigation", "Search interfaces"],
        avoid=["Mobile-only interfaces", "Simple dropdowns"],
        props={
            "open": {"type": "boolean", "required": True},
            "onOpenChange": {"type": "function", "required": True},
            "commands": {"type": "array", "required": True},
            "placeholder": {"type": "string"},
        },
        styles=["glassmorphism", "minimal"],
        tags=["command", "palette", "search", "keyboard"],
    ),
    "kpi-stat": ComponentManifest(
        id="kpi-stat",
        name="KPIStat",
        category="molecules",
        purpose=["data-display", "status-indicator"],
        description="Key Performance Indicator display with trend indicator.",
        best_for=["Dashboard metrics", "Analytics displays", "Summary statistics"],
        avoid=["Long text content", "Non-numeric data"],
        props={
            "label": {"type": "string", "required": True},
            "value": {"type": "string", "required": True},
            "trend": {"type": "enum", "enum": ["up", "down", "neutral"]},
            "trendValue": {"type": "string"},
        },
        styles=["minimal", "glassmorphism"],
        tags=["kpi", "stat", "metric", "dashboard"],
    ),
    "typing-animation": ComponentManifest(
        id="typing-animation",
        name="TypingAnimation",
        category="atoms",
        purpose=["animation", "data-display"],
        description="Typewriter effect that reveals text character by character.",
        best_for=["Hero headlines", "AI responses", "Onboarding sequences"],
        avoid=["Long paragraphs", "Critical information"],
        props={
            "text": {"type": "string", "required": True},
            "speed": {"type": "number"},
            "cursor": {"type": "boolean"},
        },
        styles=["animated", "retro"],
        tags=["text", "typewriter", "animation"],
    ),
    "graph-3d": ComponentManifest(
        id="graph-3d",
        name="Graph3D",
        category="three",
        purpose=["visualization", "data-display"],
        description="3D node-link graph visualization using Three.js.",
        best_for=["Knowledge graphs", "Network visualizations", "Concept maps"],
        avoid=["Simple hierarchies", "Mobile devices", "Very large graphs"],
        props={
            "nodes": {"type": "array", "required": True},
            "edges": {"type": "array", "required": True},
            "enableZoom": {"type": "boolean"},
            "enableRotate": {"type": "boolean"},
        },
        styles=["3d", "animated"],
        tags=["graph", "3d", "network", "visualization"],
    ),
}


# ============================================================================
# Tool Implementations
# ============================================================================

def ui_registry_list(
    category: Optional[str] = None,
    purpose: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 20,
) -> dict[str, Any]:
    """
    List available UI components from the registry.

    Args:
        category: Filter by category (atoms, molecules, organisms, three, layouts)
        purpose: Filter by purpose (call-to-action, data-display, container, etc.)
        search: Free-text search query
        limit: Maximum number of results

    Returns:
        List of matching components with their manifests
    """
    results = list(COMPONENT_MANIFESTS.values())

    # Filter by category
    if category:
        results = [m for m in results if m.category == category]

    # Filter by purpose
    if purpose:
        results = [m for m in results if purpose in m.purpose]

    # Free-text search
    if search:
        search_lower = search.lower()
        results = [
            m for m in results
            if search_lower in m.name.lower()
            or search_lower in m.description.lower()
            or any(search_lower in tag for tag in m.tags)
        ]

    # Limit results
    results = results[:limit]

    return {
        "count": len(results),
        "components": [
            {
                "id": m.id,
                "name": m.name,
                "category": m.category,
                "description": m.description,
                "purpose": m.purpose,
                "tags": m.tags,
            }
            for m in results
        ],
    }


def ui_registry_get(component_id: str) -> dict[str, Any]:
    """
    Get detailed manifest for a specific component.

    Args:
        component_id: Component ID to look up

    Returns:
        Full component manifest with props, examples, and composition rules
    """
    manifest = COMPONENT_MANIFESTS.get(component_id)

    if not manifest:
        return {
            "error": f"Component '{component_id}' not found",
            "available": list(COMPONENT_MANIFESTS.keys()),
        }

    return {
        "id": manifest.id,
        "name": manifest.name,
        "category": manifest.category,
        "purpose": manifest.purpose,
        "description": manifest.description,
        "bestFor": manifest.best_for,
        "avoid": manifest.avoid,
        "props": manifest.props,
        "styles": manifest.styles,
        "tags": manifest.tags,
        "examples": manifest.examples,
    }


def ui_workspace_compose(
    id: str,
    name: str,
    layout: dict[str, Any],
    description: Optional[str] = None,
    theme: Optional[dict[str, Any]] = None,
    bindings: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """
    Compose a new workspace specification.

    Args:
        id: Unique workspace identifier
        name: Human-readable workspace name
        layout: Root layout node (split, stack, tabs, grid, or panel)
        description: Workspace description
        theme: Theme overrides (colors, fonts, spacing)
        bindings: Event bindings (user action -> agent callback)

    Returns:
        Validated workspace specification ready for rendering
    """
    # Build workspace spec
    spec = {
        "id": id,
        "name": name,
        "layout": layout,
    }

    if description:
        spec["description"] = description

    if theme:
        spec["theme"] = theme

    if bindings:
        spec["bindings"] = bindings

    # Validate the spec
    errors = _validate_workspace_spec(spec)

    if errors:
        return {
            "valid": False,
            "errors": errors,
            "spec": spec,
        }

    return {
        "valid": True,
        "spec": spec,
        "components_used": _extract_component_ids(layout),
    }


def ui_workspace_preview(
    spec: dict[str, Any],
    viewport: str = "desktop",
) -> dict[str, Any]:
    """
    Request a preview/screenshot of a workspace specification.

    Args:
        spec: Workspace specification to preview
        viewport: Target viewport (mobile, tablet, desktop, ultrawide)

    Returns:
        Preview request status and URL (when available)
    """
    # In a real implementation, this would trigger the render pipeline
    # For now, return a stub response
    return {
        "status": "queued",
        "spec_id": spec.get("id", "unknown"),
        "viewport": viewport,
        "message": "Preview request queued. Use ui.preview.status to check progress.",
    }


def ui_can_compose(parent_id: str, child_id: str) -> dict[str, Any]:
    """
    Check if a component can be placed inside another.

    Args:
        parent_id: Parent component ID
        child_id: Child component ID

    Returns:
        Composition validity and suggestions
    """
    parent = COMPONENT_MANIFESTS.get(parent_id)
    child = COMPONENT_MANIFESTS.get(child_id)

    if not parent:
        return {"valid": False, "error": f"Parent '{parent_id}' not found"}

    if not child:
        return {"valid": False, "error": f"Child '{child_id}' not found"}

    # Check if parent is a container
    is_container = "container" in parent.purpose or "grid-layout" in parent.purpose

    # Check category compatibility
    category_ok = (
        parent.category in ["organisms", "layouts"]
        or child.category in ["atoms"]
    )

    return {
        "valid": is_container and category_ok,
        "parent": {"id": parent_id, "category": parent.category},
        "child": {"id": child_id, "category": child.category},
        "reason": "Parent must be a container component" if not is_container else "Compatible",
    }


# ============================================================================
# Validation Helpers
# ============================================================================

def _validate_workspace_spec(spec: dict[str, Any]) -> list[str]:
    """Validate a workspace specification."""
    errors = []

    if not spec.get("id"):
        errors.append("Workspace ID is required")

    if not spec.get("name"):
        errors.append("Workspace name is required")

    if not spec.get("layout"):
        errors.append("Workspace layout is required")
    else:
        errors.extend(_validate_layout_node(spec["layout"], "layout"))

    return errors


def _validate_layout_node(node: dict[str, Any], path: str) -> list[str]:
    """Validate a layout node recursively."""
    errors = []

    node_type = node.get("type")

    if not node_type:
        errors.append(f"{path}: Node type is required")
        return errors

    if node_type == "panel":
        if not node.get("component"):
            errors.append(f"{path}: Panel component is required")
        elif node.get("component") not in COMPONENT_MANIFESTS:
            errors.append(f"{path}: Unknown component '{node.get('component')}'")

    elif node_type in ("split", "stack"):
        children = node.get("children", [])
        if node_type == "split" and len(children) < 2:
            errors.append(f"{path}: Split layout requires at least 2 children")
        for i, child in enumerate(children):
            errors.extend(_validate_layout_node(child, f"{path}.children[{i}]"))

    elif node_type == "tabs":
        tabs = node.get("children", [])
        if not tabs:
            errors.append(f"{path}: Tabs layout requires at least one tab")
        for i, tab in enumerate(tabs):
            if not tab.get("id"):
                errors.append(f"{path}.children[{i}]: Tab ID is required")
            if tab.get("content"):
                errors.extend(_validate_layout_node(tab["content"], f"{path}.children[{i}].content"))

    elif node_type == "grid":
        items = node.get("children", [])
        for i, item in enumerate(items):
            if item.get("content"):
                errors.extend(_validate_layout_node(item["content"], f"{path}.children[{i}].content"))

    elif node_type == "slot":
        if not node.get("name"):
            errors.append(f"{path}: Slot name is required")

    return errors


def _extract_component_ids(layout: dict[str, Any]) -> list[str]:
    """Extract all component IDs used in a layout."""
    ids = set()

    def extract(node: dict[str, Any]):
        if node.get("type") == "panel":
            component = node.get("component")
            if component:
                ids.add(component)
            for child in node.get("children", []):
                extract(child)
        elif node.get("type") in ("split", "stack"):
            for child in node.get("children", []):
                extract(child)
        elif node.get("type") == "tabs":
            for tab in node.get("children", []):
                if tab.get("content"):
                    extract(tab["content"])
        elif node.get("type") == "grid":
            for item in node.get("children", []):
                if item.get("content"):
                    extract(item["content"])

    extract(layout)
    return list(ids)


# ============================================================================
# Tool Definitions for MCP
# ============================================================================

UI_TOOLS = [
    {
        "name": "ui.registry.list",
        "description": "List available UI components from the registry. Use to discover what components are available for composing workspaces.",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": "Filter by category",
                    "enum": ["atoms", "molecules", "organisms", "three", "layouts"],
                },
                "purpose": {
                    "type": "string",
                    "description": "Filter by purpose (e.g., 'call-to-action', 'data-display', 'container')",
                },
                "search": {
                    "type": "string",
                    "description": "Free-text search query",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of results",
                    "default": 20,
                },
            },
        },
        "handler": ui_registry_list,
    },
    {
        "name": "ui.registry.get",
        "description": "Get detailed manifest for a specific component, including props, examples, and usage guidelines.",
        "parameters": {
            "type": "object",
            "required": ["component_id"],
            "properties": {
                "component_id": {
                    "type": "string",
                    "description": "Component ID to look up",
                },
            },
        },
        "handler": ui_registry_get,
    },
    {
        "name": "ui.workspace.compose",
        "description": "Compose a new workspace specification. Returns a validated spec ready for rendering.",
        "parameters": {
            "type": "object",
            "required": ["id", "name", "layout"],
            "properties": {
                "id": {
                    "type": "string",
                    "description": "Unique workspace identifier",
                },
                "name": {
                    "type": "string",
                    "description": "Human-readable workspace name",
                },
                "layout": {
                    "type": "object",
                    "description": "Root layout node (split, stack, tabs, grid, or panel)",
                },
                "description": {
                    "type": "string",
                    "description": "Workspace description",
                },
                "theme": {
                    "type": "object",
                    "description": "Theme overrides (colors, fonts, spacing)",
                },
                "bindings": {
                    "type": "array",
                    "description": "Event bindings (user action -> agent callback)",
                },
            },
        },
        "handler": ui_workspace_compose,
    },
    {
        "name": "ui.workspace.preview",
        "description": "Request a preview/screenshot of a workspace specification.",
        "parameters": {
            "type": "object",
            "required": ["spec"],
            "properties": {
                "spec": {
                    "type": "object",
                    "description": "Workspace specification to preview",
                },
                "viewport": {
                    "type": "string",
                    "description": "Target viewport",
                    "enum": ["mobile", "tablet", "desktop", "ultrawide"],
                    "default": "desktop",
                },
            },
        },
        "handler": ui_workspace_preview,
    },
    {
        "name": "ui.can_compose",
        "description": "Check if a component can be placed inside another.",
        "parameters": {
            "type": "object",
            "required": ["parent_id", "child_id"],
            "properties": {
                "parent_id": {
                    "type": "string",
                    "description": "Parent component ID",
                },
                "child_id": {
                    "type": "string",
                    "description": "Child component ID",
                },
            },
        },
        "handler": ui_can_compose,
    },
]
