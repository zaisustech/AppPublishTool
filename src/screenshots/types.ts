/** A screen's render result, written back into its manifest entry — no separate telemetry file. */
export interface RenderedInfo {
  /** Workspace-relative path (never absolute) to the rendered PNG. */
  path: string;
  /** The template actually used (the screen's own override, or the manifest default, at render time). */
  template: string;
  /** True if the rendered DOM reported the copy overflowing its container. */
  textOverflow: boolean;
  /** How much the source screenshot was scaled up to fill its slot; >1.5 tends to look soft. Absent if unmeasured. */
  sourceUpscaleFactor?: number;
}

export interface ScreenEntry {
  source: string;
  feature: string;
  headline: string;
  subheadline: string;
  /** Additional screenshots beyond `source`, for multi-image templates (e.g. two-phones). */
  sources?: string[];
  /** Overrides the manifest's default template for this one screen — lets a set mix templates for visual variety. */
  template?: string;
  badge?: string;
  statusTime?: string;
  bezelRotation?: number | string;
  screenshotFit?: string;
  screenshotPosition?: string;
  showStatusBar?: boolean;
  showSignal?: boolean;
  showBattery?: boolean;
  showDynamicIsland?: boolean;
  /**
   * Background gradient override for this screen, as a [start, end] CSS
   * color pair (any valid CSS color: hex, hsl(), rgb(), named color). If
   * omitted, `screenshots plan` fills in a randomized pair suited to the
   * resolved template's light/dark theme.
   */
  gradientColors?: [string, string];
  /** Present once `screenshots render` has produced this screen; absent before then or if it failed. */
  rendered?: RenderedInfo;
}

export interface ScreenshotManifest {
  /** Default template used by any screen that doesn't set its own `template`. */
  template: string;
  screens: ScreenEntry[];
}

/** Resolves the effective template for one screen: its own override, else the manifest default. */
export function resolveScreenTemplate(
  manifest: Pick<ScreenshotManifest, "template">,
  screen: Pick<ScreenEntry, "template">
): TemplateDefinition | undefined {
  return findTemplate(screen.template ?? manifest.template);
}

export type TemplateId = "bold-hero" | "clean-minimal" | "hero-phone" | "two-phones" | "ipad-hero";

export type DeviceSize = "6.5" | "ipad";

export interface DeviceDimensions {
  width: number;
  height: number;
  ascDeviceType: string;
}

export const DEVICE_SIZES: Record<DeviceSize, DeviceDimensions> = {
  "6.5": { width: 1242, height: 2688, ascDeviceType: "IPHONE_65" },
  "ipad": { width: 2048, height: 2732, ascDeviceType: "IPAD_PRO_3GEN_129" },
};

export const DEFAULT_DEVICE: DeviceSize = "6.5";

export interface TemplateDefinition {
  id: TemplateId;
  file: string;
  canvasWidth: number;
  canvasHeight: number;
  /** CSS selector for the element the renderer screenshots (its root poster/artboard). */
  posterSelector: string;
  /** Number of screenshots this template expects (`source` plus `sources`). */
  screenshotSlots: number;
  /** Whether this template's default background/text pairing is light or dark — used to pick a randomized gradient that won't clash. */
  theme: "light" | "dark";
}

export const TEMPLATE_REGISTRY: TemplateDefinition[] = [
  {
    id: "bold-hero",
    file: "bold-hero/template.html",
    canvasWidth: 1290,
    canvasHeight: 2796,
    posterSelector: ".poster",
    screenshotSlots: 1,
    theme: "light",
  },
  {
    id: "clean-minimal",
    file: "clean-minimal/template.html",
    canvasWidth: 1290,
    canvasHeight: 2796,
    posterSelector: ".poster",
    screenshotSlots: 1,
    theme: "light",
  },
  {
    id: "hero-phone",
    file: "hero-phone/template.html",
    canvasWidth: 430,
    canvasHeight: 932,
    posterSelector: ".artboard",
    screenshotSlots: 1,
    theme: "dark",
  },
  {
    id: "two-phones",
    file: "two-phones/template.html",
    canvasWidth: 430,
    canvasHeight: 932,
    posterSelector: ".artboard",
    screenshotSlots: 2,
    theme: "light",
  },
  {
    id: "ipad-hero",
    file: "ipad-hero/template.html",
    canvasWidth: 2048,
    canvasHeight: 2732,
    posterSelector: ".poster",
    screenshotSlots: 1,
    theme: "light",
  },
];

export function findTemplate(id: string): TemplateDefinition | undefined {
  return TEMPLATE_REGISTRY.find((t) => t.id === id);
}
