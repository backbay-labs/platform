import React, { useMemo } from "react";
import type { KernelSnapshot, ServerInfo } from "@/types";
import { SettingsDropdown } from "./SettingsDropdown";
import type { NavigatorBreadcrumb, NavigatorMode, NavigatorSuggestion } from "./useNavigatorState";
import type { NavigatorEntity, NavigatorFacet, NavigatorSearchFilters } from "./model/search";
import type { IntentPreview } from "./model/rcl";

interface RealmNavigatorProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;

  serverInfo?: ServerInfo | null;
  kernelSnapshot?: KernelSnapshot | null;
  kernelState?: "idle" | "running" | "processing" | "error";
  onSyncClick?: () => void;
  onSyncSettingsClick?: () => void;

  breadcrumbs: NavigatorBreadcrumb[];
  currentAddress: string;
  onNavigate?: (address: string) => void;

  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;

  mode: NavigatorMode;
  onModeChange: (mode: NavigatorMode) => void;

  creditsLabel?: string;
  burnRateLabel?: string;

  suggestions?: NavigatorSuggestion[];
  onSelectSuggestion?: (suggestion: NavigatorSuggestion) => void;

  searchResults?: NavigatorEntity[];
  facets?: NavigatorFacet[];
  activeFilters?: NavigatorSearchFilters;
  onToggleFacet?: (facetId: NavigatorFacet["id"], valueId: string) => void;
  onSelectResult?: (entity: NavigatorEntity) => void;

  intentPreview?: IntentPreview | null;
  onConfirmIntent?: () => void;
  onCancelIntent?: () => void;
}

