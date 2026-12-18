import { requireThat } from '../core/model';
import type { Button } from '../core/model';
import type { Hit } from './targets';

// Count DOM events sent, even when a listener prevents the default action.
// No native cursor, OS menu, user activation or trust flag is synthesized.
export function dispatchClick(
  hit: Hit,
  kind: Button,
  canContinue: () => boolean = () => true,
): number {
  const { node, x, y } = hit;
  const button = kind === 'right' ? 2 : kind === 'middle' ? 1 : 0;
  const mask = button === 2 ? 2 : button === 1 ? 4 : 1;
  let sent = 0;
  const emit = (type: string, detail: number, held = false) => {
    if (!canContinue()) return false;
    requireThat(node.isConnected, 'missing');
    const init: MouseEventInit = {
      view: node.ownerDocument.defaultView,
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: x,
      clientY: y,
      button,
      buttons: held ? mask : 0,
      detail,
    };
    const pointer =
      type === 'pointerdown' ||
      type === 'pointerup' ||
      type === 'click' ||
      type === 'auxclick' ||
      type === 'contextmenu';
    const event =
      pointer && typeof PointerEvent === 'function'
        ? new PointerEvent(type, {
            ...init,
            pointerType: 'mouse',
            isPrimary: true,
            pointerId: 1,
            pressure: held ? 0.5 : 0,
          })
        : new MouseEvent(type, init);
    node.dispatchEvent(event);
    sent++;
    return true;
  };
  for (let detail = 1; detail <= (kind === 'double' ? 2 : 1); detail++) {
    if (
      !emit('pointerdown', 0, true) ||
      !emit('mousedown', detail, true) ||
      !emit('pointerup', 0) ||
      !emit('mouseup', detail)
    )
      return sent;
    if (button === 2 && !emit('contextmenu', 0)) return sent;
    if (!emit(button === 0 ? 'click' : 'auxclick', detail)) return sent;
  }
  if (kind === 'double') emit('dblclick', 2);
  return sent;
}
