import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type { Realm, Structure } from "@/features/realm/types";
import {
  buildRealmAddress,
  buildStructureAddress,
  parseStructureIdFromAddress,
  resolveStructureIdFromInput,
} from "./model/address";

export type NavigatorMode = "explore" | "build" | "operate";

export interface NavigatorBreadcrumb {
  label: string;
  address?: string;
}

export interface NavigatorSuggestion {
  id: string;
  label: string;
  kind: "structure" | "place" | "artifact";
  address: string;
}

interface NavigatorHistoryState {
  history: string[];
  index: number;
}

type NavigatorHistoryAction =
  | { type: "reset"; address: string }
  | { type: "push"; address: string }
  | { type: "replace"; address: string }
  | { type: "back" }
  | { type: "forward" };

function navigatorHistoryReducer(
  state: NavigatorHistoryState,
  action: NavigatorHistoryAction
): NavigatorHistoryState {
  switch (action.type) {
    case "reset":
      return action.address ? { history: [action.address], index: 0 } : { history: [], index: 0 };
    case "replace": {
      if (!action.address) return state;
      if (state.history.length === 0) {
        return { history: [action.address], index: 0 };
      }
      const next = [...state.history];
      next[state.index] = action.address;
      return { history: next, index: state.index };
    }
    case "push": {
      if (!action.address) return state;
      const trimmed = state.history.slice(0, state.index + 1);
      if (trimmed[trimmed.length - 1] === action.address) {
        return state;
      }
      return { history: [...trimmed, action.address], index: trimmed.length };
    }
    case "back": {
      if (state.index <= 0) return state;
      return { ...state, index: state.index - 1 };
    }
    case "forward": {
      if (state.index >= state.history.length - 1) return state;
      return { ...state, index: state.index + 1 };
    }
    default:
      return state;
  }
}

export interface UseNavigatorStateParams {
  realm: Realm | null;
  selectedStructure: Structure | null;
  focusStructure?: (id: string) => void;
  clearSelection?: () => void;
}

export interface NavigatorSubmitResult {
  type: "empty" | "command" | "address" | "search";
  value?: string;
}

export function useNavigatorState({
  realm,
  selectedStructure,
  focusStructure,
  clearSelection,
}: UseNavigatorStateParams) {
  const baseAddress = useMemo(() => (realm ? buildRealmAddress(realm) : ""), [realm]);
  const selectionAddress = useMemo(() => {
    if (!realm) return "";
    if (!selectedStructure) return baseAddress;
    return buildStructureAddress(realm, selectedStructure.id);
  }, [baseAddress, realm, selectedStructure]);

  const [historyState, dispatch] = useReducer(navigatorHistoryReducer, {
    history: selectionAddress ? [selectionAddress] : [],
    index: 0,
  });

  const lastRealmId = useRef<string | null>(null);

  useEffect(() => {
    if (!realm) return;
    if (lastRealmId.current !== realm.id) {
      lastRealmId.current = realm.id;
      dispatch({ type: "reset", address: selectionAddress || baseAddress });
    }
  }, [realm, baseAddress, selectionAddress]);

  const currentAddress = historyState.history[historyState.index] ?? selectionAddress;

  useEffect(() => {
    if (!selectionAddress) return;
    if (selectionAddress === currentAddress) return;
    dispatch({ type: "push", address: selectionAddress });
  }, [selectionAddress, currentAddress]);

  useEffect(() => {
    if (!currentAddress) return;
    const structureId = parseStructureIdFromAddress(currentAddress);
    if (structureId && focusStructure) {
      focusStructure(structureId);
      return;
    }
    if (!structureId && clearSelection) {
      clearSelection();
    }
  }, [currentAddress, focusStructure, clearSelection]);

  const pushAddress = useCallback(
    (address: string) => {
      if (!address) return;
      dispatch({ type: "push", address });
    },
    [dispatch]
  );

  const replaceAddress = useCallback(
    (address: string) => {
      if (!address) return;
      dispatch({ type: "replace", address });
    },
    [dispatch]
  );

  const goBack = useCallback(() => dispatch({ type: "back" }), []);
  const goForward = useCallback(() => dispatch({ type: "forward" }), []);

  const canGoBack = historyState.index > 0;
  const canGoForward = historyState.index < historyState.history.length - 1;

  const submitInput = useCallback(
    (input: string): NavigatorSubmitResult => {
      const trimmed = input.trim();
      if (!trimmed) return { type: "empty" };
      if (trimmed.startsWith("/")) return { type: "command", value: trimmed };

      if (!realm) return { type: "search", value: trimmed };

      const resolvedStructureId = resolveStructureIdFromInput(trimmed, realm);
      if (resolvedStructureId) {
        const address = buildStructureAddress(realm, resolvedStructureId);
        dispatch({ type: "push", address });
        return { type: "address", value: address };
      }

      if (trimmed.startsWith("cyntra://")) {
        dispatch({ type: "push", address: trimmed });
        return { type: "address", value: trimmed };
      }

      return { type: "search", value: trimmed };
    },
    [realm]
  );

  const breadcrumbs = useMemo<NavigatorBreadcrumb[]>(() => {
    if (!realm) return [];
    const result: NavigatorBreadcrumb[] = [
      {
        label: realm.name,
        address: baseAddress || undefined,
      },
    ];
    if (selectedStructure) {
      result.push({
        label: selectedStructure.name,
        address: buildStructureAddress(realm, selectedStructure.id),
      });
    }
    return result;
  }, [realm, baseAddress, selectedStructure]);

  return {
    baseAddress,
    currentAddress: currentAddress || baseAddress,
    history: historyState.history,
    historyIndex: historyState.index,
    canGoBack,
    canGoForward,
    breadcrumbs,
    pushAddress,
    replaceAddress,
    goBack,
    goForward,
    submitInput,
  };
}

