/**
 * ForgeFilters - Left sidebar with filtering controls
 *
 * Filters adapt based on current view mode:
 * - Builds: status, contentType
 * - Experiments: status
 * - Artifacts: format, contentType
 * - Deployments: target, status
 * - Storage: type
 */

import type { ReactNode, ReactElement } from "react";
import { useForge } from "../ForgeContext";
import type {
  ForgeViewMode,
  ContentType,
  ProcessStatus,
  ArtifactFormat,
  DeployTarget,
  ExperimentStatus,
} from "../types";

// =============================================================================
// FILTER SECTIONS
// =============================================================================

const CONTENT_TYPES: ContentType[] = [
  "world",
  "asset",
  "character",
  "config",
  "texture",
];

const PROCESS_STATUSES: ProcessStatus[] = [
  "queued",
  "running",
  "complete",
  "failed",
  "cancelled",
];

const EXPERIMENT_STATUSES: ExperimentStatus[] = [
  "running",
  "paused",
  "complete",
  "archived",
];

const ARTIFACT_FORMATS: ArtifactFormat[] = [
  "glb",
  "blend",
  "png",
  "json",
  "yaml",
  "zip",
];

const DEPLOY_TARGETS: DeployTarget[] = [
  "gallery",
  "godot",
  "web",
  "export",
];

// =============================================================================
// FILTER COMPONENTS
// =============================================================================

interface FilterSectionProps {
  title: string;
  children: ReactNode;
}

function FilterSection({ title, children }: FilterSectionProps) {
  return (
    <div className="forge-filter-section">
      <h4 className="forge-filter-title">{title}</h4>
      {children}
    </div>
  );
}

interface FilterCheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  count?: number;
}

function FilterCheckbox({ label, checked, onChange, count }: FilterCheckboxProps) {
  return (
    <label className="forge-filter-checkbox">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="forge-filter-label">{label}</span>
      {count !== undefined && (
        <span className="forge-filter-count">{count}</span>
      )}
    </label>
  );
}

// =============================================================================
// VIEW-SPECIFIC FILTERS
// =============================================================================

function BuildFilters() {
  const { state, setFilters } = useForge();
  const { statuses, contentTypes } = state.filters;

  const toggleStatus = (status: ProcessStatus) => {
    const current = statuses || [];
    const next = current.includes(status)
      ? current.filter((s) => s !== status)
      : [...current, status];
    setFilters({ statuses: next });
  };

  const toggleType = (type: ContentType) => {
    const current = contentTypes || [];
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    setFilters({ contentTypes: next });
  };

  return (
    <>
      <FilterSection title="Status">
        {PROCESS_STATUSES.map((status) => (
          <FilterCheckbox
            key={status}
            label={status}
            checked={statuses?.includes(status) || false}
            onChange={() => toggleStatus(status)}
          />
        ))}
      </FilterSection>

      <FilterSection title="Type">
        {CONTENT_TYPES.map((type) => (
          <FilterCheckbox
            key={type}
            label={type}
            checked={contentTypes?.includes(type) || false}
            onChange={() => toggleType(type)}
          />
        ))}
      </FilterSection>
    </>
  );
}

function ExperimentFilters() {
  const { state, setFilters } = useForge();
  const { searchQuery } = state.filters;

  return (
    <>
      <FilterSection title="Status">
        {EXPERIMENT_STATUSES.map((status) => (
          <FilterCheckbox
            key={status}
            label={status}
            checked={false}
            onChange={() => {
              // Experiment status filtering would need separate state
              // For now just using search
            }}
          />
        ))}
      </FilterSection>

      <FilterSection title="Search">
        <div className="forge-filter-tags-input">
          <input
            type="text"
            placeholder="Search experiments..."
            value={searchQuery || ""}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
          />
        </div>
      </FilterSection>
    </>
  );
}

