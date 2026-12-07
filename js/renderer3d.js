// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Three.js 3D Stage, Sprite Billboard, Parallax Mural & Combat VFX Renderer.
 */

import { isSafeRelativeAssetPath } from './security.js';

const SPRITE_ASSET_PATHS = Object.freeze({
  ninjaIdle: './assets/sprites/ninja_idle.png',
  ninjaSlash: './assets/sprites/ninja_slash.png',
  ninjaShadow: './assets/sprites/ninja_shadow.png',
  rivalGrunt: './assets/sprites/rival_grunt.png',
  castleGuard: './assets/sprites/castle_guard.png',
  finalBoss: './assets/sprites/final_boss.png',
  shuriken: './assets/sprites/shuriken.png',
});

// Normalized crop boxes for optional runtime custom character sheet uploads
const CUSTOM_SHEET_CROPS = Object.freeze({
  ninjaIdle: { x: 0.03, y: 0.08, w: 0.21, h: 0.83 },
  ninjaSlash: { x: 0.28, y: 0.08, w: 0.18, h: 0.41 },
  ninjaShadow: { x: 0.26, y: 0.57, w: 0.23, h: 0.35 },
  rivalGrunt: { x: 0.59, y: 0.09, w: 0.16, h: 0.34 },
  castleGuard: { x: 0.74, y: 0.07, w: 0.22, h: 0.36 },
  finalBoss: { x: 0.48, y: 0.53, w: 0.24, h: 0.4 },
  shuriken: { x: 0.86, y: 0.7, w: 0.12, h: 0.21 },
});

