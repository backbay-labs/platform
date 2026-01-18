type RideStatus = "open" | "closed";

interface RideState {
  id: string;
  name: string;
  status: RideStatus;
  queue: number;
  price: number;
  profit_last_month: number;
  maintenance_interval?: number;
}

interface MockState {
  tick: number;
  meta: {
    park_name: string;
    scenario_id: string;
    date: string;
    guests: number;
    rating: number;
  };
  finance: {
    cash: number;
    loan: number;
    entry_fee: number;
    income_last_month: number;
    expenditure_last_month: number;
  };
  staff: Record<string, number>;
  rides: RideState[];
  alerts: Array<{ id: string; type: string; message: string; severity: "low" | "medium" | "high" }>;
  marketing: Array<{ id: string; campaign: string; budget?: number }>;
  research: Record<string, number>;
  mapEdits: Array<{ tick: number; action: string; params: Record<string, unknown> }>;
}

const state: MockState = {
  tick: 0,
  meta: {
    park_name: "Evergreen Gardens",
    scenario_id: "forest_frontiers",
    date: "1 Mar, Year 1",
    guests: 142,
    rating: 612,
  },
  finance: {
    cash: 87500,
    loan: 5000,
    entry_fee: 10,
    income_last_month: 1400,
    expenditure_last_month: 900,
  },
  staff: {
    handyman: 6,
    mechanic: 2,
    security: 1,
    entertainer: 1,
  },
  rides: [
    {
      id: "ride-wooden-1",
      name: "Pinewood Run",
      status: "open",
      queue: 18,
      price: 4.0,
      profit_last_month: 320,
      maintenance_interval: 30,
    },
    {
      id: "ride-carousel-2",
      name: "Gilded Carousel",
      status: "open",
      queue: 6,
      price: 2.5,
      profit_last_month: 110,
      maintenance_interval: 45,
    },
  ],
  alerts: [
    {
      id: "alert-1",
      type: "maintenance",
      message: "Pinewood Run is due for inspection.",
      severity: "medium",
    },
  ],
  marketing: [],
  research: {},
  mapEdits: [],
};

const TILE_TYPES = ["grass", "path", "water", "ride", "scenery"];

function bumpTick() {
  state.tick += 1;
  return state.tick;
}

function buildMapWindow(window: { x: number; y: number; width: number; height: number }) {
  const tiles: Array<{ x: number; y: number; type: string; height: number }> = [];
  for (let y = window.y; y < window.y + window.height; y += 1) {
    for (let x = window.x; x < window.x + window.width; x += 1) {
      const index = Math.abs((x * 31 + y * 17) % TILE_TYPES.length);
      tiles.push({ x, y, type: TILE_TYPES[index], height: (x + y) % 3 });
    }
  }
  return { window, tiles };
}

function buildHeatmap(kind: string) {
  const size = 8;
  const grid: number[][] = [];
  for (let y = 0; y < size; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < size; x += 1) {
      const base = (x * 7 + y * 5) % 10;
      row.push(kind === "profit" ? base * 3 : kind === "queue" ? base * 2 : base);
    }
    grid.push(row);
  }
  return { kind, size, grid };
}

function buildPlacementCandidates(params: { category: string; limit?: number; radius?: number }) {
  const limit = params.limit ?? 6;
  const radius = params.radius ?? 6;
  const origin = { x: 64, y: 64 };
  const candidates = [];
  for (let i = 0; i < limit; i += 1) {
    candidates.push({
      x: origin.x + ((i % 3) - 1) * radius,
      y: origin.y + (Math.floor(i / 3) - 1) * radius,
      score: 0.72 - i * 0.05,
      category: params.category,
    });
  }
  return { candidates };
}

export function observe(method: string, params: Record<string, unknown>) {
  switch (method) {
    case "observe.meta":
      return { ...state.meta, tick: state.tick };
    case "observe.finance":
      return { ...state.finance, tick: state.tick };
    case "observe.rides": {
      const includeClosed = Boolean(params.include_closed);
      const rides = includeClosed ? state.rides : state.rides.filter((ride) => ride.status === "open");
      return { rides };
    }
    case "observe.staff":
      if (typeof params.role === "string") {
        return { role: params.role, count: state.staff[params.role] ?? 0 };
      }
      return { counts: state.staff };
    case "observe.guests":
      if (typeof params.segment === "string") {
        return { segment: params.segment, count: Math.max(0, state.meta.guests - 24) };
      }
      return { total: state.meta.guests, satisfaction: 0.73 };
    case "observe.alerts": {
      const limit = typeof params.limit === "number" ? params.limit : 20;
      return { alerts: state.alerts.slice(0, limit) };
    }
    case "observe.heatmap":
      return buildHeatmap(String(params.kind ?? "traffic"));
    case "observe.map.window": {
      const window = params.window;
      if (!window || typeof window !== "object") {
        return { error: "missing window" };
      }
      return buildMapWindow(window as { x: number; y: number; width: number; height: number });
    }
    case "observe.placement.candidates":
      return buildPlacementCandidates({
        category: String(params.category ?? "bench"),
        limit: typeof params.limit === "number" ? params.limit : undefined,
        radius: typeof params.radius === "number" ? params.radius : undefined,
      });
    default:
      return { warning: "no mock data", method };
  }
}

