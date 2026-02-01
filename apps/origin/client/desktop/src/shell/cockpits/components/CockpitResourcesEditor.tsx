import React, { useCallback, useMemo, useState } from "react";
import type { ShellMode } from "../../modes/types";
import type {
  CockpitKernelResourceNode,
  CockpitResourceGraph,
  CockpitTunnel,
  CockpitWorkcellPoolResourceNode,
} from "../types";
import { useModeCockpits } from "../CockpitContext";
import { Button, Modal, TextInput, Textarea, ErrorBanner } from "@/components/ui";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function removeNodeFromGraph(graph: CockpitResourceGraph, nodeId: string): CockpitResourceGraph {
  return {
    nodes: graph.nodes.filter((n) => n.id !== nodeId),
    edges: graph.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
  };
}

export interface CockpitResourcesEditorProps {
  mode: ShellMode;
}

export function CockpitResourcesEditor({ mode }: CockpitResourcesEditorProps) {
  const {
    effective,
    setResourceGraph,
    setResourceBindings,
    setTunnels,
    resetState,
  } = useModeCockpits(mode);

  const [isJsonOpen, setIsJsonOpen] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const kernels = useMemo(() => {
    const nodes = effective?.resources.nodes ?? [];
    return nodes.filter((n): n is CockpitKernelResourceNode => n.kind === "kernel");
  }, [effective?.resources.nodes]);

  const pools = useMemo(() => {
    const nodes = effective?.resources.nodes ?? [];
    return nodes.filter((n): n is CockpitWorkcellPoolResourceNode => n.kind === "workcellPool");
  }, [effective?.resources.nodes]);

  const openJsonEditor = useCallback(() => {
    if (!effective) return;
    setJsonDraft(
      JSON.stringify(
        {
          resources: effective.resources,
          bindings: effective.bindings,
          tunnels: effective.tunnels,
        },
        null,
        2
      )
    );
    setJsonError(null);
    setIsJsonOpen(true);
  }, [effective]);

  const applyJson = useCallback(() => {
    if (!effective) return;
    try {
      const parsed = JSON.parse(jsonDraft) as unknown;
      if (!parsed || typeof parsed !== "object") {
        setJsonError("Invalid JSON: expected an object");
        return;
      }
      const obj = parsed as {
        resources?: CockpitResourceGraph;
        bindings?: typeof effective.bindings;
        tunnels?: CockpitTunnel[];
      };

      if (!obj.resources || !Array.isArray(obj.resources.nodes) || !Array.isArray(obj.resources.edges)) {
        setJsonError("Invalid resources shape (expected { nodes: [], edges: [] })");
        return;
      }
      if (!obj.bindings) {
        setJsonError("Missing bindings");
        return;
      }
      if (!Array.isArray(obj.tunnels)) {
        setJsonError("Invalid tunnels shape (expected [])");
        return;
      }

      setResourceGraph(obj.resources);
      setResourceBindings(obj.bindings);
      setTunnels(obj.tunnels);
      setIsJsonOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to parse JSON";
      setJsonError(message);
    }
  }, [effective, jsonDraft, setResourceBindings, setResourceGraph, setTunnels]);

  if (!effective) return null;

  return (
    <div className="cockpit-resources">
      <div className="cockpit-resources-header">
        <div className="cockpit-resources-title">Resources</div>
        <div className="cockpit-resources-actions">
          <Button
            variant="default"
            onClick={() => {
              const ok = window.confirm("Reset this cockpit's saved runtime state?");
              if (!ok) return;
              resetState();
            }}
          >
            Reset state
          </Button>
          <Button variant="default" onClick={openJsonEditor}>
            Edit JSON
          </Button>
        </div>
      </div>

      <div className="cockpit-resources-section">
        <div className="cockpit-resources-section-title">Kernel Profiles</div>
        <div className="cockpit-resources-list">
          {kernels.map((k) => {
            const isActive = effective.bindings.activeKernelId === k.id;
            return (
              <div key={k.id} className="cockpit-resource-row">
                <div className="cockpit-resource-row-main">
                  <TextInput
                    value={k.label}
                    onChange={(e) => {
                      const next: CockpitResourceGraph = {
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === k.id && n.kind === "kernel" ? { ...n, label: e.target.value } : n
                        ),
                      };
                      setResourceGraph(next);
                    }}
                    placeholder="Kernel label"
                  />
                  <TextInput
                    value={k.config.version ?? ""}
                    onChange={(e) => {
                      const next: CockpitResourceGraph = {
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === k.id && n.kind === "kernel"
                            ? { ...n, config: { ...n.config, version: e.target.value || undefined } }
                            : n
                        ),
                      };
                      setResourceGraph(next);
                    }}
                    placeholder="Version (optional)"
                  />
                  <TextInput
                    value={k.config.command ?? ""}
                    onChange={(e) => {
                      const next: CockpitResourceGraph = {
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === k.id && n.kind === "kernel"
                            ? { ...n, config: { ...n.config, command: e.target.value || undefined } }
                            : n
                        ),
                      };
                      setResourceGraph(next);
                    }}
                    placeholder="Command (optional)"
                  />
                </div>
                <div className="cockpit-resource-row-actions">
                  <Button
                    variant={isActive ? "primary" : "default"}
                    onClick={() =>
                      setResourceBindings({ ...effective.bindings, activeKernelId: k.id })
                    }
                  >
                    {isActive ? "Active" : "Set active"}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      const ok = window.confirm(`Remove kernel "${k.label}"?`);
                      if (!ok) return;
                      const nextGraph = removeNodeFromGraph(effective.resources, k.id);
                      const nextBindings = {
                        ...effective.bindings,
                        activeKernelId: effective.bindings.activeKernelId === k.id ? null : effective.bindings.activeKernelId,
                      };
                      setResourceGraph(nextGraph);
                      setResourceBindings(nextBindings);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            );
          })}

          <Button
            variant="default"
            onClick={() => {
              const id = generateId("kernel");
              const node: CockpitKernelResourceNode = {
                id,
                kind: "kernel",
                label: "Kernel",
                config: {},
              };
              setResourceGraph({ ...effective.resources, nodes: [...effective.resources.nodes, node] });
              if (!effective.bindings.activeKernelId) {
                setResourceBindings({ ...effective.bindings, activeKernelId: id });
              }
            }}
          >
            Add kernel profile
          </Button>
        </div>
      </div>

      <div className="cockpit-resources-section">
        <div className="cockpit-resources-section-title">Workcell Pools</div>
        <div className="cockpit-resources-list">
          {pools.map((p) => {
            const isActive = effective.bindings.activeWorkcellPoolId === p.id;
            return (
              <div key={p.id} className="cockpit-resource-row">
                <div className="cockpit-resource-row-main">
                  <TextInput
                    value={p.label}
                    onChange={(e) => {
                      setResourceGraph({
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === p.id && n.kind === "workcellPool" ? { ...n, label: e.target.value } : n
                        ),
                      });
                    }}
                    placeholder="Pool label"
                  />
                  <TextInput
                    value={p.config.root ?? ""}
                    onChange={(e) => {
                      setResourceGraph({
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === p.id && n.kind === "workcellPool"
                            ? { ...n, config: { ...n.config, root: e.target.value || undefined } }
                            : n
                        ),
                      });
                    }}
                    placeholder="Root (e.g. .workcells)"
                  />
                  <TextInput
                    value={typeof p.config.maxConcurrent === "number" ? String(p.config.maxConcurrent) : ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const next =
                        raw.length === 0 ? undefined : Number.isFinite(Number(raw)) ? Number(raw) : p.config.maxConcurrent;
                      setResourceGraph({
                        ...effective.resources,
                        nodes: effective.resources.nodes.map((n) =>
                          n.id === p.id && n.kind === "workcellPool"
                            ? { ...n, config: { ...n.config, maxConcurrent: next } }
                            : n
                        ),
                      });
                    }}
                    placeholder="Max concurrent (optional)"
                  />
                </div>
                <div className="cockpit-resource-row-actions">
                  <Button
                    variant={isActive ? "primary" : "default"}
                    onClick={() =>
                      setResourceBindings({ ...effective.bindings, activeWorkcellPoolId: p.id })
                    }
                  >
                    {isActive ? "Active" : "Set active"}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      const ok = window.confirm(`Remove pool "${p.label}"?`);
                      if (!ok) return;
                      const nextGraph = removeNodeFromGraph(effective.resources, p.id);
                      const nextBindings = {
                        ...effective.bindings,
                        activeWorkcellPoolId:
                          effective.bindings.activeWorkcellPoolId === p.id
                            ? null
                            : effective.bindings.activeWorkcellPoolId,
                      };
                      setResourceGraph(nextGraph);
                      setResourceBindings(nextBindings);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            );
          })}

          <Button
            variant="default"
            onClick={() => {
              const id = generateId("pool");
              const node: CockpitWorkcellPoolResourceNode = {
                id,
                kind: "workcellPool",
                label: "Workcells",
                config: { root: ".workcells" },
              };
              setResourceGraph({ ...effective.resources, nodes: [...effective.resources.nodes, node] });
              if (!effective.bindings.activeWorkcellPoolId) {
                setResourceBindings({ ...effective.bindings, activeWorkcellPoolId: id });
              }
            }}
          >
            Add pool
          </Button>
        </div>
      </div>

      <div className="cockpit-resources-section">
        <div className="cockpit-resources-section-title">Tunnels</div>
        <div className="cockpit-resources-list">
          {effective.tunnels.map((t) => (
            <div key={t.id} className="cockpit-resource-row">
              <div className="cockpit-resource-row-main cockpit-resource-row-main--tunnel">
                <TextInput
                  value={t.label}
                  onChange={(e) => {
                    setTunnels(
                      effective.tunnels.map((x) => (x.id === t.id ? { ...x, label: e.target.value } : x))
                    );
                  }}
                  placeholder="Tunnel label"
                />
                <TextInput
                  value={t.kind}
                  onChange={(e) => {
                    setTunnels(
                      effective.tunnels.map((x) => (x.id === t.id ? { ...x, kind: e.target.value as any } : x))
                    );
                  }}
                  placeholder="Kind (rpc/events/artifacts/...)"
                />
                <TextInput
                  value={t.endpoint ?? ""}
                  onChange={(e) => {
                    setTunnels(
                      effective.tunnels.map((x) =>
                        x.id === t.id ? { ...x, endpoint: e.target.value || undefined } : x
                      )
                    );
                  }}
                  placeholder="Endpoint (optional)"
                />
              </div>
              <div className="cockpit-resource-row-actions">
                <Button
                  variant="destructive"
                  onClick={() => {
                    const ok = window.confirm(`Remove tunnel "${t.label}"?`);
                    if (!ok) return;
                    setTunnels(effective.tunnels.filter((x) => x.id !== t.id));
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}

          <Button
            variant="default"
            onClick={() => {
              const id = generateId("tunnel");
              setTunnels([
                ...effective.tunnels,
                { id, kind: "events", label: "Tunnel", endpoint: undefined, config: {} },
              ]);
            }}
          >
            Add tunnel
          </Button>
        </div>
      </div>

      <Modal
        isOpen={isJsonOpen}
        onClose={() => setIsJsonOpen(false)}
        title="Edit Resources JSON"
        className="cockpit-json-modal"
      >
        <div className="cockpit-json-editor">
          <ErrorBanner error={jsonError} onDismiss={() => setJsonError(null)} />
          <Textarea
            value={jsonDraft}
            onChange={(e) => {
              setJsonDraft(e.target.value);
              setJsonError(null);
            }}
            rows={16}
          />
          <div className="cockpit-json-actions">
            <Button variant="default" onClick={() => setIsJsonOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={applyJson}>
              Apply
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
