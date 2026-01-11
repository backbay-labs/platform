/**
 * ShellApp - Root application with HashRouter for Tauri
 *
 * Wraps the shell with shared context providers:
 * - WalletAuthProvider: Wallet auth for sync service
 * - ProjectProvider: Project list and active project
 * - TerminalProvider: PTY sessions
 * - KernelProvider: Kernel state and sync
 *
 * Routes:
 * - /:appId/:sessionId - Direct app access
 * - /dashboard - Redirects to Dashboard mode default (kernel)
 * - /workshop - Redirects to Workshop mode default (universe)
 * - /library - Redirects to Library mode default (gallery)
 */
import React, { Suspense } from "react";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { ShellLayout } from "./ShellLayout";
import { getPlugins } from "./plugins";
import { MODE_DEFINITIONS } from "./modes";
import { WalletAuthProvider } from "@/context/WalletAuthContext";
import { ProjectProvider } from "@/context/ProjectContext";
import { TerminalProvider } from "@/context/TerminalContext";
import { KernelProvider } from "@/context/KernelContext";
import { ActivityProvider } from "@/context/ActivityContext";
import { IntegrationsProvider } from "@/features/integrations";

export function ShellApp() {
  const plugins = getPlugins();

  return (
    <WalletAuthProvider>
      <ProjectProvider>
        <TerminalProvider>
          <KernelProvider>
            <ActivityProvider>
              <IntegrationsProvider>
              <HashRouter>
            <Routes>
              <Route path="/" element={<ShellLayout />}>
                {/* Default redirect to first plugin */}
                <Route index element={<Navigate to={`/${plugins[0]?.id ?? "universe"}`} replace />} />

                {/* Mode-based redirects (for bookmarking/sharing) */}
                <Route
                  path="dashboard"
                  element={<Navigate to={`/${MODE_DEFINITIONS.dashboard.defaultApp}`} replace />}
                />
                <Route
                  path="workshop"
                  element={<Navigate to={`/${MODE_DEFINITIONS.workshop.defaultApp}`} replace />}
                />
                <Route
                  path="library"
                  element={<Navigate to={`/${MODE_DEFINITIONS.library.defaultApp}`} replace />}
                />

                {/* Dynamic plugin routes */}
                {plugins.map((plugin) => (
                  <Route key={plugin.id} path={plugin.id}>
                    {plugin.routes.map((route, idx) => (
                      <Route
                        key={`${plugin.id}-${idx}`}
                        index={route.index}
                        path={route.index ? undefined : route.path}
                        element={
                          <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                            {route.element}
                          </Suspense>
                        }
                      />
                    ))}
                  </Route>
                ))}
              </Route>
            </Routes>
              </HashRouter>
              </IntegrationsProvider>
            </ActivityProvider>
          </KernelProvider>
        </TerminalProvider>
      </ProjectProvider>
    </WalletAuthProvider>
  );
}
