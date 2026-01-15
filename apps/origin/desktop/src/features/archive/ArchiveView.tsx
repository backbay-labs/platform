import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useActiveProject, useProject } from "@/context/ProjectContext";
import { Badge, Button, TextInput } from "@/components/ui";
import { STORAGE_KEYS } from "@/utils";
import {
  checkCocoIndexHealth,
  getMemory,
  normalizeServerUrl,
  searchArtifacts,
  searchMemories,
  searchRuns,
} from "./archiveService";
import {
  loadGlobalCollections,
  loadProjectCollections,
  saveGlobalCollections,
  saveProjectCollections,
} from "@/services/archiveCollectionsService";
import type {
  ArchiveCollection,
  ArchiveEntity,
  ArchiveFilters,
  ArchiveKind,
  ArchiveScope,
  CocoIndexStatus,
  MemoryDetailRow,
} from "./types";

const DEFAULT_FILTERS: ArchiveFilters = {
  kinds: ["artifact", "memory", "run"],
  memoryStatus: [],
  artifactKinds: [],
};

const PROJECT_ARTIFACT_PREFIXES = [".cyntra", "fab/worlds"];
const PROJECT_MEMORY_PREFIX = ".cyntra/memories";
const RESULT_LIMIT = 50;

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatScore(score?: number): string {
  if (score === undefined || score === null) return "-";
  return score.toFixed(3);
}