export function RealmNavigator({
  value,
  onChange,
  onSubmit,
  inputRef,
  serverInfo,
  kernelSnapshot,
  kernelState = "idle",
  onSyncClick,
  onSyncSettingsClick,
  breadcrumbs,
  currentAddress,
  onNavigate,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  mode,
  onModeChange,
  creditsLabel,
  burnRateLabel,
  suggestions = [],
  onSelectSuggestion,
  searchResults = [],
  facets = [],
  activeFilters,
  onToggleFacet,
  onSelectResult,
  intentPreview,
  onConfirmIntent,
  onCancelIntent,
}: RealmNavigatorProps) {
  const trimmedValue = value.trim();
  const hasResults =
    searchResults.length > 0 &&
    trimmedValue !== "" &&
    !trimmedValue.startsWith("/") &&
    !trimmedValue.startsWith("cyntra://") &&
    !trimmedValue.startsWith("@");
  const hasSuggestions =
    suggestions.length > 0 &&
    trimmedValue !== "" &&
    !trimmedValue.startsWith("/") &&
    !trimmedValue.startsWith("cyntra://") &&
    !trimmedValue.startsWith("@") &&
    !hasResults;
  const activeKinds = activeFilters?.kinds ?? [];
  const activeScopes = activeFilters?.scopes ?? [];

  const addressLabel = useMemo(() => {
    if (currentAddress) return currentAddress;
    return "cyntra://realm/u/local";
  }, [currentAddress]);

  const workcellCount = kernelSnapshot?.workcells?.length ?? 0;
  const activeWorkcells =
    kernelSnapshot?.workcells?.filter(
      (workcell) => workcell.proofStatus && !["passed", "failed"].includes(workcell.proofStatus)
    )?.length ?? 0;
  const issueCount = kernelSnapshot?.issues?.length ?? 0;
  const readyIssueCount =
    kernelSnapshot?.issues?.filter((issue) => issue.ready)?.length ?? 0;
  const isConnected = Boolean(serverInfo?.base_url);

  const kernelHealthTone =
    kernelState === "error"
      ? "error"
      : kernelState === "processing"
        ? "warn"
        : kernelState === "running"
          ? "ok"
          : "idle";

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit(value);
  };

  return (
    <header className="command-bar realm-navigator">
      <div className="realm-nav-left">
        {/* Origin - the root project, minimal breadcrumb-first */}
        <button
          type="button"
          className="realm-nav-realm"
          onClick={() => {
            const root = breadcrumbs[0]?.address;
            if (root && onNavigate) onNavigate(root);
          }}
          title="Switch origin"
        >
          <OriginSigil className="realm-nav-realm-sigil" />
          <span className="realm-nav-realm-name">{breadcrumbs[0]?.label || "Origin"}</span>
        </button>

        {/* Navigation arrows */}
        <div className="realm-nav-history">
          <button type="button" onClick={onBack} disabled={!canGoBack} aria-label="Back">
            <NavArrowIcon direction="back" />
          </button>
          <button type="button" onClick={onForward} disabled={!canGoForward} aria-label="Forward">
            <NavArrowIcon direction="forward" />
          </button>
        </div>

        {/* Breadcrumbs - skip first since origin shows it */}
        <nav className="realm-nav-breadcrumbs" aria-label="Navigation breadcrumbs">
          {breadcrumbs.slice(1).map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="realm-nav-crumb">
              <span className="realm-nav-sep">/</span>
              {crumb.address && onNavigate ? (
                <button type="button" onClick={() => onNavigate(crumb.address!)}>
                  {crumb.label}
                </button>
              ) : (
                <span>{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      </div>

      <div className="realm-nav-center">
        <form className="realm-omnibox" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Search, go to, or command..."
            spellCheck={false}
            aria-label="Realm Navigator Omnibox"
          />
        </form>
        <div className="realm-omnibox-address" title={addressLabel}>
          {addressLabel}
        </div>
        {hasSuggestions && (
          <div className="realm-omnibox-results">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.id}
                type="button"
                className="realm-omnibox-result"
                onClick={() => onSelectSuggestion?.(suggestion)}
              >
                <span className="realm-omnibox-result-kind">{suggestion.kind}</span>
                <span className="realm-omnibox-result-label">{suggestion.label}</span>
                <span className="realm-omnibox-result-action">Go</span>
              </button>
            ))}
          </div>
        )}
        {intentPreview && (
          <div className="realm-omnibox-preview">
            <div className="realm-omnibox-preview-header">
              <span>{intentPreview.title}</span>
              {intentPreview.error && <span className="realm-omnibox-preview-error">{intentPreview.error}</span>}
            </div>
            <div className="realm-omnibox-preview-summary">{intentPreview.summary}</div>
            {intentPreview.detailLines.length > 0 && (
              <ul className="realm-omnibox-preview-details">
                {intentPreview.detailLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            <div className="realm-omnibox-preview-actions">
              <button type="button" onClick={onCancelIntent}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={!intentPreview.canExecute}
                onClick={onConfirmIntent}
              >
                {intentPreview.actionLabel}
              </button>
            </div>
          </div>
        )}
        {hasResults && (
          <div className="realm-omnibox-results realm-omnibox-results-wide">
            {facets.length > 0 && (
              <div className="realm-omnibox-facets">
                {facets.map((facet) => (
                  <div key={facet.id} className="realm-omnibox-facet-group">
                    <span className="realm-omnibox-facet-label">{facet.label}</span>
                    {facet.values.map((value) => {
                      const active =
                        (facet.id === "kind" && activeKinds.includes(value.id as NavigatorEntity["kind"])) ||
                        (facet.id === "scope" && activeScopes.includes(value.id as NavigatorEntity["scope"]));
                      return (
                        <button
                          key={`${facet.id}-${value.id}`}
                          type="button"
                          className={active ? "active" : ""}
                          onClick={() => onToggleFacet?.(facet.id, value.id)}
                        >
                          {value.label} {value.count}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
            <div className="realm-omnibox-results-list">
              {searchResults.map((entity) => (
                <button
                  key={`${entity.kind}-${entity.id}`}
                  type="button"
                  className="realm-omnibox-result"
                  onClick={() => onSelectResult?.(entity)}
                >
                  <span className="realm-omnibox-result-kind">{entity.kind}</span>
                  <span className="realm-omnibox-result-label">
                    {entity.title}
                    {entity.subtitle && (
                      <span className="realm-omnibox-result-subtitle"> {entity.subtitle}</span>
                    )}
                  </span>
                  <span className="realm-omnibox-result-action">Go</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="realm-nav-right">
        <div className="realm-nav-health">
          <div className={`health-pill ${isConnected ? "ok" : "error"}`}>
            <span className="health-dot" />
            <span>{isConnected ? "Server online" : "Server offline"}</span>
          </div>
          <div className={`health-pill ${kernelHealthTone}`}>
            <span className="health-dot" />
            <span>Kernel {kernelState}</span>
          </div>
          {issueCount > 0 && (
            <div className="health-pill">
              <span>Issues</span>
              <span className="font-mono">
                {readyIssueCount}/{issueCount}
              </span>
            </div>
          )}
          {workcellCount > 0 && (
            <div className="health-pill">
              <span>Workcells</span>
              <span className="font-mono">
                {activeWorkcells}/{workcellCount}
              </span>
            </div>
          )}
        </div>

        <div className="realm-nav-economy">
          <div className="realm-nav-economy-item">
            <span className="realm-nav-economy-label">Energy</span>
            <span className="realm-nav-economy-value">{creditsLabel || "-"}</span>
          </div>
          <div className="realm-nav-economy-item">
            <span className="realm-nav-economy-label">Burn</span>
            <span className="realm-nav-economy-value">{burnRateLabel || "-"}</span>
          </div>
        </div>

        <div className="realm-nav-mode" style={{ display: 'inline-flex', gap: '8px', padding: '6px', background: 'rgba(0,0,0,0.4)', borderRadius: '8px' }}>
          {(["explore", "build", "operate"] as NavigatorMode[]).map((option) => (
            <button
              key={option}
              type="button"
              className={mode === option ? "active" : ""}
              onClick={() => onModeChange(option)}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: mode === option ? 'linear-gradient(180deg, #d4a574 0%, #c4956a 100%)' : 'rgba(255,255,255,0.08)',
                color: mode === option ? '#0b0d10' : 'rgba(255,255,255,0.7)',
                fontSize: '11px',
                fontWeight: mode === option ? 600 : 500,
                textTransform: 'uppercase' as const,
                letterSpacing: '0.1em',
                cursor: 'pointer',
              }}
            >
              {option}
            </button>
          ))}
        </div>

        <SettingsDropdown onSyncClick={onSyncClick} onSyncSettingsClick={onSyncSettingsClick} />
      </div>
    </header>
  );
}

// =============================================================================
// Icons
// =============================================================================

/** Origin sigil - diamond/gem shape representing the root project */
function OriginSigil({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path d="M8 1L1 5v6l7 4 7-4V5L8 1zm0 1.528L13.236 5.5 8 8.472 2.764 5.5 8 2.528zM2 6.236l5.5 2.75v4.778L2 11V6.236zm6.5 7.528V8.986l5.5-2.75V11l-5.5 2.764z" />
    </svg>
  );
}

/** Navigation arrow icon */
function NavArrowIcon({ direction }: { direction: "back" | "forward" }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="14"
      height="14"
      aria-hidden="true"
    >
      {direction === "back" ? (
        <path d="M10 3L5 8l5 5" />
      ) : (
        <path d="M6 3l5 5-5 5" />
      )}
    </svg>
  );
}

export default RealmNavigator;
