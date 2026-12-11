// Motion is a presentation layer: numbers, progress semantics and saved data
// are always rendered at their final values before an animation begins.
export function createMotion(document, window) {
  const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const active = new Set();
  let viewKey = null, barValues = new Map(), completed = new Map();
  const select = (root, selector) => [...(root?.querySelectorAll?.(selector) || [])];
  const allowed = () => !preference?.matches;
  const cancel = () => {
    for (const animation of active) animation.cancel();
    active.clear();
  };
  preference?.addEventListener?.('change', event => { if (event.matches) cancel(); });

  function animate(element, frames, options = {}) {
    if (!allowed() || !element?.animate || !element.isConnected) return;
    const animation = element.animate(frames, {
      duration: 300, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards', ...options
    });
    active.add(animation);
    const release = () => active.delete(animation);
    animation.addEventListener?.('finish', release, {once: true});
    animation.addEventListener?.('cancel', release, {once: true});
  }

  function enter(element, delay = 0, distance = 10) {
    animate(element, [
      {opacity: 0, transform: `translateY(${distance}px)`},
      {opacity: 1, transform: 'translateY(0)'}
    ], {duration: 300, delay});
  }

  function render(key, root, heading, journal) {
    const changed = key !== viewKey;
    // Cancel before discarding references to detached nodes from a previous
    // render. No cloned DOM, outgoing screens or private content are retained.
    cancel();
    viewKey = key;
    if (changed) {
      barValues.clear(); completed.clear();
      enter(heading);
      const selector = '.stat-card, .panel, .lesson-card, .scenario-card, .goal-card, .mode-note, .info-box, .access-story, .accesspanel';
      const surfaces = select(root, selector).filter(element => !element.parentElement?.closest(selector));
      surfaces.slice(0, 12).forEach((element, index) => enter(element, Math.min(index * 28, 120)));
    }
    const nextBars = new Map();
    for (const element of [...select(root, '[data-motion-bar]'), ...select(journal, '[data-motion-bar]')]) {
      const id = element.dataset.motionBar, value = Number.parseFloat(element.style.width) || 0;
      const previous = barValues.get(id);
      nextBars.set(id, value);
      if (changed && value > 0) {
        animate(element, [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: 420, delay: 25});
      } else if (previous !== undefined && previous !== value) {
        animate(element, [{width: `${previous}%`}, {width: `${value}%`}], {duration: 420});
      }
    }
    barValues = nextBars;
    const nextCompleted = new Map();
    for (const element of select(root, '[data-motion-complete]')) {
      const id = element.dataset.motionKey, isComplete = element.dataset.motionComplete === 'true';
      nextCompleted.set(id, isComplete);
      if (!changed && completed.get(id) === false && isComplete) {
        animate(element.querySelector('.badge.good, .goal-icon'), [
          {transform: 'scale(.86)', opacity: .6},
          {transform: 'scale(1.04)', opacity: 1, offset: .7},
          {transform: 'scale(1)', opacity: 1}
        ], {duration: 380});
      }
    }
    completed = nextCompleted;
  }

  return {
    render,
    feedback: element => enter(element, 0, 7),
    dialog: (element, opening) => {
      if (opening) animate(element, [
        {opacity: 0, transform: 'translateY(12px) scale(.985)'},
        {opacity: 1, transform: 'translateY(0) scale(1)'}
      ], {duration: 240});
    },
    clear() {cancel();viewKey = null;barValues.clear();completed.clear();}
  };
}
