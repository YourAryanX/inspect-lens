import type { HistoryItem } from '../core/types';

export type ExtensionMessage =
  | { type: 'INSPECTLENS_COPY_BACKGROUND'; text: string }
  | { type: 'INSPECTLENS_ADD_HISTORY'; item: HistoryItem }
  | { type: 'INSPECTLENS_TOGGLE_INSPECT' }
  | { type: 'INSPECTLENS_OFFSCREEN_COPY'; text: string };
