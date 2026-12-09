// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Main Application Entry Point — coordinates Python WASM Engine v2.0, Pure 3D Skeletal
 * Renderer, Web Audio SFX, Mission Briefing Video, Victory Progression & HUD state.
 */

import { ShinobiAudio } from './audio.js';
import { PythonEngineBridge } from './py_bridge.js';
import { ShinobiRenderer3D } from './renderer3d.js';
import {
  createEl,
  isSafeRelativeAssetPath,
  safeLoadSave,
  safeWriteSave,
} from './security.js';

const dom = {
  canvas: document.getElementById('game-canvas'),
  bootOverlay: document.getElementById('boot-overlay'),
  bootFill: document.getElementById('boot-fill'),
  bootStatus: document.getElementById('boot-status'),
  enginePill: document.getElementById('engine-pill'),
  hpFill: document.getElementById('hp-fill'),
  hpText: document.getElementById('hp-text'),
  shadowFill: document.getElementById('shadow-fill'),
  shadowText: document.getElementById('shadow-text'),
  ammoPips: document.getElementById('ammo-pips'),
  scoreBadge: document.getElementById('score-badge'),
  stealthBadge: document.getElementById('stealth-badge'),
  missionTitle: document.getElementById('mission-title'),
  missionObj: document.getElementById('mission-obj'),
  bossHud: document.getElementById('boss-hud'),
  bossName: document.getElementById('boss-name'),
  bossFill: document.getElementById('boss-fill'),
  banner: document.getElementById('banner'),
  missionModal: document.getElementById('mission-modal'),
  missionGrid: document.getElementById('mission-grid'),
  highScoreLabel: document.getElementById('high-score-label'),
  btnMissions: document.getElementById('btn-missions'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  btnUnlockAll: document.getElementById('btn-unlock-all'),
  btnAudio: document.getElementById('btn-audio'),
  btnBriefing: document.getElementById('btn-briefing'),
  briefingModal: document.getElementById('briefing-modal'),
  briefingVideo: document.getElementById('briefing-video'),
  btnCloseBriefing: document.getElementById('btn-close-briefing'),
  victoryModal: document.getElementById('victory-modal'),
  victoryHeading: document.getElementById('victory-heading'),
  victoryRank: document.getElementById('victory-rank'),
  statScore: document.getElementById('stat-score'),
  statStealth: document.getElementById('stat-stealth'),
  statParry: document.getElementById('stat-parry'),
  statTime: document.getElementById('stat-time'),
  btnNextMission: document.getElementById('btn-next-mission'),
  btnReplayMission: document.getElementById('btn-replay-mission'),
  btnVictoryMissions: document.getElementById('btn-victory-missions'),
};

const audio = new ShinobiAudio();
const renderer3d = new ShinobiRenderer3D(dom.canvas);
const engine = new PythonEngineBridge();

let missionCatalog = [];
let activeMissionId = 0;
let pendingNextMissionId = null;
let missionModalOpen = false;
let briefingOpen = false;
let victoryOpen = false;
let hitstopTimer = 0;
let bannerTimer = null;

// Pre-build 5 ammo pip elements once
const pipNodes = [];
for (let i = 0; i < 5; i += 1) {
  const pip = createEl('span', 'ammo-pip filled');
  dom.ammoPips.appendChild(pip);
  pipNodes.push(pip);
}

const heldKeys = new Set();
const queuedActions = {
  jump: false,
  drop: false,
  dodge: false,
  shadow: false,
  slash: false,
  shuriken: false,
  parry: false,
  grapple: false,
};

function isPaused() {
  return missionModalOpen || briefingOpen || victoryOpen;
}

function showBanner(text) {
  dom.banner.textContent = String(text || '');
  dom.banner.classList.add('visible');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    dom.banner.classList.remove('visible');
  }, 1900);
}

