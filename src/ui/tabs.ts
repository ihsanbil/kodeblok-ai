/* Code / Costumes (or Backdrops) / Sounds tabs in the editor area. */
import { bdName, bdThumb } from '../assets/backdrops';
import { spriteName, spriteUri } from '../assets/sprites';
import { playSound, SND_BY_ID, sndName } from '../assets/sounds';
import { dirty } from '../runtime/stage';
import { resize } from '../editor/workspace';
import { $, esc, icon } from './dom';
import { t as tr } from '../i18n';
import { app, cur, project, type Tab } from '../app/state';
import { scheduleSave } from '../app/project';
import { openBdLib, openCostumeLib, openSoundLib, uploadImage, useCostume } from './library';
import { renderSprites, renderStagePane } from './panels';

export function setTab(t: Tab): void {
  app.tab = t;
  document
    .querySelectorAll<HTMLElement>('.etabs [role=tab]')
    .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('codeView').classList.toggle('on', t === 'code');
  $('costView').classList.toggle('on', t === 'cost');
  $('soundView').classList.toggle('on', t === 'sound');
  if (t === 'cost') renderCostView();
  if (t === 'sound') renderSoundView();
  if (t === 'code') setTimeout(resize, 20);
}

function card(
  cls: string,
  src: string,
  name: string,
  no: number,
  pressed: boolean,
  onSel: () => void,
  onRm: (() => void) | null
) {
  const d = document.createElement('div');
  d.className = 'card ' + cls;
  d.tabIndex = 0;
  d.setAttribute('role', 'button');
  d.setAttribute('aria-pressed', String(pressed));
  d.innerHTML = (src ? `<img alt="" src="${esc(src)}">` : '') + `<span class="no">${no}</span><span class="nm"></span>`;
  (d.querySelector('.nm') as HTMLElement).textContent = name;
  d.onclick = onSel;
  d.onkeydown = (e) => {
    if (e.key === 'Enter') onSel();
  };
  if (onRm) {
    const r = document.createElement('button');
    r.className = 'rm';
    r.setAttribute('aria-label', tr('Delete'));
    r.innerHTML = icon('x');
    r.onclick = (e) => {
      e.stopPropagation();
      onRm();
    };
    d.appendChild(r);
  }
  return d;
}
function view(id: string, title: string) {
  const v = $(id);
  v.replaceChildren();
  const w = document.createElement('div');
  w.className = 'libview';
  w.innerHTML = '<h3></h3><div class="tools"></div><div class="cgrid"></div>';
  (w.querySelector('h3') as HTMLElement).textContent = title;
  v.appendChild(w);
  return { tools: w.querySelector('.tools') as HTMLElement, grid: w.querySelector('.cgrid') as HTMLElement };
}
function toolBtn(cls: string, ic: string, label: string, onClick: () => void) {
  const b = document.createElement('button');
  b.className = cls;
  b.innerHTML = icon(ic);
  b.setAttribute('aria-label', label);
  b.onclick = onClick;
  return b;
}
const changed = () => {
  dirty();
  scheduleSave();
};

export function renderCostView(): void {
  const t = cur(),
    p = project();
  if (t.isStage) {
    const { tools, grid } = view('costView', tr('Stage backdrops'));
    tools.appendChild(toolBtn('tbtn run', 'plus', tr('Choose a backdrop'), openBdLib));
    p.stage.bds.forEach((id, i) =>
      grid.appendChild(
        card(
          'bd',
          bdThumb(id),
          bdName(id),
          i + 1,
          id === p.backdrop,
          () => {
            p.backdrop = p.bdHome = id;
            renderStagePane();
            renderCostView();
            changed();
          },
          p.stage.bds.length > 1
            ? () => {
                p.stage.bds.splice(i, 1);
                if (p.bdHome === id) p.bdHome = p.stage.bds[0] ?? 'putih';
                if (!p.stage.bds.includes(p.backdrop)) p.backdrop = p.bdHome;
                renderStagePane();
                renderCostView();
                changed();
              }
            : null
        )
      )
    );
    return;
  }
  const { tools, grid } = view('costView', tr('Costumes of {name}', { name: t.name }));
  tools.appendChild(toolBtn('tbtn run', 'plus', tr('Choose a costume'), openCostumeLib));
  tools.appendChild(toolBtn('tbtn', 'upload', tr('Upload image'), () => uploadImage((im) => useCostume(im.id))));
  t.costumes.forEach((id, i) =>
    grid.appendChild(
      card(
        '',
        spriteUri(id),
        spriteName(id),
        i + 1,
        id === t.live.costume,
        () => useCostume(id),
        t.costumes.length > 1
          ? () => {
              t.costumes.splice(i, 1);
              if (t.live.costume === id) t.home.costume = t.live.costume = t.costumes[0] ?? 'blip';
              renderCostView();
              renderSprites();
              changed();
            }
          : null
      )
    )
  );
}

export function renderSoundView(): void {
  const t = cur();
  const { tools, grid } = view('soundView', tr('Sounds of {name}', { name: t.name }));
  tools.appendChild(toolBtn('tbtn run', 'plus', tr('Choose a sound'), openSoundLib));
  if (!t.sounds.length) {
    const p = document.createElement('p');
    p.className = 'hintline';
    p.textContent = tr('{name} has no sounds yet.', { name: t.name });
    grid.appendChild(p);
  }
  t.sounds.forEach((id, i) => {
    const s = SND_BY_ID[id];
    if (!s) return;
    const d = card(
      'snd',
      '',
      sndName(id),
      i + 1,
      false,
      () => playSound(id, 100),
      () => {
        t.sounds.splice(i, 1);
        renderSoundView();
        scheduleSave();
      }
    );
    d.insertAdjacentHTML('afterbegin', `<div class="ic">${icon('note')}</div>`);
    const play = toolBtn('play', 'play', tr('Play'), () => playSound(id, 100));
    play.addEventListener('click', (e) => e.stopPropagation());
    d.appendChild(play);
    grid.appendChild(d);
  });
}

export function initTabs(): void {
  document.querySelectorAll<HTMLElement>('.etabs [role=tab]').forEach((b) => {
    b.onclick = () => setTab((b.dataset.tab as Tab | undefined) ?? 'code');
  });
}
