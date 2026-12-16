/** Reserve real screen space for badge ink without changing source coordinates.
 * Kept in the area wrapper: the original card's renderer remains unchanged.
 */
export function fitAreaOverlays(card: HTMLElement): () => void {
  const root = card.shadowRoot;
  if (!root) return () => {};
  const style = document.createElement('style');
  style.textContent = '.stage { box-sizing: border-box; padding: var(--area-overlay-padding, 0px) !important; }';
  root.append(style);
  let frame = 0;
  let stopped = false;
  let last = '';
  const measure = () => {
    frame = 0;
    if (stopped) return;
    const plan = root.querySelector<HTMLElement>('.plan');
    const zoom = root.querySelector<HTMLElement>('.plan-zoom');
    if (!plan || !zoom) return;
    // Manual zoom/pan must not trigger an automatic fit in the opposite direction.
    const matrix = new DOMMatrixReadOnly(getComputedStyle(zoom).transform);
    if (Math.abs(matrix.a - 1) > .001 || Math.abs(matrix.d - 1) > .001 || Math.abs(matrix.e) > .1 || Math.abs(matrix.f) > .1) return;
    const box = plan.getBoundingClientRect();
    if (!box.width || !box.height) return;
    let top = 0, right = 0, bottom = 0, left = 0;
    for (const element of root.querySelectorAll<HTMLElement>('.fp-item, .fp-item .label')) {
      const css = getComputedStyle(element);
      if (css.visibility === 'hidden' || css.display === 'none') continue;
      const r = element.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      top = Math.max(top, box.top - r.top);
      right = Math.max(right, r.right - box.right);
      bottom = Math.max(bottom, r.bottom - box.bottom);
      left = Math.max(left, box.left - r.left);
    }
    // Whole pixels and a small deadband prevent subpixel resize feedback.
    const desired = [top, right, bottom, left].map(v => Math.ceil(v + 2));
    const previous = last.split(' ').map(parseFloat);
    if (previous.length === 4 && desired.every((v, i) => Math.abs(v - previous[i]) <= 1)) return;
    const value = desired.map(v => `${v}px`).join(' ');
    if (value !== last) { last = value; card.style.setProperty('--area-overlay-padding', value); }
  };
  const schedule = () => { if (!frame && !stopped) frame = requestAnimationFrame(measure); };
  const resize = new ResizeObserver(schedule);
  resize.observe(card);
  const mutations = new MutationObserver(schedule);
  mutations.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
  // The host padding variable changes layout without mutating the shadow tree.
  const hostChanges = new MutationObserver(schedule);
  hostChanges.observe(card, { attributes: true, attributeFilter: ['style'] });
  schedule();
  return () => {
    stopped = true; cancelAnimationFrame(frame);
    resize.disconnect(); mutations.disconnect(); hostChanges.disconnect();
    style.remove(); card.style.removeProperty('--area-overlay-padding');
  };
}
