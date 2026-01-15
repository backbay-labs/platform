/**
 * WorkOrderContext - State management for work orders feature
 *
 * Manages:
 * - Browse/search open work orders
 * - My created orders (as creator)
 * - My assigned work (as worker)
 * - Creating and publishing orders
 * - Bidding and milestone submission
 * - Verification and payment flow
 */

import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { workOrderService } from "./workOrderService";
import type {
  WorkOrder,
  WorkOrderFormData,
  WorkerBid,
  BidFormData,
  Milestone,
  MilestoneSubmissionData,
  VerificationResult,
  Escrow,
  WorkOrderParticipant,
  WorkOrderFilters,
  WorkOrderView,
  WorkOrderUIState,
  PaymentMethod,
} from "./types";

// ═══════════════════════════════════════════════════════════════
// STATE TYPES
// ═══════════════════════════════════════════════════════════════

interface WorkOrderState {
  // User
  currentUser: WorkOrderParticipant | null;
  // Orders
  browseOrders: WorkOrder[];
  myOrders: WorkOrder[];
  myWork: WorkOrder[];
  selectedOrder: WorkOrder | null;
  // UI State
  ui: WorkOrderUIState;
  // Loading states
  loading: {
    user: boolean;
    browse: boolean;
    myOrders: boolean;
    myWork: boolean;
    order: boolean;
    action: boolean;
  };
  // Errors
  error: string | null;
}

const initialState: WorkOrderState = {
  currentUser: null,
  browseOrders: [],
  myOrders: [],
  myWork: [],
  selectedOrder: null,
  ui: {
    view: "browse",
    filters: {
      sortBy: "newest",
    },
  },
  loading: {
    user: false,
    browse: false,
    myOrders: false,
    myWork: false,
    order: false,
    action: false,
  },
  error: null,
};

// ═══════════════════════════════════════════════════════════════
// ACTIONS
// ═══════════════════════════════════════════════════════════════

type WorkOrderAction =
  | { type: "SET_LOADING"; key: keyof WorkOrderState["loading"]; value: boolean }
  | { type: "SET_ERROR"; error: string | null }
  | { type: "SET_USER"; user: WorkOrderParticipant }
  | { type: "SET_BROWSE_ORDERS"; orders: WorkOrder[] }
  | { type: "SET_MY_ORDERS"; orders: WorkOrder[] }
  | { type: "SET_MY_WORK"; orders: WorkOrder[] }
  | { type: "SET_SELECTED_ORDER"; order: WorkOrder | null }
  | { type: "UPDATE_ORDER"; order: WorkOrder }
  | { type: "ADD_ORDER"; order: WorkOrder }
  | { type: "SET_VIEW"; view: WorkOrderView }
  | { type: "SET_FILTERS"; filters: Partial<WorkOrderFilters> }
  | { type: "UPDATE_MILESTONE"; orderId: string; milestone: Milestone }
  | { type: "ADD_BID"; orderId: string; bid: WorkerBid }
  | { type: "UPDATE_ESCROW"; orderId: string; escrow: Escrow };

