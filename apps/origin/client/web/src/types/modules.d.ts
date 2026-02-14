/* eslint-disable @typescript-eslint/no-explicit-any */
declare module "@backbay/glia" {
  import type { ComponentType } from "react";

  export type UiThemeId = string;
  export const UiThemeProvider: ComponentType<any>;
  export const GlowButton: ComponentType<any>;
  export const BentoGrid: ComponentType<any>;
  export const GlitchText: ComponentType<any>;
  export const HUDProgressRing: ComponentType<any>;
  export const KPIStat: ComponentType<any>;
  export const PixelCanvas: ComponentType<any>;
  export const StatBadge: ComponentType<any>;
  export function useUiTheme(): any;
}

declare module "@backbay/glia-three" {
  import type { ComponentType } from "react";
  export const Graph3D: ComponentType<any>;
}
