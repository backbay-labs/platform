/**
 * MarketplaceContext - State management for marketplace
 *
 * Manages:
 * - Item browsing and filtering
 * - Cart state
 * - Checkout flow
 * - Purchase history
 * - Realm installation
 */

import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
  useEffect,
  type ReactNode,
} from "react";
import type {
  MarketplaceItem,
  MarketplaceItemType,
  MarketplaceItemCategory,
  MarketplaceFilters,
  Cart,
  CheckoutSession,
  Purchase,
  MarketplaceUIState,
  MarketplaceEvent,
  PaymentMethod,
} from "./types";
import { marketplaceService } from "./marketplaceService";

// =============================================================================
// STATE
// =============================================================================

interface MarketplaceState {
  /** All loaded items */
  items: MarketplaceItem[];
  /** Featured items */
  featuredItems: MarketplaceItem[];
  /** Currently selected item */
  selectedItem: MarketplaceItem | null;
  /** Shopping cart */
  cart: Cart;
  /** User's purchases */
  purchases: Purchase[];
  /** Current checkout session */
  checkoutSession: CheckoutSession | null;
  /** UI state */
  ui: MarketplaceUIState;
  /** Loading states */
  loading: {
    items: boolean;
    item: boolean;
    cart: boolean;
    checkout: boolean;
    purchases: boolean;
    install: boolean;
  };
  /** Error message */
  error: string | null;
  /** Event queue for side effects */
  eventQueue: MarketplaceEvent[];
}

const DEFAULT_UI: MarketplaceUIState = {
  view: "browse",
  selectedItemId: null,
  filters: { sortBy: "popular" },
  searchQuery: "",
  checkoutOpen: false,
  installingItemId: null,
};

const initialState: MarketplaceState = {
  items: [],
  featuredItems: [],
  selectedItem: null,
  cart: { items: [], subtotalCents: 0, platformFeeCents: 0, totalCents: 0 },
  purchases: [],
  checkoutSession: null,
  ui: DEFAULT_UI,
  loading: {
    items: false,
    item: false,
    cart: false,
    checkout: false,
    purchases: false,
    install: false,
  },
  error: null,
  eventQueue: [],
};

// =============================================================================
// ACTIONS
// =============================================================================

type MarketplaceAction =
  // Items
  | { type: "SET_ITEMS"; items: MarketplaceItem[] }
  | { type: "SET_FEATURED_ITEMS"; items: MarketplaceItem[] }
  | { type: "SET_SELECTED_ITEM"; item: MarketplaceItem | null }
  | { type: "UPDATE_ITEM"; id: string; updates: Partial<MarketplaceItem> }
  // Cart
  | { type: "SET_CART"; cart: Cart }
  | { type: "CLEAR_CART" }
  // Checkout
  | { type: "SET_CHECKOUT_SESSION"; session: CheckoutSession | null }
  | { type: "UPDATE_CHECKOUT_STATUS"; status: CheckoutSession["status"] }
  // Purchases
  | { type: "SET_PURCHASES"; purchases: Purchase[] }
  | { type: "ADD_PURCHASES"; purchases: Purchase[] }
  | { type: "UPDATE_PURCHASE"; id: string; updates: Partial<Purchase> }
  // UI
  | { type: "SET_VIEW"; view: MarketplaceUIState["view"] }
  | { type: "SET_FILTERS"; filters: Partial<MarketplaceFilters> }
  | { type: "SET_SEARCH_QUERY"; query: string }
  | { type: "TOGGLE_CHECKOUT"; open?: boolean }
  | { type: "SET_INSTALLING"; itemId: string | null }
  // Loading
  | { type: "SET_LOADING"; key: keyof MarketplaceState["loading"]; loading: boolean }
  // Error
  | { type: "SET_ERROR"; error: string | null }
  // Events
  | { type: "QUEUE_EVENT"; event: MarketplaceEvent }
  | { type: "DEQUEUE_EVENT" };

