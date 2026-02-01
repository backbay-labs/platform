/**
 * BillingView - Subscription, invoices, and payment methods
 */

import { useEffect } from "react";
import { useStudio } from "../StudioContext";

export function BillingView() {
  const {
    state,
    loadInvoices,
    openUpgradeModal,
    cancelSubscription,
    formatPrice,
    getPlanByTier,
  } = useStudio();

  const { organization, invoices, paymentMethods, loading } = state;

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  if (!organization) return null;

  const subscription = organization.subscription;
  const plan = getPlanByTier(organization.plan);
  const defaultPayment = paymentMethods.find((p) => p.isDefault);

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleCancelSubscription = async () => {
    if (!subscription) return;

    const confirmed = confirm(
      "Are you sure you want to cancel your subscription? " +
      "You'll continue to have access until the end of your billing period."
    );

    if (confirmed) {
      try {
        await cancelSubscription(false);
      } catch {
        // Error handled in context
      }
    }
  };

  return (
    <div className="billing-view">
      {/* Current Subscription */}
      <section className="billing-section">
        <h2>Current Subscription</h2>

        {subscription ? (
          <div className="subscription-card">
            <div className="subscription-header">
              <div className="plan-info">
                <span className={`plan-badge ${organization.plan}`}>
                  {plan?.displayName}
                </span>
                <span className="billing-cycle capitalize">
                  {subscription.billingCycle} billing
                </span>
              </div>
              <div className="subscription-price">
                <span className="price">
                  {plan &&
                    formatPrice(
                      subscription.billingCycle === "annual"
                        ? plan.annualPriceCents
                        : plan.monthlyPriceCents
                    )}
                </span>
                <span className="period">
                  /{subscription.billingCycle === "annual" ? "year" : "month"}
                </span>
              </div>
            </div>

            <div className="subscription-details">
              <div className="detail-row">
                <span className="detail-label">Status</span>
                <span className={`status-badge ${subscription.status}`}>
                  {subscription.status}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Current Period</span>
                <span className="detail-value">
                  {formatDate(subscription.currentPeriodStart)} -{" "}
                  {formatDate(subscription.currentPeriodEnd)}
                </span>
              </div>
              {subscription.cancelAtPeriodEnd && (
                <div className="cancel-notice">
                  Subscription ends on {formatDate(subscription.currentPeriodEnd)}
                </div>
              )}
            </div>

            <div className="subscription-actions">
              <button className="btn-change-plan" onClick={openUpgradeModal}>
                Change Plan
              </button>
              {!subscription.cancelAtPeriodEnd && (
                <button
                  className="btn-cancel"
                  onClick={handleCancelSubscription}
                  disabled={loading.subscription}
                >
                  Cancel Subscription
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="no-subscription">
            <p>You're currently on the free Solo plan.</p>
            <button className="btn-upgrade" onClick={openUpgradeModal}>
              Upgrade to Pro
            </button>
          </div>
        )}
      </section>

      {/* Payment Methods */}
      <section className="billing-section">
        <div className="section-header">
          <h2>Payment Methods</h2>
          <button className="btn-add">+ Add Payment Method</button>
        </div>

        {paymentMethods.length > 0 ? (
          <div className="payment-methods">
            {paymentMethods.map((method) => (
              <div key={method.id} className="payment-card">
                <div className="card-icon">
                  {method.type === "card" ? (
                    <span className="card-brand">{method.brand?.toUpperCase()}</span>
                  ) : (
                    <span className="bank-icon">BANK</span>
                  )}
                </div>
                <div className="card-info">
                  <span className="card-number">**** **** **** {method.last4}</span>
                  {method.expiryMonth && method.expiryYear && (
                    <span className="card-expiry">
                      Expires {method.expiryMonth}/{method.expiryYear}
                    </span>
                  )}
                </div>
                {method.isDefault && (
                  <span className="default-badge">Default</span>
                )}
                <button className="btn-remove">Remove</button>
              </div>
            ))}
          </div>
        ) : (
          <div className="no-payment-methods">
            <p>No payment methods on file.</p>
          </div>
        )}
      </section>

      {/* Billing History */}
      <section className="billing-section">
        <h2>Billing History</h2>

        {loading.invoices ? (
          <div className="invoices-loading">Loading invoices...</div>
        ) : invoices.length > 0 ? (
          <div className="invoices-table">
            <div className="table-header">
              <span className="col-date">Date</span>
              <span className="col-description">Description</span>
              <span className="col-amount">Amount</span>
              <span className="col-status">Status</span>
              <span className="col-action"></span>
            </div>
            {invoices.map((invoice) => (
              <div key={invoice.id} className="table-row">
                <span className="col-date">{formatDate(invoice.periodStart)}</span>
                <span className="col-description">
                  {invoice.lineItems[0]?.description || "Subscription"}
                </span>
                <span className="col-amount">{formatPrice(invoice.amountCents)}</span>
                <span className={`col-status ${invoice.status}`}>
                  {invoice.status}
                </span>
                <span className="col-action">
                  {invoice.invoiceUrl && (
                    <a
                      href={invoice.invoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-view"
                    >
                      View
                    </a>
                  )}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="no-invoices">
            <p>No invoices yet.</p>
          </div>
        )}
      </section>

      {/* Billing Info */}
      <section className="billing-section">
        <h2>Billing Information</h2>
        <div className="billing-info">
          <div className="info-row">
            <span className="info-label">Organization</span>
            <span className="info-value">{organization.name}</span>
          </div>
          <div className="info-row">
            <span className="info-label">Billing Email</span>
            <span className="info-value">
              {organization.members.find((m) => m.role === "owner")?.email || "Not set"}
            </span>
          </div>
        </div>
        <button className="btn-edit">Edit Billing Info</button>
      </section>
    </div>
  );
}
