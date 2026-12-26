// The color of a run grows out of the button that starts it, and goes back into it.

/** Keeps what the window shows now, only to be looked at. What this returns changes it into what
 *  is there by then. */
export function leave(shell: HTMLElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const old = shell.cloneNode(true) as HTMLElement;
  for (const node of old.querySelectorAll('[id]')) node.removeAttribute('id');
  // A copy of a list shows its first name.
  const lists = shell.querySelectorAll('select');
  for (const [i, list] of old.querySelectorAll('select').entries())
    list.selectedIndex = lists[i]?.selectedIndex ?? 0;
  old.classList.add('ghost');
  old.inert = true;
  old.ariaHidden = 'true';
  const scrolled = shell.querySelector('.body')?.scrollTop ?? 0;
  return () => {
    shell.parentElement?.querySelector('.ghost')?.remove();
    shell.after(old);
    old.querySelector('.body')?.scrollTo(0, scrolled);
    change(shell, old);
  };
}

/** A run covers what was there before. Afterwards its color shrinks and shows what is below. */
function change(shell: HTMLElement, old: HTMLElement) {
  const { width, height } = shell.getBoundingClientRect();
  const button = shell.querySelector('.big .disc')?.getBoundingClientRect();
  const x = width / 2;
  const y = button ? button.top + button.height / 2 : height;
  const circle = (radius: number) => `circle(${radius}px at ${x}px ${y}px)`;
  const whole = [circle(20), circle(Math.hypot(x, Math.max(y, height - y)))];
  const grows = shell.dataset.face !== 'rest';
  const above = grows ? shell : old;
  above.style.zIndex = '1';
  const played = above.animate(
    { clipPath: grows ? whole : whole.reverse() },
    { duration: 380, easing: 'cubic-bezier(.35, 0, .15, 1)' },
  );
  const end = () => {
    above.style.zIndex = '';
    old.remove();
  };
  played.finished.then(end, end);
}
