"""ComfyUI workflow registry helpers."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml


@dataclass
class WorkflowInput:
    name: str
    type: str
    required: bool
    description: str
    node: str
    examples: list[str] | None = None
    default: Any | None = None
    min: float | int | None = None
    max: float | int | None = None
    upload: bool | None = None

    def to_json_schema(self) -> dict[str, Any]:
        schema: dict[str, Any] = {}
        input_type = self.type.lower()
        if input_type == "string":
            schema["type"] = "string"
        elif input_type == "int":
            schema["type"] = "integer"
        elif input_type == "float":
            schema["type"] = "number"
        elif input_type == "bool":
            schema["type"] = "boolean"
        elif input_type in ("image", "video", "file"):
            schema["type"] = "string"
        else:
            schema["type"] = "string"

        desc = self.description or ""
        if input_type in ("image", "video", "file"):
            desc = f"{desc} (file path)".strip()
        if desc:
            schema["description"] = desc

        if self.examples:
            schema["examples"] = list(self.examples)
        if self.default is not None:
            schema["default"] = self.default
        if self.min is not None:
            schema["minimum"] = self.min
        if self.max is not None:
            schema["maximum"] = self.max
        return schema


@dataclass
class WorkflowOutput:
    name: str
    node: str
    description: str | None = None
    type: str | None = None


@dataclass
class WorkflowPerformance:
    rtx_4090: str | None = None
    vram_required: str | None = None
    notes: str | None = None


@dataclass
class Workflow:
    id: str
    file: str
    name: str
    description: str
    when_to_use: str
    tags: list[str]
    category: str
    inputs: list[WorkflowInput]
    outputs: list[WorkflowOutput]
    performance: WorkflowPerformance
    required_models: list[str]
    required_custom_nodes: list[str]

    def to_json_schema(self) -> dict[str, Any]:
        properties: dict[str, Any] = {}
        required: list[str] = []
        for inp in self.inputs:
            properties[inp.name] = inp.to_json_schema()
            if inp.required:
                required.append(inp.name)
        return {
            "type": "object",
            "properties": properties,
            "required": required,
        }

    def to_tool_description(self) -> str:
        parts = [self.description]
        if self.when_to_use:
            parts.append(f"When to use: {self.when_to_use}")
        if self.performance.rtx_4090:
            parts.append(f"RTX 4090: {self.performance.rtx_4090}")
        if self.performance.vram_required:
            parts.append(f"VRAM: {self.performance.vram_required}")
        if self.required_models:
            parts.append("Models: " + ", ".join(self.required_models))
        if self.required_custom_nodes:
            parts.append("Custom nodes: " + ", ".join(self.required_custom_nodes))
        return "\n".join([p for p in parts if p])

    def has_image_inputs(self) -> bool:
        for inp in self.inputs:
            if inp.type.lower() == "image":
                return True
        return False


@dataclass
class WorkflowRegistry:
    version: int
    workflows: list[Workflow]
    registry_path: Path
    parse_errors: list[dict[str, Any]] = field(default_factory=list)

    @property
    def has_errors(self) -> bool:
        return bool(self.parse_errors)

    @classmethod
    def load(cls, path: Path) -> WorkflowRegistry:
        if not path.exists():
            raise FileNotFoundError(path)
        payload = yaml.safe_load(path.read_text(encoding="utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Workflow registry must be a YAML object")

        version = int(payload.get("version", 1))
        workflows_data = payload.get("workflows")
        if workflows_data is None:
            workflows_data = []
        if not isinstance(workflows_data, list):
            raise ValueError("Workflow registry workflows must be a list")

        workflows: list[Workflow] = []
        errors: list[dict[str, Any]] = []
        for idx, item in enumerate(workflows_data):
            if not isinstance(item, dict):
                errors.append({"index": idx, "error_type": "invalid_type"})
                continue
            missing = [
                field
                for field in ("id", "file", "name")
                if not item.get(field)
            ]
            if missing:
                errors.append({"index": idx, "error_type": "missing_field", "fields": missing})
                continue

            inputs: list[WorkflowInput] = []
            for inp in item.get("inputs", []) or []:
                if not isinstance(inp, dict):
                    continue
                inputs.append(
                    WorkflowInput(
                        name=str(inp.get("name", "")),
                        type=str(inp.get("type", "string")),
                        required=bool(inp.get("required", False)),
                        description=str(inp.get("description", "")),
                        node=str(inp.get("node", "")),
                        examples=inp.get("examples"),
                        default=inp.get("default"),
                        min=inp.get("min"),
                        max=inp.get("max"),
                        upload=inp.get("upload"),
                    )
                )

            outputs: list[WorkflowOutput] = []
            for out in item.get("outputs", []) or []:
                if not isinstance(out, dict):
                    continue
                outputs.append(
                    WorkflowOutput(
                        name=str(out.get("name", "")),
                        node=str(out.get("node", "")),
                        description=out.get("description"),
                        type=out.get("type"),
                    )
                )

            perf_data = item.get("performance") if isinstance(item.get("performance"), dict) else {}
            performance = WorkflowPerformance(
                rtx_4090=perf_data.get("rtx_4090"),
                vram_required=perf_data.get("vram_required"),
                notes=perf_data.get("notes"),
            )

            workflows.append(
                Workflow(
                    id=str(item.get("id")),
                    file=str(item.get("file")),
                    name=str(item.get("name")),
                    description=str(item.get("description", "")),
                    when_to_use=str(item.get("when_to_use", "")),
                    tags=list(item.get("tags", []) or []),
                    category=str(item.get("category", "")),
                    inputs=inputs,
                    outputs=outputs,
                    performance=performance,
                    required_models=list(item.get("required_models", []) or []),
                    required_custom_nodes=list(item.get("required_custom_nodes", []) or []),
                )
            )

        return cls(version=version, workflows=workflows, registry_path=path, parse_errors=errors)

    def get_workflow(self, workflow_id: str) -> Workflow | None:
        for workflow in self.workflows:
            if workflow.id == workflow_id:
                return workflow
        return None

    def get_by_category(self, category: str) -> list[Workflow]:
        return [w for w in self.workflows if w.category == category]

    def get_by_tag(self, tag: str) -> list[Workflow]:
        return [w for w in self.workflows if tag in w.tags]

    def search(self, query: str) -> list[Workflow]:
        needle = query.lower()
        results: list[Workflow] = []
        for workflow in self.workflows:
            if needle in workflow.name.lower():
                results.append(workflow)
                continue
            if needle in workflow.description.lower():
                results.append(workflow)
                continue
            if any(needle in tag.lower() for tag in workflow.tags):
                results.append(workflow)
        return results

    def list_categories(self) -> list[str]:
        return sorted({w.category for w in self.workflows if w.category})

    def list_tags(self) -> list[str]:
        tags: set[str] = set()
        for workflow in self.workflows:
            for tag in workflow.tags:
                tags.add(tag)
        return sorted(tags)

    def get_workflow_path(self, workflow: Workflow) -> Path:
        return (self.registry_path.parent / workflow.file).resolve()

    def to_summary(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "workflow_count": len(self.workflows),
            "categories": self.list_categories(),
            "tags": self.list_tags(),
        }


__all__ = [
    "WorkflowInput",
    "WorkflowOutput",
    "WorkflowPerformance",
    "Workflow",
    "WorkflowRegistry",
]
