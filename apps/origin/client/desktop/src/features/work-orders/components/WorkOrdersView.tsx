/**
 * WorkOrdersView - Main view for work orders feature
 *
 * Routes between different views:
 * - Browse: Open work orders for workers
 * - My Orders: Orders created by current user
 * - My Work: Orders assigned to current user
 * - Create: New work order form
 * - Detail: Single work order view
 */

import { useEffect, useCallback } from "react";
import { useWorkOrders } from "../WorkOrderContext";
import { WorkOrderBrowseView } from "./WorkOrderBrowseView";
import { WorkOrderDetailView } from "./WorkOrderDetailView";
import { WorkOrderCreationForm } from "./WorkOrderCreationForm";
import { MyOrdersView } from "./MyOrdersView";
import type { WorkOrderView } from "../types";

import "../work-orders.css";

export function WorkOrdersView() {
  const { state, setView, loadBrowseOrders, loadMyOrders, loadMyWork } = useWorkOrders();
  const { ui, loading, error } = state;

  // Load initial data based on view
  useEffect(() => {
    switch (ui.view) {
      case "browse":
        loadBrowseOrders();
        break;
      case "my_orders":
        loadMyOrders();
        break;
      case "my_work":
        loadMyWork();
        break;
    }
  }, [ui.view, loadBrowseOrders, loadMyOrders, loadMyWork]);

  const handleNavigate = useCallback(
    (view: WorkOrderView) => {
      setView(view);
    },
    [setView]
  );

  // Show detail view when an order is selected
  if (ui.view === "detail" && state.selectedOrder) {
    return <WorkOrderDetailView />;
  }

  // Show creation form
  if (ui.view === "create") {
    return <WorkOrderCreationForm onCancel={() => handleNavigate("my_orders")} />;
  }

  return (
    <div className="work-orders-view">
      {/* Header */}
      <header className="work-orders-header">
        <div className="header-left">
          <h1>Work Orders</h1>
          <p className="subtitle">Commission AI-powered work with verifiable milestones</p>
        </div>
        <div className="header-right">
          <button
            className="create-order-btn"
            onClick={() => handleNavigate("create")}
          >
            + New Work Order
          </button>
        </div>
      </header>

      {/* Error display */}
      {error && (
        <div className="work-orders-error">
          <p>{error}</p>
        </div>
      )}

      {/* View tabs */}
      <nav className="work-orders-tabs">
        <button
          className={`tab-btn ${ui.view === "browse" ? "active" : ""}`}
          onClick={() => handleNavigate("browse")}
        >
          Browse Orders
        </button>
        <button
          className={`tab-btn ${ui.view === "my_orders" ? "active" : ""}`}
          onClick={() => handleNavigate("my_orders")}
        >
          My Orders
        </button>
        <button
          className={`tab-btn ${ui.view === "my_work" ? "active" : ""}`}
          onClick={() => handleNavigate("my_work")}
        >
          My Work
        </button>
      </nav>

      {/* Content based on view */}
      <div className="work-orders-content">
        {ui.view === "browse" && (
          <WorkOrderBrowseView
            orders={state.browseOrders}
            loading={loading.browse}
          />
        )}
        {ui.view === "my_orders" && (
          <MyOrdersView
            orders={state.myOrders}
            loading={loading.myOrders}
            onCreateNew={() => handleNavigate("create")}
          />
        )}
        {ui.view === "my_work" && (
          <MyOrdersView
            orders={state.myWork}
            loading={loading.myWork}
            isWorkerView
          />
        )}
      </div>
    </div>
  );
}
