"use client";

import { useReducedMotion } from "framer-motion";
import { cn } from "../../../lib/utils";
import { getPerformanceConfig } from "../shared/performance";
import { WeatherLayer } from "../WeatherLayer";
import type { WeatherLayerProps } from "../WeatherLayer";
import { FogLayer } from "../FogLayer";
import type { FogLayerProps } from "../FogLayer";
import { VolumetricLight } from "../VolumetricLight";
import type { VolumetricLightProps } from "../VolumetricLight";
import { AuroraLayer } from "../AuroraLayer";
import type { AuroraLayerProps } from "../AuroraLayer";
import { ENVIRONMENT_PRESETS, type EnvironmentPreset } from "./presets";

export interface EnvironmentLayerProps {
  preset: EnvironmentPreset;
  enabled?: boolean;
  intensity?: number;
  className?: string;
  style?: React.CSSProperties;
  weatherOverride?: Partial<Omit<WeatherLayerProps, "enabled" | "className" | "style">>;
  fogOverride?: Partial<Omit<FogLayerProps, "enabled" | "className" | "style">>;
  lightOverride?: Partial<Omit<VolumetricLightProps, "enabled" | "className" | "style">>;
  skyOverride?: Partial<Omit<AuroraLayerProps, "enabled" | "className" | "style">>;
}

export function EnvironmentLayer({
  preset,
  enabled = true,
  intensity = 1,
  className,
  style,
  weatherOverride,
  fogOverride,
  lightOverride,
  skyOverride,
}: EnvironmentLayerProps) {
  const reducedMotion = useReducedMotion();
  const perfConfig = getPerformanceConfig();

  if (!enabled || reducedMotion || perfConfig.tier === "minimal") {
    return null;
  }

  const config = ENVIRONMENT_PRESETS[preset];

  return (
    <div
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={style}
      aria-hidden="true"
    >
      {config.sky && (
        <AuroraLayer
          {...config.sky}
          intensity={(config.sky.intensity ?? 1) * intensity}
          {...skyOverride}
        />
      )}
      {config.fog && (
        <FogLayer
          {...config.fog}
          intensity={(config.fog.intensity ?? 1) * intensity}
          {...fogOverride}
        />
      )}
      {config.light && (
        <VolumetricLight
          {...config.light}
          intensity={(config.light.intensity ?? 1) * intensity}
          {...lightOverride}
        />
      )}
      {config.weather && (
        <WeatherLayer
          {...config.weather}
          intensity={(config.weather.intensity ?? 1) * intensity}
          {...weatherOverride}
        />
      )}
    </div>
  );
}
