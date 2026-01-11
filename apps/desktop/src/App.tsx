/**
 * App - Minimal bootstrap for the shell architecture
 *
 * The legacy 1,476-line App.tsx has been migrated to:
 * - ShellApp: Router + Provider tree
 * - ProjectContext: Project state
 * - TerminalContext: PTY sessions
 * - KernelContext: Kernel state
 * - Shell plugins: Each view is a self-contained plugin
 *
 * All views are now accessed via the shell routing system.
 */

import { ShellApp } from "@/shell/ShellApp";

export default function App() {
  return <ShellApp />;
}