function marketplaceReducer(state: MarketplaceState, action: MarketplaceAction): MarketplaceState {
  switch (action.type) {
    // Items
    case "SET_ITEMS":
      return { ...state, items: action.items };

    case "SET_FEATURED_ITEMS":
      return { ...state, featuredItems: action.items };

    case "SET_SELECTED_ITEM":
      return {
        ...state,
        selectedItem: action.item,
        ui: {
          ...state.ui,
          selectedItemId: action.item?.id || null,
          view: action.item ? "item" : state.ui.view,
        },
      };

    case "UPDATE_ITEM":
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === action.id ? { ...i, ...action.updates } : i
        ),
        selectedItem:
          state.selectedItem?.id === action.id
            ? { ...state.selectedItem, ...action.updates }
            : state.selectedItem,
      };

    // Cart
    case "SET_CART":
      return { ...state, cart: action.cart };

    case "CLEAR_CART":
      return {
        ...state,
        cart: { items: [], subtotalCents: 0, platformFeeCents: 0, totalCents: 0 },
      };

    // Checkout
    case "SET_CHECKOUT_SESSION":
      return { ...state, checkoutSession: action.session };

    case "UPDATE_CHECKOUT_STATUS":
      if (!state.checkoutSession) return state;
      return {
        ...state,
        checkoutSession: { ...state.checkoutSession, status: action.status },
      };

    // Purchases
    case "SET_PURCHASES":
      return { ...state, purchases: action.purchases };

    case "ADD_PURCHASES":
      return { ...state, purchases: [...state.purchases, ...action.purchases] };

    case "UPDATE_PURCHASE":
      return {
        ...state,
        purchases: state.purchases.map((p) =>
          p.id === action.id ? { ...p, ...action.updates } : p
        ),
      };

    // UI
    case "SET_VIEW":
      return { ...state, ui: { ...state.ui, view: action.view } };

    case "SET_FILTERS":
      return {
        ...state,
        ui: { ...state.ui, filters: { ...state.ui.filters, ...action.filters } },
      };

    case "SET_SEARCH_QUERY":
      return { ...state, ui: { ...state.ui, searchQuery: action.query } };

    case "TOGGLE_CHECKOUT":
      return {
        ...state,
        ui: {
          ...state.ui,
          checkoutOpen: action.open !== undefined ? action.open : !state.ui.checkoutOpen,
        },
      };

    case "SET_INSTALLING":
      return { ...state, ui: { ...state.ui, installingItemId: action.itemId } };

    // Loading
    case "SET_LOADING":
      return {
        ...state,
        loading: { ...state.loading, [action.key]: action.loading },
      };

    // Error
    case "SET_ERROR":
      return { ...state, error: action.error };

    // Events
    case "QUEUE_EVENT":
      return { ...state, eventQueue: [...state.eventQueue, action.event] };

    case "DEQUEUE_EVENT":
      return { ...state, eventQueue: state.eventQueue.slice(1) };

    default:
      return state;
  }
}

// =============================================================================
// CONTEXT
// =============================================================================

interface MarketplaceContextValue {
  state: MarketplaceState;

  // Browse
  loadItems: (filters?: MarketplaceFilters) => Promise<void>;
  loadFeaturedItems: () => Promise<void>;
  selectItem: (id: string | null) => Promise<void>;
  setFilters: (filters: Partial<MarketplaceFilters>) => void;
  setSearchQuery: (query: string) => void;
  search: (query: string) => Promise<void>;

  // Cart
  addToCart: (itemId: string) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;

  // Checkout
  openCheckout: () => void;
  closeCheckout: () => void;
  startCheckout: (paymentMethod: PaymentMethod) => Promise<void>;
  completeCheckout: () => Promise<Purchase[]>;

  // Purchases
  loadPurchases: () => Promise<void>;
  installToRealm: (purchaseId: string, structureId?: string) => Promise<{ structureId: string }>;

  // Favorites
  toggleFavorite: (itemId: string) => Promise<void>;

  // Navigation
  setView: (view: MarketplaceUIState["view"]) => void;
  goBack: () => void;

  // Events
  consumeEvent: () => MarketplaceEvent | null;

