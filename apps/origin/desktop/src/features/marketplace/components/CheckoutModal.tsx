/**
 * CheckoutModal - Modal for completing purchases
 *
 * Integrates with Stripe Elements for secure card payments.
 * USDC payments show a payment address for manual transfer.
 */

import { useState, useCallback } from "react";
import { useMarketplace } from "../MarketplaceContext";
import { StripeProvider } from "../StripeProvider";
import { StripePaymentForm } from "./StripePaymentForm";
import type { PaymentMethod } from "../types";

interface CheckoutModalProps {
  onClose: () => void;
  onComplete: () => void;
}

export function CheckoutModal({ onClose, onComplete }: CheckoutModalProps) {
  const {
    state,
    formatPrice,
    startCheckout,
    completeCheckout,
    removeFromCart,
  } = useMarketplace();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("stripe");
  const [step, setStep] = useState<"cart" | "payment" | "processing" | "success">("cart");
  const [error, setError] = useState<string | null>(null);

  const { cart, checkoutSession, loading } = state;

  const handleStartCheckout = useCallback(async () => {
    setError(null);
    try {
      await startCheckout(paymentMethod);
      setStep("payment");
    } catch (err) {
      setError(String(err));
    }
  }, [paymentMethod, startCheckout]);

  const handleCompletePayment = useCallback(async () => {
    setError(null);
    setStep("processing");
    try {
      await completeCheckout();
      setStep("success");
      // Auto-close after success animation
      setTimeout(() => {
        onComplete();
      }, 2000);
    } catch (err) {
      setError(String(err));
      setStep("payment");
    }
  }, [completeCheckout, onComplete]);

  const handleRemoveItem = useCallback(async (itemId: string) => {
    await removeFromCart(itemId);
    // If cart is now empty, close modal
    if (cart.items.length <= 1) {
      onClose();
    }
  }, [removeFromCart, cart.items.length, onClose]);

  // Empty cart
  if (cart.items.length === 0 && step !== "success") {
    return (
      <div className="checkout-modal-overlay" onClick={onClose}>
        <div className="checkout-modal" onClick={(e) => e.stopPropagation()}>
          <div className="checkout-header">
            <h2>Your Cart</h2>
            <button className="close-btn" onClick={onClose}>x</button>
          </div>
          <div className="checkout-empty">
            <p>Your cart is empty</p>
            <button className="browse-btn" onClick={onClose}>
              Browse Marketplace
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-modal-overlay" onClick={onClose}>
      <div className="checkout-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="checkout-header">
          <h2>
            {step === "cart" && "Your Cart"}
            {step === "payment" && "Payment"}
            {step === "processing" && "Processing..."}
            {step === "success" && "Purchase Complete!"}
          </h2>
          {step !== "processing" && step !== "success" && (
            <button className="close-btn" onClick={onClose}>x</button>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="checkout-error">
            <p>{error}</p>
            <button onClick={() => setError(null)}>Dismiss</button>
          </div>
        )}

        {/* Cart Step */}
        {step === "cart" && (
          <>
            <div className="checkout-items">
              {cart.items.map((cartItem) => (
                <div key={cartItem.item.id} className="checkout-item">
                  <img
                    src={cartItem.item.previewImageUrl}
                    alt={cartItem.item.name}
                    className="item-thumbnail"
                  />
                  <div className="item-info">
                    <h4>{cartItem.item.name}</h4>
                    <span className="item-type">{cartItem.item.type}</span>
                    <span className="item-creator">by {cartItem.item.creator.username}</span>
                  </div>
                  <div className="item-price">
                    {formatPrice(cartItem.item.pricing.priceUsdCents)}
                  </div>
                  <button
                    className="remove-btn"
                    onClick={() => handleRemoveItem(cartItem.item.id)}
                    disabled={loading.cart}
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <div className="checkout-summary">
              <div className="summary-row">
                <span>Subtotal</span>
                <span>{formatPrice(cart.subtotalCents)}</span>
              </div>
              <div className="summary-row total">
                <span>Total</span>
                <span>{formatPrice(cart.totalCents)}</span>
              </div>
            </div>

            <div className="checkout-payment-select">
              <h4>Payment Method</h4>
              <div className="payment-options">
                <label className={`payment-option ${paymentMethod === "stripe" ? "selected" : ""}`}>
                  <input
                    type="radio"
                    name="payment"
                    value="stripe"
                    checked={paymentMethod === "stripe"}
                    onChange={() => setPaymentMethod("stripe")}
                  />
                  <div className="option-content">
                    <span className="option-icon">$</span>
                    <span className="option-label">Card (USD)</span>
                  </div>
                </label>
                <label className={`payment-option ${paymentMethod === "usdc" ? "selected" : ""}`}>
                  <input
                    type="radio"
                    name="payment"
                    value="usdc"
                    checked={paymentMethod === "usdc"}
                    onChange={() => setPaymentMethod("usdc")}
                  />
                  <div className="option-content">
                    <span className="option-icon">U</span>
                    <span className="option-label">USDC</span>
                  </div>
                </label>
              </div>
            </div>

            <div className="checkout-actions">
              <button className="cancel-btn" onClick={onClose}>
                Continue Shopping
              </button>
              <button
                className="checkout-btn"
                onClick={handleStartCheckout}
                disabled={loading.checkout}
              >
                {loading.checkout ? "..." : `Pay ${formatPrice(cart.totalCents)}`}
              </button>
            </div>
          </>
        )}

        {/* Payment Step */}
        {step === "payment" && checkoutSession && (
          <>
            <div className="payment-form">
              {paymentMethod === "stripe" ? (
                <StripeProvider>
                  <StripePaymentForm
                    amount={cart.totalCents}
                    onSuccess={async (paymentMethodId) => {
                      console.log("Stripe payment method:", paymentMethodId);
                      await handleCompletePayment();
                    }}
                    onError={(err) => setError(err)}
                    disabled={loading.checkout}
                  />
                </StripeProvider>
              ) : (
                <div className="usdc-payment">
                  <div className="payment-info">
                    <p>Pay with USDC</p>
                    <div className="usdc-address">
                      <span className="label">Send to:</span>
                      <code>{checkoutSession.usdcPaymentAddress}</code>
                    </div>
                    <div className="usdc-amount">
                      <span className="label">Amount:</span>
                      <span className="amount">
                        {(cart.totalCents / 100).toFixed(2)} USDC
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Show summary and actions for USDC only - Stripe form has its own */}
            {paymentMethod === "usdc" && (
              <>
                <div className="checkout-summary compact">
                  <div className="summary-row total">
                    <span>Total</span>
                    <span>{formatPrice(cart.totalCents)}</span>
                  </div>
                </div>

                <div className="checkout-actions">
                  <button className="back-btn" onClick={() => setStep("cart")}>
                    Back
                  </button>
                  <button
                    className="pay-btn"
                    onClick={handleCompletePayment}
                    disabled={loading.checkout}
                  >
                    {loading.checkout ? "Processing..." : "I've Sent Payment"}
                  </button>
                </div>
              </>
            )}

            {/* Back button for Stripe - form handles pay button */}
            {paymentMethod === "stripe" && (
              <div className="checkout-actions stripe-actions">
                <button className="back-btn" onClick={() => setStep("cart")}>
                  Back to Cart
                </button>
              </div>
            )}
          </>
        )}

        {/* Processing Step */}
        {step === "processing" && (
          <div className="checkout-processing">
            <div className="spinner"></div>
            <p>Processing your payment...</p>
            <p className="sub">Please don't close this window</p>
          </div>
        )}

        {/* Success Step */}
        {step === "success" && (
          <div className="checkout-success">
            <div className="success-icon">+</div>
            <h3>Purchase Complete!</h3>
            <p>Your items are ready to install in your Realm</p>
            <div className="success-items">
              {state.purchases.slice(-cart.items.length).map((purchase) => (
                <div key={purchase.id} className="success-item">
                  <span>{purchase.item.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
