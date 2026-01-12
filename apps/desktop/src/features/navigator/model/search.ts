import type { KernelSnapshot } from "@/types";
import type { Realm } from "@/features/realm/types";
import {
  buildRealmAddress,
  buildStructureAddress,
  buildIssueAddress,
  buildWorkcellAddress,
} from "./address";

export type NavigatorEntityKind = "place" | "structure" | "issue" | "workcell";
export type NavigatorEntityScope = "realm" | "kernel";

export interface NavigatorEntity {
  kind: NavigatorEntityKind;
  id: string;
  title: string;
  subtitle?: string;
  address: string;
  scope: NavigatorEntityScope;
  tags?: string[];
}

export interface NavigatorSearchFilters {
  kinds?: NavigatorEntityKind[];
  scopes?: NavigatorEntityScope[];
}

export interface NavigatorFacetValue {
  id: string;
  label: string;
  count: number;
}

export interface NavigatorFacet {
  id: "kind" | "scope";
  label: string;
  values: NavigatorFacetValue[];
}

export interface NavigatorSearchState {
  query: string;
  results: NavigatorEntity[];
  facets: NavigatorFacet[];
}

export function buildNavigatorEntities(params: {
  realm: Realm | null;
  kernelSnapshot: KernelSnapshot | null;
}): NavigatorEntity[] {
  const entities: NavigatorEntity[] = [];

  if (params.realm) {
    const realm = params.realm;
    entities.push({
      kind: "place",
      id: realm.id,
      title: realm.name,
      subtitle: realm.isPublic ? "Public realm" : "Private realm",
      address: buildRealmAddress(realm),
      scope: "realm",
    });

    for (const structure of realm.structures) {
      entities.push({
        kind: "structure",
        id: structure.id,
        title: structure.name,
        subtitle: structure.type,
        address: buildStructureAddress(realm, structure.id),
        scope: "realm",
        tags: structure.semantics.tags,
      });
    }
  }

  if (params.kernelSnapshot && params.realm) {
    const realm = params.realm;
    for (const issue of params.kernelSnapshot.issues) {
      entities.push({
        kind: "issue",
        id: issue.id,
        title: issue.title || issue.id,
        subtitle: issue.status,
        address: buildIssueAddress(realm, issue.id),
        scope: "kernel",
        tags: issue.tags,
      });
    }

    for (const workcell of params.kernelSnapshot.workcells) {
      entities.push({
        kind: "workcell",
        id: workcell.id,
        title: workcell.id,
        subtitle: workcell.proofStatus || workcell.progressStage || "workcell",
        address: buildWorkcellAddress(realm, workcell.id),
        scope: "kernel",
      });
    }
  }

  return entities;
}

function scoreMatch(query: string, text: string): number {
  if (!query) return 1;
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  const idx = hay.indexOf(needle);
  if (idx === -1) return 0;
  const base = 100 - idx;
  return base + (hay.startsWith(needle) ? 25 : 0);
}

function applyFilters(
  entities: NavigatorEntity[],
  filters: NavigatorSearchFilters
): NavigatorEntity[] {
  const kinds = filters.kinds && filters.kinds.length ? new Set(filters.kinds) : null;
  const scopes = filters.scopes && filters.scopes.length ? new Set(filters.scopes) : null;

  return entities.filter((entity) => {
    if (kinds && !kinds.has(entity.kind)) return false;
    if (scopes && !scopes.has(entity.scope)) return false;
    return true;
  });
}

function parseQuery(query: string): { text: string; filters: NavigatorSearchFilters } {
  const tokens = query.split(/\s+/).filter(Boolean);
  const filters: NavigatorSearchFilters = {};
  const textTokens: string[] = [];

  for (const token of tokens) {
    if (token.startsWith("kind:")) {
      const value = token.slice(5) as NavigatorEntityKind;
      filters.kinds = [...(filters.kinds ?? []), value];
      continue;
    }
    if (token.startsWith("scope:")) {
      const value = token.slice(6) as NavigatorEntityScope;
      filters.scopes = [...(filters.scopes ?? []), value];
      continue;
    }
    textTokens.push(token);
  }

  return { text: textTokens.join(" "), filters };
}

export function searchNavigatorEntities(
  entities: NavigatorEntity[],
  query: string,
  filters: NavigatorSearchFilters
): NavigatorSearchState {
  const parsed = parseQuery(query);
  const queryText = parsed.text.trim();
  const mergedFilters: NavigatorSearchFilters = {
    kinds: [...(filters.kinds ?? []), ...(parsed.filters.kinds ?? [])],
    scopes: [...(filters.scopes ?? []), ...(parsed.filters.scopes ?? [])],
  };

  const scored = entities
    .map((entity) => {
      const scoreTitle = scoreMatch(queryText, entity.title);
      const scoreSubtitle = entity.subtitle ? scoreMatch(queryText, entity.subtitle) * 0.6 : 0;
      const scoreTags = entity.tags
        ? Math.max(...entity.tags.map((tag) => scoreMatch(queryText, tag) * 0.4), 0)
        : 0;
      const score = Math.max(scoreTitle, scoreSubtitle, scoreTags);
      return { entity, score, key: `${entity.kind}:${entity.id}` };
    })
    .filter((row) => row.score > 0 || !queryText);

  const filtered = applyFilters(scored.map((row) => row.entity), mergedFilters);
  const scoreLookup = new Map(scored.map((row) => [row.key, row.score]));

  const results = filtered.sort((a, b) => {
    const scoreA = scoreLookup.get(`${a.kind}:${a.id}`) ?? 0;
    const scoreB = scoreLookup.get(`${b.kind}:${b.id}`) ?? 0;
    return scoreB - scoreA;
  });

  return {
    query,
    results,
    facets: buildFacets(scored.map((row) => row.entity)),
  };
}

export function buildFacets(entities: NavigatorEntity[]): NavigatorFacet[] {
  const kindCounts = new Map<string, number>();
  const scopeCounts = new Map<string, number>();

  for (const entity of entities) {
    kindCounts.set(entity.kind, (kindCounts.get(entity.kind) ?? 0) + 1);
    scopeCounts.set(entity.scope, (scopeCounts.get(entity.scope) ?? 0) + 1);
  }

  return [
    {
      id: "kind",
      label: "Kind",
      values: Array.from(kindCounts.entries()).map(([id, count]) => ({
        id,
        label: id,
        count,
      })),
    },
    {
      id: "scope",
      label: "Scope",
      values: Array.from(scopeCounts.entries()).map(([id, count]) => ({
        id,
        label: id,
        count,
      })),
    },
  ];
}