export function act(method: string, params: Record<string, unknown>) {
  const tick = bumpTick();
  const record = (action: string, payload: Record<string, unknown>) => {
    state.mapEdits.push({ tick, action, params: payload });
  };

  switch (method) {
    case "act.pricing.set_ride": {
      const ride = state.rides.find((entry) => entry.id === params.ride_id);
      if (!ride) {
        return { ok: false, error: "Ride not found" };
      }
      ride.price = Number(params.price ?? ride.price);
      return { ok: true, ride_id: ride.id, price: ride.price, tick };
    }
    case "act.pricing.set_park_entry":
      state.finance.entry_fee = Number(params.price ?? state.finance.entry_fee);
      return { ok: true, entry_fee: state.finance.entry_fee, tick };
    case "act.marketing.start": {
      const id = `campaign-${tick}`;
      state.marketing.push({
        id,
        campaign: String(params.campaign ?? "unknown"),
        budget: typeof params.budget === "number" ? params.budget : undefined,
      });
      return { ok: true, campaign_id: id, tick };
    }
    case "act.marketing.stop": {
      const id = String(params.campaign_id ?? "");
      state.marketing = state.marketing.filter((entry) => entry.id !== id);
      return { ok: true, campaign_id: id, tick };
    }
    case "act.staff.hire": {
      const role = String(params.role ?? "handyman");
      const count = Number(params.count ?? 1);
      state.staff[role] = (state.staff[role] ?? 0) + count;
      return { ok: true, role, count, total: state.staff[role], tick };
    }
    case "act.staff.fire": {
      const count = Array.isArray(params.staff_ids) ? params.staff_ids.length : 0;
      return { ok: true, fired: count, tick };
    }
    case "act.maintenance.set_interval": {
      const ride = state.rides.find((entry) => entry.id === params.ride_id);
      if (!ride) {
        return { ok: false, error: "Ride not found" };
      }
      ride.maintenance_interval = Number(params.minutes ?? ride.maintenance_interval);
      return { ok: true, ride_id: ride.id, minutes: ride.maintenance_interval, tick };
    }
    case "act.operations.open_close_ride": {
      const ride = state.rides.find((entry) => entry.id === params.ride_id);
      if (!ride) {
        return { ok: false, error: "Ride not found" };
      }
      ride.status = params.open ? "open" : "closed";
      return { ok: true, ride_id: ride.id, status: ride.status, tick };
    }
    case "act.finance.loan.set":
      state.finance.loan = Number(params.amount ?? state.finance.loan);
      return { ok: true, loan: state.finance.loan, tick };
    case "act.finance.loan.pay": {
      const payment = Number(params.amount ?? 0);
      state.finance.loan = Math.max(0, state.finance.loan - payment);
      state.finance.cash = Math.max(0, state.finance.cash - payment);
      return { ok: true, loan: state.finance.loan, cash: state.finance.cash, tick };
    }
    case "act.research.set_budget": {
      const category = String(params.category ?? "general");
      const amount = Number(params.amount ?? 0);
      state.research[category] = amount;
      return { ok: true, category, amount, tick };
    }
    case "act.build.path.add":
      record("path.add", params);
      return { ok: true, tick };
    case "act.build.path.remove":
      record("path.remove", params);
      return { ok: true, tick };
    case "act.build.place_object":
      record("place.object", params);
      return { ok: true, tick };
    case "act.build.repair_path":
      record("repair.path", params);
      return { ok: true, tick };
    case "act.ride.build":
      record("ride.build", params);
      return { ok: true, tick };
    case "act.scenery.place":
      record("scenery.place", params);
      return { ok: true, tick };
    case "act.terrain.raise":
      record("terrain.raise", params);
      return { ok: true, tick };
    case "act.terrain.lower":
      record("terrain.lower", params);
      return { ok: true, tick };
    case "act.water.add":
      record("water.add", params);
      return { ok: true, tick };
    case "act.water.remove":
      record("water.remove", params);
      return { ok: true, tick };
    default:
      return { ok: false, error: "Unsupported action" };
  }
}
