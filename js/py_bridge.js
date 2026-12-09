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
    theme: 'courtyard',
    subtitle: 'Infiltrate the Inner Courtyard.',
    objectiveGuards: 'Drop from rooftop [S] & ambush courtyard patrols',
    objectiveBoss: 'Duel & defeat the Outpost Commander at the Inner Gate',
    desc: 'Begin perched on the rain-slicked pagoda rooftop. Drop into the moonlit bamboo courtyard, ambush patrolling guards, and defeat the Outpost Commander.',
    status: 'ACTIVE',
    cardImage: 'assets/ui/card_mission_01.jpg',
    backdropImage: 'assets/backgrounds/mission_01_bg.jpg',
    skyColor: 0x070e1a,
    fogColor: 0x0c1726,
    floorColor: 0x232b38,
    pillarColor: 0x191f2c,
    lanternColor: 0xff8c24,
    startX: -17.5,
    startY: 3.6,
    startHidden: true,
    platforms: [
      { x: -17.5, y: 3.6, w: 6.0, h: 0.45, shadow: true },
      { x: -6.0, y: 3.2, w: 6.2, h: 0.4, shadow: true },
      { x: 5.5, y: 3.6, w: 6.4, h: 0.4, shadow: true },
      { x: 16.0, y: 3.3, w: 5.6, h: 0.4, shadow: true },
    ],
    shadowZones: [
      { x: -17.5, y: 3.6, w: 6.0 },
      { x: -6.0, y: 3.2, w: 6.2 },
      { x: 5.5, y: 3.6, w: 6.4 },
      { x: 16.0, y: 3.3, w: 5.6 },
    ],
    enemies: [
      { type: 'rivalGrunt', x: -8.5, y: 0, hp: 65 },
      { type: 'rivalGrunt', x: 1.0, y: 0, hp: 65 },
      { type: 'castleGuard', x: 10.5, y: 0, hp: 105 },
    ],
    boss: { name: 'OUTPOST COMMANDER', x: 22.0, y: 0, hp: 220, fireWave: false, flameSword: false },
  },
  {
    id: 1,
    code: 'MISSION 02',
    name: 'CASTLE INTRUSION',
    theme: 'castle',
    subtitle: 'Locate and assassinate the Rogue Clan Leader.',
    objectiveGuards: 'Clear Castle Hall guards using rafters [E] & Shadow Meld [C]',
    objectiveBoss: 'Dodge [Q] flaming waves & slay the Rogue Clan Leader',
    desc: "Breach the Warlord's grand tatami hall. Climb into dark wooden ceiling rafters, parry armored samurai, and survive the Rogue Clan Leader's flaming greatsword.",
    status: 'LOCKED',
    cardImage: 'assets/ui/card_mission_02.jpg',
    backdropImage: 'assets/backgrounds/mission_02_bg.jpg',
    skyColor: 0x110b12,
    fogColor: 0x1a111c,
    floorColor: 0x4a3828,
    pillarColor: 0x261711,
    lanternColor: 0xff3b14,
    startX: -17.5,
    startY: 0.0,
    startHidden: false,
    platforms: [
      { x: -11.0, y: 2.9, w: 6.6, h: 0.35, shadow: true },
      { x: 0.0, y: 4.0, w: 7.6, h: 0.35, shadow: true },
      { x: 11.0, y: 2.9, w: 6.6, h: 0.35, shadow: true },
      { x: 21.5, y: 0.65, w: 8.2, h: 0.65, shadow: false },
    ],
    shadowZones: [
      { x: -17.5, y: 0.0, w: 4.8 },
      { x: -11.0, y: 2.9, w: 6.6 },
      { x: 0.0, y: 4.0, w: 7.6 },
      { x: 11.0, y: 2.9, w: 6.6 },
    ],
    enemies: [
      { type: 'rivalGrunt', x: -5.0, y: 0, hp: 75 },
      { type: 'castleGuard', x: 4.5, y: 0, hp: 115 },
      { type: 'rivalGrunt', x: 13.0, y: 0, hp: 75 },
    ],
    boss: { name: 'BOSS: ROGUE CLAN LEADER', x: 22.5, y: 0.65, hp: 280, fireWave: true, flameSword: true },
  },
  {
    id: 2,
    code: 'MISSION 03',
    name: 'FOREST ESCAPE',
    theme: 'forest',
    subtitle: 'Flee the bamboo gorge before dawn.',
    objectiveGuards: 'Break through the bridge ambush patrols',
    objectiveBoss: 'Defeat the Enraged Demon Warlord & escape before dawn',
    desc: 'Sprint across the moonlit bamboo gorge rope bridge while hunted by elite clan assassins. Master blade parries and aerial flips to slay the Enraged Demon Warlord.',
    status: 'LOCKED',
    cardImage: 'assets/ui/card_mission_03.jpg',
    backdropImage: 'assets/backgrounds/mission_03_bg.jpg',
    skyColor: 0x051316,
    fogColor: 0x091f24,
    floorColor: 0x2d2622,
    pillarColor: 0x0f2b23,
    lanternColor: 0x38bdf8,
    startX: -17.5,
    startY: 0.0,
    startHidden: false,
    platforms: [
      { x: -10.0, y: 2.8, w: 6.0, h: 0.35, shadow: true },
      { x: 1.0, y: 3.7, w: 6.8, h: 0.35, shadow: true },
      { x: 12.0, y: 2.8, w: 6.0, h: 0.35, shadow: true },
    ],
    shadowZones: [
      { x: -17.0, y: 0.0, w: 5.0 },
      { x: -10.0, y: 2.8, w: 6.0 },
      { x: 1.0, y: 3.7, w: 6.8 },
      { x: 12.0, y: 2.8, w: 6.0 },
    ],
    enemies: [
      { type: 'castleGuard', x: -3.5, y: 0, hp: 120 },
      { type: 'rivalGrunt', x: 6.0, y: 0, hp: 85 },
      { type: 'castleGuard', x: 14.0, y: 0, hp: 120 },
    ],
    boss: { name: 'BOSS: ENRAGED DEMON WARLORD', x: 23.0, y: 0, hp: 340, fireWave: true, flameSword: true },
  },
]);

