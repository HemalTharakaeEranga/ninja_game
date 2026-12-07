// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Python WebAssembly (Pyodide) Engine Bridge for GitHub Pages (github.io).
 *
 * Mounts separate Python modules from ./src/python/*.py into Pyodide's virtual
 * filesystem and executes the authoritative Python ShinobiEngine at 60 FPS via
 * zero-leak JSON FFI calls. Includes an offline fallback engine if CDN is unreachable.
 */

const PYTHON_MODULES = Object.freeze([
  'security.py',
  'missions.py',
  'entities.py',
  'engine.py',
  '__init__.py',
]);

const FALLBACK_CATALOG = Object.freeze([
  {
    id: 0,
    code: 'MISSION 01',
    name: 'THE INFILTRATION',
    subtitle: 'Approach the Outpost stealthily.',
    objective: 'Grapple [E] or Jump [W] across pagoda eaves • Ambush patrols & Outpost Commander',
    desc: 'Leap across rain-slicked moonlit pagoda rooftops, vanish beneath dark temple eaves, and eliminate the Outpost Commander.',
    status: 'COMPLETED',
    cardImage: 'assets/ui/card_mission_01.jpg',
    backdropImage: 'assets/backgrounds/mission_01_bg.jpg',
    skyColor: 0x070d19,
    fogColor: 0x0b1526,
    floorColor: 0x1e293b,
    pillarColor: 0x161e2e,
    lanternColor: 0xff7b00,
    platforms: [
      { x: -12, y: 2.3, w: 6.5, h: 0.4, shadow: true },
      { x: -3, y: 3.6, w: 6.0, h: 0.4, shadow: false },
      { x: 6, y: 2.5, w: 6.5, h: 0.4, shadow: true },
      { x: 15, y: 3.9, w: 6.0, h: 0.4, shadow: true },
    ],
    shadowZones: [
      { x: -18, y: 0.0, w: 5.0 },
      { x: -12, y: 2.3, w: 6.5 },
      { x: 6, y: 2.5, w: 6.5 },
      { x: 15, y: 3.9, w: 6.0 },
    ],
    enemies: [
      { type: 'rivalGrunt', x: -6, y: 0, hp: 60 },
      { type: 'rivalGrunt', x: 3, y: 0, hp: 60 },
      { type: 'castleGuard', x: 11, y: 0, hp: 100 },
    ],
    boss: { name: 'OUTPOST COMMANDER', x: 22, y: 0, hp: 220 },
  },
  {
    id: 1,
    code: 'MISSION 02',
    name: 'CASTLE INTRUSION',
    subtitle: 'Locate and assassinate the warlord.',
    objective: 'Hide in upper rafters [C] • Grapple [E] • Defeat Rival Ninjas & Rogue Clan Leader',
    desc: "Infiltrate the Warlord's indoor tatami hall. Climb into dark ceiling rafters [C] to vanish and duel the Rogue Clan Leader.",
    status: 'ACTIVE',
    cardImage: 'assets/ui/card_mission_02.jpg',
    backdropImage: 'assets/backgrounds/mission_02_bg.jpg',
    skyColor: 0x110c14,
    fogColor: 0x1a121e,
    floorColor: 0x3f2e21,
    pillarColor: 0x221510,
    lanternColor: 0xff3d00,
    platforms: [
      { x: -11, y: 2.7, w: 6.5, h: 0.35, shadow: true },
      { x: 0, y: 3.9, w: 7.5, h: 0.35, shadow: true },
      { x: 11, y: 2.7, w: 6.5, h: 0.35, shadow: true },
      { x: 21, y: 0.7, w: 8.0, h: 0.7, shadow: false },
    ],
    shadowZones: [
      { x: -17, y: 0.0, w: 4.8 },
      { x: -11, y: 2.7, w: 6.5 },
      { x: 0, y: 3.9, w: 7.5 },
      { x: 11, y: 2.7, w: 6.5 },
    ],
    enemies: [
      { type: 'rivalGrunt', x: -4, y: 0, hp: 70 },
      { type: 'castleGuard', x: 5, y: 0, hp: 110 },
      { type: 'rivalGrunt', x: 13, y: 0, hp: 70 },
    ],
    boss: { name: 'FINAL BOSS: THE ROGUE CLAN LEADER', x: 22, y: 0.7, hp: 280 },
  },
  {
    id: 2,
    code: 'MISSION 03',
    name: 'FOREST ESCAPE',
    subtitle: 'Flee the territory before dawn.',
    objective: 'Cross the bamboo gorge • Parry [L] elite guards • Slay the Enraged Demon Warlord',
    desc: 'Cross the misty bamboo gorge bridge under moonlight. Use bamboo canopy shadows to evade elite assassins and defeat the Demon Warlord.',
    status: 'LOCKED',
    cardImage: 'assets/ui/card_mission_03.jpg',
    backdropImage: 'assets/backgrounds/mission_03_bg.jpg',
    skyColor: 0x051214,
    fogColor: 0x091e22,
    floorColor: 0x292524,
    pillarColor: 0x0f2922,
    lanternColor: 0x38bdf8,
    platforms: [
      { x: -10, y: 2.5, w: 5.8, h: 0.35, shadow: true },
      { x: 1, y: 3.4, w: 6.6, h: 0.35, shadow: true },
      { x: 12, y: 2.5, w: 5.8, h: 0.35, shadow: true },
    ],
    shadowZones: [
      { x: -16.5, y: 0.0, w: 5.0 },
      { x: -10, y: 2.5, w: 5.8 },
      { x: 1, y: 3.4, w: 6.6 },
      { x: 12, y: 2.5, w: 5.8 },
    ],
    enemies: [
      { type: 'castleGuard', x: -3, y: 0, hp: 120 },
      { type: 'rivalGrunt', x: 6, y: 0, hp: 85 },
      { type: 'castleGuard', x: 14, y: 0, hp: 120 },
    ],
    boss: { name: 'ENRAGED DEMON CLAN LEADER', x: 23, y: 0, hp: 340 },
  },
]);

