from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from pydantic import ValidationError

from cyntra.domain.skills.spec import SkillSpec, load_skill_spec

DEFAULT_CATEGORIES: tuple[str, ...] = (
    "audio",
    "development",
    "dynamics",
    "evolution",
    "fab",
    "search",
    "sleeptime",
)

_REPO_ROOT_PARENTS = 4  # registry.py -> skills -> cyntra -> src -> kernel -> repo_root


def default_skills_root() -> Path:
    """
    Prefer repo-level `skills/` (agent-facing), fall back to package-local skills.
    """
    here = Path(__file__).resolve()
    try:
        repo_root = here.parents[_REPO_ROOT_PARENTS]
        repo_skills = repo_root / "skills"
        if repo_skills.exists():
            return repo_skills
    except Exception:
        pass

    return here.parent


@dataclass
class SkillLoadError(Exception):
    """Raised when a skill YAML cannot be loaded/validated.

    Note: this must NOT be a frozen dataclass.
    Click/contextlib may attach tracebacks to exception instances at runtime,
    and Python 3.13 will raise FrozenInstanceError if the instance is frozen.
    """

    yaml_path: Path
    error: Exception

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.yaml_path}: {self.error}"


class SkillRegistry:
    def __init__(
        self,
        skills_root: Path | None = None,
        categories: Iterable[str] = DEFAULT_CATEGORIES,
    ) -> None:
        self.skills_root = skills_root or default_skills_root()
        self.categories = tuple(categories)

        self._specs_by_id: dict[str, SkillSpec] = {}
        self._yaml_by_id: dict[str, Path] = {}

    def load(self, *, strict: bool = True) -> None:
        """
        Load all skill specs from YAML.

        If strict=True, raises SkillLoadError on the first invalid spec.
        Otherwise, skips invalid specs.
        """
        self._specs_by_id.clear()
        self._yaml_by_id.clear()

        for category in self.categories:
            category_dir = self.skills_root / category
            for yaml_path in sorted(category_dir.glob("*.yaml")):
                try:
                    spec = load_skill_spec(yaml_path)
                except (OSError, ValueError, ValidationError) as e:
                    if strict:
                        raise SkillLoadError(yaml_path=yaml_path, error=e) from e
                    continue

                skill_id = spec.skill_id
                if skill_id in self._specs_by_id:
                    err = ValueError(f"duplicate skill_id: {skill_id}")
                    if strict:
                        raise SkillLoadError(yaml_path=yaml_path, error=err) from err
                    continue

                self._specs_by_id[skill_id] = spec
                self._yaml_by_id[skill_id] = yaml_path

    def get(self, skill_id: str) -> SkillSpec | None:
        return self._specs_by_id.get(skill_id)

    def require(self, skill_id: str) -> SkillSpec:
        spec = self.get(skill_id)
        if spec is None:
            raise KeyError(f"Unknown skill_id: {skill_id}")
        return spec

    def yaml_path_for(self, skill_id: str) -> Path | None:
        return self._yaml_by_id.get(skill_id)

    def all(self) -> list[SkillSpec]:
        return list(self._specs_by_id.values())

    def all_skill_ids(self) -> list[str]:
        return sorted(self._specs_by_id.keys())