class OfflineFallbackEngine {
  constructor(initialMission = 0) {
    this.statuses = FALLBACK_CATALOG.map((m) => m.status);
    this.missionIdx = initialMission;
    this.score = 0;
    this.highScore = 0;
    this.stealthKills = 0;
    this.parriesLanded = 0;
    this.missionTime = 0;
    this.damageTaken = 0;
    this.nextStarId = 1;
    this.nextWaveId = 1;
    this.events = [];
    this.loadMission(initialMission, true);
  }

  getCatalog() {
    return FALLBACK_CATALOG.map((m, idx) => ({
      ...m,
      status: this.statuses[idx],
      objective: m.objectiveGuards,
      bossFlameSword: m.boss.flameSword,
    }));
  }

  unlockAll() {
    this.statuses = this.statuses.map((s) => (s === 'LOCKED' ? 'ACTIVE' : s));
    this.events.push({ type: 'banner', text: 'ALL MISSIONS UNLOCKED — PRACTICE MODE' });
    return { catalog: this.getCatalog(), snapshot: this.snapshot(), signedSave: '' };
  }

  loadMission(idx, force = false) {
    if (!force && this.statuses[idx] === 'LOCKED') {
      this.events.push({ type: 'banner', text: 'MISSION LOCKED — COMPLETE PREVIOUS MISSION' });
      return { catalog: this.getCatalog(), snapshot: this.snapshot(), signedSave: '' };
    }
    this.missionIdx = idx;
    this.missionTime = 0;
    this.damageTaken = 0;
    this.stealthKills = 0;
    this.parriesLanded = 0;
    const m = FALLBACK_CATALOG[idx];
    this.player = {
      x: m.startX, y: m.startY, vx: 0, vy: 0, facing: 1, onGround: true, jumpsLeft: 2,
      hp: 100, maxHp: 100, shadowEnergy: 100, maxShadow: 100,
      shurikenAmmo: 5, maxShuriken: 5, regenTimer: 0, starCd: 0, throwTimer: 0,
      inShadowZone: m.startHidden, isShadowHidden: m.startHidden,
      attackTimer: 0, comboStep: 0, comboReset: 0, isAmbush: false,
      dodgeTimer: 0, dodgeCd: 0, dropTimer: 0, parryTimer: 0, parryCd: 0,
      grappleTimer: 0, grappleCd: 0, invulnTimer: 0, hurtTimer: 0, isFlipping: false,
      animState: m.startHidden ? 'crouch_stealth' : 'idle', animTime: 0,
      pose: m.startHidden ? 'ninjaShadow' : 'ninjaIdle',
    };
    this.enemies = m.enemies.map((e, i) => ({
      id: i + 1, type: e.type, x: e.x, y: e.y, startX: e.x, dir: -1,
      hp: e.hp, maxHp: e.hp, cd: 0.45, aiState: 'patrol', stateTimer: 0,
      animTime: 0, stagger: 0, hitFlash: 0, deathTimer: 0, alerted: false,
    }));
    this.boss = {
      name: m.boss.name, x: m.boss.x, y: m.boss.y, facing: -1,
      hp: m.boss.hp, maxHp: m.boss.hp, fireWave: m.boss.fireWave, flameSword: m.boss.flameSword,
      cd: 1.0, fwCd: 2.6, aiState: 'idle', stateTimer: 0, animTime: 0,
      stagger: 0, hitFlash: 0, deathTimer: 0, active: false, handled: false,
    };
    this.shurikens = [];
    this.fireWaves = [];
    this.events.push({ type: 'mission_loaded', missionId: idx, title: `${m.code}: ${m.name}` });
    this.events.push({ type: 'banner', text: `${m.code}: ${m.name}` });
    return { catalog: this.getCatalog(), snapshot: this.snapshot(), signedSave: '' };
  }

