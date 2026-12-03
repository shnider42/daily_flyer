import { TouchController } from './dfe-controls/input.mjs';

const noop = () => {};

/**
 * Fishing semantics on the shared DFE pointer controller. This module does not
 * use browser globals; the application owns visibility, focus and resize resets.
 * Only a deliberate release of the accepted primary pointer can cast. Shared
 * cancellation, lost capture and resets all end the primary action as canceled.
 */
export function bindFishingInput({
  game, canvas, move, aim, primary, technique, retrieve, tackle,
  enabled = () => true,
  onUnlock = noop,
  onTackle = noop,
  onPointerAim = noop,
  onDragAim = noop,
  getDeadZone = () => 0.14,
} = {}) {
  if (!game) throw new TypeError('Fishing input requires a game.');

  let pendingDown = null;
  let heldPrimary = null;
  let destroyed = false;
  const removeListeners = [];

  const knobPosition = element => (x, y) => {
    const knob = element?.querySelector?.('.dfe-touch-knob');
    if (knob?.style) knob.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  };

  const controller = new TouchController({
    enabled: () => !destroyed && enabled(),
    onUnlock,
    getDeadZone,
    onMove: (x, y) => game.setMove(x, y),
    onLook: (dx, dy) => {
      if (heldPrimary) onDragAim(dx, dy, heldPrimary.element);
    },
    onHold: (action, held) => {
      if (action !== 'fire') return;
      if (held) {
        // The shared controller has now accepted and captured this pointer.
        // Ignored third fingers must never change the cast's aim or owner.
        const id = controller.snapshot.lookPointer;
        if (!pendingDown || pendingDown.id !== id) return;
        heldPrimary = { ...pendingDown, released: false };
        pendingDown = null;
        if (heldPrimary.element === canvas) {
          onPointerAim(heldPrimary.x, heldPrimary.y);
        }
        game.beginPrimary();
      } else if (heldPrimary) {
        const canceled = !heldPrimary.released;
        heldPrimary = null;
        pendingDown = null;
        game.endPrimary(canceled);
      }
    },
    onAction: action => {
      // bindLook emits both onHold and onAction. Starting here as well would
      // double-trigger casts/hooks; fishing starts solely in onHold above.
      if (action === 'technique') game.technique();
      if (action === 'retrieve') {
        reset();
        game.cancelCast();
      }
      if (action === 'tackle') {
        reset();
        onTackle();
      }
    },
  });

  function bindPrimary(element) {
    if (!element) return;
    const rememberDown = event => {
      pendingDown = {
        id: event.pointerId, element,
        x: event.clientX, y: event.clientY,
      };
    };
    const confirmRelease = event => {
      if (enabled() && heldPrimary?.element === element
        && heldPrimary.id === event.pointerId
        && controller.snapshot.lookPointer === event.pointerId) {
        heldPrimary.released = true;
      }
    };
    // Capture listeners run before the shared noncapture handlers. Do not clear
    // this release confirmation on lostpointercapture: releasing native capture
    // during an ordinary pointerup can synchronously emit that event.
    element.addEventListener('pointerdown', rememberDown, { capture: true, passive: true });
    element.addEventListener('pointerup', confirmRelease, { capture: true, passive: true });
    removeListeners.push(() => {
      element.removeEventListener('pointerdown', rememberDown, true);
      element.removeEventListener('pointerup', confirmRelease, true);
    });
    controller.bindLook(element, { fire: true });
  }

  if (move) controller.bindMove(move, { onPosition: knobPosition(move) });
  if (aim) controller.bindAim(aim, {
    onVector: (x, y) => {
      // Releasing the aiming stick retains the selected casting direction.
      if (x || y) game.aimDirection(x, y);
    },
    onPosition: knobPosition(aim),
  });
  bindPrimary(primary);
  bindPrimary(canvas);
  if (technique) controller.bindAction(technique, 'technique');
  if (retrieve) controller.bindAction(retrieve, 'retrieve');
  if (tackle) controller.bindAction(tackle, 'tackle');

  function reset() {
    if (heldPrimary) heldPrimary.released = false;
    pendingDown = null;
    controller.reset();
  }

  function destroy() {
    if (destroyed) return;
    reset();
    destroyed = true;
    controller.destroy();
    for (const remove of removeListeners) remove();
  }

  return { controller, reset, destroy };
}