function renderMissionModal(statuses = null) {
  if (Array.isArray(statuses) && statuses.length === missionCatalog.length) {
    missionCatalog = missionCatalog.map((m, i) => ({ ...m, status: statuses[i] }));
  }

  dom.missionGrid.replaceChildren();
  missionCatalog.forEach((m) => {
    const stLower = String(m.status || 'LOCKED').toLowerCase();
    const card = createEl('article', `mission-card ${stLower}`);

    const artWrap = createEl('div', 'card-art-wrap');
    if (isSafeRelativeAssetPath(m.cardImage)) {
      const img = document.createElement('img');
      img.className = 'card-art';
      img.src = `./${m.cardImage}`;
      img.alt = `${m.code}: ${m.name}`;
      img.loading = 'lazy';
      artWrap.appendChild(img);
    }
    artWrap.appendChild(createEl('div', `status-pill ${stLower}`, m.status));
    card.appendChild(artWrap);

    const body = createEl('div', 'card-body');
    const info = createEl('div');
    info.appendChild(createEl('h3', '', `${m.code}: ${m.name}`));
    info.appendChild(createEl('p', '', m.desc));
    body.appendChild(info);

    const isLocked = m.status === 'LOCKED';
    const label = isLocked
      ? '🔒 LOCKED'
      : (m.status === 'COMPLETED' ? '↻ REPLAY MISSION' : '▶ PLAY MISSION');
    const btn = createEl('button', 'btn', label);
    btn.type = 'button';
    btn.disabled = isLocked;

    if (!isLocked) {
      btn.addEventListener('click', () => {
        setMissionModalOpen(false);
        switchMission(m.id);
      });
    }
    body.appendChild(btn);
    card.appendChild(body);
    dom.missionGrid.appendChild(card);
  });
}

function setMissionModalOpen(nextOpen) {
  missionModalOpen = Boolean(nextOpen);
  if (missionModalOpen) {
    setBriefingOpen(false);
    setVictoryOpen(false);
    renderMissionModal();
    dom.missionModal.classList.remove('hidden');
  } else {
    dom.missionModal.classList.add('hidden');
  }
}

function setBriefingOpen(nextOpen) {
  briefingOpen = Boolean(nextOpen);
  if (briefingOpen) {
    missionModalOpen = false;
    dom.missionModal.classList.add('hidden');
    dom.briefingModal.classList.remove('hidden');
    dom.briefingVideo.currentTime = 0;
    dom.briefingVideo.play().catch(() => {});
  } else {
    dom.briefingVideo.pause();
    dom.briefingModal.classList.add('hidden');
  }
}

function setVictoryOpen(nextOpen, summary = null) {
  victoryOpen = Boolean(nextOpen);
  if (victoryOpen && summary) {
    pendingNextMissionId = summary.nextMissionId;
    dom.victoryHeading.textContent = `${summary.missionCode}: ${summary.missionName} CLEARED`;
    dom.victoryRank.textContent = summary.rank || 'A';
    dom.statScore.textContent = String(summary.score ?? 0);
    dom.statStealth.textContent = String(summary.stealthKills ?? 0);
    dom.statParry.textContent = String(summary.parriesLanded ?? 0);
    dom.statTime.textContent = `${summary.clearTime ?? 0}s`;

    if (pendingNextMissionId !== null && pendingNextMissionId !== undefined) {
      const nextMeta = missionCatalog[pendingNextMissionId];
      dom.btnNextMission.classList.remove('hidden');
      dom.btnNextMission.textContent = nextMeta
        ? `▶ Next: ${nextMeta.code} (${nextMeta.name})`
        : '▶ Next Mission';
    } else {
      dom.btnNextMission.classList.add('hidden');
    }
    dom.victoryModal.classList.remove('hidden');
  } else {
    dom.victoryModal.classList.add('hidden');
  }
}

function switchMission(missionId) {
  setVictoryOpen(false);
  const res = engine.loadMission(missionId);
  missionCatalog = res.catalog;
  activeMissionId = res.snapshot.missionId;
  renderer3d.buildStage(missionCatalog[activeMissionId]);
  if (res.signedSave) safeWriteSave(res.signedSave);
  applySnapshot(res.snapshot, 0.016);
}

function processEngineEvents(events, snapshot) {
  if (!Array.isArray(events)) return;
  events.forEach((ev) => {
    switch (ev.type) {
      case 'banner':
        showBanner(ev.text);
        break;
      case 'particles':
        renderer3d.spawnParticles(ev.x, ev.y, ev.z, ev.color, ev.count, ev.speed);
        break;
      case 'slash_arc':
        renderer3d.spawnSlashArc(ev.x, ev.y, ev.facing, ev.ambush, ev.combo || 1);
        break;
      case 'grapple':
        renderer3d.spawnGrappleLine(ev.fromX, ev.fromY, ev.toX, ev.toY);
        break;
      case 'camera_shake':
        renderer3d.triggerCameraShake(ev.intensity, ev.duration);
        break;
      case 'hitstop':
        hitstopTimer = Math.max(hitstopTimer, ev.duration || 0.05);
        break;
      case 'sfx':
        audio.play(ev.sound);
        break;
      case 'mission_loaded':
        if (ev.missionId !== activeMissionId) {
          activeMissionId = ev.missionId;
          renderer3d.buildStage(missionCatalog[activeMissionId]);
        }
        break;
      case 'mission_completed': {
        renderMissionModal(snapshot.missionStatuses);
        const signed = engine.exportSave();
        if (signed) safeWriteSave(signed);
        setTimeout(() => setVictoryOpen(true, ev), 1250);
        break;
      }
      default:
        break;
    }
  });
}

