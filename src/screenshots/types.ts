export interface ScreenEntry {
  source: string;
  feature: string;
  headline: string;
  subheadline: string;
  /** Additional screenshots beyond `source`, for multi-image templates (e.g. two-phones). */
  sources?: string[];
  badge?: string;
  statusTime?: string;
  bezelRotation?: number | string;
  screenshotFit?: string;
  screenshotPosition?: string;
  showStatusBar?: boolean;
  showSignal?: boolean;
  showBattery?: boolean;
  showDynamicIsland?: boolean;
}

export interface ScreenshotManifest {
  template: string;
  screens: ScreenEntry[];
}

export type TemplateId = "bold-hero" | "clean-minimal" | "hero-phone" | "two-phones";

export interface TemplateDefinition {
  id: TemplateId;
  file: string;
  canvasWidth: number;
  canvasHeight: number;
  /** CSS selector for the element the renderer screenshots (its root poster/artboard). */
  posterSelector: string;
  /** Number of screenshots this template expects (`source` plus `sources`). */
  screenshotSlots: number;
}

export const TEMPLATE_REGISTRY: TemplateDefinition[] = [
  {
    id: "bold-hero",
    file: "bold-hero/template.html",
    canvasWidth: 1290,
    canvasHeight: 2796,
    posterSelector: ".poster",
    screenshotSlots: 1,
  },
  {
    id: "clean-minimal",
    file: "clean-minimal/template.html",
    canvasWidth: 1290,
    canvasHeight: 2796,
    posterSelector: ".poster",
    screenshotSlots: 1,
  },
  {
    id: "hero-phone",
    file: "hero-phone/template.html",
    canvasWidth: 430,
    canvasHeight: 932,
    posterSelector: ".artboard",
    screenshotSlots: 1,
  },
  {
    id: "two-phones",
    file: "two-phones/template.html",
    canvasWidth: 430,
    canvasHeight: 932,
    posterSelector: ".artboard",
    screenshotSlots: 2,
  },
];

export function findTemplate(id: string): TemplateDefinition | undefined {
  return TEMPLATE_REGISTRY.find((t) => t.id === id);
}
