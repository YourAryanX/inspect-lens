import type { ActivationKeyMode } from './types';

export type InspectorState = 'IDLE' | 'ARMED' | 'ACTIVE';

export type ResolvedModifier = 'ctrl' | 'meta' | 'alt';

export interface PointerModifierState {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
}

export interface StateMachineSnapshot {
  state: InspectorState;
  stickyActive: boolean;
  activeGestureId: number | null;
  gestureExpiresAt: number;
}

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift']);

export function resolveActivationModifier(
  mode: ActivationKeyMode,
  isMac: boolean,
): ResolvedModifier {
  if (mode === 'ctrl') return 'ctrl';
  if (mode === 'meta') return 'meta';
  if (mode === 'alt') return 'alt';
  return isMac ? 'meta' : 'ctrl';
}

export function isModifierPressed(
  mods: PointerModifierState,
  target: ResolvedModifier,
): boolean {
  if (target === 'ctrl') return mods.ctrlKey;
  if (target === 'meta') return mods.metaKey;
  return mods.altKey;
}

export function isOnlyTargetModifierKey(
  event: KeyEventLike,
  target: ResolvedModifier,
): boolean {
  if (target === 'ctrl') {
    return (
      event.key === 'Control' &&
      !event.metaKey &&
      !event.altKey
    );
  }
  if (target === 'meta') {
    return (
      event.key === 'Meta' &&
      !event.ctrlKey &&
      !event.altKey
    );
  }
  return event.key === 'Alt' && !event.ctrlKey && !event.metaKey;
}

/**
 * Pure activation state machine:
 * IDLE -> ARMED (activation key pressed alone) -> ACTIVE (pointer position known).
 * Chord keys (Ctrl+C, Ctrl+F, etc.) cancel ARMED -> IDLE immediately.
 * Pointer events' ctrlKey/metaKey/altKey act as source of truth.
 */
export class ActivationStateMachine {
  private state: InspectorState = 'IDLE';
  private stickyActive = false;
  private activeGestureId: number | null = null;
  private gestureExpiresAt = 0;
  private nextGestureId = 1;
  private readonly gestureTtlMs: number;

  constructor(gestureTtlMs = 500) {
    this.gestureTtlMs = gestureTtlMs;
  }

  getSnapshot(): StateMachineSnapshot {
    return {
      state: this.state,
      stickyActive: this.stickyActive,
      activeGestureId: this.activeGestureId,
      gestureExpiresAt: this.gestureExpiresAt,
    };
  }

  getState(): InspectorState {
    return this.state;
  }

  isSticky(): boolean {
    return this.stickyActive;
  }

  isActive(): boolean {
    return this.state === 'ACTIVE';
  }

  onKeyDown(event: KeyEventLike, targetModifier: ResolvedModifier): InspectorState {
    if (event.key === 'Escape') {
      return this.forceIdle();
    }

    if (this.stickyActive) {
      return this.state;
    }

    // If any non-modifier key is pressed (e.g. Ctrl+C, Ctrl+F, Ctrl+T), cancel to IDLE
    if (!MODIFIER_KEYS.has(event.key)) {
      if (this.state === 'ARMED' || this.state === 'ACTIVE') {
        return this.forceIdle();
      }
      return this.state;
    }

    // Shift alone doesn't arm; Shift+Ctrl while active is allowed for multi-select
    if (event.key === 'Shift') {
      return this.state;
    }

    if (this.state === 'IDLE' && isOnlyTargetModifierKey(event, targetModifier)) {
      this.state = 'ARMED';
      return this.state;
    }

    // If another modifier key (not Shift) is pressed while ARMED, cancel
    if (this.state === 'ARMED' && !isOnlyTargetModifierKey(event, targetModifier)) {
      return this.forceIdle();
    }

    return this.state;
  }

  onKeyUp(event: KeyEventLike, targetModifier: ResolvedModifier): InspectorState {
    if (this.stickyActive) {
      return this.state;
    }

    const releasedTarget =
      (targetModifier === 'ctrl' && event.key === 'Control') ||
      (targetModifier === 'meta' && event.key === 'Meta') ||
      (targetModifier === 'alt' && event.key === 'Alt');

    if (releasedTarget || !isModifierPressed(event, targetModifier)) {
      this.state = 'IDLE';
      this.stickyActive = false;
    }
    return this.state;
  }

  onPointerMove(
    mods: PointerModifierState,
    targetModifier: ResolvedModifier,
  ): InspectorState {
    if (this.stickyActive) {
      this.state = 'ACTIVE';
      return this.state;
    }

    if (isModifierPressed(mods, targetModifier)) {
      this.state = 'ACTIVE';
    } else if (this.state !== 'IDLE') {
      this.state = 'IDLE';
    }
    return this.state;
  }

  toggleSticky(): InspectorState {
    if (this.stickyActive && this.state === 'ACTIVE') {
      return this.forceIdle();
    }
    this.stickyActive = true;
    this.state = 'ACTIVE';
    return this.state;
  }

  forceIdle(): InspectorState {
    this.state = 'IDLE';
    this.stickyActive = false;
    return this.state;
  }

  beginGesture(nowMs: number): number {
    const id = this.nextGestureId++;
    this.activeGestureId = id;
    this.gestureExpiresAt = nowMs + this.gestureTtlMs;
    return id;
  }

  isGestureSuppressed(nowMs: number): boolean {
    if (this.activeGestureId === null) return false;
    if (nowMs <= this.gestureExpiresAt) return true;
    this.activeGestureId = null;
    this.gestureExpiresAt = 0;
    return false;
  }

  clearGesture(): void {
    this.activeGestureId = null;
    this.gestureExpiresAt = 0;
  }
}