function updateHud(snapshot) {
  const p = snapshot.player;
  const hpRatio = Math.max(0, Math.min(1, p.hp / p.maxHp));
  const shRatio = Math.max(0, Math.min(1, p.shadowEnergy / p.maxShadow));

  dom.hpFill.style.transform = `scaleX(${hpRatio})`;
  dom.hpText.textContent = String(Math.ceil(p.hp));
  dom.shadowFill.style.transform = `scaleX(${shRatio})`;
  dom.shadowText.textContent = String(Math.floor(p.shadowEnergy));

  pipNodes.forEach((pip, idx) => {
    pip.classList.toggle('filled', idx < p.shurikenAmmo);
  });

  dom.scoreBadge.textContent = `SCORE: ${snapshot.score}`;
  dom.highScoreLabel.textContent = `HIGH SCORE: ${snapshot.highScore}`;
  dom.missionTitle.textContent = `${snapshot.missionCode}: ${snapshot.missionName}`;
  dom.missionObj.textContent = snapshot.missionObjective;

  if (p.isShadowHidden) {
    dom.stealthBadge.className = 'stealth-badge hidden-active';
    dom.stealthBadge.textContent = p.y > 1.5
      ? '👁️ HIDDEN ON ROOFTOP — [S] DROP OR [J] 3× AMBUSH'
      : '👁️ SHADOW HIDDEN — UNDETECTABLE (3× CRIT)';
  } else if (p.inShadowZone) {
    dom.stealthBadge.className = 'stealth-badge in-zone';
    dom.stealthBadge.textContent = '🌑 IN SHADOW COVER — PRESS [C] TO HIDE';
  } else {
    dom.stealthBadge.className = 'stealth-badge';
    dom.stealthBadge.textContent = '☀️ EXPOSED — [Q] DODGE OR [E] GRAPPLE RAFTERS';
  }

  const b = snapshot.boss;
  if (b && b.alive && b.active) {
    dom.bossHud.classList.remove('hidden');
    dom.bossName.textContent = b.name;
    const bRatio = Math.max(0, Math.min(1, b.hp / b.maxHp));
    dom.bossFill.style.transform = `scaleX(${bRatio})`;
  } else {
    dom.bossHud.classList.add('hidden');
  }
}

function applySnapshot(snapshot, dt) {
  processEngineEvents(snapshot.events, snapshot);
  updateHud(snapshot);
  renderer3d.renderSnapshot(snapshot, dt);
}

// ---------------------------------------------------------------------------
// Input Bindings
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();

  if (k === 'm') {
    setMissionModalOpen(!missionModalOpen);
    return;
  }
  if (k === 'b') {
    setBriefingOpen(!briefingOpen);
    return;
  }
  if (e.key === 'Escape') {
    if (briefingOpen) setBriefingOpen(false);
    else if (victoryOpen) setVictoryOpen(false);
    else setMissionModalOpen(!missionModalOpen);
    return;
  }
  if (k === 'v') {
    const muted = audio.toggleMute();
    dom.btnAudio.textContent = muted ? '🔇 Muted' : '🔊 SFX';
    return;
  }
  if (isPaused()) return;

  if (!e.repeat) {
    if (k === 'w' || e.code === 'Space' || e.key === 'ArrowUp') queuedActions.jump = true;
    if (k === 's' || e.key === 'ArrowDown') queuedActions.drop = true;
    if (k === 'q') queuedActions.dodge = true;
    if (k === 'e') queuedActions.grapple = true;
    if (k === 'c' || e.key === 'Shift') queuedActions.shadow = true;
    if (k === 'j') queuedActions.slash = true;
    if (k === 'k') queuedActions.shuriken = true;
    if (k === 'l') queuedActions.parry = true;
  }

  heldKeys.add(k);
});

