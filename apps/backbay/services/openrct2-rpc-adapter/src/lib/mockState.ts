type RideStatus = "open" | "closed" | "testing" | "simulating";

type InspectionInterval = "10m" | "20m" | "30m" | "45m" | "1h" | "2h" | "never";

interface RideState {
  id: number;
  name: string;
  status: RideStatus;
  queue: number;
  price: number;
  profit_last_month: number;
  inspection_interval: InspectionInterval;
}

interface ParkState {
  name: string;
  open: boolean;
  rating: number;
  guests: number;
  entrance_fee: number;
  cash: number;
  loan: number;
  max_loan: number;
  value: number;
  company_value: number;
  current_profit: number;
  total_admissions: number;
}

interface MockState {
  tick: number;
  meta: {
    scenario_name: string;
    scenario_file: string;
    park_name: string;
    map_width: number;
    map_height: number;
    date: { year: number; month: number; day: number };
  };
  park: ParkState;
  staff: Record<string, number>;
  rides: RideState[];
  mapEdits: Array<{ tick: number; action: string; params: Record<string, unknown> }>;
}

const state: MockState = {
  tick: 0,
  meta: {
    scenario_name: "Forest Frontiers",
    scenario_file: "Forest Frontiers.SC6",
    park_name: "Evergreen Gardens",
    map_width: 128,
    map_height: 128,
    date: { year: 1, month: 3, day: 1 },
  },
  park: {
    name: "Evergreen Gardens",
    open: true,
    rating: 612,
    guests: 142,
    entrance_fee: 10,
    cash: 87500,
    loan: 5000,
    max_loan: 20000,
    value: 150000,
    company_value: 168000,
    current_profit: 1400,
    total_admissions: 420,
  },
  staff: {
    handyman: 6,
    mechanic: 2,
    security: 1,
    entertainer: 1,
  },
  rides: [
    {
      id: 1,
      name: "Pinewood Run",
      status: "open",
      queue: 18,
      price: 4.0,
      profit_last_month: 320,
      inspection_interval: "30m",
    },
    {
      id: 2,
      name: "Gilded Carousel",
      status: "open",
      queue: 6,
      price: 2.5,
      profit_last_month: 110,
      inspection_interval: "45m",
    },
  ],
  mapEdits: [],
};

const TILE_TYPES = ["grass", "path", "water", "ride", "scenery"];

const PATH_SURFACES = [
  { index: 0, id: "path.surface.paved", name: "Paved" },
  { index: 1, id: "path.surface.dirt", name: "Dirt" },
];

const PATH_RAILINGS = [
  { index: 0, id: "path.railings.wood", name: "Wood" },
  { index: 1, id: "path.railings.bronze", name: "Bronze" },
];

const PATH_ADDITIONS = [
  { index: 0, id: "path.addition.bench", name: "Bench" },
  { index: 1, id: "path.addition.lamp", name: "Lamp" },
];

function bumpTick() {
  state.tick += 1;
  return state.tick;
}

function buildMapWindow(window: { x: number; y: number; width: number; height: number }) {
  const tiles: Array<{ x: number; y: number; elements: Array<Record<string, unknown>> }> = [];
  for (let y = window.y; y < window.y + window.height; y += 1) {
    for (let x = window.x; x < window.x + window.width; x += 1) {
      const index = Math.abs((x * 31 + y * 17) % TILE_TYPES.length);
      tiles.push({
        x,
        y,
        elements: [
          {
            type: TILE_TYPES[index],
            base_z: 0,
            clearance_z: 16,
            direction: 0,
            owner: 0,
            is_ghost: false,
            is_invisible: false,
          },
        ],
      });
    }
  }
  return {
    origin: { x: window.x, y: window.y },
    size: { width: window.width, height: window.height },
    tiles,
  };
}

function toMoney(value: number) {
  return { raw: Math.round(value * 10), value };
}

function parseMoney(params: Record<string, unknown>, key: string, rawKey: string) {
  if (typeof params[rawKey] === "number") {
    return Number(params[rawKey]) / 10;
  }
  if (typeof params[key] === "number") {
    return Number(params[key]);
  }
  return undefined;
}