  // Utilities
  formatPrice: (cents: number) => string;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

// =============================================================================
// PROVIDER
// =============================================================================

interface MarketplaceProviderProps {
  children: ReactNode;
}

export function MarketplaceProvider({ children }: MarketplaceProviderProps) {
  const [state, dispatch] = useReducer(marketplaceReducer, initialState);

  // Load initial data
  useEffect(() => {
    loadItems();
    loadFeaturedItems();
    loadPurchases();
  }, []);

  // ---------------------------------------------------------------------------
  // Browse Actions
  // ---------------------------------------------------------------------------

  const loadItems = useCallback(async (filters?: MarketplaceFilters) => {
    dispatch({ type: "SET_LOADING", key: "items", loading: true });
    dispatch({ type: "SET_ERROR", error: null });

    try {
      const items = await marketplaceService.getItems(filters || state.ui.filters);
      dispatch({ type: "SET_ITEMS", items });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "items", loading: false });
    }
  }, [state.ui.filters]);

  const loadFeaturedItems = useCallback(async () => {
    try {
      const items = await marketplaceService.getFeaturedItems();
      dispatch({ type: "SET_FEATURED_ITEMS", items });
    } catch (err) {
      console.error("Failed to load featured items:", err);
    }
  }, []);

  const selectItem = useCallback(async (id: string | null) => {
    if (!id) {
      dispatch({ type: "SET_SELECTED_ITEM", item: null });
      return;
    }

    dispatch({ type: "SET_LOADING", key: "item", loading: true });
    try {
      const item = await marketplaceService.getItem(id);
      dispatch({ type: "SET_SELECTED_ITEM", item });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "item", loading: false });
    }
  }, []);

  const setFilters = useCallback((filters: Partial<MarketplaceFilters>) => {
    dispatch({ type: "SET_FILTERS", filters });
    // Reload items with new filters
    loadItems({ ...state.ui.filters, ...filters });
  }, [loadItems, state.ui.filters]);

  const setSearchQuery = useCallback((query: string) => {
    dispatch({ type: "SET_SEARCH_QUERY", query });
  }, []);

  const search = useCallback(async (query: string) => {
    dispatch({ type: "SET_SEARCH_QUERY", query });
    await loadItems({ ...state.ui.filters, query });
  }, [loadItems, state.ui.filters]);

  // ---------------------------------------------------------------------------
  // Cart Actions
  // ---------------------------------------------------------------------------

  const addToCart = useCallback(async (itemId: string) => {
    dispatch({ type: "SET_LOADING", key: "cart", loading: true });
    dispatch({ type: "SET_ERROR", error: null });

    try {
      const cart = await marketplaceService.addToCart(itemId);
      dispatch({ type: "SET_CART", cart });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "cart", loading: false });
    }
  }, []);

  const removeFromCart = useCallback(async (itemId: string) => {
    dispatch({ type: "SET_LOADING", key: "cart", loading: true });

    try {
      const cart = await marketplaceService.removeFromCart(itemId);
      dispatch({ type: "SET_CART", cart });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "cart", loading: false });
    }
  }, []);

  const clearCart = useCallback(async () => {
    try {
      const cart = await marketplaceService.clearCart();
      dispatch({ type: "SET_CART", cart });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Checkout Actions
  // ---------------------------------------------------------------------------

  const openCheckout = useCallback(() => {
    dispatch({ type: "TOGGLE_CHECKOUT", open: true });
  }, []);

  const closeCheckout = useCallback(() => {
    dispatch({ type: "TOGGLE_CHECKOUT", open: false });
    dispatch({ type: "SET_CHECKOUT_SESSION", session: null });
  }, []);

  const startCheckout = useCallback(async (paymentMethod: PaymentMethod) => {
    dispatch({ type: "SET_LOADING", key: "checkout", loading: true });
    dispatch({ type: "SET_ERROR", error: null });

    try {
      const session = await marketplaceService.createCheckoutSession(paymentMethod);
      dispatch({ type: "SET_CHECKOUT_SESSION", session });
      dispatch({
        type: "QUEUE_EVENT",
        event: { type: "checkout_started", sessionId: session.id },
      });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "checkout", loading: false });
    }
  }, []);

  const completeCheckout = useCallback(async (): Promise<Purchase[]> => {
    if (!state.checkoutSession) {
      throw new Error("No checkout session");
    }

    dispatch({ type: "SET_LOADING", key: "checkout", loading: true });
    dispatch({ type: "UPDATE_CHECKOUT_STATUS", status: "processing" });

    try {
      const purchases = await marketplaceService.completeCheckout(state.checkoutSession.id);

      dispatch({ type: "ADD_PURCHASES", purchases });
      dispatch({ type: "UPDATE_CHECKOUT_STATUS", status: "completed" });
      dispatch({ type: "CLEAR_CART" });

      // Queue events for each purchase
      for (const purchase of purchases) {
        dispatch({
          type: "QUEUE_EVENT",
          event: { type: "item_purchased", purchase },
        });
      }

      dispatch({
        type: "QUEUE_EVENT",
        event: { type: "checkout_completed", sessionId: state.checkoutSession.id },
      });

      // Mark items as owned
      for (const purchase of purchases) {
        dispatch({
          type: "UPDATE_ITEM",
          id: purchase.itemId,
          updates: { owned: true },
        });
      }

      // Reload items to update owned status
      await loadItems();

      return purchases;
    } catch (err) {
      dispatch({ type: "UPDATE_CHECKOUT_STATUS", status: "failed" });
      dispatch({
        type: "QUEUE_EVENT",
        event: {
          type: "checkout_failed",
          sessionId: state.checkoutSession.id,
          error: String(err),
        },
      });
      throw err;
    } finally {
      dispatch({ type: "SET_LOADING", key: "checkout", loading: false });
    }
  }, [state.checkoutSession, loadItems]);

  // ---------------------------------------------------------------------------
  // Purchase Actions
  // ---------------------------------------------------------------------------

  const loadPurchases = useCallback(async () => {
    dispatch({ type: "SET_LOADING", key: "purchases", loading: true });

    try {
      const purchases = await marketplaceService.getPurchases();
      dispatch({ type: "SET_PURCHASES", purchases });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "purchases", loading: false });
    }
  }, []);

  const installToRealm = useCallback(async (
    purchaseId: string,
    providedStructureId?: string
  ): Promise<{ structureId: string }> => {
    dispatch({ type: "SET_LOADING", key: "install", loading: true });

    const purchase = state.purchases.find((p) => p.id === purchaseId);
    if (purchase) {
      dispatch({ type: "SET_INSTALLING", itemId: purchase.itemId });
    }

    try {
      // If structureId is provided (from RealmContext), use it directly
      // Otherwise fall back to the service (for backward compatibility)
      let structureId = providedStructureId;
      if (!structureId) {
        const result = await marketplaceService.installToRealm(purchaseId);
        structureId = result.structureId;
      }

      dispatch({
        type: "UPDATE_PURCHASE",
        id: purchaseId,
        updates: {
          installedAt: new Date().toISOString(),
          realmStructureId: structureId,
        },
      });

      if (purchase) {
        dispatch({
          type: "QUEUE_EVENT",
          event: {
            type: "item_installed",
            itemId: purchase.itemId,
            structureId,
          },
        });
      }

      return { structureId };
    } finally {
      dispatch({ type: "SET_LOADING", key: "install", loading: false });
      dispatch({ type: "SET_INSTALLING", itemId: null });
    }
  }, [state.purchases]);

  // ---------------------------------------------------------------------------
  // Favorites
  // ---------------------------------------------------------------------------

  const toggleFavorite = useCallback(async (itemId: string) => {
    try {
      const favorited = await marketplaceService.toggleFavorite(itemId);
      dispatch({
        type: "UPDATE_ITEM",
        id: itemId,
        updates: { favorited },
      });
      dispatch({
        type: "QUEUE_EVENT",
        event: favorited
          ? { type: "item_favorited", itemId }
          : { type: "item_unfavorited", itemId },
      });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  const setView = useCallback((view: MarketplaceUIState["view"]) => {
    dispatch({ type: "SET_VIEW", view });
  }, []);

  const goBack = useCallback(() => {
    if (state.ui.view === "item") {
      dispatch({ type: "SET_SELECTED_ITEM", item: null });
      dispatch({ type: "SET_VIEW", view: "browse" });
    } else if (state.ui.view === "cart" || state.ui.view === "purchases") {
      dispatch({ type: "SET_VIEW", view: "browse" });
    }
  }, [state.ui.view]);

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  const consumeEvent = useCallback((): MarketplaceEvent | null => {
    if (state.eventQueue.length === 0) return null;
    const event = state.eventQueue[0];
    dispatch({ type: "DEQUEUE_EVENT" });
    return event;
  }, [state.eventQueue]);

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  const formatPrice = useCallback((cents: number): string => {
    return marketplaceService.formatPrice(cents);
  }, []);

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value = useMemo(
    (): MarketplaceContextValue => ({
      state,
      loadItems,
      loadFeaturedItems,
      selectItem,
      setFilters,
      setSearchQuery,
      search,
      addToCart,
      removeFromCart,
      clearCart,
      openCheckout,
      closeCheckout,
      startCheckout,
      completeCheckout,
      loadPurchases,
      installToRealm,
      toggleFavorite,
      setView,
      goBack,
      consumeEvent,
      formatPrice,
    }),
    [
      state,
      loadItems,
      loadFeaturedItems,
      selectItem,
      setFilters,
      setSearchQuery,
      search,
      addToCart,
      removeFromCart,
      clearCart,
      openCheckout,
      closeCheckout,
      startCheckout,
      completeCheckout,
      loadPurchases,
      installToRealm,
      toggleFavorite,
      setView,
      goBack,
      consumeEvent,
      formatPrice,
    ]
  );

  return (
    <MarketplaceContext.Provider value={value}>
      {children}
    </MarketplaceContext.Provider>
  );
}

// =============================================================================
// HOOK
// =============================================================================

export function useMarketplace(): MarketplaceContextValue {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error("useMarketplace must be used within a MarketplaceProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useMarketplaceSafe(): MarketplaceContextValue | null {
  return useContext(MarketplaceContext);
}