window.addEventListener('keyup', (e) => {
  heldKeys.delete(e.key.toLowerCase());
});

window.addEventListener('blur', () => {
  heldKeys.clear();
});

dom.canvas.addEventListener('mousedown', (e) => {
  if (isPaused()) return;
  if (e.button === 0) queuedActions.slash = true;
  if (e.button === 2) queuedActions.shuriken = true;
});
dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

dom.btnMissions.addEventListener('click', () => setMissionModalOpen(!missionModalOpen));
dom.btnCloseModal.addEventListener('click', () => setMissionModalOpen(false));
dom.btnBriefing.addEventListener('click', () => setBriefingOpen(!briefingOpen));
dom.btnCloseBriefing.addEventListener('click', () => setBriefingOpen(false));
dom.btnAudio.addEventListener('click', () => {
  const muted = audio.toggleMute();
  dom.btnAudio.textContent = muted ? '🔇 Muted' : '🔊 SFX';
});

dom.btnUnlockAll.addEventListener('click', () => {
  const res = engine.unlockAllMissions();
  missionCatalog = res.catalog;
  if (res.signedSave) safeWriteSave(res.signedSave);
  renderMissionModal(res.snapshot.missionStatuses);
  showBanner('ALL 3 MISSIONS UNLOCKED!');
});

dom.btnNextMission.addEventListener('click', () => {
  if (pendingNextMissionId !== null && pendingNextMissionId !== undefined) {
    switchMission(pendingNextMissionId);
  }
});
dom.btnReplayMission.addEventListener('click', () => switchMission(activeMissionId));
dom.btnVictoryMissions.addEventListener('click', () => setMissionModalOpen(true));

// ---------------------------------------------------------------------------
// Boot Sequence & 60 FPS Main Loop
// ---------------------------------------------------------------------------
async function boot() {
  const updateBoot = (pct, msg) => {
    dom.bootFill.style.transform = `scaleX(${Math.max(0.05, Math.min(1, pct))})`;
    dom.bootStatus.textContent = msg;
  };

  updateBoot(0.15, 'Assembling 3D Shinobi skeletal rigs & stage shaders...');
  const [, initData] = await Promise.all([
    renderer3d.preloadSprites(),
    engine.init({
      initialMission: 0,
      savedProgress: safeLoadSave(),
      onProgress: updateBoot,
    }),
  ]);

  missionCatalog = initData.catalog;
  activeMissionId = initData.snapshot.missionId;

  if (engine.mode === 'python-wasm') {
    dom.enginePill.textContent = `🐍 PYTHON WASM v${initData.version} • PURE 3D`;
    dom.enginePill.classList.add('py-active');
  } else {
    dom.enginePill.textContent = '⚡ PURE 3D ENGINE ACTIVE';
  }

  if (initData.signedSave) {
    safeWriteSave(initData.signedSave);
  }

  renderer3d.buildStage(missionCatalog[activeMissionId]);
  renderMissionModal(initData.snapshot.missionStatuses);
  applySnapshot(initData.snapshot, 0.016);

  dom.bootOverlay.classList.add('fade-out');
  setTimeout(() => dom.bootOverlay.classList.add('hidden'), 480);

  let lastTime = performance.now();
  function frameLoop(now) {
    requestAnimationFrame(frameLoop);
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;

    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - Math.min(rawDt, 0.05));
      return;
    }

    const dt = isPaused() ? 0 : Math.min(Math.max(0, rawDt), 0.05);

    let moveDir = 0;
    if (heldKeys.has('a') || heldKeys.has('arrowleft')) moveDir -= 1;
    if (heldKeys.has('d') || heldKeys.has('arrowright')) moveDir += 1;

    const frameInput = {
      dt,
      move_dir: moveDir,
      jump: queuedActions.jump,
      drop: queuedActions.drop,
      dodge: queuedActions.dodge,
      shadow: queuedActions.shadow,
      slash: queuedActions.slash,
      shuriken: queuedActions.shuriken,
      parry: queuedActions.parry,
      grapple: queuedActions.grapple,
    };

    queuedActions.jump = false;
    queuedActions.drop = false;
    queuedActions.dodge = false;
    queuedActions.shadow = false;
    queuedActions.slash = false;
    queuedActions.shuriken = false;
    queuedActions.parry = false;
    queuedActions.grapple = false;

    const snap = engine.step(frameInput);
    applySnapshot(snap, dt || 0.016);
  }

  requestAnimationFrame(frameLoop);
}

boot();
