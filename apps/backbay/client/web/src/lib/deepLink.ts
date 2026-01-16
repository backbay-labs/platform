// Deep Link Protocol for Cross-App Navigation
// URL Scheme: {app}://{action}/{entity_id}?{params}

export interface DeepLink {
  app: string;
  action: string;
  entityId?: string;
  params?: Record<string, string>;
}

/**
 * Parse a deep link URL into its components
 * Examples:
 *   exchange://listing/LST-001
 *   ops://job/JOB-4a2f
 *   verify://receipt/RCP-8a3f
 *   atlas://search?q=citadel
 */
export function parseDeepLink(url: string): DeepLink | null {
  const match = url.match(/^(\w+):\/\/(\w+)(?:\/([^?]+))?(?:\?(.+))?$/);
  if (!match) return null;

  const [, app, action, entityId, queryString] = match;
  const params = queryString
    ? Object.fromEntries(new URLSearchParams(queryString))
    : undefined;

  return { app, action, entityId, params };
}

/**
 * Create a deep link URL from components
 */
export function createDeepLink(
  app: string,
  action: string,
  entityId?: string,
  params?: Record<string, string>
): string {
  let url = `${app}://${action}`;
  if (entityId) {
    url += `/${entityId}`;
  }
  if (params && Object.keys(params).length > 0) {
    const queryString = new URLSearchParams(params).toString();
    url += `?${queryString}`;
  }
  return url;
}

/**
 * Navigate to a deep link by opening the appropriate app
 * This should be called with access to the processStore
 */
export function navigateToDeepLinkWithStore(
  link: DeepLink,
  openProcess: (processId: string, args?: Record<string, unknown>) => string | null
): string | null {
  return openProcess(link.app, {
    action: link.action,
    entityId: link.entityId,
    ...link.params,
  });
}

/**
 * Navigate to a deep link URL string
 * Uses the global processStore to open the app
 */
export function navigateToDeepLink(url: string): void {
  const link = parseDeepLink(url);
  if (!link) {
    console.warn('Invalid deep link:', url);
    return;
  }

  // Dynamic import to avoid circular dependency
  import('@/state/processStore').then(({ useProcessStore }) => {
    const { open } = useProcessStore.getState();
    open(link.app, {
      action: link.action,
      entityId: link.entityId,
      ...link.params,
    });
  });
}

// Pre-defined deep link builders for common navigation patterns
export const deepLinks = {
  exchange: {
    listing: (id: string) => createDeepLink('exchange', 'listing', id),
    lease: (id: string) => createDeepLink('exchange', 'lease', id),
    venue: (id: string) => createDeepLink('exchange', 'venue', id),
    create: () => createDeepLink('exchange', 'create'),
  },
  ops: {
    job: (id: string) => createDeepLink('ops', 'job', id),
    createJob: () => createDeepLink('ops', 'create'),
  },
  verify: {
    receipt: (id: string) => createDeepLink('verify', 'receipt', id),
    receipts: () => createDeepLink('verify', 'receipts'),
    dispute: (id: string) => createDeepLink('verify', 'dispute', id),
  },
  nodes: {
    node: (id: string) => createDeepLink('nodes', 'node', id),
    directory: () => createDeepLink('nodes', 'directory'),
  },
  play: {
    realm: (id: string) => createDeepLink('play', 'realm', id),
    contract: (id: string) => createDeepLink('play', 'contract', id),
    realms: () => createDeepLink('play', 'realms'),
  },
  portfolio: {
    position: (id: string) => createDeepLink('portfolio', 'position', id),
    positions: () => createDeepLink('portfolio', 'positions'),
  },
  vault: {
    overview: () => createDeepLink('vault', 'overview'),
    collateral: () => createDeepLink('vault', 'collateral'),
  },
  atlas: {
    search: (query: string) => createDeepLink('atlas', 'search', undefined, { q: query }),
    discover: () => createDeepLink('atlas', 'discover'),
  },
  live: {
    event: (id: string) => createDeepLink('live', 'event', id),
    feed: () => createDeepLink('live', 'feed'),
  },
};
