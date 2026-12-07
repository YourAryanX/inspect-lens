import { TOOLTIPS, type TooltipEntry } from './tooltip-content';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initTooltips(): void {
  if (document.getElementById('hl-tooltip')) return;

  const tip = document.createElement('div');
  tip.id = 'hl-tooltip';
  tip.className = 'hl-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tip);

  let showTimer: number | null = null;
  let activeTrigger: HTMLElement | null = null;

  function hide(): void {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
    activeTrigger = null;
    tip.classList.remove('visible');
    tip.setAttribute('aria-hidden', 'true');
  }

  function positionTip(anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;

    let left = rect.left;
    let top = rect.bottom + gap;

    if (left + tipRect.width > vw - 10) {
      left = Math.max(10, vw - tipRect.width - 10);
    }
    if (left < 10) left = 10;

    if (top + tipRect.height > vh - 10) {
      top = rect.top - tipRect.height - gap;
    }
    if (top < 10) top = 10;

    tip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  function render(entry: TooltipEntry): void {
    const exampleHtml = entry.example
      ? `<div class="hl-tooltip-example">${escapeHtml(entry.example)}</div>`
      : '';
    tip.innerHTML = `
      <div class="hl-tooltip-head">
        <span class="hl-tooltip-badge">${escapeHtml(entry.badge)}</span>
        <strong class="hl-tooltip-title">${escapeHtml(entry.title)}</strong>
      </div>
      <div class="hl-tooltip-desc">${escapeHtml(entry.description)}</div>
      ${exampleHtml}
    `;
  }

  function showFor(trigger: HTMLElement, immediate = false): void {
    const id = trigger.getAttribute('data-tooltip-id');
    if (!id) return;
    const entry = TOOLTIPS[id];
    if (!entry) return;

    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }

    const delay = immediate ? 0 : 180;
    showTimer = window.setTimeout(() => {
      activeTrigger = trigger;
      render(entry);
      tip.setAttribute('aria-hidden', 'false');
      tip.classList.add('visible');
      positionTip(trigger);
    }, delay);
  }

  const triggers = document.querySelectorAll<HTMLElement>('[data-tooltip-id]');
  triggers.forEach((el) => {
    el.addEventListener('mouseenter', () => showFor(el, false));
    el.addEventListener('mouseleave', () => {
      if (activeTrigger === el || showTimer !== null) hide();
    });
    el.addEventListener('focusin', () => showFor(el, true));
    el.addEventListener('focusout', () => hide());
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  window.addEventListener('scroll', hide, { passive: true, capture: true });
}
