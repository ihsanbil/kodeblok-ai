/* Missions: check after the program runs, show the list & stars. */
import { t } from '../i18n';
import { SAME_AS } from '../blocks/catalog';
import { isDone, migrateDoneList, MISSIONS } from '../content/missions';
import { run } from '../runtime/engine';
import { rt } from '../runtime/state';
import { storage } from '../storage/local';
import { $, bindModal, icon, toast } from './dom';

const KEY_MISSIONS = 'kb3-missions';
export const done = new Set<string>();
let hintShown = false;
export const resetMissionHint = (): void => {
  hintShown = false;
};

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#FF6B3D', '#FFC857', '#2FBF71', '#4C97FF', '#E64980', '#9966FF'];
  for (let i = 0; i < 46; i++) {
    const e = document.createElement('i');
    e.className = 'cf';
    e.style.left = Math.random() * 100 + 'vw';
    e.style.background = cols[i % 6] ?? '#FF6B3D';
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
  const p = rt.proj;
  if (!p) return;
  let changed = false,
    hint = false;
  const ctx = {
    stats: run.stats,
    /* an older block that does the same counts too (e.g. "repeat" saved before the blocks were renamed) */
    usesBlock: (t: string) => {
      const names = [
        t,
        ...Object.entries(SAME_AS).flatMap(([old, now]) => (now === t ? [old] : old === t ? [now] : []))
      ];
      return [p.stage, ...p.sprites].some((s) => names.some((n) => s.xml.includes('type="' + n + '"')));
    },
    spriteCount: p.sprites.length
  };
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