function workOrderReducer(state: WorkOrderState, action: WorkOrderAction): WorkOrderState {
  switch (action.type) {
    case "SET_LOADING":
      return {
        ...state,
        loading: { ...state.loading, [action.key]: action.value },
      };

    case "SET_ERROR":
      return { ...state, error: action.error };

    case "SET_USER":
      return { ...state, currentUser: action.user };

    case "SET_BROWSE_ORDERS":
      return { ...state, browseOrders: action.orders };

    case "SET_MY_ORDERS":
      return { ...state, myOrders: action.orders };

    case "SET_MY_WORK":
      return { ...state, myWork: action.orders };

    case "SET_SELECTED_ORDER":
      return {
        ...state,
        selectedOrder: action.order,
        ui: action.order
          ? { ...state.ui, view: "detail", selectedOrderId: action.order.id }
          : { ...state.ui, selectedOrderId: undefined },
      };

    case "UPDATE_ORDER": {
      const updateOrder = (orders: WorkOrder[]) =>
        orders.map((o) => (o.id === action.order.id ? action.order : o));
      return {
        ...state,
        browseOrders: updateOrder(state.browseOrders),
        myOrders: updateOrder(state.myOrders),
        myWork: updateOrder(state.myWork),
        selectedOrder:
          state.selectedOrder?.id === action.order.id ? action.order : state.selectedOrder,
      };
    }

    case "ADD_ORDER":
      return {
        ...state,
        myOrders: [action.order, ...state.myOrders],
        browseOrders:
          action.order.status === "open"
            ? [action.order, ...state.browseOrders]
            : state.browseOrders,
      };

    case "SET_VIEW":
      return {
        ...state,
        ui: { ...state.ui, view: action.view },
      };

    case "SET_FILTERS":
      return {
        ...state,
        ui: {
          ...state.ui,
          filters: { ...state.ui.filters, ...action.filters },
        },
      };

    case "UPDATE_MILESTONE": {
      const updateMilestones = (orders: WorkOrder[]) =>
        orders.map((o) => {
          if (o.id !== action.orderId) return o;
          return {
            ...o,
            milestones: o.milestones.map((m) =>
              m.id === action.milestone.id ? action.milestone : m
            ),
          };
        });
      return {
        ...state,
        browseOrders: updateMilestones(state.browseOrders),
        myOrders: updateMilestones(state.myOrders),
        myWork: updateMilestones(state.myWork),
        selectedOrder:
          state.selectedOrder?.id === action.orderId
            ? {
                ...state.selectedOrder,
                milestones: state.selectedOrder.milestones.map((m) =>
                  m.id === action.milestone.id ? action.milestone : m
                ),
              }
            : state.selectedOrder,
      };
    }

    case "ADD_BID": {
      const addBidToOrder = (orders: WorkOrder[]) =>
        orders.map((o) => {
          if (o.id !== action.orderId) return o;
          return { ...o, bids: [...o.bids, action.bid] };
        });
      return {
        ...state,
        browseOrders: addBidToOrder(state.browseOrders),
        selectedOrder:
          state.selectedOrder?.id === action.orderId
            ? { ...state.selectedOrder, bids: [...state.selectedOrder.bids, action.bid] }
            : state.selectedOrder,
      };
    }

    case "UPDATE_ESCROW": {
      const updateEscrow = (orders: WorkOrder[]) =>
        orders.map((o) => {
          if (o.id !== action.orderId) return o;
          return { ...o, escrow: action.escrow };
        });
      return {
        ...state,
        browseOrders: updateEscrow(state.browseOrders),
        myOrders: updateEscrow(state.myOrders),
        selectedOrder:
          state.selectedOrder?.id === action.orderId
            ? { ...state.selectedOrder, escrow: action.escrow }
            : state.selectedOrder,
      };
    }

    default:
      return state;
  }
}

// ═══════════════════════════════════════════════════════════════
// CONTEXT
// ═══════════════════════════════════════════════════════════════

interface WorkOrderContextValue {
  state: WorkOrderState;
  // Navigation
  setView: (view: WorkOrderView) => void;
  setFilters: (filters: Partial<WorkOrderFilters>) => void;
  selectOrder: (orderId: string | null) => Promise<void>;
  // Data loading
  loadBrowseOrders: () => Promise<void>;
  loadMyOrders: () => Promise<void>;
  loadMyWork: () => Promise<void>;
  // Order management
  createOrder: (formData: WorkOrderFormData) => Promise<WorkOrder>;
  publishOrder: (orderId: string, paymentMethod: PaymentMethod) => Promise<WorkOrder>;
  fundEscrow: (orderId: string, transactionId?: string) => Promise<Escrow>;
  cancelOrder: (orderId: string) => Promise<void>;
  // Bidding
  submitBid: (orderId: string, bidData: BidFormData) => Promise<WorkerBid>;
  acceptBid: (orderId: string, bidId: string) => Promise<WorkOrder>;
  // Milestones
  submitMilestone: (
    orderId: string,
    milestoneId: string,
    submission: MilestoneSubmissionData
  ) => Promise<Milestone>;
  verifyMilestone: (orderId: string, milestoneId: string) => Promise<VerificationResult>;
  anchorReceipt: (orderId: string) => Promise<void>;
  // Utilities
  formatPrice: (cents: number) => string;
  clearError: () => void;
}

