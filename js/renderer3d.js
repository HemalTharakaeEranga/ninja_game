// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Three.js Pure 3D Animated Stage, Skeletal Character, Weather & Combat VFX Renderer.
 */

import {
  createBossRig,
  createEnemyRig,
  createNinjaRig,
  updateBossRig,
  updateEnemyRig,
  updateNinjaRig,
} from './character_rig.js';
import { isSafeRelativeAssetPath } from './security.js';

function create3DShurikenMesh() {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.18,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
  });
  const bladeGeo = new THREE.ConeGeometry(0.11, 0.36, 4);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * Math.PI * 2) / 5;
    const spike = new THREE.Mesh(bladeGeo, metalMat);
    spike.position.set(Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0);
    spike.rotation.z = angle - Math.PI * 0.5;
    group.add(spike);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.03, 8, 16), metalMat);
  group.add(ring);
  return group;
}

function createFireWaveMesh() {
  const group = new THREE.Group();
  const colors = [0xff3b00, 0xff7b00, 0xfacc15];
  for (let i = 0; i < 6; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: colors[i % colors.length],
      transparent: true,
      opacity: 0.88,
    });
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32 - i * 0.025, 1.35 - Math.abs(i - 2.5) * 0.22, 7),
      mat
    );
    cone.position.set((i - 2.5) * 0.24, 0.55, (i % 2 === 0 ? 0.12 : -0.12));
    group.add(cone);
  }
  const glow = new THREE.PointLight(0xff5500, 2.4, 8);
  glow.position.set(0, 0.85, 0.5);
  group.add(glow);
  return group;
}