class OfflineFallbackEngine {
  constructor(initialMission = 1) {
    this.statuses = FALLBACK_CATALOG.map((m) => m.status);
    this.missionIdx = initialMission;
    this.score = 0;
    this.highScore = 0;
    this.nextStarId = 1;
    this.events = [];
    this.loadMission(initialMission);
  }

  getCatalog() {
    return FALLBACK_CATALOG.map((m, idx) => ({ ...m, status: this.statuses[idx] }));
  }

  loadMission(idx) {
    if (this.statuses[idx] === 'LOCKED') {
      this.events.push({ type: 'banner', text: 'MISSION LOCKED — COMPLETE PREVIOUS MISSION' });
      return { catalog: this.getCatalog(), snapshot: this.snapshot(), signedSave: '' };
    }
    this.missionIdx = idx;
    const m = FALLBACK_CATALOG[idx];
    this.player = {
      x: -16, y: 0, vx: 0, vy: 0, facing: 1, onGround: true, jumpsLeft: 2,
      hp: 100, maxHp: 100, shadowEnergy: 100, maxShadow: 100,
      shurikenAmmo: 5, maxShuriken: 5, regenTimer: 0, starCd: 0,
      inShadowZone: false, isShadowHidden: false,
      attackTimer: 0, parryTimer: 0, parryCd: 0, grappleCd: 0, invulnTimer: 0,
      pose: 'ninjaIdle',
    };
    this.enemies = m.enemies.map((e, i) => ({
      id: i + 1, type: e.type, x: e.x, y: e.y, startX: e.x, dir: -1,
      hp: e.hp, maxHp: e.hp, cd: 0.4, stagger: 0, hitFlash: 0, alerted: false,
    }));
    this.boss = {
      name: m.boss.name, x: m.boss.x, y: m.boss.y, facing: -1,
      hp: m.boss.hp, maxHp: m.boss.hp, cd: 1.1, stagger: 0, hitFlash: 0, active: false, handled: false,
    };
    this.shurikens = [];
    this.events.push({ type: 'mission_loaded', missionId: idx, title: `${m.code}: ${m.name}` });
    this.events.push({ type: 'banner', text: `${m.code}: ${m.name}` });
    return { catalog: this.getCatalog(), snapshot: this.snapshot(), signedSave: '' };
  }