function createFallbackTexture(key) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  if (key === 'shuriken') {
    ctx.translate(128, 128);
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i += 1) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.moveTo(0, -92);
      ctx.lineTo(22, -26);
      ctx.lineTo(-22, -26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const colors = {
      ninjaIdle: '#1e293b',
      ninjaSlash: '#38bdf8',
      ninjaShadow: '#7e22ce',
      rivalGrunt: '#7f1d1d',
      castleGuard: '#78716c',
      finalBoss: '#ea580c',
    };
    ctx.fillStyle = colors[key] || '#334155';
    ctx.fillRect(78, 46, 100, 180);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(96, 76, 64, 14);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class ShinobiRenderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(-14, 4.2, 13.6);

    this.ambientLight = new THREE.AmbientLight(0x334155, 1.45);
    this.scene.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight(0x93c5fd, 1.45);
    this.moonLight.position.set(10, 22, 14);
    this.scene.add(this.moonLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.textures = {};
    this.backdropCache = {};
    this.textureLoader = new THREE.TextureLoader();

    Object.keys(SPRITE_ASSET_PATHS).forEach((k) => {
      this.textures[k] = createFallbackTexture(k);
    });

    this.playerMesh = this._createBillboard('ninjaIdle', 2.25, 3.05);
    this.scene.add(this.playerMesh);

    // Glowing cyan parry ring around player
    const parryGeo = new THREE.RingGeometry(1.15, 1.32, 28);
    const parryMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    this.parryRing = new THREE.Mesh(parryGeo, parryMat);
    this.scene.add(this.parryRing);

    this.enemyMeshes = new Map();
    this.bossMesh = null;
    this.shurikenMeshes = new Map();
    this.particles = [];
    this.transientEffects = [];
    this.backdropMesh = null;

    window.addEventListener('resize', () => this._onResize());
  }

  async preloadSprites() {
    const entries = Object.entries(SPRITE_ASSET_PATHS);
    await Promise.all(
      entries.map(
        ([key, url]) =>
          new Promise((resolve) => {
            this.textureLoader.load(
              url,
              (tex) => {
                tex.needsUpdate = true;
                this.textures[key] = tex;
                resolve();
              },
              undefined,
              () => resolve() // Keep procedural fallback on error
            );
          })
      )
    );
    this.refreshEntityTextures();
  }

  _createBillboard(texKey, width, height) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures[texKey],
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.PlaneGeometry(width, height);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.texKey = texKey;
    return mesh;
  }

  refreshEntityTextures() {
    if (this.playerMesh) {
      this.playerMesh.material.map = this.textures[this.playerMesh.userData.texKey];
      this.playerMesh.material.needsUpdate = true;
    }
    this.enemyMeshes.forEach((entry) => {
      entry.mesh.material.map = this.textures[entry.type];
      entry.mesh.material.needsUpdate = true;
    });
    if (this.bossMesh) {
      this.bossMesh.material.map = this.textures.finalBoss;
      this.bossMesh.material.needsUpdate = true;
    }
    this.shurikenMeshes.forEach((mesh) => {
      mesh.material.map = this.textures.shuriken;
      mesh.material.needsUpdate = true;
    });
  }

  sliceCustomSpriteSheet(img) {
    Object.entries(CUSTOM_SHEET_CROPS).forEach(([key, rect]) => {
      const sx = Math.floor(img.naturalWidth * rect.x);
      const sy = Math.floor(img.naturalHeight * rect.y);
      const sw = Math.max(16, Math.floor(img.naturalWidth * rect.w));
      const sh = Math.max(16, Math.floor(img.naturalHeight * rect.h));

      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const imgData = ctx.getImageData(0, 0, sw, sh);
      const d = imgData.data;
      const bgR = d[0];
      const bgG = d[1];
      const bgB = d[2];
      const visited = new Uint8Array(sw * sh);
      const queue = new Int32Array(sw * sh);
      let head = 0;
      let tail = 0;

      const pushIfBg = (x, y) => {
        if (x < 0 || x >= sw || y < 0 || y >= sh) return;
        const idx = y * sw + x;
        if (visited[idx]) return;
        const p = idx * 4;
        const dist = Math.hypot(d[p] - bgR, d[p + 1] - bgG, d[p + 2] - bgB);
        if (dist < 24) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < sw; x += 1) {
        pushIfBg(x, 0);
        pushIfBg(x, sh - 1);
      }
      for (let y = 0; y < sh; y += 1) {
        pushIfBg(0, y);
        pushIfBg(sw - 1, y);
      }

      while (head < tail) {
        const idx = queue[head++];
        const p = idx * 4;
        d[p + 3] = 0;
        const x = idx % sw;
        const y = (idx / sw) | 0;
        pushIfBg(x + 1, y);
        pushIfBg(x - 1, y);
        pushIfBg(x, y + 1);
        pushIfBg(x, y - 1);
      }
      ctx.putImageData(imgData, 0, 0);

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this.textures[key] = tex;
    });
    this.refreshEntityTextures();
  }

  buildStage(missionMeta) {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.enemyMeshes.forEach((entry) => {
      this.scene.remove(entry.mesh);
      this.scene.remove(entry.hpBarBg);
      this.scene.remove(entry.hpBarFg);
    });
    this.enemyMeshes.clear();

    if (this.bossMesh) {
      this.scene.remove(this.bossMesh);
      this.bossMesh = null;
    }
    this.shurikenMeshes.forEach((m) => this.scene.remove(m));
    this.shurikenMeshes.clear();

    this.scene.background = new THREE.Color(missionMeta.skyColor);
    this.scene.fog = new THREE.FogExp2(missionMeta.fogColor, 0.017);

    // Panoramic 3D background mural using mission artwork
    const bgPath = missionMeta.backdropImage;
    if (isSafeRelativeAssetPath(bgPath)) {
      const muralGeo = new THREE.PlaneGeometry(72, 28);
      const muralMat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.42,
      });
      this.backdropMesh = new THREE.Mesh(muralGeo, muralMat);
      this.backdropMesh.position.set(3, 8.2, -11.5);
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

    // Main 3D Floor Deck (Tatami / Pagoda Tile / Rope Bridge)
    const floorGeo = new THREE.BoxGeometry(58, 2, 10.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: missionMeta.floorColor,
      roughness: 0.82,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(3, -1, 0);
    this.worldGroup.add(floor);

    // Decorative floor trim beams
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.7 });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(58, 0.14, 0.35), trimMat);
    frontTrim.position.set(3, 0.06, 2.2);
    this.worldGroup.add(frontTrim);

    // Architectural Pillars & Glowing Lanterns
    const pillarMat = new THREE.MeshStandardMaterial({
      color: missionMeta.pillarColor || 0x181412,
      roughness: 0.72,
    });
    const lanternColor = missionMeta.lanternColor || 0xff4500;
    const lanternMat = new THREE.MeshBasicMaterial({ color: lanternColor });

    for (let px = -18; px <= 26; px += 7) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.6, 0.6), pillarMat);
      pillar.position.set(px, 4.8, -3.7);
      this.worldGroup.add(pillar);

      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 0.42), pillarMat);
      crossBeam.position.set(px, 8.6, -3.7);
      this.worldGroup.add(crossBeam);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), lanternMat);
      lantern.position.set(px, 3.6, -3.1);
      this.worldGroup.add(lantern);

      const pLight = new THREE.PointLight(lanternColor, 0.9, 10);
      pLight.position.set(px, 3.6, -2.4);
      this.worldGroup.add(pLight);
    }

    // Elevated Platforms / Dark Ceiling Rafters / Rooftop Eaves
    const platMat = new THREE.MeshStandardMaterial({ color: 0x26201d, roughness: 0.75 });
    (missionMeta.platforms || []).forEach((p) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, 3.2), platMat);
      mesh.position.set(p.x, p.y - p.h / 2, 0);
      this.worldGroup.add(mesh);
    });

    // Shadow Cover Zones (Indigo-Violet Stealth Mist)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x581c87,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.55,
    });
    (missionMeta.shadowZones || []).forEach((z) => {
      const zoneMesh = new THREE.Mesh(new THREE.PlaneGeometry(z.w, 2.25), shadowMat);
      zoneMesh.position.set(z.x, z.y + 1.12, -0.45);
      this.worldGroup.add(zoneMesh);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(z.w, 0.06, 0.12), borderMat);
      strip.position.set(z.x, z.y + 0.04, 0.9);
      this.worldGroup.add(strip);
    });
  }

  spawnParticles(x, y, z, color, count, speed = 5) {
    const geo = new THREE.SphereGeometry(0.08, 6, 6);
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed,
        vy: Math.random() * speed * 0.8 + 1,
        vz: (Math.random() - 0.5) * speed * 0.5,
        life: 0.42 + Math.random() * 0.32,
      });
    }
  }

  spawnSlashArc(x, y, facing, isAmbush) {
    const geo = new THREE.RingGeometry(0.7, 1.45, 18, 1, -Math.PI * 0.42, Math.PI * 0.85);
    const mat = new THREE.MeshBasicMaterial({
      color: isAmbush ? 0xe879f9 : 0x7dd3fc,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const arc = new THREE.Mesh(geo, mat);
    arc.position.set(x, y, 0.35);
    arc.scale.x = facing;
    this.scene.add(arc);
    this.transientEffects.push({ mesh: arc, life: 0.18, maxLife: 0.18, grow: 2.4 });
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
    beam.position.set((fromX + toX) * 0.5, (fromY + toY) * 0.5, 0.25);
    beam.rotation.z = Math.atan2(dy, dx);
    this.scene.add(beam);
    this.transientEffects.push({ mesh: beam, life: 0.24, maxLife: 0.24, grow: 0 });
  }

  renderSnapshot(snapshot, dt) {
    const p = snapshot.player;

    // Update Player Sprite
    if (this.playerMesh.userData.texKey !== p.pose) {
      this.playerMesh.userData.texKey = p.pose;
      this.playerMesh.material.map = this.textures[p.pose];
      this.playerMesh.material.needsUpdate = true;
    }
    this.playerMesh.material.opacity = p.isShadowHidden ? 0.38 : (p.invuln ? 0.72 : 1.0);
    this.playerMesh.position.set(p.x, p.y + 1.48, 0.15);
    this.playerMesh.scale.x = p.facing;

    // Parry shield ring
    this.parryRing.position.set(p.x, p.y + 1.48, 0.28);
    this.parryRing.material.opacity = p.parryActive ? 0.85 : 0.0;
    if (p.parryActive) {
      this.parryRing.rotation.z += dt * 8.0;
    }

    // Subtle shadow mist while hidden
    if (p.isShadowHidden && Math.random() < 0.3) {
      this.spawnParticles(p.x + (Math.random() - 0.5), p.y + 0.45, 0.1, 0x6b21a8, 1, 1.4);
    }

    // Sync Rival Clan Enemies
    snapshot.enemies.forEach((e) => {
      let entry = this.enemyMeshes.get(e.id);
      if (!entry) {
        const mesh = this._createBillboard(e.type, 2.35, 2.85);
        const hpBarBg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 0.14),
          new THREE.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.8 })
        );
        const hpBarFg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.24, 0.09),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        this.scene.add(mesh);
        this.scene.add(hpBarBg);
        this.scene.add(hpBarFg);
        entry = { mesh, hpBarBg, hpBarFg, type: e.type };
        this.enemyMeshes.set(e.id, entry);
      }

      entry.mesh.visible = e.alive;
      const showHp = e.alive && e.hp < e.maxHp;
      entry.hpBarBg.visible = showHp;
      entry.hpBarFg.visible = showHp;

      if (e.alive) {
        entry.mesh.position.set(e.x, e.y + 1.42, 0.02);
        // Rival sprites in the sheet face slightly left by default, so -dir faces toward movement
        entry.mesh.scale.x = -e.dir;
        entry.mesh.material.color.setHex(
          e.hitFlash ? 0xff6b6b : (e.staggered ? 0x7dd3fc : 0xffffff)
        );
        if (showHp) {
          const ratio = Math.max(0.01, e.hp / e.maxHp);
          entry.hpBarBg.position.set(e.x, e.y + 3.0, 0.1);
          entry.hpBarFg.scale.x = ratio;
          entry.hpBarFg.position.set(e.x - (1 - ratio) * 0.62, e.y + 3.0, 0.12);
        }
      }
    });

    // Sync Stage Boss
    const b = snapshot.boss;
    if (b) {
      if (!this.bossMesh) {
        this.bossMesh = this._createBillboard('finalBoss', 3.55, 3.95);
        this.scene.add(this.bossMesh);
      }
      this.bossMesh.visible = b.alive;
      if (b.alive) {
        this.bossMesh.position.set(b.x, b.y + 1.96, 0.06);
        this.bossMesh.scale.x = -b.facing;
        this.bossMesh.material.color.setHex(
          b.hitFlash ? 0xfb923c : (b.staggered ? 0x7dd3fc : 0xffffff)
        );
      }
    }

    // Sync Thrown Iron Stars
    const activeIds = new Set();
    snapshot.shurikens.forEach((s) => {
      activeIds.add(s.id);
      let mesh = this.shurikenMeshes.get(s.id);
      if (!mesh) {
        mesh = this._createBillboard('shuriken', 0.72, 0.72);
        this.scene.add(mesh);
        this.shurikenMeshes.set(s.id, mesh);
      }
      mesh.position.set(s.x, s.y, 0.22);
      mesh.rotation.z = s.rotation;
    });
    for (const [id, mesh] of this.shurikenMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.shurikenMeshes.delete(id);
      }
    }

    // Update Transient Slash / Grapple VFX
    for (let i = this.transientEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.transientEffects[i];
      fx.life -= dt;
      if (fx.grow > 0) {
        fx.mesh.scale.y += fx.grow * dt;
      }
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

    // Smooth Cinematic Camera Tracking + Subtle Mural Parallax
    const targetCamX = p.x + p.facing * 1.55;
    const targetCamY = p.y + 3.65;
    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, 6.2 * dt);
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, 5.2 * dt);
    this.camera.lookAt(this.camera.position.x, p.y + 1.85, 0);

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
