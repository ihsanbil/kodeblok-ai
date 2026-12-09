/* Titik masuk KodeBlok: rangkai modul lalu muat proyek. */
import './assets/fonts/fonts.css';
import './styles/app.css';
import './assets/polyfill';
import * as Blockly from 'blockly/core';
import { custom, setOnImageLoad } from './assets/sprites';
import { targets } from './runtime/model';
import { resetStats, run, stopAll } from './runtime/engine';
import { dirty, initStage } from './runtime/stage';
import { rt } from './runtime/state';
import { dropVariable, hookCats, injectEditor } from './editor/workspace';
import { buildToolbox } from './editor/toolbox';
import { $, toast } from './ui/dom';
import { applyTheme, dark, initControls, runProject, status } from './ui/controls';
import { initPanels } from './ui/panels';
import { initLibrary } from './ui/library';
import { initTabs, setTab } from './ui/tabs';
import { initExtensions } from './ui/extensions';
import { done, evalMissions, initMissions } from './ui/missions';
import { initFileMenu, openFile } from './ui/filemenu';
import { initTour, showStep, tourSeen } from './ui/tour';
import { checkEmpty, loadExample, loadSaved, scheduleSave, serialize } from './app/project';
import { project } from './app/state';

function boot() {
  initStage($<HTMLCanvasElement>('stage'), $<HTMLCanvasElement>('matrix'));
  setOnImageLoad(dirty);
  injectEditor($('blocklyDiv'), dark, {
    changed() {
      const p = rt.proj;
      if (!p) return;
      /* contoh yang diubah pengguna: mulai sekarang misi dihitung */
      if (p.pristine) {
        p.pristine = false;
        resetStats();
      }
      checkEmpty();
      scheduleSave();
    },
    varDeleted: (name) => dropVariable(targets(project()), rt.selected, name),
    unreadable: () => toast('Sebagian kode tidak bisa dibaca dan dilewati.')
  });
  initControls();
  initPanels();
  initLibrary();
  initTabs();
  initExtensions();
  initMissions();
  initFileMenu();
  initTour();
  applyTheme();
  const loadedSaved = loadSaved();
  status();
  evalMissions();
  setTab('code');
  setTimeout(() => {
    hookCats();
    if (!tourSeen() && !loadedSaved) showStep(0);
  }, 300);
}

try {
  boot();
} catch (e) {
  console.error(e);
  const el = $('err');
  el.style.display = 'block';
  el.textContent = 'KodeBlok gagal dimuat. Muat ulang halaman.';
}

/* kait untuk tes e2e (tidak dipakai aplikasi) */
Object.assign(window, {
  KB: {
    Blockly,
    custom,
    buildToolbox,
    __test: {
      openFile,
      loadExample,
      run: runProject,
      stopAll,
      serialize,
      get proj() {
        return rt.proj;
      },
      get score() {
        return rt.score;
      },
      get done() {
        return [...done];
      },
      get stats() {
        return run.stats;
      }
    }
  }
});
