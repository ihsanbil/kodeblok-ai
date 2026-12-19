/* Missions: check after the program runs, show the list & stars. */
import { t } from '../i18n';
import { isDone, migrateDoneList, MISSIONS } from '../content/missions';
import { run } from '../runtime/engine';
import { app } from '../app/state';
import { usedBlockTypes } from '../editor/workspace';
import { storage } from '../storage/local';
import { $, bindModal, icon, toast } from './dom';

/* a new key: progress from the Scratch-style missions doesn't count for these missions */
const KEY_MISSIONS = 'kb4-missions';
export const done = new Set<string>();
let hintShown = false;
export const resetMissionHint = (): void => {
  hintShown = false;
};

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#FFC400', '#FFE680', '#2FBF71', '#4C97FF', '#FF8C1A', '#FFFFFF'];
  for (let i = 0; i < 46; i++) {
    const e = document.createElement('i');
    e.className = 'cf';
    e.style.left = Math.random() * 100 + 'vw';
    e.style.background = cols[i % 6] ?? '#FFC400';
    document.body.appendChild(e);
    e.animate(
      [
        { transform: 'translateY(0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 160}px,${innerHeight + 30}px) rotate(${Math.random() * 720}deg)`,
          opacity: 0.9
        }
      ],
      { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }
    ).onfinish = () => e.remove();
  }
}

export function evalMissions(): void {
  const p = app.proj;
  if (!p) return;
  let changed = false,
    hint = false;
  const used = usedBlockTypes();
  const ctx = { stats: run.stats, usesBlock: (t: string) => used.has(t) };
  for (const m of MISSIONS) {
    if (done.has(m.id) || !isDone(m, ctx)) continue;
    /* unchanged example projects don't count: stars must come from the student's own code */
    if (p.pristine) {
      hint = true;
      continue;
    }
    done.add(m.id);
    changed = true;
    toast('★ ' + t('Mission complete: {title}', { title: t(m.title) }));
    confetti();
  }
  if (hint && !hintShown) {
    hintShown = true;
    toast(t('This is still the example code. Change it or add your own code so missions count ★'));
  }
  if (changed) storage.set(KEY_MISSIONS, JSON.stringify([...done]));
  $('mBadge').textContent = done.size + '/' + MISSIONS.length;
  if ($('mModal').classList.contains('on')) drawMissions();
}

function drawMissions() {
  $('mBar').style.width = (done.size / MISSIONS.length) * 100 + '%';
  $('mSub').textContent =
    done.size === MISSIONS.length
      ? t("All missions complete. You're awesome!")
      : t('Finish challenges, collect stars.');
  const l = $('mList');
  l.replaceChildren();
  MISSIONS.forEach((m, i) => {
    const d = document.createElement('div');
    d.className = 'mi' + (done.has(m.id) ? ' done' : '');
    d.innerHTML = `<div class="n">${done.has(m.id) ? icon('check') : i + 1}</div><div><b></b><span></span></div>`;
    (d.querySelector('b') as HTMLElement).textContent = t(m.title);
    (d.querySelector('span') as HTMLElement).textContent = t(m.desc);
    l.appendChild(d);
  });
}

export function initMissions(): void {
  try {
    migrateDoneList(JSON.parse(storage.get(KEY_MISSIONS) || '[]'), MISSIONS).forEach((i) => done.add(i));
  } catch {
    /* broken data: start from empty */
  }
  $('missionBtn').onclick = () => {
    drawMissions();
    $('mModal').classList.add('on');
  };
  bindModal('mModal', 'mClose');
}