const WorkOrderContext = createContext<WorkOrderContextValue | null>(null);

// ═══════════════════════════════════════════════════════════════
// PROVIDER
// ═══════════════════════════════════════════════════════════════

interface WorkOrderProviderProps {
  children: ReactNode;
}

export function WorkOrderProvider({ children }: WorkOrderProviderProps) {
  const [state, dispatch] = useReducer(workOrderReducer, initialState);

  // Load current user on mount
  useEffect(() => {
    const loadUser = async () => {
      dispatch({ type: "SET_LOADING", key: "user", value: true });
      try {
        const user = await workOrderService.getCurrentUser();
        dispatch({ type: "SET_USER", user });
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
      } finally {
        dispatch({ type: "SET_LOADING", key: "user", value: false });
      }
    };
    loadUser();
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Navigation
  // ─────────────────────────────────────────────────────────────

  const setView = useCallback((view: WorkOrderView) => {
    dispatch({ type: "SET_VIEW", view });
  }, []);

  const setFilters = useCallback((filters: Partial<WorkOrderFilters>) => {
    dispatch({ type: "SET_FILTERS", filters });
  }, []);

  const selectOrder = useCallback(async (orderId: string | null) => {
    if (!orderId) {
      dispatch({ type: "SET_SELECTED_ORDER", order: null });
      return;
    }

    dispatch({ type: "SET_LOADING", key: "order", value: true });
    try {
      const order = await workOrderService.getOrder(orderId);
      dispatch({ type: "SET_SELECTED_ORDER", order });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "order", value: false });
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Data Loading
  // ─────────────────────────────────────────────────────────────

  const loadBrowseOrders = useCallback(async () => {
    dispatch({ type: "SET_LOADING", key: "browse", value: true });
    try {
      const orders = await workOrderService.browseOrders(state.ui.filters);
      dispatch({ type: "SET_BROWSE_ORDERS", orders });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "browse", value: false });
    }
  }, [state.ui.filters]);

  const loadMyOrders = useCallback(async () => {
    dispatch({ type: "SET_LOADING", key: "myOrders", value: true });
    try {
      const orders = await workOrderService.getMyOrders();
      dispatch({ type: "SET_MY_ORDERS", orders });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "myOrders", value: false });
    }
  }, []);

  const loadMyWork = useCallback(async () => {
    dispatch({ type: "SET_LOADING", key: "myWork", value: true });
    try {
      const orders = await workOrderService.getMyWork();
      dispatch({ type: "SET_MY_WORK", orders });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    } finally {
      dispatch({ type: "SET_LOADING", key: "myWork", value: false });
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Order Management
  // ─────────────────────────────────────────────────────────────

  const createOrder = useCallback(async (formData: WorkOrderFormData): Promise<WorkOrder> => {
    dispatch({ type: "SET_LOADING", key: "action", value: true });
    try {
      const order = await workOrderService.createOrder(formData);
      dispatch({ type: "ADD_ORDER", order });
      return order;
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
      throw err;
    } finally {
      dispatch({ type: "SET_LOADING", key: "action", value: false });
    }
  }, []);

  const publishOrder = useCallback(
    async (orderId: string, paymentMethod: PaymentMethod): Promise<WorkOrder> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const order = await workOrderService.publishOrder(orderId, paymentMethod);
        dispatch({ type: "UPDATE_ORDER", order });
        return order;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  const fundEscrow = useCallback(
    async (orderId: string, transactionId?: string): Promise<Escrow> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const escrow = await workOrderService.fundEscrow(orderId, transactionId);
        dispatch({ type: "UPDATE_ESCROW", orderId, escrow });
        return escrow;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  const cancelOrder = useCallback(async (orderId: string): Promise<void> => {
    dispatch({ type: "SET_LOADING", key: "action", value: true });
    try {
      await workOrderService.cancelOrder(orderId);
      // Reload my orders to reflect cancellation
      const orders = await workOrderService.getMyOrders();
      dispatch({ type: "SET_MY_ORDERS", orders });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
      throw err;
    } finally {
      dispatch({ type: "SET_LOADING", key: "action", value: false });
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Bidding
  // ─────────────────────────────────────────────────────────────

  const submitBid = useCallback(
    async (orderId: string, bidData: BidFormData): Promise<WorkerBid> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const bid = await workOrderService.submitBid(orderId, bidData);
        dispatch({ type: "ADD_BID", orderId, bid });
        return bid;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  const acceptBid = useCallback(
    async (orderId: string, bidId: string): Promise<WorkOrder> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const order = await workOrderService.acceptBid(orderId, bidId);
        dispatch({ type: "UPDATE_ORDER", order });
        return order;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  // ─────────────────────────────────────────────────────────────
  // Milestones
  // ─────────────────────────────────────────────────────────────

  const submitMilestone = useCallback(
    async (
      orderId: string,
      milestoneId: string,
      submission: MilestoneSubmissionData
    ): Promise<Milestone> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const milestone = await workOrderService.submitMilestone(orderId, milestoneId, submission);
        dispatch({ type: "UPDATE_MILESTONE", orderId, milestone });
        return milestone;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  const verifyMilestone = useCallback(
    async (orderId: string, milestoneId: string): Promise<VerificationResult> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        const result = await workOrderService.verifyMilestone(orderId, milestoneId);
        // Reload the order to get updated state
        const order = await workOrderService.getOrder(orderId);
        if (order) {
          dispatch({ type: "UPDATE_ORDER", order });
        }
        return result;
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  const anchorReceipt = useCallback(
    async (orderId: string): Promise<void> => {
      dispatch({ type: "SET_LOADING", key: "action", value: true });
      try {
        await workOrderService.anchorReceipt(orderId);
        const order = await workOrderService.getOrder(orderId);
        if (order) {
          dispatch({ type: "UPDATE_ORDER", order });
        }
      } catch (err) {
        dispatch({ type: "SET_ERROR", error: String(err) });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", key: "action", value: false });
      }
    },
    []
  );

  // ─────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────

  const formatPrice = useCallback((cents: number) => {
    return workOrderService.formatPrice(cents);
  }, []);

  const clearError = useCallback(() => {
    dispatch({ type: "SET_ERROR", error: null });
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Context value
  // ─────────────────────────────────────────────────────────────

  const value: WorkOrderContextValue = {
    state,
    setView,
    setFilters,
    selectOrder,
    loadBrowseOrders,
    loadMyOrders,
    loadMyWork,
    createOrder,
    publishOrder,
    fundEscrow,
    cancelOrder,
    submitBid,
    acceptBid,
    submitMilestone,
    verifyMilestone,
    anchorReceipt,
    formatPrice,
    clearError,
  };

  return <WorkOrderContext.Provider value={value}>{children}</WorkOrderContext.Provider>;
}

// ═══════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════

export function useWorkOrders(): WorkOrderContextValue {
  const context = useContext(WorkOrderContext);
  if (!context) {
    throw new Error("useWorkOrders must be used within a WorkOrderProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useWorkOrdersSafe(): WorkOrderContextValue | null {
  return useContext(WorkOrderContext);
}
