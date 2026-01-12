import { invoke } from "@tauri-apps/api/core";
import type { ArchiveCollection } from "@/features/archive/types";

const GLOBAL_COLLECTIONS_KEY = "gliaFabDesktop.archiveCollections.global";
const PROJECT_COLLECTIONS_PREFIX = "gliaFabDesktop.archiveCollections.project";

function projectStorageKey(projectRoot: string): string {
  return `${PROJECT_COLLECTIONS_PREFIX}:${projectRoot}`;
}

function readCollectionsFromStorage(key: string): ArchiveCollection[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchiveCollection[]) : [];
  } catch {
    return [];
  }
}

function writeCollectionsToStorage(key: string, collections: ArchiveCollection[]): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, JSON.stringify(collections));
}

export function loadGlobalCollections(): ArchiveCollection[] {
  return readCollectionsFromStorage(GLOBAL_COLLECTIONS_KEY);
}

export function saveGlobalCollections(collections: ArchiveCollection[]): void {
  writeCollectionsToStorage(GLOBAL_COLLECTIONS_KEY, collections);
}

export async function loadProjectCollections(projectRoot: string): Promise<ArchiveCollection[]> {
  const local = readCollectionsFromStorage(projectStorageKey(projectRoot));
  try {
    const payload = await invoke<string | null>("archive_load_collections", {
      projectRoot,
    });
    if (!payload) return local;
    const parsed = JSON.parse(payload);
    if (!Array.isArray(parsed)) return local;
    writeCollectionsToStorage(projectStorageKey(projectRoot), parsed as ArchiveCollection[]);
    return parsed as ArchiveCollection[];
  } catch {
    return local;
  }
}

export async function saveProjectCollections(
  projectRoot: string,
  collections: ArchiveCollection[]
): Promise<void> {
  writeCollectionsToStorage(projectStorageKey(projectRoot), collections);
  try {
    await invoke("archive_save_collections", {
      params: {
        projectRoot,
        payload: JSON.stringify(collections),
      },
    });
  } catch {
    // Local persistence already handled; ignore file errors for now.
  }
}
