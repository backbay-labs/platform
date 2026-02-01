/**
 * useSearch - Unified search and filter hook for dashboard views
 *
 * Provides:
 * - Text search with debounce
 * - Status/tag filtering
 * - Sort options
 * - Keyboard shortcuts (Cmd+F to focus)
 */

import { useState, useCallback, useMemo, useRef, useEffect, type RefObject } from "react";

// =============================================================================
// Types
// =============================================================================

export interface SearchState {
  query: string;
  filters: Record<string, string[]>;
  sortBy: string;
  sortDir: "asc" | "desc";
}

export interface SearchConfig<T> {
  /** Fields to search in */
  searchFields: (keyof T)[];
  /** Initial sort field */
  defaultSortBy?: keyof T;
  /** Initial sort direction */
  defaultSortDir?: "asc" | "desc";
  /** Debounce delay in ms */
  debounceMs?: number;
}

export interface UseSearchReturn<T> {
  // State
  query: string;
  debouncedQuery: string;
  filters: Record<string, string[]>;
  sortBy: string;
  sortDir: "asc" | "desc";

  // Actions
  setQuery: (query: string) => void;
  setFilter: (key: string, values: string[]) => void;
  toggleFilter: (key: string, value: string) => void;
  clearFilters: () => void;
  setSortBy: (field: string) => void;
  toggleSortDir: () => void;
  reset: () => void;

  // Helpers
  filterItems: (items: T[]) => T[];
  hasActiveFilters: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  focusSearch: () => void;
}

// =============================================================================
// Hook
// =============================================================================

export function useSearch<T extends Record<string, unknown>>(
  config: SearchConfig<T>
): UseSearchReturn<T> {
  const {
    searchFields,
    defaultSortBy = "id" as keyof T,
    defaultSortDir = "asc",
    debounceMs = 200,
  } = config;

  // State
  const [query, setQueryState] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [sortBy, setSortByState] = useState<string>(String(defaultSortBy));
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDir);

  // Input ref for focus management
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounce query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [query, debounceMs]);

  // Actions
  const setQuery = useCallback((q: string) => {
    setQueryState(q);
  }, []);

  const setFilter = useCallback((key: string, values: string[]) => {
    setFilters((prev) => {
      if (values.length === 0) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: values };
    });
  }, []);

  const toggleFilter = useCallback((key: string, value: string) => {
    setFilters((prev) => {
      const current = prev[key] ?? [];
      const exists = current.includes(value);
      const next = exists ? current.filter((v) => v !== value) : [...current, value];

      if (next.length === 0) {
        const result = { ...prev };
        delete result[key];
        return result;
      }

      return { ...prev, [key]: next };
    });
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({});
  }, []);

  const setSortBy = useCallback((field: string) => {
    setSortByState(field);
  }, []);

  const toggleSortDir = useCallback(() => {
    setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
  }, []);

  const reset = useCallback(() => {
    setQueryState("");
    setDebouncedQuery("");
    setFilters({});
    setSortByState(String(defaultSortBy));
    setSortDir(defaultSortDir);
  }, [defaultSortBy, defaultSortDir]);

  const focusSearch = useCallback(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  // Filter function
  const filterItems = useCallback(
    (items: T[]): T[] => {
      let result = items;

      // Text search
      if (debouncedQuery.trim()) {
        const q = debouncedQuery.toLowerCase();
        result = result.filter((item) => {
          return searchFields.some((field) => {
            const value = item[field];
            if (typeof value === "string") {
              return value.toLowerCase().includes(q);
            }
            if (Array.isArray(value)) {
              return value.some(
                (v) => typeof v === "string" && v.toLowerCase().includes(q)
              );
            }
            return false;
          });
        });
      }

      // Apply filters
      for (const [key, values] of Object.entries(filters)) {
        if (values.length === 0) continue;

        result = result.filter((item) => {
          const itemValue = item[key as keyof T];
          if (typeof itemValue === "string") {
            return values.includes(itemValue);
          }
          if (Array.isArray(itemValue)) {
            return values.some((v) => itemValue.includes(v));
          }
          return false;
        });
      }

      // Sort
      result = [...result].sort((a, b) => {
        const aVal = a[sortBy as keyof T];
        const bVal = b[sortBy as keyof T];

        if (aVal === bVal) return 0;
        if (aVal === null || aVal === undefined) return 1;
        if (bVal === null || bVal === undefined) return -1;

        const comparison =
          typeof aVal === "string" && typeof bVal === "string"
            ? aVal.localeCompare(bVal)
            : aVal < bVal
              ? -1
              : 1;

        return sortDir === "asc" ? comparison : -comparison;
      });

      return result;
    },
    [debouncedQuery, filters, sortBy, sortDir, searchFields]
  );

  // Derived state
  const hasActiveFilters = useMemo(() => {
    return query.trim().length > 0 || Object.keys(filters).length > 0;
  }, [query, filters]);

  return {
    query,
    debouncedQuery,
    filters,
    sortBy,
    sortDir,
    setQuery,
    setFilter,
    toggleFilter,
    clearFilters,
    setSortBy,
    toggleSortDir,
    reset,
    filterItems,
    hasActiveFilters,
    inputRef,
    focusSearch,
  };
}

/**
 * Preset search config for issues
 */
export function useIssueSearch() {
  return useSearch<{
    id: string;
    title: string;
    status: string;
    tags: string[];
    description?: string | null;
  }>({
    searchFields: ["id", "title", "tags", "description"],
    defaultSortBy: "id",
    defaultSortDir: "asc",
  });
}

/**
 * Preset search config for runs
 */
export function useRunSearch() {
  return useSearch<{
    id: string;
    dir: string;
    modifiedMs: number | null;
  }>({
    searchFields: ["id", "dir"],
    defaultSortBy: "modifiedMs",
    defaultSortDir: "desc",
  });
}

/**
 * Preset search config for projects
 */
export function useProjectSearch() {
  return useSearch<{
    root: string;
    viewer_dir: string | null;
  }>({
    searchFields: ["root"],
    defaultSortBy: "root",
    defaultSortDir: "asc",
  });
}