function ArtifactFilters() {
  const { state, setFilters } = useForge();
  const { formats, contentTypes, searchQuery } = state.filters;

  const toggleFormat = (format: ArtifactFormat) => {
    const current = formats || [];
    const next = current.includes(format)
      ? current.filter((f) => f !== format)
      : [...current, format];
    setFilters({ formats: next });
  };

  const toggleType = (type: ContentType) => {
    const current = contentTypes || [];
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    setFilters({ contentTypes: next });
  };

  return (
    <>
      <FilterSection title="Format">
        {ARTIFACT_FORMATS.map((format) => (
          <FilterCheckbox
            key={format}
            label={format.toUpperCase()}
            checked={formats?.includes(format) || false}
            onChange={() => toggleFormat(format)}
          />
        ))}
      </FilterSection>

      <FilterSection title="Content Type">
        {CONTENT_TYPES.map((type) => (
          <FilterCheckbox
            key={type}
            label={type}
            checked={contentTypes?.includes(type) || false}
            onChange={() => toggleType(type)}
          />
        ))}
      </FilterSection>

      <FilterSection title="Search">
        <div className="forge-filter-tags-input">
          <input
            type="text"
            placeholder="Search artifacts..."
            value={searchQuery || ""}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
          />
        </div>
      </FilterSection>
    </>
  );
}

function DeploymentFilters() {
  const { state, setFilters } = useForge();
  const { statuses, searchQuery } = state.filters;

  const toggleStatus = (status: ProcessStatus) => {
    const current = statuses || [];
    const next = current.includes(status)
      ? current.filter((s) => s !== status)
      : [...current, status];
    setFilters({ statuses: next });
  };

  return (
    <>
      <FilterSection title="Target">
        {DEPLOY_TARGETS.map((target) => (
          <FilterCheckbox
            key={target}
            label={target}
            checked={false}
            onChange={() => {
              // Target filtering would need separate state
            }}
          />
        ))}
      </FilterSection>

      <FilterSection title="Status">
        <FilterCheckbox
          label="Live"
          checked={statuses?.includes("complete") || false}
          onChange={() => toggleStatus("complete")}
        />
        <FilterCheckbox
          label="Deploying"
          checked={statuses?.includes("running") || false}
          onChange={() => toggleStatus("running")}
        />
        <FilterCheckbox
          label="Failed"
          checked={statuses?.includes("failed") || false}
          onChange={() => toggleStatus("failed")}
        />
      </FilterSection>

      <FilterSection title="Search">
        <div className="forge-filter-tags-input">
          <input
            type="text"
            placeholder="Search deployments..."
            value={searchQuery || ""}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
          />
        </div>
      </FilterSection>
    </>
  );
}

function StorageFilters() {
  const { state, setFilters } = useForge();
  const { contentTypes, searchQuery } = state.filters;

  const toggleType = (type: ContentType) => {
    const current = contentTypes || [];
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    setFilters({ contentTypes: next });
  };

  return (
    <>
      <FilterSection title="Location">
        <FilterCheckbox label="Local" checked={true} onChange={() => {}} />
        <FilterCheckbox label="Cloud" checked={false} onChange={() => {}} />
      </FilterSection>

      <FilterSection title="Content Type">
        {CONTENT_TYPES.map((type) => (
          <FilterCheckbox
            key={type}
            label={type}
            checked={contentTypes?.includes(type) || false}
            onChange={() => toggleType(type)}
          />
        ))}
      </FilterSection>

      <FilterSection title="Search">
        <div className="forge-filter-tags-input">
          <input
            type="text"
            placeholder="Search storage..."
            value={searchQuery || ""}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
          />
        </div>
      </FilterSection>
    </>
  );
}

// =============================================================================
// FILTER MAP
// =============================================================================

const FILTER_COMPONENTS: Record<ForgeViewMode, () => ReactElement> = {
  builds: BuildFilters,
  experiments: ExperimentFilters,
  artifacts: ArtifactFilters,
  deployments: DeploymentFilters,
  storage: StorageFilters,
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function ForgeFilters() {
  const { state, clearFilters } = useForge();
  const FilterComponent = FILTER_COMPONENTS[state.viewMode];

  // Count active filters
  const activeFilterCount =
    (state.filters.statuses?.length || 0) +
    (state.filters.contentTypes?.length || 0) +
    (state.filters.formats?.length || 0) +
    (state.filters.searchQuery ? 1 : 0);

  return (
    <div className="forge-filters-panel">
      <div className="forge-filters-header">
        <h3>
          Filters
          {activeFilterCount > 0 && (
            <span className="filter-count">{activeFilterCount}</span>
          )}
        </h3>
        {activeFilterCount > 0 && (
          <button
            type="button"
            className="forge-filters-clear"
            onClick={clearFilters}
          >
            Clear
          </button>
        )}
      </div>

      <div className="forge-filters-content">
        <FilterComponent />
      </div>
    </div>
  );
}

export default ForgeFilters;
