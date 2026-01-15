/**
 * Tauri API Mock for Storybook
 *
 * Provides mock implementations of Tauri APIs for use in Storybook stories.
 */

export const invoke = async (cmd: string, args?: unknown) => {
  console.log(`[Tauri Mock] invoke: ${cmd}`, args);

  // Return mock data based on command
  switch (cmd) {
    case "get_server_info":
      return {
        version: "0.1.0-storybook",
        uptime: 1000,
      };
    case "list_projects":
      return [];
    case "get_kernel_snapshot":
      return {
        issues: [],
        workcells: [],
        runs: [],
      };
    default:
      return null;
  }
};

export const listen = async (
  event: string,
  _handler: (event: unknown) => void
) => {
  console.log(`[Tauri Mock] listen: ${event}`);
  return () => {
    console.log(`[Tauri Mock] unlisten: ${event}`);
  };
};

export const once = async (
  event: string,
  _handler: (event: unknown) => void
) => {
  console.log(`[Tauri Mock] once: ${event}`);
  return () => {};
};

export const emit = async (event: string, payload?: unknown) => {
  console.log(`[Tauri Mock] emit: ${event}`, payload);
};

// Default export for module import compatibility
export default {
  invoke,
  listen,
  once,
  emit,
};
