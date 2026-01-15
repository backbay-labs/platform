"use client";

import { HUDProgressRing } from "@oos/ui";

type Props = { value: number; label?: string };

export function HUDRing({ value, label = "Readiness" }: Props) {
  return (
    <HUDProgressRing
      value={value}
      size={160}
      theme="rainbow"
      showValue={true}
      label={label}
    />
  );
}
