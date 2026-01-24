/**
 * Mock for @tauri-apps/plugin-shell
 * Used in test environment where Tauri runtime is not available
 */
export const open = async (_path: string): Promise<void> => {
  // Mock implementation - does nothing in tests
};