  step(input) {
    const dt = Math.max(0, Math.min(0.05, Number(input.dt) || 0));
    const p = this.player;
    const m = FALLBACK_CATALOG[this.missionIdx];

    if (input.jump && p.jumpsLeft > 0) {
      p.vy = 11.3; p.onGround = false; p.jumpsLeft -= 1;
      this.events.push({ type: 'sfx', sound: 'jump' });
    }
    if (input.grapple && p.grappleCd <= 0) {
      let best = null; let bestD = 999;
      m.platforms.forEach((pl) => {
        const dx = pl.x - p.x; const dy = pl.y - p.y;
        if (dy > 0.55 && Math.abs(dx) <= 8.8 && Math.hypot(dx, dy) < bestD) {
          bestD = Math.hypot(dx, dy); best = pl;
        }
      });
      if (best) {
        this.events.push({ type: 'grapple', fromX: p.x, fromY: p.y + 1.4, toX: best.x, toY: best.y + 1.2 });
        p.x = best.x; p.y = best.y; p.vy = 1.8; p.grappleCd = 0.9; p.jumpsLeft = 2;
        this.events.push({ type: 'sfx', sound: 'grapple' });
      }
    }
    if (input.shadow) {
      if (p.isShadowHidden) {
        p.isShadowHidden = false;
        this.events.push({ type: 'banner', text: 'SHADOW MELD RELEASED' });
      } else if (p.inShadowZone || p.shadowEnergy >= 20) {
        p.isShadowHidden = true;
        this.events.push({ type: 'banner', text: p.inShadowZone ? 'SHADOW HIDDEN (INFINITE COVER)' : 'SHADOW VEIL ACTIVE' });
      }
    }
    if (input.slash && p.attackTimer <= 0) {
      p.attackTimer = 0.32;
      const ambush = p.isShadowHidden;
      if (ambush) {
        p.isShadowHidden = false; p.vy = 6.3;
        this.events.push({ type: 'banner', text: '3X SHADOW AMBUSH STRIKE!' });
      }
      this.events.push({ type: 'slash_arc', x: p.x + p.facing * 1.15, y: p.y + 1.45, facing: p.facing, ambush });
      this.events.push({ type: 'sfx', sound: ambush ? 'ambush' : 'slash' });
      const dmg = ambush ? 96 : 34;
      this.enemies.forEach((e) => {
        if (e.hp > 0 && Math.sign(e.x - p.x || p.facing) === p.facing && Math.abs(e.x - p.x) <= 3.3 && Math.abs(e.y - p.y) < 2.25) {
          e.hp = Math.max(0, e.hp - dmg); e.hitFlash = 0.2; e.x += p.facing * 0.9;
          if (e.hp <= 0) this.score += ambush ? 250 : 100;
        }
      });
      if (this.boss.hp > 0 && Math.abs(this.boss.x - p.x) <= 3.95 && Math.abs(this.boss.y - p.y) < 2.85) {
        this.boss.hp = Math.max(0, this.boss.hp - dmg); this.boss.hitFlash = 0.2;
      }
    }
    if (input.shuriken && p.starCd <= 0 && p.shurikenAmmo > 0) {
      p.shurikenAmmo -= 1; p.starCd = 0.22;
      this.shurikens.push({ id: this.nextStarId++, x: p.x + p.facing * 0.9, y: p.y + 1.52, vx: p.facing * 20.5, rotation: 0, life: 1.45 });
      this.events.push({ type: 'sfx', sound: 'shuriken' });
    }
    if (input.parry && p.parryCd <= 0) {
      p.parryTimer = 0.45; p.parryCd = 0.72;
      this.events.push({ type: 'sfx', sound: 'parry_stance' });
    }

    if (dt <= 0) return this.snapshot();
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.parryCd = Math.max(0, p.parryCd - dt);
    p.grappleCd = Math.max(0, p.grappleCd - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.starCd = Math.max(0, p.starCd - dt);
    if (p.shurikenAmmo < p.maxShuriken) {
      p.regenTimer += dt;
      if (p.regenTimer >= 1.75) { p.regenTimer = 0; p.shurikenAmmo += 1; }
    }

    const dir = Math.sign(Number(input.move_dir) || 0);
    if (dir !== 0) p.facing = dir;
    p.vx = dir * (p.isShadowHidden ? 5.3 : 8.3);
    p.x = Math.max(-21, Math.min(26, p.x + p.vx * dt));

    const prevY = p.y;
    p.vy -= 26 * dt;
    p.y += p.vy * dt;
    p.onGround = false;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.onGround = true; p.jumpsLeft = 2; }
    m.platforms.forEach((pl) => {
      if (Math.abs(p.x - pl.x) <= pl.w * 0.5 && p.vy <= 0 && prevY >= pl.y - 0.18 && p.y <= pl.y) {
        p.y = pl.y; p.vy = 0; p.onGround = true; p.jumpsLeft = 2;
      }
    });

    p.inShadowZone = m.shadowZones.some((z) => Math.abs(p.x - z.x) <= z.w * 0.5 && Math.abs(p.y - z.y) <= 1.25);
    if (p.isShadowHidden && !p.inShadowZone) {
      p.shadowEnergy = Math.max(0, p.shadowEnergy - 21 * dt);
      if (p.shadowEnergy <= 0) p.isShadowHidden = false;
    } else {
      p.shadowEnergy = Math.min(p.maxShadow, p.shadowEnergy + (p.inShadowZone ? 25 : 7) * dt);
    }
    p.pose = p.attackTimer > 0 ? 'ninjaSlash' : (p.isShadowHidden ? 'ninjaShadow' : (!p.onGround ? 'ninjaSlash' : 'ninjaIdle'));

    this.shurikens = this.shurikens.filter((s) => {
      s.x += s.vx * dt; s.rotation -= s.vx * dt * 1.4; s.life -= dt;
      let hit = false;
      this.enemies.forEach((e) => {
        if (!hit && e.hp > 0 && Math.abs(e.x - s.x) < 1.05 && Math.abs(e.y + 1.4 - s.y) < 1.55) {
          e.hp = Math.max(0, e.hp - 28); e.hitFlash = 0.16; hit = true;
        }
      });
      if (!hit && this.boss.hp > 0 && Math.abs(this.boss.x - s.x) < 1.35 && Math.abs(this.boss.y + 1.8 - s.y) < 2.25) {
        this.boss.hp = Math.max(0, this.boss.hp - 22); this.boss.hitFlash = 0.16; hit = true;
      }
      return !hit && s.life > 0;
    });

    this.enemies.forEach((e) => {
      if (e.hp <= 0) return;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const dx = p.x - e.x;
      const see = !p.isShadowHidden && Math.abs(dx) < 10 && Math.abs(p.y - e.y) < 2.2;
      if (see) {
        e.dir = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 1.85) e.x += e.dir * 3.8 * dt;
        else {
          e.cd -= dt;
          if (e.cd <= 0) {
            e.cd = 1.35;
            if (p.parryTimer > 0) this.events.push({ type: 'banner', text: 'BLADE PARRIED!' });
            else if (p.invulnTimer <= 0) { p.hp = Math.max(0, p.hp - 12); p.invulnTimer = 0.62; }
          }
        }
      } else {
        e.x += e.dir * 1.65 * dt;
        if (Math.abs(e.x - e.startX) > 3.5) e.dir *= -1;
      }
    });

