/**
 * MyOrdersView - Display user's created or assigned orders
 */

import { useWorkOrders } from "../WorkOrderContext";
import { WorkOrderCard } from "./WorkOrderCard";
import type { WorkOrder } from "../types";

interface MyOrdersViewProps {
  orders: WorkOrder[];
  loading: boolean;
  isWorkerView?: boolean;
  onCreateNew?: () => void;
}

export function MyOrdersView({
  orders,
  loading,
  isWorkerView = false,
  onCreateNew,
}: MyOrdersViewProps) {
  const { selectOrder } = useWorkOrders();

  if (loading) {
    return (
      <div className="my-orders-loading">
        <div className="spinner"></div>
        <p>Loading orders...</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="my-orders-empty">
        <div className="empty-icon">{isWorkerView ? "W" : "+"}</div>
        <h3>{isWorkerView ? "No Active Work" : "No Orders Yet"}</h3>
        <p>
          {isWorkerView
            ? "You haven't been assigned to any work orders yet. Browse open orders to submit bids."
            : "You haven't created any work orders yet. Create your first one to get started."}
        </p>
        {!isWorkerView && onCreateNew && (
          <button className="create-btn" onClick={onCreateNew}>
            Create Work Order
          </button>
        )}
      </div>
    );
  }

  // Group orders by status
  const activeOrders = orders.filter((o) =>
    ["open", "assigned", "in_review"].includes(o.status)
  );
  const completedOrders = orders.filter((o) => o.status === "completed");
  const otherOrders = orders.filter((o) =>
    ["draft", "disputed", "cancelled"].includes(o.status)
  );

  return (
    <div className="my-orders-view">
      {/* Active orders */}
      {activeOrders.length > 0 && (
        <section className="orders-section">
          <h2>Active Orders</h2>
          <div className="orders-grid">
            {activeOrders.map((order) => (
              <WorkOrderCard
                key={order.id}
                order={order}
                onClick={() => selectOrder(order.id)}
                showStatus
              />
            ))}
          </div>
        </section>
      )}

      {/* Completed orders */}
      {completedOrders.length > 0 && (
        <section className="orders-section">
          <h2>Completed</h2>
          <div className="orders-grid">
            {completedOrders.map((order) => (
              <WorkOrderCard
                key={order.id}
                order={order}
                onClick={() => selectOrder(order.id)}
                showStatus
              />
            ))}
          </div>
        </section>
      )}

      {/* Drafts, cancelled, etc */}
      {otherOrders.length > 0 && (
        <section className="orders-section">
          <h2>Other</h2>
          <div className="orders-grid">
            {otherOrders.map((order) => (
              <WorkOrderCard
                key={order.id}
                order={order}
                onClick={() => selectOrder(order.id)}
                showStatus
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