export class ShinobiRenderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 240);
    this.camera.position.set(-16, 4.8, 13.8);

    // Rich 3-point moonlight + rim lighting for crisp 3D armor shading
    this.ambientLight = new THREE.AmbientLight(0x475569, 1.35);
    this.scene.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight(0xbfdbfe, 1.6);
    this.moonLight.position.set(12, 24, 15);
    this.scene.add(this.moonLight);

    this.rimLight = new THREE.DirectionalLight(0x818cf8, 0.85);
    this.rimLight.position.set(-14, 10, -10);
    this.scene.add(this.rimLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.backdropCache = {};
    this.textureLoader = new THREE.TextureLoader();

    // Articulated 3D Protagonist Rig
    this.playerRig = createNinjaRig();
    this.scene.add(this.playerRig.root);

    // Subtle ground shadow disc beneath protagonist
    this.playerShadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 })
    );
    this.playerShadowDisc.rotation.x = -Math.PI * 0.5;
    this.scene.add(this.playerShadowDisc);

    // Glowing cyan Blade Parry ring around protagonist
    this.parryRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.24, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    this.scene.add(this.parryRing);

    this.enemyEntries = new Map();
    this.bossRig = null;
    this.bossFlameFlag = null;
    this.shurikenMeshes = new Map();
    this.fireWaveMeshes = new Map();
    this.particles = [];
    this.transientEffects = [];
    this.weatherItems = [];
    this.flickerLights = [];
    this.backdropMesh = null;
    this.currentTheme = 'courtyard';

    // Cinematic camera shake state
    this.shakeTime = 0;
    this.shakeDuration = 0.01;
    this.shakeIntensity = 0;
    this.elapsed = 0;

    window.addEventListener('resize', () => this._onResize());
  }

  async preloadSprites() {
    // Kept as async hook for boot pipeline compatibility (3D rigs initialize synchronously)
    return Promise.resolve();
  }

  triggerCameraShake(intensity, duration) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity || 0.25);
    this.shakeDuration = Math.max(0.05, duration || 0.16);
    this.shakeTime = this.shakeDuration;
  }

  buildStage(missionMeta) {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.enemyEntries.forEach((entry) => {
      this.scene.remove(entry.rig.root);
      this.scene.remove(entry.hpBarBg);
      this.scene.remove(entry.hpBarFg);
    });
    this.enemyEntries.clear();

    if (this.bossRig) {
      this.scene.remove(this.bossRig.root);
      this.bossRig = null;
      this.bossFlameFlag = null;
    }
    this.shurikenMeshes.forEach((m) => this.scene.remove(m));
    this.shurikenMeshes.clear();
    this.fireWaveMeshes.forEach((m) => this.scene.remove(m));
    this.fireWaveMeshes.clear();
    this.weatherItems = [];
    this.flickerLights = [];

    this.currentTheme = missionMeta.theme || 'courtyard';
    this.scene.background = new THREE.Color(missionMeta.skyColor);
    this.scene.fog = new THREE.FogExp2(missionMeta.fogColor, 0.0155);

    // Panoramic 3D Mission Mural Backdrop
    const bgPath = missionMeta.backdropImage;
    if (isSafeRelativeAssetPath(bgPath)) {
      const muralGeo = new THREE.PlaneGeometry(76, 30);
      const muralMat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.48,
      });
      this.backdropMesh = new THREE.Mesh(muralGeo, muralMat);
      this.backdropMesh.position.set(3, 8.6, -12.0);
      this.worldGroup.add(this.backdropMesh);

      if (this.backdropCache[bgPath]) {
        muralMat.map = this.backdropCache[bgPath];
        muralMat.color.setHex(0xffffff);
        muralMat.needsUpdate = true;
      } else {
        this.textureLoader.load(`./${bgPath}`, (tex) => {
          this.backdropCache[bgPath] = tex;
          muralMat.map = tex;
          muralMat.color.setHex(0xffffff);
          muralMat.needsUpdate = true;
        });
      }
    }

    // Main 3D Floor Deck (Courtyard Stone / Castle Tatami / Gorge Bridge)
    const floorMat = new THREE.MeshStandardMaterial({
      color: missionMeta.floorColor,
      roughness: 0.78,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(60, 2, 11), floorMat);
    floor.position.set(3, -1, 0);
    this.worldGroup.add(floor);

    const trimMat = new THREE.MeshStandardMaterial({ color: 0x13100e, roughness: 0.65 });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(60, 0.14, 0.36), trimMat);
    frontTrim.position.set(3, 0.06, 2.3);
    this.worldGroup.add(frontTrim);

    // Theme-specific 3D Architecture & Props
    const pillarMat = new THREE.MeshStandardMaterial({
      color: missionMeta.pillarColor || 0x1b1512,
      roughness: 0.7,
    });
    const lanternColor = missionMeta.lanternColor || 0xff4500;
    const lanternMat = new THREE.MeshBasicMaterial({ color: lanternColor });

    if (this.currentTheme === 'forest') {
      // Towering 3D bamboo stalks along the moonlit gorge
      const bambooMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.62 });
      for (let bx = -20; bx <= 26; bx += 2.6) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 13, 8), bambooMat);
        stalk.position.set(bx + (bx % 2) * 0.4, 6.2, -3.5 - Math.abs(Math.sin(bx)) * 2.2);
        stalk.rotation.z = Math.sin(bx) * 0.05;
        this.worldGroup.add(stalk);
      }
      // Rope bridge posts
      for (let rx = -18; rx <= 26; rx += 5.5) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 8), pillarMat);
        post.position.set(rx, 0.9, -2.5);
        this.worldGroup.add(post);
      }
    } else {
      // Wooden Pillars, Hanging Paper Lanterns & Flickering Braziers
      for (let px = -18; px <= 26; px += 7) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 9.8, 0.62), pillarMat);
        pillar.position.set(px, 4.9, -3.7);
        this.worldGroup.add(pillar);

        const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.34, 0.44), pillarMat);
        crossBeam.position.set(px, 8.7, -3.7);
        this.worldGroup.add(crossBeam);

        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), lanternMat);
        lantern.position.set(px, 3.8, -3.1);
        this.worldGroup.add(lantern);

        const pLight = new THREE.PointLight(lanternColor, 1.05, 11);
        pLight.position.set(px, 3.8, -2.3);
        this.worldGroup.add(pLight);
        this.flickerLights.push({ light: pLight, base: 1.05, phase: px * 0.7 });

        // Standing iron fire brazier in Castle Hall & Courtyard
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.15, 8), trimMat);
        stand.position.set(px + 3.2, 0.58, -2.5);
        this.worldGroup.add(stand);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 0.55, 6),
          new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 0.9 })
        );
        flame.position.set(px + 3.2, 1.38, -2.5);
        this.worldGroup.add(flame);
        this.flickerLights.push({ mesh: flame, base: 1.0, phase: px * 1.3 });
      }
    }

    // Castle Hall volumetric slanting moonbeams (matches uploaded Castle Hall art & video!)
    if (this.currentTheme === 'castle') {
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let mx = -8; mx <= 18; mx += 11) {
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 13.5), beamMat);
        beam.position.set(mx, 5.4, -2.8);
        beam.rotation.z = -0.38;
        this.worldGroup.add(beam);
      }
    }

    // Courtyard Inner Gate framing Mission 01 Boss Arena
    if (this.currentTheme === 'courtyard') {
      const gateMat = new THREE.MeshStandardMaterial({ color: 0x3b1f18, roughness: 0.7 });
      const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.2, 0.65), gateMat);
      gateL.position.set(19.0, 3.1, -2.4);
      const gateR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.2, 0.65), gateMat);
      gateR.position.set(25.0, 3.1, -2.4);
      const gateTop = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.65, 1.1), gateMat);
      gateTop.position.set(22.0, 6.2, -2.4);
      this.worldGroup.add(gateL, gateR, gateTop);
    }

    // Elevated Rooftops, Ceiling Rafters & Boss Dais
    const platMat = new THREE.MeshStandardMaterial({ color: 0x29221f, roughness: 0.72 });
    const eaveMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.55, metalness: 0.25 });
    (missionMeta.platforms || []).forEach((p) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(p.w, p.h, 3.3),
        this.currentTheme === 'courtyard' ? eaveMat : platMat
      );
      mesh.position.set(p.x, p.y - p.h / 2, 0);
      this.worldGroup.add(mesh);
    });

    // Shadow Cover Zones (Indigo-Violet Stealth Mist)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x581c87,
      transparent: true,
      opacity: 0.30,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.6,
    });
    (missionMeta.shadowZones || []).forEach((z) => {
      const zoneMesh = new THREE.Mesh(new THREE.PlaneGeometry(z.w, 2.25), shadowMat);
      zoneMesh.position.set(z.x, z.y + 1.12, -0.55);
      this.worldGroup.add(zoneMesh);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(z.w, 0.06, 0.14), borderMat);
      strip.position.set(z.x, z.y + 0.04, 1.15);
      this.worldGroup.add(strip);
    });

    // Atmospheric Animated Weather (Courtyard Rain / Castle Embers / Forest Fireflies)
    this._buildAtmosphericWeather();
  }

  _buildAtmosphericWeather() {
    if (this.currentTheme === 'courtyard') {
      const rainGeo = new THREE.BoxGeometry(0.025, 0.75, 0.025);
      const rainMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.36 });
      for (let i = 0; i < 95; i += 1) {
        const drop = new THREE.Mesh(rainGeo, rainMat);
        drop.position.set(-22 + Math.random() * 52, Math.random() * 14, -3 + Math.random() * 6);
        drop.rotation.z = 0.16;
        this.worldGroup.add(drop);
        this.weatherItems.push({ mesh: drop, kind: 'rain', speed: 15 + Math.random() * 6 });
      }
    } else {
      const isCastle = this.currentTheme === 'castle';
      const moteGeo = new THREE.SphereGeometry(0.055, 6, 6);
      const moteMat = new THREE.MeshBasicMaterial({
        color: isCastle ? 0xff7b00 : 0x5eead4,
        transparent: true,
        opacity: 0.75,
      });
      for (let i = 0; i < 55; i += 1) {
        const mote = new THREE.Mesh(moteGeo, moteMat);
        mote.position.set(-20 + Math.random() * 48, 0.5 + Math.random() * 8.5, -2.8 + Math.random() * 5.2);
        this.worldGroup.add(mote);
        this.weatherItems.push({
          mesh: mote,
          kind: 'mote',
          speed: 0.6 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  spawnParticles(x, y, z, color, count, speed = 5) {
    const geo = new THREE.SphereGeometry(0.075, 6, 6);
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed,
        vy: Math.random() * speed * 0.85 + 1.1,
        vz: (Math.random() - 0.5) * speed * 0.5,
        life: 0.4 + Math.random() * 0.32,
      });
    }
  }

  spawnSlashArc(x, y, facing, isAmbush, comboStep = 1) {
    const color = isAmbush ? 0xe879f9 : (comboStep === 3 ? 0xfacc15 : 0x7dd3fc);
    const outerR = isAmbush ? 1.85 : (comboStep === 3 ? 1.65 : 1.38);
    const geo = new THREE.RingGeometry(outerR * 0.52, outerR, 22, 1, -Math.PI * 0.48, Math.PI * 0.96);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
    });
    const arc = new THREE.Mesh(geo, mat);
    arc.position.set(x, y, 0.42);
    arc.scale.x = facing;
    arc.rotation.z = comboStep === 2 ? Math.PI * 0.18 : (comboStep === 3 ? -Math.PI * 0.25 : 0);
    this.scene.add(arc);
    this.transientEffects.push({ mesh: arc, life: 0.2, maxLife: 0.2, grow: 2.6, spin: facing * -4.5 });
  }

  spawnGrappleLine(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const len = Math.max(0.2, Math.hypot(dx, dy));
    const geo = new THREE.PlaneGeometry(len, 0.09);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.set((fromX + toX) * 0.5, (fromY + toY) * 0.5, 0.3);
    beam.rotation.z = Math.atan2(dy, dx);
    this.scene.add(beam);
    this.transientEffects.push({ mesh: beam, life: 0.24, maxLife: 0.24, grow: 0, spin: 0 });
  }

  renderSnapshot(snapshot, dt) {
    this.elapsed += dt;
    const p = snapshot.player;

    // Animate 3D Shadow Ninja Skeletal Rig
    updateNinjaRig(this.playerRig, p, dt);
    this.playerShadowDisc.position.set(p.x, 0.03, 0.15);
    const shadowScale = Math.max(0.35, 1.0 - p.y * 0.12);
    this.playerShadowDisc.scale.setScalar(shadowScale);

    // Parry ring VFX
    this.parryRing.position.set(p.x, p.y + 1.25, 0.35);
    this.parryRing.material.opacity = p.parryActive ? 0.88 : 0.0;
    if (p.parryActive) {
      this.parryRing.rotation.z += dt * 9.0;
    }

    // Subtle dark shadow wisps while hidden or dodging
    if (p.isShadowHidden && Math.random() < 0.35) {
      this.spawnParticles(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.45, 0.1, 0x6b21a8, 1, 1.4);
    } else if (p.dodgeActive && Math.random() < 0.75) {
      this.spawnParticles(p.x, p.y + 0.55, 0.1, 0x38bdf8, 1, 1.6);
    }

    // Sync & Animate Rival Clan Enemy 3D Rigs
    snapshot.enemies.forEach((e) => {
      let entry = this.enemyEntries.get(e.id);
      if (!entry) {
        const rig = createEnemyRig(e.type);
        const hpBarBg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 0.14),
          new THREE.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.85 })
        );
        const hpBarFg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.24, 0.09),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        this.scene.add(rig.root);
        this.scene.add(hpBarBg);
        this.scene.add(hpBarFg);
        entry = { rig, hpBarBg, hpBarFg };
        this.enemyEntries.set(e.id, entry);
      }

      updateEnemyRig(entry.rig, e, dt);
      const showHp = e.alive && e.hp < e.maxHp;
      entry.hpBarBg.visible = showHp;
      entry.hpBarFg.visible = showHp;
      if (showHp) {
        const ratio = Math.max(0.01, e.hp / e.maxHp);
        entry.hpBarBg.position.set(e.x, e.y + 2.65, 0.15);
        entry.hpBarFg.scale.x = ratio;
        entry.hpBarFg.position.set(e.x - (1 - ratio) * 0.62, e.y + 2.65, 0.18);
      }
    });

    // Sync & Animate Stage Boss 3D Rig
    const b = snapshot.boss;
    if (b) {
      if (!this.bossRig || this.bossFlameFlag !== Boolean(b.flameSword)) {
        if (this.bossRig) this.scene.remove(this.bossRig.root);
        this.bossRig = createBossRig(Boolean(b.flameSword));
        this.bossFlameFlag = Boolean(b.flameSword);
        this.scene.add(this.bossRig.root);
      }
      updateBossRig(this.bossRig, b, dt);
    }

    // Sync 3D Spinning Shurikens
    const activeStars = new Set();
    snapshot.shurikens.forEach((s) => {
      activeStars.add(s.id);
      let mesh = this.shurikenMeshes.get(s.id);
      if (!mesh) {
        mesh = create3DShurikenMesh();
        this.scene.add(mesh);
        this.shurikenMeshes.set(s.id, mesh);
      }
      mesh.position.set(s.x, s.y, 0.25);
      mesh.rotation.z = s.rotation;
      mesh.rotation.y = Math.sin(this.elapsed * 18) * 0.3;
    });
    for (const [id, mesh] of this.shurikenMeshes.entries()) {
      if (!activeStars.has(id)) {
        this.scene.remove(mesh);
        this.shurikenMeshes.delete(id);
      }
    }

    // Sync Rogue Clan Leader's Sweeping Floor Fire Waves
    const activeWaves = new Set();
    (snapshot.fireWaves || []).forEach((w) => {
      activeWaves.add(w.id);
      let mesh = this.fireWaveMeshes.get(w.id);
      if (!mesh) {
        mesh = createFireWaveMesh();
        this.scene.add(mesh);
        this.fireWaveMeshes.set(w.id, mesh);
      }
      mesh.position.set(w.x, w.y + 0.05, 0.2);
      mesh.scale.set(1.1, 0.85 + Math.sin(this.elapsed * 26 + w.id) * 0.28, 1.0);
      if (Math.random() < 0.65) {
        this.spawnParticles(w.x, w.y + 0.55, 0.25, 0xff6b00, 1, 3.6);
      }
    });
    for (const [id, mesh] of this.fireWaveMeshes.entries()) {
      if (!activeWaves.has(id)) {
        this.scene.remove(mesh);
        this.fireWaveMeshes.delete(id);
      }
    }

    // Animate Weather & Flickering Lanterns/Braziers
    for (let i = 0; i < this.weatherItems.length; i += 1) {
      const item = this.weatherItems[i];
      if (item.kind === 'rain') {
        item.mesh.position.y -= item.speed * dt;
        item.mesh.position.x -= item.speed * 0.16 * dt;
        if (item.mesh.position.y < -0.5) {
          item.mesh.position.y = 13.5;
          item.mesh.position.x = this.camera.position.x + (Math.random() - 0.5) * 32;
        }
      } else {
        item.mesh.position.y += item.speed * 0.55 * dt;
        item.mesh.position.x += Math.sin(this.elapsed * 2.2 + item.phase) * 0.35 * dt;
        if (item.mesh.position.y > 9.5) {
          item.mesh.position.y = 0.4;
          item.mesh.position.x = this.camera.position.x + (Math.random() - 0.5) * 30;
        }
      }
    }

    for (let i = 0; i < this.flickerLights.length; i += 1) {
      const f = this.flickerLights[i];
      const wave = 1.0 + Math.sin(this.elapsed * 12 + f.phase) * 0.14;
      if (f.light) f.light.intensity = f.base * wave;
      if (f.mesh) f.mesh.scale.set(1, wave * 1.15, 1);
    }

    // Update Transient Slash & Grapple VFX
    for (let i = this.transientEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.transientEffects[i];
      fx.life -= dt;
      if (fx.grow > 0) fx.mesh.scale.y += fx.grow * dt;
      if (fx.spin) fx.mesh.rotation.z += fx.spin * dt;
      fx.mesh.material.opacity = Math.max(0, fx.life / fx.maxLife);
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        this.transientEffects.splice(i, 1);
      }
    }

    // Update 3D Particle Bursts
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.material.opacity = Math.max(0, pt.life * 1.6);
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Smooth Cinematic Camera Tracking + Shake + Parallax Mural
    const targetCamX = p.x + p.facing * 1.85;
    const targetCamY = p.y + 3.45;
    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, 6.2 * dt);
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, 5.2 * dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / this.shakeDuration;
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * decay * 2.0;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * decay * 2.0;
    }

    this.camera.lookAt(this.camera.position.x + shakeX, p.y + 1.65 + shakeY, 0);

    if (this.backdropMesh) {
      this.backdropMesh.position.x = 3 + this.camera.position.x * 0.28;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
