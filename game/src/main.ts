/* EduBlock entry point: wire up the modules, then load the project. */
import './assets/fonts/fonts.css';
import './styles/app.css';
import './assets/polyfill';
import * as Blockly from 'blockly/core';
import { custom, setOnImageLoad } from './assets/sprites';
import { customSnd } from './assets/sounds';
import { targets } from './runtime/model';
import { resetStats, run, stopAll } from './runtime/engine';
import { dirty, initStage } from './runtime/stage';
import { rt } from './runtime/state';
import { dropVariable, hookCats, injectEditor, setLargeBlocks } from './editor/workspace';
import { buildToolbox } from './editor/toolbox';
import { $, toast } from './ui/dom';
import {
  applyTheme,
  dark,
  initControls,
  largeBlocks,
  runProject,
  setBlockSize,
  setDark,
  setTurbo,
  status
} from './ui/controls';
import { canRestoreSprite, initPanels, restoreSprite } from './ui/panels';
import { helpAction, initHelp } from './ui/help';
import { markChoice } from './ui/menubar';
import { initLibrary } from './ui/library';
import { initTabs, setTab } from './ui/tabs';
import { initExtensions } from './ui/extensions';
import { done, evalMissions, initMissions } from './ui/missions';
import { fileAction, initFileMenu, openFile } from './ui/filemenu';
import { initMenubar } from './ui/menubar';
import { initMakeBlock } from './ui/makeblock';
import { editAction } from './editor/workspace';
import { initTour, showStep, tourSeen } from './ui/tour';
import { initMonitorBoxes } from './ui/monitorbox';
import { checkEmpty, loadExample, loadSaved, saveOnLeave, scheduleSave, serialize } from './app/project';
import { project } from './app/state';
import { t } from './i18n';
import { initLang, switchLang, translatePage } from './ui/lang';

function boot() {
  translatePage();
  initStage($<HTMLCanvasElement>('stage'), $<HTMLCanvasElement>('matrix'));
  setOnImageLoad(dirty);
  setLargeBlocks(largeBlocks());
  /* before the palette is first drawn, so its checkboxes are there from the start */
  initMonitorBoxes();
  injectEditor($('blocklyDiv'), dark, {
    changed() {
      const p = rt.proj;
      if (!p) return;
      /* the user changed the example: from now on missions count */
      if (p.pristine) {
        p.pristine = false;
        resetStats();
      }
      checkEmpty();
      scheduleSave();
    },
    varDeleted: (name) => dropVariable(targets(project()), rt.selected, name),
    unreadable: () => toast(t('Some code could not be read and was skipped.'))
  });
  initControls();
  initPanels();
  initLibrary();
  initTabs();
  initExtensions();
  initMissions();
  initFileMenu();
  initMakeBlock();
  initHelp();
  initMenubar(
    (menu, it) => {
      if (menu === 'fileMenu') fileAction(it);
      else if (menu === 'helpMenu') helpAction(it.dataset.help);
      else if (it.dataset.edit === 'restore') restoreSprite();
      else if (it.dataset.turbo) setTurbo(!run.turbo);
      else if (menu === 'editMenu') editAction(it.dataset.edit);
      else if (it.dataset.lang) switchLang(it.dataset.lang);
      else if (it.dataset.look) setDark(it.dataset.look === 'dark');
      else if (it.dataset.size) setBlockSize(it.dataset.size === 'large');
    },
    (menu) => {
      if (menu === 'editMenu') $<HTMLButtonElement>('restoreSprite').disabled = !canRestoreSprite();
    }
  );
  markChoice('setMenu', 'size', largeBlocks() ? 'large' : 'normal');
  initTour();
  initLang();
  applyTheme();
  const loadedSaved = loadSaved();
  saveOnLeave();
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
  el.textContent = t('EduBlock failed to load. Reload the page.');
}

/* hooks for e2e tests (not used by the app) */
Object.assign(window, {
  KB: {
    Blockly,
    custom,
    customSnd,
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