    const b = this.boss;
    if (b.hp > 0) {
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      const dx = p.x - b.x;
      if (Math.abs(dx) < 13) b.active = true;
      if (b.active && !p.isShadowHidden) {
        b.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 2.45) b.x += b.facing * 3.15 * dt;
        else {
          b.cd -= dt;
          if (b.cd <= 0) {
            b.cd = 1.55;
            if (p.parryTimer > 0) this.events.push({ type: 'banner', text: 'WARLORD GREATSWORD PARRIED!' });
            else if (p.invulnTimer <= 0) { p.hp = Math.max(0, p.hp - 20); p.invulnTimer = 0.72; }
          }
        }
      }
    } else if (!b.handled) {
      b.handled = true;
      this.statuses[this.missionIdx] = 'COMPLETED';
      if (this.statuses[this.missionIdx + 1] === 'LOCKED') this.statuses[this.missionIdx + 1] = 'ACTIVE';
      this.events.push({ type: 'mission_completed', missionId: this.missionIdx });
    }

    if (p.hp <= 0) this.loadMission(this.missionIdx);
    this.highScore = Math.max(this.highScore, this.score);
    return this.snapshot();
  }

  snapshot() {
    const m = FALLBACK_CATALOG[this.missionIdx];
    const p = this.player;
    const b = this.boss;
    const ev = this.events.splice(0, this.events.length);
    return {
      missionId: this.missionIdx,
      missionCode: m.code,
      missionName: m.name,
      missionObjective: m.objective,
      missionStatuses: [...this.statuses],
      score: this.score,
      highScore: this.highScore,
      player: {
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, onGround: p.onGround,
        hp: p.hp, maxHp: p.maxHp, shadowEnergy: p.shadowEnergy, maxShadow: p.maxShadow,
        shurikenAmmo: p.shurikenAmmo, maxShuriken: p.maxShuriken,
        inShadowZone: p.inShadowZone, isShadowHidden: p.isShadowHidden,
        parryActive: p.parryTimer > 0, invuln: p.invulnTimer > 0, pose: p.pose,
      },
      enemies: this.enemies.map((e) => ({
        id: e.id, type: e.type, x: e.x, y: e.y, dir: e.dir,
        hp: e.hp, maxHp: e.maxHp, alive: e.hp > 0, hitFlash: e.hitFlash > 0,
        staggered: false, alerted: e.alerted,
      })),
      boss: {
        name: b.name, x: b.x, y: b.y, facing: b.facing,
        hp: b.hp, maxHp: b.maxHp, alive: b.hp > 0, active: b.active, hitFlash: b.hitFlash > 0, staggered: false,
      },
      shurikens: this.shurikens.map((s) => ({ id: s.id, x: s.x, y: s.y, rotation: s.rotation })),
      events: ev,
    };
  }
}