function formatTimestamp(value?: string | number | null): string {
  if (!value) return "";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

function formatMetaValue(value: unknown, fallback = "-"): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function formatMetaTimestamp(value: unknown): string {
  if (typeof value === "number" || typeof value === "string") {
    return formatTimestamp(value);
  }
  return "";
}

function normalizeKinds(kinds: ArchiveKind[]): ArchiveKind[] {
  return kinds.length === 0 ? DEFAULT_FILTERS.kinds : kinds;
}

function buildArtifactEntity(row: Record<string, unknown>): ArchiveEntity {
  const repoPath = typeof row.repo_path === "string" ? row.repo_path : undefined;
  const artifactKind = typeof row.artifact_kind === "string" ? row.artifact_kind : undefined;
  const runId = typeof row.run_id === "string" ? row.run_id : null;
  const title = repoPath ? repoPath.split("/").slice(-1)[0] : "Artifact";
  const subtitle = [artifactKind, repoPath].filter(Boolean).join(" - ");
  return {
    id: typeof row.artifact_id === "string" ? row.artifact_id : generateId("artifact"),
    kind: "artifact",
    title,
    subtitle,
    score: typeof row.score === "number" ? row.score : undefined,
    repoPath,
    runId,
    meta: row,
  };
}

function buildMemoryEntity(row: Record<string, unknown>): ArchiveEntity {
  const title = typeof row.title === "string" ? row.title : "Memory";
  const visibility = typeof row.visibility === "string" ? row.visibility : "shared";
  const status = typeof row.status === "string" ? row.status : undefined;
  return {
    id: `${row.memory_id ?? generateId("memory")}:${visibility}`,
    kind: "memory",
    title,
    subtitle: status ? `${status} - ${visibility}` : visibility,
    score: typeof row.score === "number" ? row.score : undefined,
    repoPath: typeof row.repo_path === "string" ? row.repo_path : undefined,
    meta: row,
  };
}

function buildRunEntity(row: Record<string, unknown>): ArchiveEntity {
  const runId = typeof row.run_id === "string" ? row.run_id : null;
  const title = typeof row.label === "string" ? row.label : runId ?? "Run";
  const issue = typeof row.issue_title === "string" ? row.issue_title : undefined;
  return {
    id: runId ?? generateId("run"),
    kind: "run",
    title,
    subtitle: issue ? `Issue: ${issue}` : runId ?? undefined,
    score: typeof row.score === "number" ? row.score : undefined,
    runId,
    meta: row,
  };
}

export function ArchiveView() {
  const activeProject = useActiveProject();
  const { refreshRuns } = useProject();
  const navigate = useNavigate();

  const [serverUrlInput, setServerUrlInput] = useState(() => {
    if (typeof localStorage === "undefined") return "http://127.0.0.1:8020";
    return localStorage.getItem(STORAGE_KEYS.COCOINDEX_SERVER_URL) ?? "http://127.0.0.1:8020";
  });
  const serverUrl = useMemo(() => normalizeServerUrl(serverUrlInput), [serverUrlInput]);

  const [serverStatus, setServerStatus] = useState<CocoIndexStatus>({
    ok: false,
    version: null,
    error: null,
  });

  const [scope, setScope] = useState<ArchiveScope>(() => (activeProject ? "project" : "global"));
  const [query, setQuery] = useState("");
  const [lastQuery, setLastQuery] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);
  const [filters, setFilters] = useState<ArchiveFilters>(DEFAULT_FILTERS);

  const [rawResults, setRawResults] = useState<ArchiveEntity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [collections, setCollections] = useState<ArchiveCollection[]>([]);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);

  const [selectedEntity, setSelectedEntity] = useState<ArchiveEntity | null>(null);
  const [memoryDetail, setMemoryDetail] = useState<MemoryDetailRow | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);

  const projectRoot = activeProject?.root ?? null;
  const scopeLabel = scope === "project" ? "Project" : "Global";

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEYS.COCOINDEX_SERVER_URL, serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    if (!activeProject && scope === "project") {
      setScope("global");
    }
  }, [activeProject, scope]);

  useEffect(() => {
    setActiveCollectionId(null);
  }, [projectRoot, scope]);

  const checkHealth = useCallback(async () => {
    if (!serverUrl) return;
    const next = await checkCocoIndexHealth(serverUrl);
    setServerStatus(next);
  }, [serverUrl]);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const loadCollections = useCallback(async () => {
    if (scope === "project" && projectRoot) {
      const loaded = await loadProjectCollections(projectRoot);
      setCollections(loaded);
      return;
    }
    const loaded = loadGlobalCollections();
    setCollections(loaded);
  }, [projectRoot, scope]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  const saveCollections = useCallback(
    async (nextCollections: ArchiveCollection[]) => {
      setCollections(nextCollections);
      if (scope === "project" && projectRoot) {
        await saveProjectCollections(projectRoot, nextCollections);
        return;
      }
      saveGlobalCollections(nextCollections);
    },
    [projectRoot, scope]
  );

  const createCollection = useCallback(() => {
    const title = window.prompt("Collection name", "New collection");
    if (!title) return;
    const now = new Date().toISOString();
    const collection: ArchiveCollection = {
      id: generateId("collection"),
      title,
      scope,
      query,
      filters,
      pinnedEntityIds: [],
      createdAt: now,
      updatedAt: now,
    };
    void saveCollections([collection, ...collections]);
  }, [collections, filters, query, saveCollections, scope]);

  const updateKindFilter = useCallback((kind: ArchiveKind) => {
    setActiveCollectionId(null);
    setFilters((prev) => {
      const kinds = prev.kinds.includes(kind)
        ? prev.kinds.filter((entry) => entry !== kind)
        : [...prev.kinds, kind];
      return { ...prev, kinds };
    });
  }, []);

  const updateMemoryStatusFilter = useCallback((status: string) => {
    setActiveCollectionId(null);
    setFilters((prev) => {
      const memoryStatus = prev.memoryStatus.includes(status)
        ? prev.memoryStatus.filter((entry) => entry !== status)
        : [...prev.memoryStatus, status];
      return { ...prev, memoryStatus };
    });
  }, []);

  const updateArtifactKindFilter = useCallback((kind: string) => {
    setActiveCollectionId(null);
    setFilters((prev) => {
      const artifactKinds = prev.artifactKinds.includes(kind)
        ? prev.artifactKinds.filter((entry) => entry !== kind)
        : [...prev.artifactKinds, kind];
      return { ...prev, artifactKinds };
    });
  }, []);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!serverStatus.ok) {
        setError("CocoIndex is offline.");
        return;
      }

      const isBlank = trimmed.length === 0;
      const isWildcard = trimmed === "*";
      const shouldSearchText = !isBlank && !isWildcard;
      const memoryQuery = trimmed || "*";

      setLoading(true);
      setError(null);
      setRawResults([]);
      setSelectedEntity(null);
      setMemoryDetail(null);
      setMemoryError(null);
      setLastQuery(trimmed || "*");

      const baseArgs = { k: RESULT_LIMIT };
      const runArgs: Record<string, unknown> = { ...baseArgs, per_chunk_k: 200 };
      const memoryArgs: Record<string, unknown> = { ...baseArgs, per_chunk_k: 200 };
      const artifactArgs: Record<string, unknown> = { ...baseArgs };

      if (scope === "project" && projectRoot) {
        runArgs.project_root = projectRoot;
        memoryArgs.repo_path_prefix = PROJECT_MEMORY_PREFIX;
      }

      const tasks: Array<Promise<ArchiveEntity[]>> = [];

      if (shouldSearchText) {
        if (scope === "project" && projectRoot) {
          const scopedTasks = PROJECT_ARTIFACT_PREFIXES.map((prefix) =>
            searchArtifacts(serverUrl, trimmed, { ...artifactArgs, repo_path_prefix: prefix }).then(
              (rows) => rows.map((row) => buildArtifactEntity(row as Record<string, unknown>))
            )
          );
          tasks.push(Promise.all(scopedTasks).then((chunks) => chunks.flat()));
        } else {
          tasks.push(
            searchArtifacts(serverUrl, trimmed, artifactArgs).then((rows) =>
              rows.map((row) => buildArtifactEntity(row as Record<string, unknown>))
            )
          );
        }

        tasks.push(
          searchRuns(serverUrl, trimmed, runArgs).then((rows) =>
            rows.map((row) => buildRunEntity(row as Record<string, unknown>))
          )
        );
      }

      tasks.push(
        searchMemories(serverUrl, memoryQuery, memoryArgs).then((rows) =>
          rows.map((row) => buildMemoryEntity(row as Record<string, unknown>))
        )
      );

      const settled = await Promise.allSettled(tasks);
      const nextResults: ArchiveEntity[] = [];
      const errors: string[] = [];

      for (const item of settled) {
        if (item.status === "fulfilled") {
          nextResults.push(...item.value);
        } else {
          errors.push(String(item.reason));
        }
      }

      const deduped = new Map<string, ArchiveEntity>();
      for (const entity of nextResults) {
        deduped.set(`${entity.kind}:${entity.id}`, entity);
      }

      const sorted = Array.from(deduped.values()).sort((a, b) => {
        const scoreA = a.score ?? 0;
        const scoreB = b.score ?? 0;
        return scoreB - scoreA;
      });

      if (errors.length > 0) {
        setError(errors.join(" - "));
      }

      setRawResults(sorted);
      setLoading(false);
    },
    [projectRoot, scope, serverStatus.ok, serverUrl]
  );

  useEffect(() => {
    lastQueryRef.current = lastQuery;
  }, [lastQuery]);

  useEffect(() => {
    if (!lastQueryRef.current) return;
    void runSearch(query);
  }, [projectRoot, runSearch, scope]);

  const applyCollection = useCallback(
    (collection: ArchiveCollection) => {
      setError(null);
      setActiveCollectionId(collection.id);
      setQuery(collection.query);
      setFilters(collection.filters);
      if (collection.scope !== scope) {
        if (collection.scope === "project" && !activeProject) {
          setError("Select a project to use this collection.");
          return;
        }
        setScope(collection.scope);
        setLastQuery(collection.query || "*");
        return;
      }
      void runSearch(collection.query);
    },
    [activeProject, runSearch, scope]
  );

  const handleSearch = useCallback(() => {
    void runSearch(query);
  }, [query, runSearch]);

  const handleRefresh = useCallback(() => {
    void checkHealth();
    if (lastQueryRef.current) {
      void runSearch(query);
    }
  }, [checkHealth, query, runSearch]);

  const handleSelectEntity = useCallback((entity: ArchiveEntity) => {
    setSelectedEntity(entity);
  }, []);

  useEffect(() => {
    if (!selectedEntity || selectedEntity.kind !== "memory") {
      setMemoryDetail(null);
      setMemoryError(null);
      setMemoryLoading(false);
      return;
    }

    const memoryId = selectedEntity.meta?.memory_id;
    const visibility = selectedEntity.meta?.visibility;
    if (!memoryId) return;

    setMemoryLoading(true);
    setMemoryError(null);

    void (async () => {
      try {
        const detail = await getMemory(serverUrl, {
          memory_id: memoryId,
          visibility,
        });
        setMemoryDetail(detail);
      } catch (err) {
        setMemoryError(String(err));
      } finally {
        setMemoryLoading(false);
      }
    })();
  }, [selectedEntity, serverUrl]);

  const filteredResults = useMemo(() => {
    const filteredKinds = normalizeKinds(filters.kinds);
    return rawResults.filter((entity) => {
      if (!filteredKinds.includes(entity.kind)) return false;
      if (entity.kind === "memory" && filters.memoryStatus.length > 0) {
        const status = typeof entity.meta?.status === "string" ? entity.meta.status : "";
        return filters.memoryStatus.includes(status);
      }
      if (entity.kind === "artifact" && filters.artifactKinds.length > 0) {
        const kind = typeof entity.meta?.artifact_kind === "string" ? entity.meta.artifact_kind : "";
        return filters.artifactKinds.includes(kind);
      }
      return true;
    });
  }, [filters, rawResults]);

  const kindCounts = useMemo(() => {
    const counts: Record<ArchiveKind, number> = { artifact: 0, memory: 0, run: 0 };
    rawResults.forEach((entity) => {
      counts[entity.kind] += 1;
    });
    return counts;
  }, [rawResults]);

  const artifactKinds = useMemo(() => {
    const kinds = new Set<string>();
    rawResults.forEach((entity) => {
      if (entity.kind !== "artifact") return;
      const kind = typeof entity.meta?.artifact_kind === "string" ? entity.meta.artifact_kind : null;
      if (kind) kinds.add(kind);
    });
    return Array.from(kinds).sort();
  }, [rawResults]);

  const memoryStatuses = useMemo(() => {
    const statuses = new Set<string>();
    rawResults.forEach((entity) => {
      if (entity.kind !== "memory") return;
      const status = typeof entity.meta?.status === "string" ? entity.meta.status : null;
      if (status) statuses.add(status);
    });
    return Array.from(statuses).sort();
  }, [rawResults]);

  const emptyTitle = lastQuery ? "No results" : "Ready to search";
  const emptyText = lastQuery
    ? "Try broadening the query or switching scope."
    : "Enter a query to search artifacts, runs, and memories.";

  const openRun = useCallback(
    async (runId?: string | null) => {
      if (!runId) return;
      if (projectRoot) {
        await refreshRuns();
      }
      navigate("/runs");
    },
    [navigate, projectRoot, refreshRuns]
  );

  return (
    <div className="archive-view">
      <header className="archive-header">
        <div className="archive-title">
          <div className="archive-title-label">Archive</div>
          <div className="archive-title-sub">Knowledge vault - CocoIndex</div>
        </div>

        <div className="archive-scope-toggle" role="group" aria-label="Archive scope">
          <button
            type="button"
            className={scope === "global" ? "active" : ""}
            onClick={() => setScope("global")}
          >
            Global
          </button>
          <button
            type="button"
            className={scope === "project" ? "active" : ""}
            onClick={() => setScope("project")}
            disabled={!activeProject}
            title={activeProject ? "" : "Select a project to enable project scope"}
          >
            Project
          </button>
        </div>

        <div className="archive-search">
          <div className="archive-search-input">
            <TextInput
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveCollectionId(null);
              }}
              className="archive-input"
              placeholder={`Search ${scopeLabel.toLowerCase()} archive...`}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
            />
          </div>
          <Button variant="primary" onClick={handleSearch} disabled={loading || !serverStatus.ok}>
            {loading ? "Searching..." : "Search"}
          </Button>
        </div>

        <div className="archive-header-actions">
          <Button variant="outline" onClick={createCollection}>
            New collection
          </Button>
          <Button variant="outline" onClick={handleRefresh}>
            Refresh
          </Button>
        </div>
      </header>

      <div className="archive-body">
        <aside className="archive-rail">
          <section className="archive-section">
            <div className="archive-section-header">
              <span>Collections</span>
              <Badge status="ready">{collections.length}</Badge>
            </div>
            <div className="archive-collections">
              {collections.length === 0 && (
                <div className="archive-collection-empty">No collections yet.</div>
              )}
              {collections.map((collection) => (
                <button
                  key={collection.id}
                  type="button"
                  className={
                    activeCollectionId === collection.id
                      ? "archive-collection active"
                      : "archive-collection"
                  }
                  onClick={() => applyCollection(collection)}
                >
                  <span>{collection.title}</span>
                  <span className="archive-collection-meta">{collection.query || "(empty)"}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="archive-section">
            <div className="archive-section-header">
              <span>Lenses</span>
            </div>
            <div className="archive-lens-group">
              <button
                type="button"
                className={filters.kinds.includes("artifact") ? "archive-lens active" : "archive-lens"}
                onClick={() => updateKindFilter("artifact")}
              >
                Artifacts
                <span>{kindCounts.artifact}</span>
              </button>
              <button
                type="button"
                className={filters.kinds.includes("memory") ? "archive-lens active" : "archive-lens"}
                onClick={() => updateKindFilter("memory")}
              >
                Memories
                <span>{kindCounts.memory}</span>
              </button>
              <button
                type="button"
                className={filters.kinds.includes("run") ? "archive-lens active" : "archive-lens"}
                onClick={() => updateKindFilter("run")}
              >
                Runs
                <span>{kindCounts.run}</span>
              </button>
            </div>

            {artifactKinds.length > 0 && (
              <div className="archive-lens-subgroup">
                <div className="archive-lens-subtitle">Artifact kind</div>
                {artifactKinds.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={
                      filters.artifactKinds.includes(kind)
                        ? "archive-lens-tag active"
                        : "archive-lens-tag"
                    }
                    onClick={() => updateArtifactKindFilter(kind)}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            )}

            {memoryStatuses.length > 0 && (
              <div className="archive-lens-subgroup">
                <div className="archive-lens-subtitle">Memory status</div>
                {memoryStatuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={
                      filters.memoryStatus.includes(status)
                        ? "archive-lens-tag active"
                        : "archive-lens-tag"
                    }
                    onClick={() => updateMemoryStatusFilter(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="archive-section">
            <div className="archive-section-header">
              <span>Index</span>
              <Badge status={serverStatus.ok ? "success" : "failed"}>
                {serverStatus.ok ? "Online" : "Offline"}
              </Badge>
            </div>
            <div className="archive-index-config">
              <div className="archive-index-label">CocoIndex server</div>
              <TextInput
                value={serverUrlInput}
                onChange={(e) => setServerUrlInput(e.target.value)}
                className="archive-input"
                placeholder="http://127.0.0.1:8020"
              />
              {!serverStatus.ok && (
                <div className="archive-index-hint">
                  Start it with <code>cyntra index serve --address 127.0.0.1:8020 --cors-local 1420</code>
                </div>
              )}
              {serverStatus.error && (
                <div className="archive-index-error">{serverStatus.error}</div>
              )}
            </div>
          </section>
        </aside>

        <section className="archive-results">
          <div className="archive-results-header">
            <div>
              <div className="archive-results-title">
                {lastQuery ? `Results for "${lastQuery}"` : "Results"}
              </div>
              <div className="archive-results-sub">Scope: {scopeLabel}</div>
            </div>
            <Badge status={filteredResults.length > 0 ? "success" : "ready"}>{filteredResults.length}</Badge>
          </div>

          {error && <div className="archive-alert">{error}</div>}

          {!serverStatus.ok && (
            <div className="archive-offline">
              <div className="archive-offline-title">CocoIndex is offline</div>
              <div className="archive-offline-text">
                Archive requires the index server. Update the server URL and click refresh.
              </div>
            </div>
          )}

          {serverStatus.ok && filteredResults.length === 0 && !loading && (
            <div className="archive-empty">
              <div className="archive-empty-title">{emptyTitle}</div>
              <div className="archive-empty-text">{emptyText}</div>
            </div>
          )}

          {loading && <div className="archive-loading">Searching the vault...</div>}

          {filteredResults.length > 0 && (
            <div className="archive-results-list">
              {filteredResults.map((entity) => (
                <button
                  key={`${entity.kind}-${entity.id}`}
                  type="button"
                  className={
                    selectedEntity?.id === entity.id && selectedEntity?.kind === entity.kind
                      ? "archive-result-card selected"
                      : "archive-result-card"
                  }
                  onClick={() => handleSelectEntity(entity)}
                >
                  <div className="archive-result-header">
                    <div>
                      <div className="archive-result-title">{entity.title}</div>
                      {entity.subtitle && <div className="archive-result-sub">{entity.subtitle}</div>}
                    </div>
                    <div className="archive-result-meta">
                      <span className={`archive-chip archive-chip-${entity.kind}`}>{entity.kind}</span>
                      <span>score {formatScore(entity.score)}</span>
                    </div>
                  </div>
                  {entity.repoPath && <div className="archive-result-path">{entity.repoPath}</div>}
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="archive-inspector">
          <div className="archive-inspector-header">Inspector</div>
          {!selectedEntity && (
            <div className="archive-inspector-empty">Select a result to see details.</div>
          )}

          {selectedEntity?.kind === "artifact" && (
            <div className="archive-inspector-body">
              <div className="archive-inspector-title">{selectedEntity.title}</div>
              <div className="archive-inspector-meta">
                <div>Repo: {selectedEntity.repoPath ?? "-"}</div>
                <div>Kind: {formatMetaValue(selectedEntity.meta?.artifact_kind)}</div>
                <div>Type: {formatMetaValue(selectedEntity.meta?.content_type)}</div>
                <div>Run: {formatMetaValue(selectedEntity.meta?.run_id)}</div>
                <div>Score: {formatScore(selectedEntity.score)}</div>
              </div>
              {selectedEntity.meta?.snippet != null && (
                <pre className="archive-inspector-snippet">
                  {formatMetaValue(selectedEntity.meta.snippet)}
                </pre>
              )}
              {selectedEntity.runId && (
                <Button variant="outline" onClick={() => void openRun(selectedEntity.runId)}>
                  Open run
                </Button>
              )}
            </div>
          )}

          {selectedEntity?.kind === "run" && (
            <div className="archive-inspector-body">
              <div className="archive-inspector-title">{selectedEntity.title}</div>
              <div className="archive-inspector-meta">
                <div>Run: {formatMetaValue(selectedEntity.meta?.run_id)}</div>
                <div>Issue: {formatMetaValue(selectedEntity.meta?.issue_title)}</div>
                <div>Toolchain: {formatMetaValue(selectedEntity.meta?.toolchain)}</div>
                <div>Status: {formatMetaValue(selectedEntity.meta?.telemetry_status)}</div>
                <div>Exit: {formatMetaValue(selectedEntity.meta?.exit_code)}</div>
                <div>Started: {formatMetaTimestamp(selectedEntity.meta?.started_ms)}</div>
                <div>Cost: {formatMetaValue(selectedEntity.meta?.total_cost_usd)}</div>
              </div>
              {selectedEntity.meta?.command != null && (
                <div className="archive-inspector-snippet">
                  {formatMetaValue(selectedEntity.meta.command)}
                </div>
              )}
              <Button variant="outline" onClick={() => void openRun(selectedEntity.runId)}>
                Open run
              </Button>
            </div>
          )}

          {selectedEntity?.kind === "memory" && (
            <div className="archive-inspector-body">
              <div className="archive-inspector-title">{selectedEntity.title}</div>
              <div className="archive-inspector-meta">
                <div>Status: {formatMetaValue(selectedEntity.meta?.status)}</div>
                <div>Scope: {formatMetaValue(selectedEntity.meta?.scope)}</div>
                <div>Visibility: {formatMetaValue(selectedEntity.meta?.visibility)}</div>
                <div>Updated: {formatMetaTimestamp(selectedEntity.meta?.updated)}</div>
              </div>
              {memoryLoading && <div className="archive-inspector-loading">Loading memory...</div>}
              {memoryError && <div className="archive-inspector-error">{memoryError}</div>}
              {memoryDetail?.content_md && (
                <pre className="archive-inspector-snippet">{memoryDetail.content_md}</pre>
              )}
              {memoryDetail?.citations && memoryDetail.citations.length > 0 && (
                <div className="archive-inspector-citations">
                  <div className="archive-inspector-subtitle">Citations</div>
                  <ul>
                    {memoryDetail.citations.slice(0, 6).map((citation, idx) => (
                      <li key={`${idx}-${citation.citation_id ?? "citation"}`}>
                        {String(citation.kind ?? "citation")} - {String(citation.repo_path ?? "-")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default ArchiveView;
