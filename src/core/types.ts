export type OutputFormat =
  | 'compact'
  | 'css'
  | 'xpath'
  | 'playwright'
  | 'detailed'
  | 'json';

export type ActivationKeyMode = 'auto' | 'ctrl' | 'meta' | 'alt';
export type ThemeMode = 'system' | 'light' | 'dark';
export type PopupPlacement =
  | 'auto'
  | 'top-right'
  | 'bottom-right'
  | 'top-left'
  | 'bottom-left';
export type HighlightStyle = 'outline-tint' | 'solid-outline' | 'subtle';
export type PopupDensity = 'compact' | 'comfortable';
export type MultiSelectKey = 'shift' | 'alt';
export type BatchFormat = 'compact' | 'detailed';
export type SelectorConfidence = 'stable' | 'moderate' | 'fragile';
export type TokenOptimizationLevel = 'high' | 'medium' | 'low';

export interface InspectLensSettings {
  enabled: boolean;
  activationKey: ActivationKeyMode;
  toggleShortcut: string;
  copyCurrentShortcut: string;
  toggleDetailsShortcut: string;
  defaultFormat: OutputFormat;
  tokenOptimization: TokenOptimizationLevel;
  allowWebsiteInteraction: boolean;
  theme: ThemeMode;
  popupPlacement: PopupPlacement;
  highlightStyle: HighlightStyle;
  popupDensity: PopupDensity;
  includeParentContext: boolean;
  showMeasurements: boolean;
  multiSelectEnabled: boolean;
  multiSelectKey: MultiSelectKey;
  batchFormat: BatchFormat;
  autoClearMultiSelect: boolean;
  showTokenEstimate: boolean;
  testIdAttributes: string[];
  attributeAllowList: string[];
  attributeDenyList: string[];
  historyEnabled: boolean;
  disabledOrigins: string[];
}

export const DEFAULT_SETTINGS: InspectLensSettings = {
  enabled: true,
  activationKey: 'auto',
  toggleShortcut: 'Alt+Shift+H',
  copyCurrentShortcut: 'Alt+Shift+C',
  toggleDetailsShortcut: 'Alt+Shift+D',
  defaultFormat: 'compact',
  tokenOptimization: 'medium',
  allowWebsiteInteraction: false,
  theme: 'system',
  popupPlacement: 'auto',
  highlightStyle: 'outline-tint',
  popupDensity: 'compact',
  includeParentContext: false,
  showMeasurements: false,
  multiSelectEnabled: true,
  multiSelectKey: 'shift',
  batchFormat: 'compact',
  autoClearMultiSelect: false,
  showTokenEstimate: true,
  testIdAttributes: ['data-testid', 'data-test', 'data-cy'],
  attributeAllowList: [],
  attributeDenyList: [],
  historyEnabled: true,
  disabledOrigins: [],
};

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SelectorCandidate {
  selector: string;
  confidence: SelectorConfidence;
  reason: string;
  unique: boolean;
  matchCount: number;
}

export interface SelectorResult {
  css: string;
  confidence: SelectorConfidence;
  unique: boolean;
  reason: string;
  xpath: string;
  xpathNote?: string;
  playwright: string;
  shadowHostChain: string[];
  inShadowDom: boolean;
  inClosedShadowDom: boolean;
}

export interface AttributeEntry {
  name: string;
  value: string;
}

export interface ElementSnapshot {
  tag: string;
  accessibleName: string;
  role: string;
  explicitRole: string;
  implicitRole: string;
  id: string;
  classes: string[];
  stableClasses: string[];
  text: string;
  href: string;
  src: string;
  alt: string;
  inputType: string;
  inputName: string;
  inputPlaceholder: string;
  inputState: string[];
  imageInfo?: {
    renderedWidth: number;
    renderedHeight: number;
    naturalWidth: number;
    naturalHeight: number;
    parentTag: string;
  };
  attributes: AttributeEntry[];
  selectors: SelectorResult;
  hierarchy: string;
  parentContext: string[];
  frameLabel: string;
  shadowLabel: string;
  notes: string[];
  rect: RectBox;
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  origin: string;
  format: OutputFormat;
  output: string;
  tag: string;
  label: string;
  selector: string;
  tokenEstimate: number;
}

export interface MultiSelectItem {
  id: string;
  snapshot: ElementSnapshot;
  compact: string;
  detailed: string;
  label: string;
  selector: string;
}