export class PythonEngineBridge {
  constructor() {
    this.pyodide = null;
    this.pyPkg = null;
    this.fallback = null;
    this.mode = 'loading';
  }

  async init({ initialMission = 1, savedProgress = null, onProgress = () => {} } = {}) {
    try {
      if (typeof window.loadPyodide !== 'function') {
        throw new Error('Pyodide runtime script unavailable');
      }

      onProgress(0.25, 'Booting CPython WebAssembly Runtime (Pyodide v0.26.4)...');
      this.pyodide = await window.loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
      });

      onProgress(0.6, 'Loading separate Python game modules (./src/python/*.py)...');
      this.pyodide.FS.mkdirTree('/app/ninja_engine');

      await Promise.all(
        PYTHON_MODULES.map(async (filename) => {
          const resp = await fetch(`./src/python/${filename}`, { cache: 'no-cache' });
          if (!resp.ok) {
            throw new Error(`Failed to fetch Python module ${filename}: HTTP ${resp.status}`);
          }
          const sourceText = await resp.text();
          this.pyodide.FS.writeFile(`/app/ninja_engine/${filename}`, sourceText, { encoding: 'utf8' });
        })
      );

      onProgress(0.85, 'Compiling & verifying Python ShinobiEngine state machine...');
      await this.pyodide.runPythonAsync(`
import sys
if '/app' not in sys.path:
    sys.path.insert(0, '/app')
import ninja_engine
`);
      this.pyPkg = this.pyodide.globals.get('ninja_engine');
      const rawInit = this.pyPkg.bridge_init_json(initialMission, savedProgress);
      const parsed = JSON.parse(rawInit);
      this.mode = 'python-wasm';
      onProgress(1.0, 'Python WebAssembly Shinobi Engine Ready!');
      return parsed;
    } catch (err) {
      console.warn('Pyodide unavailable; switching to offline resilient engine:', err);
      this.fallback = new OfflineFallbackEngine(initialMission);
      this.mode = 'offline-fallback';
      onProgress(1.0, 'Offline Engine Ready');
      return {
        version: '1.0.0-offline',
        catalog: this.fallback.getCatalog(),
        snapshot: this.fallback.snapshot(),
        signedSave: '',
      };
    }
  }

  step(frameInput) {
    if (this.mode === 'python-wasm' && this.pyPkg) {
      const jsonOut = this.pyPkg.bridge_step_json(JSON.stringify(frameInput));
      return JSON.parse(jsonOut);
    }
    return this.fallback.step(frameInput);
  }

  loadMission(missionId) {
    if (this.mode === 'python-wasm' && this.pyPkg) {
      const jsonOut = this.pyPkg.bridge_load_mission_json(Number(missionId));
      return JSON.parse(jsonOut);
    }
    return this.fallback.loadMission(Number(missionId));
  }

  exportSave() {
    if (this.mode === 'python-wasm' && this.pyPkg) {
      return this.pyPkg.bridge_export_save();
    }
    return '';
  }
}
