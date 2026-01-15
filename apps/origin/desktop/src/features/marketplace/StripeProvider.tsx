/**
 * StripeProvider - Stripe Elements wrapper for marketplace checkout
 *
 * Uses Stripe test mode for development. In production, the publishable key
 * would come from environment variables.
 */

import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements } from "@stripe/react-stripe-js";
import { type ReactNode, useState, useEffect } from "react";

// Stripe test publishable key - safe to expose
// In production, this should come from environment/config
const STRIPE_TEST_PUBLISHABLE_KEY = "pk_test_TYooMQauvdEDq54NiTphI7jx";

let stripePromise: Promise<Stripe | null> | null = null;

function getStripe() {
  if (!stripePromise) {
    stripePromise = loadStripe(STRIPE_TEST_PUBLISHABLE_KEY);
  }
  return stripePromise;
}

interface StripeProviderProps {
  children: ReactNode;
  clientSecret?: string;
}

/**
 * Wraps children with Stripe Elements context
 *
 * If clientSecret is provided, uses Payment Element mode
 * Otherwise, uses basic Card Element mode
 */
export function StripeProvider({ children, clientSecret }: StripeProviderProps) {
  const [stripe, setStripe] = useState<Stripe | null>(null);

  useEffect(() => {
    getStripe().then(setStripe);
  }, []);

  if (!stripe) {
    return <div className="stripe-loading">Loading payment system...</div>;
  }

  const options = clientSecret
    ? {
        clientSecret,
        appearance: {
          theme: "night" as const,
          variables: {
            colorPrimary: "#c9a227",
            colorBackground: "#1a1a1a",
            colorText: "#ffffff",
            colorDanger: "#ff6b6b",
            fontFamily: "Geist, system-ui, sans-serif",
            borderRadius: "8px",
          },
        },
      }
    : undefined;

  return (
    <Elements stripe={stripe} options={options}>
      {children}
    </Elements>
  );
}

export { getStripe };
