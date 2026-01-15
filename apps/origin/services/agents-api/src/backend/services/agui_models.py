"""AG-UI allowlist + validation models (v0).

This module is the server-side safety gate for any GLIA_WORKSPACE snapshots
and deltas that we emit over SSE.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, TypeAdapter, ValidationError, field_validator, model_validator


WorkspaceSlot = Literal["primary", "secondary", "dock", "modal"]


class FocusTimerProps(BaseModel):
    durationSeconds: int = Field(default=25 * 60, ge=60, le=7200)
    label: str = Field(default="", max_length=80)
    autoStart: bool = False
    mode: Literal["countdown", "countup"] = "countdown"


class FocusTimerPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["focus_timer"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: FocusTimerProps


class ObjectiveStepperStep(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=120)
    status: Literal["todo", "doing", "done"]


class ObjectiveStepperProps(BaseModel):
    steps: list[ObjectiveStepperStep] = Field(min_length=1, max_length=20)
    activeId: str = Field(min_length=1, max_length=120)
    showCounts: bool = False

    @model_validator(mode="after")
    def validate_steps(self) -> "ObjectiveStepperProps":
        ids = [step.id for step in self.steps]
        if len(ids) != len(set(ids)):
            raise ValueError("step ids must be unique")
        if self.activeId not in set(ids):
            raise ValueError("activeId must match a step id")
        return self


class ObjectiveStepperPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["objective_stepper"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: ObjectiveStepperProps


class CheckpointAction(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    label: str = Field(min_length=1, max_length=40)
    action: Literal["dismiss", "open_tool", "complete_step"]
    targetId: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def validate_target(self) -> "CheckpointAction":
        if self.action in {"open_tool", "complete_step"} and not self.targetId:
            raise ValueError("targetId is required for open_tool/complete_step")
        return self


class CheckpointModalProps(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    body: str = Field(min_length=1, max_length=500)
    actions: list[CheckpointAction] = Field(default_factory=list, max_length=3)


class CheckpointModalPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["checkpoint_modal"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: CheckpointModalProps


class NotesPanelProps(BaseModel):
    placeholder: str = Field(default="", max_length=120)
    template: Literal["blank", "cornell", "outline"] = "blank"
    initialText: str = Field(default="", max_length=5000)


class NotesPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["notes_panel"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: NotesPanelProps


class PracticeChoice(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    text: str = Field(min_length=1, max_length=160)


class PracticeQuestionProps(BaseModel):
    prompt: str = Field(min_length=1, max_length=600)
    choices: list[PracticeChoice] = Field(min_length=2, max_length=6)
    revealMode: Literal["onSubmit", "never"] = "onSubmit"
    answerKeyId: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def validate_choices(self) -> "PracticeQuestionProps":
        ids = [choice.id for choice in self.choices]
        if len(ids) != len(set(ids)):
            raise ValueError("choice ids must be unique")
        if self.answerKeyId and self.answerKeyId not in set(ids):
            raise ValueError("answerKeyId must match a choice id")
        return self


class PracticeQuestionPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["practice_question"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: PracticeQuestionProps


class DrawboardProps(BaseModel):
    readOnly: bool = False
    initialXml: str | None = Field(default=None, max_length=200_000)
    shareScope: Literal["local", "pod"] = "local"


class DrawboardPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["drawboard"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: DrawboardProps


class ProgressBadge(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    tone: Literal["cyan", "emerald", "amber", "magenta"]


class ProgressStat(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    value: str = Field(min_length=1, max_length=20)


class ProgressBadgesProps(BaseModel):
    badges: list[ProgressBadge] = Field(default_factory=list, max_length=8)
    stats: list[ProgressStat] = Field(default_factory=list, max_length=6)


class ProgressBadgesPanel(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["progress_badges"]
    slot: WorkspaceSlot
    title: str | None = Field(default=None, max_length=120)
    props: ProgressBadgesProps


GliaWorkspacePanel = (
    FocusTimerPanel
    | ObjectiveStepperPanel
    | CheckpointModalPanel
    | NotesPanel
    | PracticeQuestionPanel
    | DrawboardPanel
    | ProgressBadgesPanel
)


class ToastAction(BaseModel):
    label: str = Field(min_length=1, max_length=20)
    action: Literal["open_tool"]
    targetId: str = Field(min_length=1, max_length=120)


class Toast(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    kind: Literal["info", "success", "warning", "nudge"]
    message: str = Field(min_length=1, max_length=160)
    ttlMs: int = Field(default=4000, ge=1000, le=15_000)
    action: ToastAction | None = None


class Highlight(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    target: str = Field(min_length=1, max_length=160)
    message: str = Field(min_length=1, max_length=160)


class WorkspaceMeta(BaseModel):
    createdByUserId: str | None = Field(default=None, max_length=120)
    scope: str | None = Field(default=None, max_length=60)


class GliaWorkspaceState(BaseModel):
    schemaVersion: Literal[1] = 1
    panels: list[GliaWorkspacePanel] = Field(default_factory=list)
    toasts: list[Toast] = Field(default_factory=list)
    highlights: list[Highlight] = Field(default_factory=list)
    meta: WorkspaceMeta | None = None

    @field_validator("panels", mode="before")
    @classmethod
    def sanitize_panels(cls, value: Any) -> list[GliaWorkspacePanel]:
        if not isinstance(value, list):
            return []
        adapter: TypeAdapter[GliaWorkspacePanel] = TypeAdapter(GliaWorkspacePanel)
        out: list[GliaWorkspacePanel] = []
        for item in value:
            try:
                out.append(adapter.validate_python(item))
            except ValidationError:
                continue
        return out

    @field_validator("toasts", mode="before")
    @classmethod
    def sanitize_toasts(cls, value: Any) -> list[Toast]:
        if not isinstance(value, list):
            return []
        adapter: TypeAdapter[Toast] = TypeAdapter(Toast)
        out: list[Toast] = []
        for item in value:
            try:
                out.append(adapter.validate_python(item))
            except ValidationError:
                continue
        return out

    @field_validator("highlights", mode="before")
    @classmethod
    def sanitize_highlights(cls, value: Any) -> list[Highlight]:
        if not isinstance(value, list):
            return []
        adapter: TypeAdapter[Highlight] = TypeAdapter(Highlight)
        out: list[Highlight] = []
        for item in value:
            try:
                out.append(adapter.validate_python(item))
            except ValidationError:
                continue
        return out


SafeRoot = Literal["panels", "toasts", "meta", "highlights"]


class JsonPatchOp(BaseModel):
    op: Literal["add", "remove", "replace"]
    path: str = Field(min_length=1, max_length=600)
    value: Any | None = None

    @model_validator(mode="after")
    def validate_op(self) -> "JsonPatchOp":
        if self.op in {"add", "replace"} and self.value is None:
            raise ValueError("value is required for add/replace")
        if not self.path.startswith("/"):
            raise ValueError("path must start with '/'")

        tokens = [t.replace("~1", "/").replace("~0", "~") for t in self.path.split("/")[1:]]
        if not tokens:
            raise ValueError("path cannot be root")

        root: SafeRoot = tokens[0]  # type: ignore[assignment]
        if root not in {"panels", "toasts", "meta", "highlights"}:
            raise ValueError("unsafe patch root")

        # Minimal pointer safety.
        for token in tokens:
            if token in {"__proto__", "constructor", "prototype"}:
                raise ValueError("unsafe pointer token")

        # Array behavior: add only supports appends (/-).
        if root in {"panels", "toasts", "highlights"}:
            if len(tokens) < 2:
                raise ValueError("missing array index")
            idx = tokens[1]
            if self.op == "add":
                if idx != "-":
                    raise ValueError("add only allowed with '-' index")
            else:
                if not idx.isdigit():
                    raise ValueError("index must be numeric for remove/replace")

        return self


def sanitize_workspace(input_value: Any) -> dict[str, Any] | None:
    """Validate + sanitize a workspace state, dropping unknown primitives."""
    try:
        model = GliaWorkspaceState.model_validate(input_value)
    except ValidationError:
        return None
    return model.model_dump(mode="json", exclude_none=True)


def sanitize_patch_ops(input_value: Any, *, max_ops: int = 50, max_bytes: int = 50_000) -> list[dict[str, Any]] | None:
    """Validate + sanitize JSON Patch ops (drop if unsafe/oversized)."""
    if not isinstance(input_value, list) or len(input_value) > max_ops:
        return None

    adapter: TypeAdapter[JsonPatchOp] = TypeAdapter(JsonPatchOp)
    panel_adapter: TypeAdapter[GliaWorkspacePanel] = TypeAdapter(GliaWorkspacePanel)
    toast_adapter: TypeAdapter[Toast] = TypeAdapter(Toast)
    highlight_adapter: TypeAdapter[Highlight] = TypeAdapter(Highlight)
    meta_adapter: TypeAdapter[WorkspaceMeta] = TypeAdapter(WorkspaceMeta)

    ops: list[JsonPatchOp] = []
    for item in input_value:
        try:
            ops.append(adapter.validate_python(item))
        except ValidationError:
            return None

    sanitized: list[dict[str, Any]] = []

    for op in ops:
        tokens = [t.replace("~1", "/").replace("~0", "~") for t in op.path.split("/")[1:]]
        root = tokens[0] if tokens else ""
        idx = tokens[1] if len(tokens) > 1 else None
        tail = tokens[2:] if len(tokens) > 2 else []

        if root == "meta":
            if op.op != "replace":
                return None
            if idx is None:
                if op.value is None:
                    return None
                try:
                    op.value = meta_adapter.validate_python(op.value).model_dump(
                        mode="json", exclude_none=True
                    )
                except ValidationError:
                    return None
            else:
                if idx not in {"scope", "createdByUserId"}:
                    return None
                if tail:
                    return None
                if not isinstance(op.value, str) or len(op.value) > (60 if idx == "scope" else 120):
                    return None

        elif root == "panels":
            if tail:
                return None
            if op.op in {"add", "replace"}:
                if op.value is None:
                    return None
                try:
                    op.value = panel_adapter.validate_python(op.value).model_dump(
                        mode="json", exclude_none=True
                    )
                except ValidationError:
                    return None

        elif root == "toasts":
            if tail:
                return None
            if op.op in {"add", "replace"}:
                if op.value is None:
                    return None
                try:
                    op.value = toast_adapter.validate_python(op.value).model_dump(
                        mode="json", exclude_none=True
                    )
                except ValidationError:
                    return None

        elif root == "highlights":
            if tail:
                return None
            if op.op in {"add", "replace"}:
                if op.value is None:
                    return None
                try:
                    op.value = highlight_adapter.validate_python(op.value).model_dump(
                        mode="json", exclude_none=True
                    )
                except ValidationError:
                    return None

        else:
            return None

        sanitized.append(op.model_dump(mode="json", exclude_none=True))

    payload_bytes = len(str(sanitized).encode("utf-8"))
    if payload_bytes > max_bytes:
        return None

    return sanitized
