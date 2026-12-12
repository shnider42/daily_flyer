import {esc, icon} from './ui.mjs';

// Use this for any native modal, including ordinary app dialogs. Some browsers
// send Tab to browser chrome after the last control despite dialog inertness.
export function containDialogFocus(event, modal) {
  if (event.key !== 'Tab' || !modal?.open || !modal.ownerDocument) return false;
  const document = modal.ownerDocument, window = document.defaultView;
  const focusable = [...modal.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter(node => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length > 0
      && window?.getComputedStyle?.(node)?.visibility !== 'hidden');
  event.preventDefault();
  event.stopPropagation();
  if (!focusable.length) {
    (modal.querySelector('[tabindex="-1"]') || modal).focus();
    return true;
  }
  const current = focusable.indexOf(document.activeElement);
  const next = current < 0 ? (event.shiftKey ? focusable.length - 1 : 0)
    : (current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
  focusable[next].focus();
  return true;
}

// The welcome and tour know about presentation only. Callers own authentication,
// navigation and budget data, so this component can be reused by another DFE app.
export function createOnboarding({
  document, window, storage, storageKey = 'dfe.moneyboard.welcome.v1',
  appName = 'Budgetboard',
  welcomeTitle = 'Where would you like to start?',
  welcomeDescription = 'The board behind this window is a fictional example. Explore it freely, or start with a quick tour.',
  onChoice = () => {}, onNavigate = () => {},
  steps = [], fallbackFocus = '#main'
}) {
  let remembered = false, kind = null, stepIndex = 0, outsideClicks = 0;
  let pointerStartedOutside = false, previousFocus = null, generation = 0;
  let frame = null, followupFrame = null, scrollOnUpdate = false;
  const modal = document.createElement('dialog');
  modal.className = 'onboarding-modal';
  modal.setAttribute('aria-labelledby', 'onboarding-title');
  modal.setAttribute('aria-describedby', 'onboarding-description');
  document.body.appendChild(modal);

  const seen = () => {
    try { remembered = remembered || storage?.getItem(storageKey) === '1'; } catch {}
    return remembered;
  };
  const remember = () => {
    remembered = true;
    try { storage?.setItem(storageKey, '1'); } catch {}
  };
  const focusFallback = () => document.querySelector(fallbackFocus);
  const value = text => typeof text === 'function' ? text() : text;
  const cancelFrames = () => {
    if (frame !== null) window.cancelAnimationFrame?.(frame);
    if (followupFrame !== null) window.cancelAnimationFrame?.(followupFrame);
    frame = followupFrame = null;
  };
  const requestFrame = fn => window.requestAnimationFrame ? window.requestAnimationFrame(fn) : window.setTimeout(fn, 0);

  function close({restoreFocus = true, markSeen = false} = {}) {
    if (markSeen) remember();
    generation++;
    cancelFrames();
    kind = null; outsideClicks = 0; pointerStartedOutside = false;
    const returnTo = previousFocus;
    previousFocus = null;
    if (modal.open) modal.close();
    modal.innerHTML = '';
    modal.removeAttribute('data-step');
    document.body.classList.remove('onboarding-open');
    if (restoreFocus) {
      const target = returnTo?.isConnected && returnTo !== document.body ? returnTo : focusFallback();
      target?.focus?.({preventScroll: true});
    }
  }

  function open(type) {
    const anotherDialog = [...document.querySelectorAll('dialog[open]')].some(node => node !== modal);
    if (anotherDialog) return false;
    if (!kind) previousFocus = document.activeElement;
    kind = type; outsideClicks = 0;
    modal.className = type === 'tour' ? 'onboarding-modal onboarding-tour' : 'onboarding-modal onboarding-welcome card';
    document.body.classList.add('onboarding-open');
    if (!modal.open) modal.showModal();
    return true;
  }

  function openWelcome({emailReady = false} = {}) {
    if (kind === 'tour') close({restoreFocus: false});
    const signInLabel = emailReady ? 'Sign in or create an account' : 'Sign in';
    const signInCopy = emailReady ? 'Open a budget with your own numbers.' : 'Open your budget with an existing account.';
    modal.innerHTML = `<div class="onboarding-heading"><span class="chapter-label">${esc(appName)} · Getting started</span><button type="button" class="icon-btn" data-onboarding-action="close" aria-label="Close welcome">${icon('close')}</button></div>
      <h2 id="onboarding-title" tabindex="-1">${esc(welcomeTitle)}</h2>
      <p id="onboarding-description" class="onboarding-intro">${esc(welcomeDescription)}</p>
      <div class="onboarding-choices">
        ${choice('signin', 'lock', signInLabel, signInCopy)}
        ${choice('tutorial', 'book', 'Show me around', 'A short tour through the real dashboard.')}
        ${choice('example', 'grid', 'Explore the example', 'Try the board at your own pace. No account needed.')}
      </div>
      <p class="onboarding-dismiss-hint" id="onboarding-dismiss-hint" role="status" aria-live="polite">You can close this with ×, Escape, or two clicks outside.</p>`;
    if (!open('welcome')) { close({restoreFocus: false}); return false; }
    modal.querySelector('#onboarding-title')?.focus({preventScroll: true});
    return true;
  }

  function choice(action, symbol, title, description) {
    return `<button type="button" class="onboarding-choice" data-onboarding-action="${action}"><span class="onboarding-choice-icon">${icon(symbol, 22)}</span><span><strong>${esc(title)}</strong><small>${esc(description)}</small></span>${icon('arrow', 18)}</button>`;
  }

  function activeTarget() {
    const target = steps[stepIndex]?.target;
    try { return typeof target === 'function' ? target(document, window) : target ? document.querySelector(target) : null; } catch { return null; }
  }

  function positionTour() {
    if (kind !== 'tour' || !modal.open) return;
    const coach = modal.querySelector('.onboarding-coach'), ring = modal.querySelector('.onboarding-spotlight');
    if (!coach || !ring) return;
    const target = activeTarget();
    const viewport = window.visualViewport;
    const width = viewport?.width || window.innerWidth;
    const height = viewport?.height || window.innerHeight;
    const offsetX = viewport?.offsetLeft || 0, offsetY = viewport?.offsetTop || 0;
    const inset = 12;
    coach.style.left = `${offsetX + inset}px`;
    coach.style.top = '';
    coach.style.bottom = `${Math.max(12, window.innerHeight - height - offsetY + 12)}px`;
    coach.style.maxHeight = `${Math.max(150, height - 24)}px`;
    if (!target || !target.isConnected || target.getClientRects().length === 0) {
      ring.hidden = true;
      modal.classList.add('onboarding-no-target');
      return;
    }
    modal.classList.remove('onboarding-no-target');
    if (scrollOnUpdate) {
      scrollOnUpdate = false;
      target.scrollIntoView?.({behavior: 'instant', block: width < 700 ? 'start' : 'center', inline: 'nearest'});
      // Leave a little space above the target without touching nested table scroll.
      if (width < 700 && window.scrollY > 12) window.scrollBy?.({top: -12, behavior: 'instant'});
    }
    const rect = target.getBoundingClientRect();
    const coachRect = coach.getBoundingClientRect();
    let coachLeft = offsetX + Math.max(inset, width - coachRect.width - inset);
    let coachTop = offsetY + height - coachRect.height - inset;
    if (width >= 700) {
      // Prefer a side that leaves the target exposed; otherwise use the bottom
      // or top. All measurements are from live nodes, never copied content.
      if (rect.right + coachRect.width + 28 <= offsetX + width) coachLeft = rect.right + 16;
      else if (rect.left - coachRect.width - 16 >= offsetX + inset) coachLeft = rect.left - coachRect.width - 16;
      else if (rect.bottom + coachRect.height + 28 <= offsetY + height) coachTop = rect.bottom + 16;
      else if (rect.top - coachRect.height - 16 >= offsetY + inset) coachTop = rect.top - coachRect.height - 16;
    }
    coach.style.left = `${Math.max(offsetX + inset, Math.min(coachLeft, offsetX + width - coachRect.width - inset))}px`;
    coach.style.top = `${Math.max(offsetY + inset, coachTop)}px`;
    coach.style.bottom = 'auto';
    const left = Math.max(offsetX + 4, rect.left - 5), top = Math.max(offsetY + 4, rect.top - 5);
    const right = Math.min(offsetX + width - 4, rect.right + 5), bottom = Math.min(offsetY + height - 4, rect.bottom + 5);
    ring.hidden = right <= left || bottom <= top;
    ring.style.left = `${left}px`; ring.style.top = `${top}px`;
    ring.style.width = `${Math.max(0, right - left)}px`; ring.style.height = `${Math.max(0, bottom - top)}px`;
  }

  function afterRender() {
    if (kind !== 'tour') return;
    cancelFrames();
    frame = requestFrame(() => {
      frame = null;
      positionTour();
      // Fonts, layout and the app's entry animations can settle a frame later.
      followupFrame = requestFrame(() => { followupFrame = null; positionTour(); });
    });
  }

  async function showStep(index) {
    if (!steps.length) return false;
    const token = ++generation;
    stepIndex = Math.max(0, Math.min(index, steps.length - 1));
    const step = steps[stepIndex];
    const last = stepIndex === steps.length - 1;
    modal.innerHTML = `<div class="onboarding-spotlight" aria-hidden="true" hidden></div><section class="onboarding-coach card">
      <div class="onboarding-heading"><span class="chapter-label">Quick tour · ${stepIndex + 1} of ${steps.length}</span><button type="button" class="icon-btn" data-onboarding-action="close" aria-label="Close tutorial">${icon('close')}</button></div>
      <h2 id="onboarding-title" tabindex="-1">${esc(value(step.title))}</h2>
      <p id="onboarding-description" class="onboarding-intro">${esc(value(step.body))}</p>
      <div class="onboarding-progress" aria-hidden="true">${steps.map((_, i) => `<span class="${i === stepIndex ? 'current' : i < stepIndex ? 'complete' : ''}"></span>`).join('')}</div>
      <div class="onboarding-tour-actions"><button type="button" class="text-btn" data-onboarding-action="skip">Skip tour</button><div>${stepIndex ? '<button type="button" class="btn subtle" data-onboarding-action="back">Back</button>' : ''}<button type="button" class="btn primary" data-onboarding-action="next">${last ? 'Done' : 'Next ' + icon('arrow', 16)}</button></div></div>
    </section>`;
    modal.dataset.step = String(stepIndex + 1);
    if (!open('tour')) { close({restoreFocus: false}); return false; }
    modal.querySelector('#onboarding-title')?.focus({preventScroll: true});
    scrollOnUpdate = true;
    try { await onNavigate(step.view, step); } catch { /* A missing destination must never trap the user. */ }
    if (token !== generation || kind !== 'tour') return false;
    afterRender();
    return true;
  }

  function outside(event) {
    if (event.target !== modal) return false;
    const rect = modal.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  modal.addEventListener('pointerdown', event => { pointerStartedOutside = outside(event); });
  modal.addEventListener('click', event => {
    event.stopPropagation();
    if (kind === 'welcome' && outside(event) && pointerStartedOutside) {
      pointerStartedOutside = false;
      outsideClicks++;
      if (outsideClicks >= 2) close({markSeen: true});
      else modal.querySelector('#onboarding-dismiss-hint').textContent = 'Click outside once more to explore the example.';
      return;
    }
    pointerStartedOutside = false;
    if (kind === 'welcome') {
      outsideClicks = 0;
      const hint = modal.querySelector('#onboarding-dismiss-hint');
      if (hint) hint.textContent = 'You can close this with ×, Escape, or two clicks outside.';
    }
    const action = event.target.closest('[data-onboarding-action]')?.dataset.onboardingAction;
    if (!action) return;
    if (action === 'close' || action === 'skip') { close({markSeen: kind === 'welcome'}); return; }
    if (action === 'back') { void showStep(stepIndex - 1); return; }
    if (action === 'next') {
      if (stepIndex === steps.length - 1) close();
      else void showStep(stepIndex + 1);
      return;
    }
    if (kind === 'welcome' && ['signin', 'tutorial', 'example'].includes(action)) {
      close({markSeen: true, restoreFocus: false});
      Promise.resolve(onChoice(action)).catch(() => focusFallback()?.focus?.({preventScroll: true}));
    }
  });
  modal.addEventListener('keydown', event => containDialogFocus(event, modal));
  modal.addEventListener('cancel', event => { event.preventDefault(); close({markSeen: kind === 'welcome'}); });
  window.addEventListener('resize', afterRender, {passive: true});
  window.addEventListener('scroll', afterRender, {passive: true, capture: true});
  window.visualViewport?.addEventListener('resize', afterRender, {passive: true});
  window.visualViewport?.addEventListener('scroll', afterRender, {passive: true});
  window.addEventListener('storage', event => {
    if (event.key === storageKey && event.newValue === '1') {
      remembered = true;
      if (kind === 'welcome') close();
    }
  });

  return {
    maybeWelcome({eligible = false, emailReady = false} = {}) {
      if (!eligible || kind || seen()) return false;
      return openWelcome({emailReady});
    },
    openWelcome,
    startTour() { remember(); if (kind) close({restoreFocus: false}); return showStep(0); },
    afterRender,
    cancel({restoreFocus = false} = {}) { close({restoreFocus}); },
    isOpen: () => !!kind,
    isTour: () => kind === 'tour'
  };
}
