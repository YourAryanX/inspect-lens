import { describe, expect, it } from 'vitest';
import {
  ActivationStateMachine,
  resolveActivationModifier,
} from '../../src/core/state-machine';

describe('ActivationStateMachine', () => {
  it('resolves default modifier by platform', () => {
    expect(resolveActivationModifier('auto', false)).toBe('ctrl');
    expect(resolveActivationModifier('auto', true)).toBe('meta');
    expect(resolveActivationModifier('ctrl', true)).toBe('ctrl');
    expect(resolveActivationModifier('meta', false)).toBe('meta');
  });

  it('transitions IDLE -> ARMED -> ACTIVE on lone Ctrl + pointer move, then IDLE on release', () => {
    const sm = new ActivationStateMachine(500);
    expect(sm.getState()).toBe('IDLE');

    sm.onKeyDown(
      { key: 'Control', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
      'ctrl',
    );
    expect(sm.getState()).toBe('ARMED');

    sm.onPointerMove(
      { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
      'ctrl',
    );
    expect(sm.getState()).toBe('ACTIVE');

    sm.onKeyUp(
      { key: 'Control', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
      'ctrl',
    );
    expect(sm.getState()).toBe('IDLE');
  });

  it('cancels ARMED -> IDLE on chord keys like Ctrl+C, Ctrl+F, Ctrl+T', () => {
    for (const key of ['c', 'f', 't', 'v']) {
      const sm = new ActivationStateMachine(500);
      sm.onKeyDown(
        { key: 'Control', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        'ctrl',
      );
      expect(sm.getState()).toBe('ARMED');

      sm.onKeyDown(
        { key, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        'ctrl',
      );
      expect(sm.getState()).toBe('IDLE');
    }
  });

  it('forces IDLE on Escape', () => {
    const sm = new ActivationStateMachine(500);
    sm.toggleSticky();
    expect(sm.getState()).toBe('ACTIVE');
    expect(sm.isSticky()).toBe(true);

    sm.onKeyDown(
      { key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
      'ctrl',
    );
    expect(sm.getState()).toBe('IDLE');
    expect(sm.isSticky()).toBe(false);
  });

  it('tracks gesture suppression for 500ms even if key is released mid-click', () => {
    const sm = new ActivationStateMachine(500);
    sm.beginGesture(1000);
    expect(sm.isGestureSuppressed(1200)).toBe(true);
    expect(sm.isGestureSuppressed(1500)).toBe(true);
    expect(sm.isGestureSuppressed(1501)).toBe(false);
  });
});
