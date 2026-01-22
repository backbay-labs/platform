/**
 * RunPermissions - Section 2 of RunDetailsPanel
 *
 * Displays 3D PermissionMatrix from bb-ui showing sandbox security settings.
 * Groups:
 * - "Sandbox": wasmSandbox, policyGuards, receipts
 * - "Network": dnsFiltering, httpProxy, tlsInterception
 */

import { Suspense, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { PermissionMatrix, type PermissionGroup } from "@backbay/bb-ui";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { ShellRunStatus, PermissionFlags } from "@/services/aegisService";

export interface RunPermissionsProps {
  run: ShellRunStatus;
  flags?: PermissionFlags;
}

/**
 * Build permission groups from Aegis flags
 */
function buildPermissionGroups(flags?: PermissionFlags): PermissionGroup[] {
  if (!flags) {
    // Default mock permissions based on run mode
    return [
      {
        id: "sandbox",
        name: "Sandbox",
        permissions: [
          { id: "wasm", resource: "WASM Sandbox", action: "execute", granted: true },
          { id: "guards", resource: "Policy Guards", action: "read", granted: true },
          { id: "receipts", resource: "Receipts", action: "write", granted: false },
        ],
      },
      {
        id: "network",
        name: "Network",
        permissions: [
          { id: "dns", resource: "DNS Filtering", action: "read", granted: true },
          { id: "proxy", resource: "HTTP Proxy", action: "execute", granted: false },
          { id: "tls", resource: "TLS Intercept", action: "admin", granted: false },
        ],
      },
    ];
  }

  return [
    {
      id: "sandbox",
      name: "Sandbox",
      permissions: [
        {
          id: "wasm",
          resource: "WASM Sandbox",
          action: "execute",
          granted: flags.wasmSandbox,
        },
        {
          id: "guards",
          resource: "Policy Guards",
          action: "read",
          granted: flags.policyGuards,
        },
        {
          id: "receipts",
          resource: "Receipts",
          action: "write",
          granted: flags.receipts,
        },
      ],
    },
    {
      id: "network",
      name: "Network",
      permissions: [
        {
          id: "dns",
          resource: "DNS Filtering",
          action: "read",
          granted: flags.dnsFiltering,
        },
        {
          id: "proxy",
          resource: "HTTP Proxy",
          action: "execute",
          granted: flags.httpProxy,
        },
        {
          id: "tls",
          resource: "TLS Intercept",
          action: "admin",
          granted: flags.tlsInterception,
        },
      ],
    },
  ];
}

export function RunPermissions({ run, flags }: RunPermissionsProps) {
  const permissionGroups = useMemo(() => buildPermissionGroups(flags), [flags]);

  return (
    <>
      <div className="run-details__section-header">
        <span className="run-details__section-icon">
          <SigilIcon name="shield" size={12} />
        </span>
        <h4 className="run-details__section-title">Permissions</h4>
      </div>

      <div className="run-details__section-content">
        <div className="run-details__permissions-canvas">
          <Canvas gl={{ antialias: true, alpha: true }} dpr={[1, 2]}>
            <PerspectiveCamera makeDefault position={[0, 3, 5]} fov={40} />
            <OrbitControls
              enablePan={false}
              enableZoom={false}
              minPolarAngle={Math.PI / 4}
              maxPolarAngle={Math.PI / 2.5}
              autoRotate
              autoRotateSpeed={0.5}
            />

            <ambientLight intensity={0.4} />
            <pointLight position={[5, 5, 5]} intensity={0.5} />

            <Suspense fallback={null}>
              <PermissionMatrix
                groups={permissionGroups}
                position={[0, 0, 0]}
                cellSize={0.5}
                spacing={0.15}
                showLabels={false}
                animated
              />
            </Suspense>
          </Canvas>
        </div>

        {/* Legend */}
        <div className="run-permissions__legend">
          {permissionGroups.map((group) => (
            <div key={group.id} className="run-permissions__group">
              <span className="run-permissions__group-name">{group.name}</span>
              <div className="run-permissions__flags">
                {group.permissions.map((perm) => (
                  <span
                    key={perm.id}
                    className={`run-permissions__flag ${perm.granted ? "granted" : "denied"}`}
                    title={perm.resource}
                  >
                    {perm.granted ? "✓" : "○"}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        .run-details__permissions-canvas {
          width: 100%;
          height: 140px;
          background: oklch(10% 0 0);
          border-radius: var(--radius-sm);
          overflow: hidden;
          margin-bottom: var(--space-2);
        }

        .run-permissions__legend {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }

        .run-permissions__group {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .run-permissions__group-name {
          font-size: var(--text-xs);
          color: var(--text-tertiary);
        }

        .run-permissions__flags {
          display: flex;
          gap: var(--space-1);
        }

        .run-permissions__flag {
          width: 18px;
          height: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          border-radius: var(--radius-sm);
          font-family: var(--font-mono);
        }

        .run-permissions__flag.granted {
          background: oklch(72% 0.16 145 / 0.15);
          color: var(--signal-success);
          border: 1px solid oklch(72% 0.16 145 / 0.3);
        }

        .run-permissions__flag.denied {
          background: oklch(40% 0 0 / 0.2);
          color: var(--text-tertiary);
          border: 1px solid oklch(40% 0 0 / 0.3);
        }
      `}</style>
    </>
  );
}

export default RunPermissions;
