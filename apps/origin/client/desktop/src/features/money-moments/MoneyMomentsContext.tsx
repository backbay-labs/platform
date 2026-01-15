/**
 * MoneyMomentsContext - Global event bus for monetization gamification
 *
 * Receives events from all monetization features (marketplace, work-orders, compute, studio)
 * and orchestrates visual effects in the user's Realm.
 */

import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
  useEffect,
  type Dispatch,
  type ReactNode,
} from "react";
import type {
  MoneyMoment,
  MoneyMomentsState,
  MoneyMomentsAction,
  RealmEffectConfig,
  EmergenceEffectConfig,
  AtmosphereShiftConfig,
  EnergyStreamConfig,
  SkyEventConfig,
  TIER_ATMOSPHERE_PRESETS,
} from "./types";
import type { Vec3, Color, TimeOfDay, StructureType } from "../realm/types";

// =============================================================================
// INITIAL STATE
// =============================================================================

const initialState: MoneyMomentsState = {
  pendingMoments: [],
  activeEffects: [],
  currentTier: "solo",
  hasFirstSale: false,
  stats: {
    totalPurchases: 0,
    totalSales: 0,
    totalWorkOrdersCompleted: 0,
    totalComputeJobs: 0,
    totalTeamInvites: 0,
  },
};

// =============================================================================
// REDUCER
// =============================================================================

function moneyMomentsReducer(
  state: MoneyMomentsState,
  action: MoneyMomentsAction
): MoneyMomentsState {
  switch (action.type) {
    case "QUEUE_MOMENT":
      return {
        ...state,
        pendingMoments: [...state.pendingMoments, action.moment],
      };

    case "DEQUEUE_MOMENT":
      return {
        ...state,
        pendingMoments: state.pendingMoments.slice(1),
      };

    case "ADD_EFFECT":
      return {
        ...state,
        activeEffects: [...state.activeEffects, action.effect],
      };

    case "REMOVE_EFFECT":
      return {
        ...state,
        activeEffects: state.activeEffects.filter((_, i) => i !== action.index),
      };

    case "CLEAR_EFFECTS":
      return {
        ...state,
        activeEffects: [],
      };

    case "SET_TIER":
      return {
        ...state,
        currentTier: action.tier,
      };

    case "SET_FIRST_SALE":
      return {
        ...state,
        hasFirstSale: action.hasSale,
      };

    case "INCREMENT_STAT":
      return {
        ...state,
        stats: {
          ...state.stats,
          [action.stat]: state.stats[action.stat] + 1,
        },
      };

    case "SET_STATS":
      return {
        ...state,
        stats: { ...state.stats, ...action.stats },
      };

    default:
      return state;
  }
}

// =============================================================================
// CONTEXT
// =============================================================================

interface MoneyMomentsContextValue {
  state: MoneyMomentsState;
  dispatch: Dispatch<MoneyMomentsAction>;

  // Event dispatch
  dispatchMoment: (moment: MoneyMoment) => void;
  consumeMoment: () => MoneyMoment | null;

  // Effect management
  addEffect: (effect: RealmEffectConfig) => void;
  removeEffect: (index: number) => void;
  clearEffects: () => void;

  // Tier management
  setTier: (tier: "solo" | "pro" | "studio" | "enterprise") => void;
  getTierAtmosphere: () => AtmosphereShiftConfig | null;

  // Moment-to-effect conversion helpers
  createEmergenceEffect: (
    position: Vec3,
    color: Color,
    structureType?: StructureType
  ) => EmergenceEffectConfig;
  createAtmosphereShift: (
    timeOfDay: TimeOfDay,
    color?: Color,
    duration?: number
  ) => AtmosphereShiftConfig;
  createEnergyStream: (
    origin: Vec3,
    target: Vec3,
    color: Color
  ) => EnergyStreamConfig;
  createSkyEvent: (
    type: SkyEventConfig["type"],
    intensity?: number,
    color?: Color
  ) => SkyEventConfig;

