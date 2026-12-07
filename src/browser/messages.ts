import type { HistoryItem } from '../core/types';

export type ExtensionMessage =
  | { type: 'HOVERLENS_COPY_BACKGROUND'; text: string }
  | { type: 'HOVERLENS_ADD_HISTORY'; item: HistoryItem }
  | { type: 'HOVERLENS_TOGGLE_INSPECT' }
  | { type: 'HOVERLENS_OFFSCREEN_COPY'; text: string };
