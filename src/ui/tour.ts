/* Welcome tour for new users. */
import { storage } from '../storage/local';
import { $ } from './dom';
import { t as tr } from '../i18n';
import { STEPS } from '../content/tour';
import { setView } from './controls';

export const KEY_SEEN = 'kb3-seen';

let step = -1;
const small = () => innerWidth <= 900;

export function showStep(i: number): void {
  const spot = $('spot'),
    tip = $('tip');
  const s = STEPS[i];
  if (!s) {
    step = -1;
    spot.style.display = 'none';
    tip.style.display = 'none';
    storage.set(KEY_SEEN, '1');
    setView('code');
    return;
  }
  step = i;
  if (small()) setView(s.view);
  setTimeout(
    () => {
      let el = document.querySelector<HTMLElement>(s.sel);
      if (small() && s.sel === '#flagBtn') el = document.querySelector<HTMLElement>('.mobile-run');
      if (!el || !el.offsetParent) {
        showStep(i + 1);
        return;
      }
      const r = el.getBoundingClientRect();
      Object.assign(spot.style, {
        display: 'block',
        left: r.left - 6 + 'px',
        top: r.top - 6 + 'px',
        width: r.width + 12 + 'px',
        height: r.height + 12 + 'px'
      });
      $('tipT').textContent = tr(s.t);
      $('tipP').textContent = tr(s.p);
      $('tipN').textContent = i + 1 + ' / ' + STEPS.length;
      $('tipNext').textContent = i === STEPS.length - 1 ? tr('Done') : tr('Next');
      tip.style.display = 'block';
      const tw = tip.offsetWidth,
        th = tip.offsetHeight;
      let x = r.right + 16,
        y = r.top + 10;
      if (x + tw > innerWidth - 10) {
        x = Math.max(10, r.left + 12);
        y = r.bottom + 14;
      }
      if (y + th > innerHeight - 10) y = Math.max(10, innerHeight - th - 12);
      if (x + tw > innerWidth - 10) x = innerWidth - tw - 10;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },
    small() ? 80 : 0
  );
}
let whenDone: () => void = () => {};
/** told when the student finishes the tour with Done (not Skip) */
export const onTourDone = (fn: () => void): void => {
  whenDone = fn;
};
export function initTour(): void {
  $('tipNext').onclick = () => {
    const last = step === STEPS.length - 1;
    showStep(step + 1);
    if (last) whenDone();
  };
  $('tipSkip').onclick = () => showStep(99);
  $('helpBtn').onclick = () => showStep(0);
}
/** stop the tour (e.g. when a window opens over it) */
export const endTour = (): void => {
  if (step >= 0) showStep(STEPS.length);
};
export const tourSeen = (): boolean => !!storage.get(KEY_SEEN);
