import React from "react";
import { Button as BaseButton } from "@backbay/bb-ui";
import { cn } from "@/lib/utils";

type BaseButtonVariant = React.ComponentProps<typeof BaseButton>["variant"];

interface ButtonProps extends React.ComponentProps<typeof BaseButton> {
  children?: React.ReactNode;
  variant?: "default" | "primary" | "outline" | "ghost" | "destructive";
}

/**
 * Desktop app Button - wraps `@backbay/bb-ui` Button with legacy variant mapping
 *
 * Legacy mapping:
 * - 'primary' → `@backbay/bb-ui` 'default' (filled primary color)
 * - 'default' → `@backbay/bb-ui` 'outline' (outlined)
 */
export function Button({ variant = "default", className, ...props }: ButtonProps) {
  // Map legacy 'primary' to `@backbay/bb-ui` 'default' (filled primary color)
  // Map legacy 'default' to `@backbay/bb-ui` 'outline' (outlined)
  const mappedVariant: BaseButtonVariant =
    variant === "primary" ? "default" : variant === "default" ? "outline" : variant;

  return <BaseButton variant={mappedVariant} className={cn(className)} {...props} />;
}