  // Stats
  incrementStat: (stat: keyof MoneyMomentsState["stats"]) => void;
}

const MoneyMomentsContext = createContext<MoneyMomentsContextValue | null>(null);

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/** Generate a position around the nexus */
function generateRealmPosition(index: number = 0): Vec3 {
  const angle = (index * Math.PI * 2) / 8 + Math.random() * 0.3;
  const radius = 4 + Math.random() * 3;
  return {
    x: Math.cos(angle) * radius,
    y: 0,
    z: Math.sin(angle) * radius,
  };
}

/** Convert hue to Color */
function hueToColor(hue: number, s = 0.7, l = 0.5): Color {
  return { h: hue % 360, s, l };
}

/** Get color based on item type */
function getItemTypeColor(itemType: string): Color {
  const typeColors: Record<string, Color> = {
    template: { h: 200, s: 0.7, l: 0.5 },    // Blue
    companion: { h: 45, s: 0.8, l: 0.5 },    // Gold
    verifier: { h: 160, s: 0.7, l: 0.5 },    // Teal
    asset: { h: 280, s: 0.7, l: 0.5 },       // Purple
    genome: { h: 120, s: 0.7, l: 0.5 },      // Green
  };
  return typeColors[itemType] || { h: 0, s: 0.7, l: 0.5 };
}

/** Get structure type based on item type */
function itemTypeToStructureType(itemType: string): StructureType {
  const mapping: Record<string, StructureType> = {
    template: "spire",
    companion: "garden",
    verifier: "beacon",
    asset: "crystal",
    genome: "garden",
  };
  return mapping[itemType] || "crystal";
}

// =============================================================================
// PROVIDER
// =============================================================================

interface MoneyMomentsProviderProps {
  children: ReactNode;
}

