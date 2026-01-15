/**
 * StripePaymentForm - Card payment form using Stripe Elements
 *
 * Uses CardElement for a simple, secure card input.
 * In a real implementation, this would connect to a backend
 * to create PaymentIntents.
 */

import { useState, useCallback } from "react";
import {
  CardElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import type { StripeCardElementChangeEvent } from "@stripe/stripe-js";

interface StripePaymentFormProps {
  amount: number; // In cents
  onSuccess: (paymentMethodId: string) => void;
  onError: (error: string) => void;
  disabled?: boolean;
}

const CARD_ELEMENT_OPTIONS = {
  style: {
    base: {
      fontSize: "14px",
      color: "#ffffff",
      fontFamily: "Geist, system-ui, sans-serif",
      "::placeholder": {
        color: "#6b6b6b",
      },
      iconColor: "#c9a227",
    },
    invalid: {
      color: "#ff6b6b",
      iconColor: "#ff6b6b",
    },
  },
  hidePostalCode: true,
};

export function StripePaymentForm({
  amount,
  onSuccess,
  onError,
  disabled,
}: StripePaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [cardComplete, setCardComplete] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const handleCardChange = useCallback((event: StripeCardElementChangeEvent) => {
    setCardComplete(event.complete);
    setCardError(event.error?.message || null);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!stripe || !elements) {
      onError("Payment system not ready");
      return;
    }

    const cardElement = elements.getElement(CardElement);
    if (!cardElement) {
      onError("Card element not found");
      return;
    }

    setProcessing(true);

    try {
      // Create a payment method from the card details
      const { error, paymentMethod } = await stripe.createPaymentMethod({
        type: "card",
        card: cardElement,
      });

      if (error) {
        setCardError(error.message || "Payment failed");
        onError(error.message || "Payment failed");
        return;
      }

      if (paymentMethod) {
        // In a real implementation, you would:
        // 1. Send paymentMethod.id to your backend
        // 2. Backend creates PaymentIntent with the amount
        // 3. Backend confirms the payment
        // 4. Return success/failure

        // For MVP, we simulate success after a delay
        await new Promise((r) => setTimeout(r, 1500));
        onSuccess(paymentMethod.id);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Payment failed";
      setCardError(message);
      onError(message);
    } finally {
      setProcessing(false);
    }
  }, [stripe, elements, onSuccess, onError]);

  const isDisabled = disabled || !stripe || !cardComplete || processing;

  return (
    <div className="stripe-payment-form">
      <div className="card-element-container">
        <label className="card-label">Card Details</label>
        <div className="card-element-wrapper">
          <CardElement
            options={CARD_ELEMENT_OPTIONS}
            onChange={handleCardChange}
          />
        </div>
        {cardError && <p className="card-error">{cardError}</p>}
      </div>

      <div className="payment-summary">
        <div className="summary-row">
          <span>Total</span>
          <span className="amount">${(amount / 100).toFixed(2)}</span>
        </div>
      </div>

      <button
        className="pay-btn stripe-pay-btn"
        onClick={handleSubmit}
        disabled={isDisabled}
      >
        {processing ? (
          <>
            <span className="spinner small"></span>
            Processing...
          </>
        ) : (
          `Pay $${(amount / 100).toFixed(2)}`
        )}
      </button>

      <p className="stripe-disclaimer">
        Secured by Stripe. Your card details are encrypted.
      </p>
    </div>
  );
}