export function observe(method: string, params: Record<string, unknown>) {
  switch (method) {
    case "observe.meta":
      return {
        service: { name: "openrct2-mock", rpc_version: 1 },
        runtime: { headless: false, no_graphics: false },
        version: { tag: "mock", full: "mock", platform: "local", arch: "x64" },
        map: { width: state.meta.map_width, height: state.meta.map_height },
        scenario: { name: state.meta.scenario_name, file: state.meta.scenario_file },
        park: { name: state.meta.park_name },
        ticks: state.tick,
        date: state.meta.date,
        capabilities: { mode: "mock", act: [] },
      };
    case "observe.park":
      return {
        name: state.park.name,
        open: state.park.open,
        rating: state.park.rating,
        guests: state.park.guests,
        entrance_fee: toMoney(state.park.entrance_fee),
        cash: toMoney(state.park.cash),
        loan: toMoney(state.park.loan),
        max_loan: toMoney(state.park.max_loan),
        value: toMoney(state.park.value),
        company_value: toMoney(state.park.company_value),
        current_profit: toMoney(state.park.current_profit),
        total_admissions: state.park.total_admissions,
        pricing: { entrance_fee_unlocked: true, ride_prices_unlocked: true },
        research: {
          funding_level: 1,
          priorities: ["transport", "thrill"],
          progress: 42,
          expected_month: 5,
          expected_day: 12,
        },
      };
    case "observe.rides":
      return {
        rides: state.rides.map((ride) => ({
          id: ride.id,
          name: ride.name,
          status: ride.status,
          queue_length: ride.queue,
          price: toMoney(ride.price),
          profit_last_month: toMoney(ride.profit_last_month),
          inspection_interval: ride.inspection_interval,
        })),
      };
    case "observe.staff":
      return {
        counts: state.staff,
        staff: [],
      };
    case "observe.map_window": {
      const x = typeof params.x === "number" ? params.x : 0;
      const y = typeof params.y === "number" ? params.y : 0;
      const width = typeof params.width === "number" ? params.width : 8;
      const height = typeof params.height === "number" ? params.height : 8;
      return buildMapWindow({ x, y, width, height });
    }
    case "observe.path_catalog":
      return { surfaces: PATH_SURFACES, railings: PATH_RAILINGS, additions: PATH_ADDITIONS };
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
    case "act.set_entrance_fee": {
      const fee = parseMoney(params, "fee", "fee_raw");
      if (fee == null) {
        return { ok: false, error: "fee required" };
      }
      state.park.entrance_fee = fee;
      return { ok: true, tick, entrance_fee: toMoney(fee) };
    }
    case "act.set_loan": {
      const loan = parseMoney(params, "loan", "loan_raw");
      if (loan == null) {
        return { ok: false, error: "loan required" };
      }
      state.park.loan = loan;
      return { ok: true, tick, loan: toMoney(loan) };
    }
    case "act.set_park_open": {
      const open = Boolean(params.open);
      state.park.open = open;
      return { ok: true, tick, open };
    }
    case "act.set_ride_price": {
      const rideId = Number(params.ride_id ?? 0);
      const ride = state.rides.find((entry) => entry.id === rideId);
      if (!ride) {
        return { ok: false, error: "ride_id not found" };
      }
      const price = parseMoney(params, "price", "price_raw");
      if (price == null) {
        return { ok: false, error: "price required" };
      }
      ride.price = price;
      return { ok: true, tick, ride_id: ride.id, price: toMoney(price) };
    }
    case "act.set_ride_status": {
      const rideId = Number(params.ride_id ?? 0);
      const ride = state.rides.find((entry) => entry.id === rideId);
      if (!ride) {
        return { ok: false, error: "ride_id not found" };
      }
      const status = String(params.status ?? "closed") as RideStatus;
      ride.status = status;
      return { ok: true, tick, ride_id: ride.id, status };
    }
    case "act.set_ride_inspection": {
      const rideId = Number(params.ride_id ?? 0);
      const ride = state.rides.find((entry) => entry.id === rideId);
      if (!ride) {
        return { ok: false, error: "ride_id not found" };
      }
      const interval = String(params.interval ?? "30m") as InspectionInterval;
      ride.inspection_interval = interval;
      return { ok: true, tick, ride_id: ride.id, interval };
    }
    case "act.hire_staff": {
      const type = String(params.type ?? "handyman");
      state.staff[type] = (state.staff[type] ?? 0) + 1;
      return { ok: true, tick, type, count: state.staff[type] };
    }
    case "act.path_place":
    case "act.path_remove":
    case "act.path_addition_place":
    case "act.path_addition_remove": {
      record(method, params);
      return { ok: true, tick, action: method };
    }
    default:
      return { ok: false, error: "unsupported action" };
  }
}
