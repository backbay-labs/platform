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
 * - /library - Redirects to Library mode default (archive)
 */
import React, { Suspense, lazy, useMemo } from "react";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { ShellLayout } from "./ShellLayout";
import { getPlugins } from "./plugins";
import { MODE_DEFINITIONS } from "./modes";
import type { ShellMode } from "./modes";
import { WalletAuthProvider } from "@/context/WalletAuthContext";
import { ProjectProvider } from "@/context/ProjectContext";
import { TerminalProvider } from "@/context/TerminalContext";
import { KernelProvider } from "@/context/KernelContext";
import { ActivityProvider } from "@/context/ActivityContext";
import { IntegrationsProvider } from "@/features/integrations";
import { CostProvider } from "@/features/cost";
import { CockpitProvider, useCockpits } from "./cockpits";
import { RealmProvider } from "@/features/realm/RealmContext";
import { MoneyMomentsProvider } from "@/features/money-moments";
import { GoRoute } from "./GoRoute";
import { VerificationProvider } from "@cyntra/verify-react";
import { SpeakeasyProvider } from "@backbay/bb-ui/speakeasy";
import { createOriginSpeakeasyKeychainBackends } from "@/features/speakeasy/speakeasySecureStore";

// Lazy load dock demo page
const DockDemoPage = lazy(() => import("@/features/dock-demo/DockDemoPage"));
const RealmView = lazy(() => import("@/features/realm/RealmView"));
const WorkcellDetailPage = lazy(() => import("@/pages/WorkcellDetailPage"));
const SpeakeasyPage = lazy(() => import("@/features/speakeasy/SpeakeasyPage"));

function ModeRedirect({ mode }: { mode: ShellMode }) {
  const cockpits = useCockpits();
  const target = cockpits.getHomeAppForMode(mode) ?? MODE_DEFINITIONS[mode].defaultApp;
  return <Navigate to={`/${target}`} replace />;
}

export function ShellApp() {
  const plugins = getPlugins();
  const speakeasyBackends = useMemo(() => createOriginSpeakeasyKeychainBackends(), []);

  return (
    <WalletAuthProvider>
      <ProjectProvider>
        <CockpitProvider>
          <IntegrationsProvider>
            <TerminalProvider>
              <KernelProvider>
                <ActivityProvider>
                  <CostProvider>
                    <RealmProvider>
                      <MoneyMomentsProvider>
                        <VerificationProvider>
                          <SpeakeasyProvider
                            storage={speakeasyBackends.storage}
                            deviceSecretProvider={speakeasyBackends.deviceSecretProvider}
                            doormanConfig={{ panicAction: "decoy" }}
                          >
                            <HashRouter>
                              <Routes>
                                {/* Main shell with sidebars */}
                                <Route path="/" element={<ShellLayout />}>
                                  {/* Default redirect to first plugin */}
                                  <Route
                                    index
                                    element={<Navigate to={`/${plugins[0]?.id ?? "universe"}`} replace />}
                                  />

                                  {/* Mode-based redirects (for bookmarking/sharing) */}
                                  <Route path="dashboard" element={<ModeRedirect mode="dashboard" />} />
                                  <Route path="workshop" element={<ModeRedirect mode="workshop" />} />
                                  <Route path="library" element={<ModeRedirect mode="library" />} />

                                  {/* Dock demo page */}
                                  <Route
                                    path="dock-demo"
                                    element={
                                      <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                                        <DockDemoPage />
                                      </Suspense>
                                    }
                                  />

                                  {/* Realm - full-canvas personal space */}
                                  <Route
                                    path="realm"
                                    element={
                                      <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                                        <RealmView />
                                      </Suspense>
                                    }
                                  />

                                  {/* Workcell detail page */}
                                  <Route
                                    path="workcell/:workcellId"
                                    element={
                                      <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                                        <WorkcellDetailPage />
                                      </Suspense>
                                    }
                                  />

                                  {/* Speakeasy registration + consent */}
                                  <Route
                                    path="speakeasy"
                                    element={
                                      <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                                        <SpeakeasyPage backends={speakeasyBackends} />
                                      </Suspense>
                                    }
                                  />

                                  {/* Deep link routing */}
                                  <Route path="go/:encoded" element={<GoRoute />} />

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
                          </SpeakeasyProvider>
                        </VerificationProvider>
                      </MoneyMomentsProvider>
                    </RealmProvider>
                  </CostProvider>
                </ActivityProvider>
              </KernelProvider>
            </TerminalProvider>
          </IntegrationsProvider>
        </CockpitProvider>
      </ProjectProvider>
    </WalletAuthProvider>
  );
}
