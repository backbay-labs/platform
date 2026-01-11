import React from "react";
import { cn } from "@/lib/utils";

type PanelProps = React.HTMLAttributes<HTMLDivElement> & {
  children: React.ReactNode;
};

/**
 * Panel container component with Tailwind styling
 */
export function Panel({ children, className, style, ...props }: PanelProps) {
  return (
    <div
      {...props}
      style={{ backgroundColor: "var(--card-bg)", ...style }}
      className={cn(
        "border border-border rounded-2xl overflow-hidden",
        className
      )}
    >
      {children}
    </div>
  );
}
