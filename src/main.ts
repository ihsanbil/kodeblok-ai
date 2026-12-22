/* EduBlock entry point: wire up the modules, then load the project. */
import { initExtensions, openGallery, useExtensions } from './ui/extensions';
import './assets/fonts/fonts.css';
import './styles/app.css';
import * as Blockly from 'blockly/core';
import { board, fireEvent, resetStats, run, stopAll } from './runtime/engine';
import { hookCats, injectEditor, setLargeBlocks } from './editor/workspace';
import { buildToolbox } from './editor/toolbox';
import { $, toast } from './ui/dom';
import {
  applyTheme,
  dark,
  initControls,
  largeBlocks,
  runProject,
  codeChanged,
  setBlockSize,
  setDark,
  setTurbo,
  status
} from './ui/controls';
import { helpAction, initHelp } from './ui/help';
import { markChoice } from './ui/menubar';
import { done, evalMissions, initMissions, missionCodeChanged, missionTest } from './ui/missions';
import { downloadOld, downloadUnreadable, fileAction, initFileMenu, openFile } from './ui/filemenu';
import { initMenubar } from './ui/menubar';
import { initMakeBlock } from './ui/makeblock';
import { editAction } from './editor/workspace';
import { initTour, onTourDone, showStep, tourSeen } from './ui/tour';
import { initExamples, openExamples } from './ui/gallery';
import { initBoard } from './ui/board';
import { initComponents } from './ui/components';
import { initDevice } from './ui/device';
import { initDock } from './ui/dock';
import { initCodeView } from './ui/codeview';
import { initCodePane } from './ui/codepane';
import { sim } from './ui/simulator';
import {
  checkEmpty,
  loadExample,
  loadSaved,
  replaceProject,
  exampleProject,
  saveNow,
  savesHeld,
  scheduleSave,
  serialize,
  startNewAfterUnreadable
} from './app/project';
import { deviceBusy } from './app/safety';
import { app } from './app/state';
import { t } from './i18n';
import { initLang, switchLang, translatePage } from './ui/lang';
import { bindModal } from './ui/dom';

/** a project from the old EduBlock was found: tell the student it is kept and can be downloaded */
/** the saved project could not be read: it is kept, autosave is held, the student chooses */
function showUnreadableNotice() {
  const close = bindModal('unreadableModal', 'unreadableClose');
  $('unreadableLater').onclick = close;
  $('unreadableGet').onclick = () => downloadUnreadable();
  $('unreadableNew').onclick = () => {
    close();
    startNewAfterUnreadable();
    toast(t('New project started. The kept copy is still in the File menu.'));
  };
  $('unreadableModal').classList.add('on');
}

function showOldNotice() {
  const close = bindModal('oldModal', 'oldClose');
  $('oldLater').onclick = close;
  $('oldGet').onclick = () => {
    downloadOld();
    close();
  };
  $('oldModal').classList.add('on');
}

function boot() {
  translatePage();
  setLargeBlocks(largeBlocks());
  injectEditor($('blocklyDiv'), dark, {
    changed() {
      const p = app.proj;
      if (!p) return;
      /* the user changed the example: from now on missions count */
      if (p.pristine) {
        p.pristine = false;
        resetStats();
      }
      checkEmpty();
      scheduleSave();
      codeChanged();
      missionCodeChanged();
    },
    unreadable: () => {} /* app/project asks before saving the smaller program */
  });
  initControls();
  initComponents(scheduleSave);
  initBoard();
  initDock();
  initCodeView();
  initCodePane();
  initDevice();
  initExtensions();
  initMissions(useExtensions, (board, name, note) => {
    const p = exampleProject('blank');
    return p ? replaceProject({ ...p, board, name, pristine: false }, note) : Promise.resolve();
  });
  initFileMenu();
  initMakeBlock();
  initHelp();
  initMenubar((menu, it) => {
    if (menu === 'fileMenu') fileAction(it);
    else if (menu === 'helpMenu') helpAction(it.dataset.help);
    else if (it.dataset.turbo) setTurbo(!run.turbo);
    else if (menu === 'editMenu') editAction(it.dataset.edit);
    else if (it.dataset.lang) switchLang(it.dataset.lang);
    else if (it.dataset.look) setDark(it.dataset.look === 'dark');
    else if (it.dataset.size) setBlockSize(it.dataset.size === 'large');
  });
  markChoice('setMenu', 'size', largeBlocks() ? 'large' : 'normal');
  initTour();
  initExamples();
  /* after the first tour, the example cards: a first project to open */
  onTourDone(() => {
    if (app.proj?.pristine) openExamples();
  });
  initLang();
  applyTheme();
  const loaded = loadSaved();
  status();
  evalMissions();
  setTimeout(() => {
    hookCats();
    if (loaded.unreadable) showUnreadableNotice();
    else if (loaded.old) showOldNotice();
    else if (!tourSeen() && !loaded.saved) showStep(0);
  }, 300);
}

/* When a new version of the app has taken over (the service worker updated), reload once so the page runs the new
   version, not the copy that was cached before. Never reload while a board is being flashed or a
   program is being sent, and never before the project is safely saved: wait until it is safe. */
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let updateWaiting = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const last = Number(sessionStorage.getItem('kb-sw-reload') ?? 0);
    if (!hadController || Date.now() - last < 15000 || updateWaiting) return;
    updateWaiting = true;
    let told = false;
    const tryReload = () => {
      if (deviceBusy() || savesHeld() || !saveNow()) {
        if (!told) {
          told = true;
          toast(t('A new EduBlock is ready. It will load when the board is done and your project is saved.'));
        }
        setTimeout(tryReload, 1000);
        return;
      }
      sessionStorage.setItem('kb-sw-reload', String(Date.now()));
      toast(t('Loading the new EduBlock…'));
      location.reload();
    };
    tryReload();
  });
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
    buildToolbox,
    __test: {
      openFile,
      loadExample,
      replace: (raw: unknown) => replaceProject(raw, t('Project imported.')),
      run: () => runProject(),
      board,
      fireEvent,
      openGallery,
      stopAll,
      serialize,
      sim,
      get proj() {
        return app.proj;
      },
      get console() {
        return [...document.querySelectorAll('#console .cline')].map((e) => e.textContent ?? '');
      },
      get done() {
        return [...done];
      },
      missions: missionTest,
      get stats() {
        return run.stats;
      }
    }
  }
});