export function MoneyMomentsProvider({ children }: MoneyMomentsProviderProps) {
  const [state, dispatch] = useReducer(moneyMomentsReducer, initialState);

  // ---------------------------------------------------------------------------
  // Event Dispatch
  // ---------------------------------------------------------------------------

  const dispatchMoment = useCallback((moment: MoneyMoment) => {
    dispatch({ type: "QUEUE_MOMENT", moment });

    // Auto-increment relevant stats
    switch (moment.type) {
      case "marketplace_purchase":
        dispatch({ type: "INCREMENT_STAT", stat: "totalPurchases" });
        break;
      case "first_creator_sale":
        dispatch({ type: "SET_FIRST_SALE", hasSale: true });
        dispatch({ type: "INCREMENT_STAT", stat: "totalSales" });
        break;
      case "work_order_completed":
        dispatch({ type: "INCREMENT_STAT", stat: "totalWorkOrdersCompleted" });
        break;
      case "compute_job_completed":
        dispatch({ type: "INCREMENT_STAT", stat: "totalComputeJobs" });
        break;
      case "team_invite_accepted":
        dispatch({ type: "INCREMENT_STAT", stat: "totalTeamInvites" });
        break;
    }
  }, []);

  const consumeMoment = useCallback((): MoneyMoment | null => {
    if (state.pendingMoments.length === 0) return null;
    const moment = state.pendingMoments[0];
    dispatch({ type: "DEQUEUE_MOMENT" });
    return moment;
  }, [state.pendingMoments]);

  // ---------------------------------------------------------------------------
  // Effect Management
  // ---------------------------------------------------------------------------

  const addEffect = useCallback((effect: RealmEffectConfig) => {
    dispatch({ type: "ADD_EFFECT", effect });
  }, []);

  const removeEffect = useCallback((index: number) => {
    dispatch({ type: "REMOVE_EFFECT", index });
  }, []);

  const clearEffects = useCallback(() => {
    dispatch({ type: "CLEAR_EFFECTS" });
  }, []);

  // ---------------------------------------------------------------------------
  // Tier Management
  // ---------------------------------------------------------------------------

  const setTier = useCallback((tier: "solo" | "pro" | "studio" | "enterprise") => {
    dispatch({ type: "SET_TIER", tier });
  }, []);

  const getTierAtmosphere = useCallback((): AtmosphereShiftConfig | null => {
    const preset = {
      solo: {
        timeOfDay: "day" as TimeOfDay,
        primaryColor: { h: 210, s: 0.6, l: 0.5 },
        auroraEnabled: false,
        duration: 3000,
      },
      pro: {
        timeOfDay: "dusk" as TimeOfDay,
        primaryColor: { h: 280, s: 0.7, l: 0.5 },
        auroraEnabled: true,
        duration: 3000,
      },
      studio: {
        timeOfDay: "ethereal" as TimeOfDay,
        primaryColor: { h: 45, s: 0.8, l: 0.5 },
        auroraEnabled: true,
        duration: 3000,
      },
      enterprise: {
        timeOfDay: "ethereal" as TimeOfDay,
        primaryColor: { h: 160, s: 0.9, l: 0.5 },
        auroraEnabled: true,
        duration: 3000,
      },
    };
    return preset[state.currentTier] || null;
  }, [state.currentTier]);

  // ---------------------------------------------------------------------------
  // Effect Creation Helpers
  // ---------------------------------------------------------------------------

  const createEmergenceEffect = useCallback(
    (position: Vec3, color: Color, structureType?: StructureType): EmergenceEffectConfig => ({
      position,
      color,
      duration: 3000,
      scale: 1,
      structureType,
    }),
    []
  );

  const createAtmosphereShift = useCallback(
    (timeOfDay: TimeOfDay, color?: Color, duration = 5000): AtmosphereShiftConfig => ({
      timeOfDay,
      primaryColor: color,
      auroraEnabled: timeOfDay === "ethereal" || timeOfDay === "night",
      duration,
    }),
    []
  );

  const createEnergyStream = useCallback(
    (origin: Vec3, target: Vec3, color: Color): EnergyStreamConfig => ({
      origin,
      target,
      color,
      intensity: 0.8,
      duration: 5000,
    }),
    []
  );

  const createSkyEvent = useCallback(
    (
      type: SkyEventConfig["type"],
      intensity = 0.8,
      color?: Color
    ): SkyEventConfig => ({
      type,
      intensity,
      duration: type === "meteor_shower" ? 8000 : 10000,
      color,
    }),
    []
  );

  // ---------------------------------------------------------------------------
  // Stats
  // ---------------------------------------------------------------------------

  const incrementStat = useCallback((stat: keyof MoneyMomentsState["stats"]) => {
    dispatch({ type: "INCREMENT_STAT", stat });
  }, []);

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value = useMemo(
    (): MoneyMomentsContextValue => ({
      state,
      dispatch,
      dispatchMoment,
      consumeMoment,
      addEffect,
      removeEffect,
      clearEffects,
      setTier,
      getTierAtmosphere,
      createEmergenceEffect,
      createAtmosphereShift,
      createEnergyStream,
      createSkyEvent,
      incrementStat,
    }),
    [
      state,
      dispatch,
      dispatchMoment,
      consumeMoment,
      addEffect,
      removeEffect,
      clearEffects,
      setTier,
      getTierAtmosphere,
      createEmergenceEffect,
      createAtmosphereShift,
      createEnergyStream,
      createSkyEvent,
      incrementStat,
    ]
  );

  return (
    <MoneyMomentsContext.Provider value={value}>
      {children}
    </MoneyMomentsContext.Provider>
  );
}

// =============================================================================
// HOOK
// =============================================================================

export function useMoneyMoments(): MoneyMomentsContextValue {
  const context = useContext(MoneyMomentsContext);
  if (!context) {
    throw new Error("useMoneyMoments must be used within a MoneyMomentsProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useMoneyMomentsSafe(): MoneyMomentsContextValue | null {
  return useContext(MoneyMomentsContext);
}