  _setAnim(st, reset = false) {
    if (this.player.animState !== st || reset) {
      this.player.animState = st;
      this.player.animTime = 0;
    }
  }

  step(input) {
    const dt = Math.max(0, Math.min(0.05, Number(input.dt) || 0));
    const p = this.player;
    const m = FALLBACK_CATALOG[this.missionIdx];

    if (input.jump && p.dodgeTimer <= 0 && p.jumpsLeft > 0) {
      const dbl = !p.onGround || p.jumpsLeft === 1;
      p.vy = dbl ? 11.8 : 11.4; p.onGround = false; p.jumpsLeft -= 1; p.isFlipping = dbl;
      this._setAnim(dbl ? 'flip' : 'jump', true);
      this.events.push({ type: 'sfx', sound: 'jump' });
    }
    if (input.drop && p.y > 0.25 && p.onGround) {
      p.dropTimer = 0.24; p.y = Math.max(0, p.y - 0.22); p.vy = -2.8; p.onGround = false; p.isFlipping = true;
      this._setAnim('flip', true);
      this.events.push({ type: 'sfx', sound: 'jump' });
    }
    if (input.dodge && p.dodgeCd <= 0 && p.dodgeTimer <= 0) {
      if (input.move_dir) p.facing = Math.sign(input.move_dir);
      p.dodgeTimer = 0.36; p.dodgeCd = 0.58; p.invulnTimer = Math.max(p.invulnTimer, 0.34);
      this._setAnim('dodge', true);
      this.events.push({ type: 'sfx', sound: 'dodge' });
    }
    if (input.grapple && p.grappleCd <= 0) {
      let best = null; let bestD = 999;
      m.platforms.forEach((pl) => {
        const dx = pl.x - p.x; const dy = pl.y - p.y;
        if (dy > 0.55 && Math.abs(dx) <= 9.2 && Math.hypot(dx, dy) < bestD) {
          bestD = Math.hypot(dx, dy); best = pl;
        }
      });
      if (best) {
        this.events.push({ type: 'grapple', fromX: p.x, fromY: p.y + 1.4, toX: best.x, toY: best.y + 1.2 });
        p.x = best.x; p.y = best.y; p.vy = 1.6; p.grappleCd = 0.85; p.grappleTimer = 0.26; p.jumpsLeft = 2; p.isFlipping = false;
        this._setAnim('grapple', true);
        this.events.push({ type: 'sfx', sound: 'grapple' });
      }
    }
    if (input.shadow) {
      if (p.isShadowHidden) {
        p.isShadowHidden = false;
        this.events.push({ type: 'banner', text: 'SHADOW MELD RELEASED' });
      } else if (p.inShadowZone || p.shadowEnergy >= 20) {
        p.isShadowHidden = true;
        this._setAnim('crouch_stealth', true);
        this.events.push({ type: 'banner', text: p.inShadowZone ? 'SHADOW HIDDEN (INFINITE COVER)' : 'SHADOW VEIL ACTIVE' });
      }
    }
    if (input.slash && p.attackTimer <= 0 && p.dodgeTimer <= 0) {
      const ambush = p.isShadowHidden;
      if (ambush) {
        p.isShadowHidden = false; p.isAmbush = true; p.attackTimer = 0.36; p.comboStep = 3; p.vy = 6.2; p.isFlipping = true;
        this._setAnim('ambush_slash', true);
        this.events.push({ type: 'banner', text: '3X SHADOW AMBUSH STRIKE!' });
      } else {
        p.isAmbush = false;
        p.comboStep = p.comboReset > 0 ? (p.comboStep % 3) + 1 : 1;
        p.comboReset = 0.68; p.attackTimer = 0.3;
        p.x = Math.max(-21, Math.min(26, p.x + p.facing * 0.42));
        this._setAnim(`slash_${p.comboStep}`, true);
      }
      this.events.push({ type: 'slash_arc', x: p.x + p.facing * 1.15, y: p.y + 1.42, facing: p.facing, ambush, combo: p.comboStep });
      this.events.push({ type: 'sfx', sound: ambush ? 'ambush' : 'slash' });
      const dmg = ambush ? 98 : (p.comboStep === 3 ? 44 : 34);
      this.enemies.forEach((e) => {
        if (e.hp > 0 && Math.abs(e.x - p.x) <= 3.4 && Math.abs(e.y - p.y) < 2.35) {
          e.hp = Math.max(0, e.hp - dmg); e.hitFlash = 0.22; e.stagger = 0.42; e.aiState = 'stagger'; e.x += p.facing * 0.9;
          if (e.hp <= 0) { e.aiState = 'dead'; this.score += ambush ? 260 : 110; if (ambush) this.stealthKills += 1; }
        }
      });
      if (this.boss.hp > 0 && Math.abs(this.boss.x - p.x) <= 4.0 && Math.abs(this.boss.y - p.y) < 2.9) {
        this.boss.active = true; this.boss.hp = Math.max(0, this.boss.hp - dmg); this.boss.hitFlash = 0.22;
      }
    }
    if (input.shuriken && p.starCd <= 0 && p.shurikenAmmo > 0 && p.dodgeTimer <= 0) {
      p.shurikenAmmo -= 1; p.starCd = 0.22; p.throwTimer = 0.22;
      this._setAnim('throw', true);
      this.shurikens.push({ id: this.nextStarId++, x: p.x + p.facing * 0.9, y: p.y + 1.5, vx: p.facing * 21, rotation: 0, life: 1.45 });
      this.events.push({ type: 'sfx', sound: 'shuriken' });
    }
    if (input.parry && p.parryCd <= 0 && p.dodgeTimer <= 0) {
      p.parryTimer = 0.48; p.parryCd = 0.72;
      this._setAnim('parry', true);
      this.events.push({ type: 'sfx', sound: 'parry_stance' });
    }

    if (dt <= 0) return this.snapshot();
    this.missionTime += dt;
    p.animTime += dt;
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.comboReset = Math.max(0, p.comboReset - dt);
    p.throwTimer = Math.max(0, p.throwTimer - dt);
    p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    p.dropTimer = Math.max(0, p.dropTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.parryCd = Math.max(0, p.parryCd - dt);
    p.grappleTimer = Math.max(0, p.grappleTimer - dt);
    p.grappleCd = Math.max(0, p.grappleCd - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.starCd = Math.max(0, p.starCd - dt);

    if (p.shurikenAmmo < p.maxShuriken) {
      p.regenTimer += dt;
      if (p.regenTimer >= 1.7) { p.regenTimer = 0; p.shurikenAmmo += 1; }
    }

    const dir = Math.sign(Number(input.move_dir) || 0);
    if (p.dodgeTimer > 0) p.vx = p.facing * 14.5;
    else {
      if (dir !== 0) p.facing = dir;
      p.vx = dir * (p.isShadowHidden ? 5.4 : 8.6);
    }
    p.x = Math.max(-21, Math.min(26, p.x + p.vx * dt));

    const prevY = p.y;
    p.vy -= 26.5 * dt;
    p.y += p.vy * dt;
    p.onGround = false;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.onGround = true; p.jumpsLeft = 2; p.isFlipping = false; }
    if (p.dropTimer <= 0) {
      m.platforms.forEach((pl) => {
        if (Math.abs(p.x - pl.x) <= pl.w * 0.5 && p.vy <= 0 && prevY >= pl.y - 0.18 && p.y <= pl.y) {
          p.y = pl.y; p.vy = 0; p.onGround = true; p.jumpsLeft = 2; p.isFlipping = false;
        }
      });
    }

    p.inShadowZone = m.shadowZones.some((z) => Math.abs(p.x - z.x) <= z.w * 0.5 && Math.abs(p.y - z.y) <= 1.25);
    if (p.isShadowHidden && !p.inShadowZone) {
      p.shadowEnergy = Math.max(0, p.shadowEnergy - 20 * dt);
      if (p.shadowEnergy <= 0) p.isShadowHidden = false;
    } else {
      p.shadowEnergy = Math.min(p.maxShadow, p.shadowEnergy + (p.inShadowZone ? 26 : 7.5) * dt);
    }

    if (p.dodgeTimer > 0) this._setAnim('dodge');
    else if (p.attackTimer > 0) this._setAnim(p.isAmbush ? 'ambush_slash' : `slash_${Math.max(1, p.comboStep)}`);
    else if (p.grappleTimer > 0) this._setAnim('grapple');
    else if (p.parryTimer > 0) this._setAnim('parry');
    else if (p.throwTimer > 0) this._setAnim('throw');
    else if (p.hurtTimer > 0) this._setAnim('hurt');
    else if (!p.onGround) this._setAnim(p.isFlipping ? 'flip' : 'jump');
    else if (p.isShadowHidden) this._setAnim('crouch_stealth');
    else if (Math.abs(p.vx) > 0.5) this._setAnim('run');
    else this._setAnim('idle');

    this.shurikens = this.shurikens.filter((s) => {
      s.x += s.vx * dt; s.rotation -= s.vx * dt * 1.4; s.life -= dt;
      let hit = false;
      this.enemies.forEach((e) => {
        if (!hit && e.hp > 0 && Math.abs(e.x - s.x) < 1.05 && Math.abs(e.y + 1.4 - s.y) < 1.55) {
          e.hp = Math.max(0, e.hp - 28); e.hitFlash = 0.16; hit = true;
          if (e.hp <= 0) e.aiState = 'dead';
        }
      });
      if (!hit && this.boss.hp > 0 && Math.abs(this.boss.x - s.x) < 1.35 && Math.abs(this.boss.y + 1.8 - s.y) < 2.25) {
        this.boss.active = true; this.boss.hp = Math.max(0, this.boss.hp - 22); this.boss.hitFlash = 0.16; hit = true;
      }
      return !hit && s.life > 0;
    });

    this.fireWaves = this.fireWaves.filter((w) => {
      w.x += w.vx * dt; w.life -= dt;
      if (!w.hit && Math.abs(p.x - w.x) < 1.15 && Math.abs(p.y - w.y) < 1.35 && p.dodgeTimer <= 0) {
        w.hit = true;
        if (p.parryTimer > 0) { this.parriesLanded += 1; w.life = 0; this.events.push({ type: 'banner', text: 'FIRE WAVE DEFLECTED!' }); }
        else if (p.invulnTimer <= 0) { p.hp = Math.max(0, p.hp - 18); this.damageTaken += 18; p.invulnTimer = 0.65; p.hurtTimer = 0.25; }
      }
      return w.life > 0;
    });

    this.enemies.forEach((e) => {
      e.animTime += dt;
      if (e.hp <= 0) { e.aiState = 'dead'; e.deathTimer = Math.min(1.5, e.deathTimer + dt); return; }
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.stagger > 0) { e.stagger -= dt; e.aiState = 'stagger'; return; }
      const dx = p.x - e.x;
      const see = !p.isShadowHidden && Math.abs(dx) < 10.5 && Math.abs(p.y - e.y) < 2.4;
      e.alerted = see;
      if (e.aiState === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'attack'; e.stateTimer = 0.28; e.animTime = 0; e.cd = 1.25;
          if (Math.abs(p.x - e.x) <= 2.35 && Math.abs(p.y - e.y) < 1.9) {
            if (p.parryTimer > 0) { e.stagger = 1.25; e.aiState = 'stagger'; this.parriesLanded += 1; this.events.push({ type: 'banner', text: 'STEEL PARRIED!' }); }
            else if (p.invulnTimer <= 0 && p.dodgeTimer <= 0) { p.hp = Math.max(0, p.hp - 12); this.damageTaken += 12; p.invulnTimer = 0.65; p.hurtTimer = 0.25; }
          }
        }
        return;
      }
      if (e.aiState === 'attack') { e.stateTimer -= dt; if (e.stateTimer <= 0) e.aiState = see ? 'chase' : 'patrol'; return; }
      e.cd = Math.max(0, e.cd - dt);
      if (see) {
        e.dir = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 1.95) { e.aiState = 'chase'; e.x += e.dir * 3.8 * dt; }
        else if (e.cd <= 0) { e.aiState = 'windup'; e.stateTimer = 0.48; e.animTime = 0; }
      } else {
        e.aiState = 'patrol'; e.x += e.dir * 1.65 * dt;
        if (Math.abs(e.x - e.startX) > 3.6) e.dir *= -1;
      }
    });

    const b = this.boss;
    b.animTime += dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.hp > 0) {
      const dx = p.x - b.x;
      if (Math.abs(dx) < 13.5) b.active = true;
      if (b.stagger > 0) { b.stagger -= dt; b.aiState = 'stagger'; }
      else if (b.aiState === 'windup_cleave') {
        b.stateTimer -= dt;
        if (b.stateTimer <= 0) {
          b.aiState = 'attack_cleave'; b.stateTimer = 0.34; b.animTime = 0; b.cd = 1.45;
          if (Math.abs(dx) <= 2.95 && Math.abs(p.y - b.y) < 2.2) {
            if (p.parryTimer > 0) { b.stagger = 1.35; b.aiState = 'stagger'; this.parriesLanded += 1; this.events.push({ type: 'banner', text: 'WARLORD GREATSWORD PARRIED!' }); }
            else if (p.invulnTimer <= 0 && p.dodgeTimer <= 0) { p.hp = Math.max(0, p.hp - 20); this.damageTaken += 20; p.invulnTimer = 0.65; }
          }
        }
      } else if (b.aiState === 'windup_firewave') {
        b.stateTimer -= dt;
        if (b.stateTimer <= 0) {
          b.aiState = 'attack_firewave'; b.stateTimer = 0.42; b.animTime = 0; b.fwCd = 3.6;
          this.fireWaves.push({ id: this.nextWaveId++, x: b.x + b.facing * 1.6, y: b.y, vx: b.facing * 11.2, life: 2.15, maxLife: 2.15, hit: false });
          this.events.push({ type: 'sfx', sound: 'fire_wave' });
        }
      } else if (b.aiState === 'attack_cleave' || b.aiState === 'attack_firewave') {
        b.stateTimer -= dt; if (b.stateTimer <= 0) b.aiState = 'stalk';
      } else if (b.active && !p.isShadowHidden) {
        b.facing = dx >= 0 ? 1 : -1;
        b.cd = Math.max(0, b.cd - dt); b.fwCd = Math.max(0, b.fwCd - dt);
        if (b.fireWave && b.fwCd <= 0 && Math.abs(dx) >= 3.8 && Math.abs(dx) <= 14.5) {
          b.aiState = 'windup_firewave'; b.stateTimer = 0.62; b.animTime = 0;
        } else if (Math.abs(dx) > 2.55) {
          b.aiState = 'stalk'; b.x += b.facing * 3.2 * dt;
        } else if (b.cd <= 0) {
          b.aiState = 'windup_cleave'; b.stateTimer = 0.54; b.animTime = 0;
        }
      }
    } else {
      b.aiState = 'dead'; b.deathTimer = Math.min(2.0, b.deathTimer + dt);
      if (!b.handled) {
        b.handled = true; this.score += 650;
        this.statuses[this.missionIdx] = 'COMPLETED';
        const nextId = this.missionIdx + 1 < FALLBACK_CATALOG.length ? this.missionIdx + 1 : null;
        if (nextId !== null && this.statuses[nextId] === 'LOCKED') this.statuses[nextId] = 'ACTIVE';
        this.events.push({
          type: 'mission_completed', missionId: this.missionIdx, missionCode: m.code, missionName: m.name,
          nextMissionId: nextId, rank: this.damageTaken <= 25 ? 'S' : 'A', score: this.score,
          stealthKills: this.stealthKills, parriesLanded: this.parriesLanded, clearTime: Math.round(this.missionTime * 10) / 10,
        });
      }
    }

    if (p.hp <= 0) this.loadMission(this.missionIdx, true);
    this.highScore = Math.max(this.highScore, this.score);
    return this.snapshot();
  }

  snapshot() {
    const m = FALLBACK_CATALOG[this.missionIdx];
    const p = this.player;
    const b = this.boss;
    const ev = this.events.splice(0, this.events.length);
    const guardsDown = this.enemies.filter((e) => e.hp <= 0).length;
    const guardsTotal = this.enemies.length;
    const liveObj = guardsDown < guardsTotal ? `${m.objectiveGuards} (${guardsDown}/${guardsTotal})` : m.objectiveBoss;
    return {
      missionId: this.missionIdx, missionCode: m.code, missionName: m.name, missionTheme: m.theme,
      missionObjective: liveObj, guardsDown, guardsTotal, missionStatuses: [...this.statuses],
      missionTime: Math.round(this.missionTime * 10) / 10, score: this.score, highScore: this.highScore,
      stealthKills: this.stealthKills, parriesLanded: this.parriesLanded,
      player: {
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, onGround: p.onGround,
        hp: p.hp, maxHp: p.maxHp, shadowEnergy: p.shadowEnergy, maxShadow: p.maxShadow,
        shurikenAmmo: p.shurikenAmmo, maxShuriken: p.maxShuriken,
        inShadowZone: p.inShadowZone, isShadowHidden: p.isShadowHidden,
        parryActive: p.parryTimer > 0, dodgeActive: p.dodgeTimer > 0, invuln: p.invulnTimer > 0,
        comboStep: p.comboStep, animState: p.animState, animTime: p.animTime, pose: p.pose,
      },
      enemies: this.enemies.map((e) => ({
        id: e.id, type: e.type, x: e.x, y: e.y, dir: e.dir, hp: e.hp, maxHp: e.maxHp,
        alive: e.hp > 0, aiState: e.aiState, animTime: e.animTime, deathTimer: e.deathTimer,
        hitFlash: e.hitFlash > 0, staggered: e.stagger > 0, alerted: e.alerted,
      })),
      boss: {
        name: b.name, x: b.x, y: b.y, facing: b.facing, hp: b.hp, maxHp: b.maxHp,
        alive: b.hp > 0, active: b.active, flameSword: b.flameSword, aiState: b.aiState,
        animTime: b.animTime, deathTimer: b.deathTimer, hitFlash: b.hitFlash > 0, staggered: b.stagger > 0,
      },
      shurikens: this.shurikens.map((s) => ({ id: s.id, x: s.x, y: s.y, rotation: s.rotation })),
      fireWaves: this.fireWaves.map((w) => ({ id: w.id, x: w.x, y: w.y, dir: w.vx >= 0 ? 1 : -1, progress: 1 - w.life / w.maxLife })),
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

  async init({ initialMission = 0, savedProgress = null, onProgress = () => {} } = {}) {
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

      onProgress(0.85, 'Compiling & verifying Python ShinobiEngine v2.0...');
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
      onProgress(1.0, 'Offline 3D Animation Engine Ready');
      return {
        version: '2.0.0-offline',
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

  unlockAllMissions() {
    if (this.mode === 'python-wasm' && this.pyPkg) {
      const jsonOut = this.pyPkg.bridge_unlock_all_json();
      return JSON.parse(jsonOut);
    }
    return this.fallback.unlockAll();
  }

  exportSave() {
    if (this.mode === 'python-wasm' && this.pyPkg) {
      return this.pyPkg.bridge_export_save();
    }
    return '';
  }
}
