/* Misi: periksa setelah program berjalan, tampilkan daftar & bintang. */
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
    usesBlock: (t: string) => [p.stage, ...p.sprites].some((s) => s.xml.includes('type="' + t + '"')),
    spriteCount: p.sprites.length
  };
  for (const m of MISSIONS) {
    if (done.has(m.id) || !isDone(m, ctx)) continue;
    /* proyek contoh yang belum diubah tidak dihitung: bintang harus didapat dari kode sendiri */
    if (p.pristine) {
      hint = true;
      continue;
    }
    done.add(m.id);
    changed = true;
    toast('★ Misi selesai: ' + m.title);
    confetti();
  }
  if (hint && !hintShown) {
    hintShown = true;
    toast('Ini masih kode contoh. Ubah atau tambah kodemu sendiri supaya misi dihitung ★');
  }
  if (changed) storage.set(KEY_MISSIONS, JSON.stringify([...done]));
  $('mBadge').textContent = done.size + '/' + MISSIONS.length;
  if ($('mModal').classList.contains('on')) drawMissions();
}

function drawMissions() {
  $('mBar').style.width = (done.size / MISSIONS.length) * 100 + '%';
  $('mSub').textContent =
    done.size === MISSIONS.length
      ? 'Semua misi selesai. Kamu keren sekali!'
      : 'Selesaikan tantangan, kumpulkan bintang.';
  const l = $('mList');
  l.replaceChildren();
  MISSIONS.forEach((m, i) => {
    const d = document.createElement('div');
    d.className = 'mi' + (done.has(m.id) ? ' done' : '');
    d.innerHTML = `<div class="n">${done.has(m.id) ? icon('check') : i + 1}</div><div><b></b><span></span></div>`;
    (d.querySelector('b') as HTMLElement).textContent = m.title;
    (d.querySelector('span') as HTMLElement).textContent = m.desc;
    l.appendChild(d);
  });
}

export function initMissions(): void {
  try {
    migrateDoneList(JSON.parse(storage.get(KEY_MISSIONS) || '[]'), MISSIONS).forEach((i) => done.add(i));
  } catch {
    /* data rusak: mulai dari kosong */
  }
  $('missionBtn').onclick = () => {
    drawMissions();
    $('mModal').classList.add('on');
  };
  bindModal('mModal', 'mClose');
}
