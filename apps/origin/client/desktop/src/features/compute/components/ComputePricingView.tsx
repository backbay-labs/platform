/**
 * ComputePricingView - Detailed GPU pricing and tier information
 */

import { useCompute } from "../ComputeContext";

export function ComputePricingView() {
  const { state, formatPrice, openConfigModal } = useCompute();
  const { pricing } = state;

  if (!pricing) {
    return (
      <div className="pricing-loading">
        <div className="loading-spinner" />
        <span>Loading pricing...</span>
      </div>
    );
  }

  return (
    <div className="compute-pricing-view">
      {/* Hero Section */}
      <section className="pricing-hero">
        <h1>Compute Pricing</h1>
        <p>
          Access GPU compute through our multi-backend routing network.
          Pay only for what you use, with automatic failover and SLA guarantees.
        </p>
      </section>

      {/* Service Tiers */}
      <section className="pricing-tiers">
        <h2>Service Tiers</h2>
        <div className="tiers-grid">
          {pricing.tiers.map((tier) => (
            <div key={tier.tier} className={`tier-card ${tier.tier}`}>
              <div className="tier-header">
                <h3>{tier.displayName}</h3>
                <span className="margin-badge">+{tier.marginPercent}%</span>
              </div>
              <p className="tier-description">{tier.description}</p>
              <div className="tier-features">
                <div className="feature">
                  <span className="feature-label">Uptime SLA</span>
                  <span className="feature-value">{tier.slaUptime}</span>
                </div>
                <div className="feature">
                  <span className="feature-label">Support Response</span>
                  <span className="feature-value">{tier.supportResponse}</span>
                </div>
              </div>
              <button
                className="btn-select-tier"
                onClick={() => openConfigModal({ tier: tier.tier })}
              >
                Select {tier.displayName}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* GPU Pricing Table */}
      <section className="pricing-gpus">
        <h2>GPU Pricing</h2>
        <p className="pricing-note">
          Prices shown per GPU per hour. Multi-GPU jobs scale linearly.
        </p>
        <div className="gpu-pricing-table">
          <div className="table-header">
            <span className="col-gpu">GPU Model</span>
            <span className="col-vram">VRAM</span>
            <span className="col-wholesale">Wholesale</span>
            <span className="col-economy">Economy</span>
            <span className="col-standard">Standard</span>
            <span className="col-priority">Priority</span>
            <span className="col-action"></span>
          </div>
          {pricing.gpuPricing.map((gpu) => (
            <div
              key={gpu.gpuType}
              className={`table-row ${!gpu.available ? "unavailable" : ""}`}
            >
              <span className="col-gpu">
                <span className="gpu-name">{gpu.displayName}</span>
                {!gpu.available && <span className="unavailable-badge">Unavailable</span>}
              </span>
              <span className="col-vram">{gpu.vramGb} GB</span>
              <span className="col-wholesale">
                {formatPrice(gpu.wholesaleCentsPerHour)}/hr
              </span>
              <span className="col-economy">
                {formatPrice(gpu.economyCentsPerHour)}/hr
              </span>
              <span className="col-standard">
                {formatPrice(gpu.standardCentsPerHour)}/hr
              </span>
              <span className="col-priority">
                {formatPrice(gpu.priorityCentsPerHour)}/hr
              </span>
              <span className="col-action">
                <button
                  className="btn-use-gpu"
                  onClick={() => openConfigModal({ gpuType: gpu.gpuType })}
                  disabled={!gpu.available}
                >
                  Use
                </button>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison Chart */}
      <section className="pricing-comparison">
        <h2>Cost Comparison Examples</h2>
        <div className="comparison-cards">
          <div className="comparison-card">
            <h4>Inference Workload</h4>
            <p>1× T4 for 2 hours</p>
            <div className="comparison-prices">
              <div className="comp-tier">
                <span className="tier-label">Economy</span>
                <span className="tier-price">{formatPrice(39 * 2)}</span>
              </div>
              <div className="comp-tier featured">
                <span className="tier-label">Standard</span>
                <span className="tier-price">{formatPrice(42 * 2)}</span>
              </div>
              <div className="comp-tier">
                <span className="tier-label">Priority</span>
                <span className="tier-price">{formatPrice(47 * 2)}</span>
              </div>
            </div>
          </div>

          <div className="comparison-card">
            <h4>Training Job</h4>
            <p>4× A100 for 8 hours</p>
            <div className="comparison-prices">
              <div className="comp-tier">
                <span className="tier-label">Economy</span>
                <span className="tier-price">{formatPrice(220 * 4 * 8)}</span>
              </div>
              <div className="comp-tier featured">
                <span className="tier-label">Standard</span>
                <span className="tier-price">{formatPrice(240 * 4 * 8)}</span>
              </div>
              <div className="comp-tier">
                <span className="tier-label">Priority</span>
                <span className="tier-price">{formatPrice(270 * 4 * 8)}</span>
              </div>
            </div>
          </div>

          <div className="comparison-card">
            <h4>Render Pipeline</h4>
            <p>2× A10G for 4 hours</p>
            <div className="comparison-prices">
              <div className="comp-tier">
                <span className="tier-label">Economy</span>
                <span className="tier-price">{formatPrice(88 * 2 * 4)}</span>
              </div>
              <div className="comp-tier featured">
                <span className="tier-label">Standard</span>
                <span className="tier-price">{formatPrice(96 * 2 * 4)}</span>
              </div>
              <div className="comp-tier">
                <span className="tier-label">Priority</span>
                <span className="tier-price">{formatPrice(108 * 2 * 4)}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="pricing-faq">
        <h2>Pricing FAQ</h2>
        <div className="faq-list">
          <div className="faq-item">
            <h4>How am I billed?</h4>
            <p>
              You're billed for actual GPU time used, rounded up to the nearest minute.
              If your job completes early, you only pay for the time used.
            </p>
          </div>
          <div className="faq-item">
            <h4>What's included in the tier pricing?</h4>
            <p>
              All tiers include compute time, network egress (up to 100GB), and basic
              support. Priority tier includes dedicated resources and fastest support.
            </p>
          </div>
          <div className="faq-item">
            <h4>Can I switch tiers mid-job?</h4>
            <p>
              No, the tier is locked when you submit the job. However, you can cancel
              and resubmit at a different tier if needed.
            </p>
          </div>
          <div className="faq-item">
            <h4>What happens if my job fails?</h4>
            <p>
              Failed jobs are only billed for actual GPU time consumed before failure.
              Priority tier includes automatic retries on infrastructure failures.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pricing-cta">
        <h2>Ready to get started?</h2>
        <p>Submit your first compute job and only pay for what you use.</p>
        <button className="btn-primary" onClick={() => openConfigModal()}>
          + New Compute Job
        </button>
      </section>

      {/* Last Updated */}
      <footer className="pricing-footer">
        <span>Prices last updated: {new Date(pricing.lastUpdated).toLocaleDateString()}</span>
      </footer>
    </div>
  );
}
