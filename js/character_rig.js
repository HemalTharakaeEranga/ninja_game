// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Pure 3D Articulated Skeletal Character Rigs & Procedural 60 FPS Animator.
 *
 * Builds hierarchical joint skeletons (hips -> torso -> head/scarf/cape,
 * shoulders -> elbows -> 3D weapons, thighs -> knees -> shins) for:
 *   - Protagonist: The Shadow Ninja (curved katana, flowing scarf, stealth cloak)
 *   - Rival Grunt Ninja (crimson shinobi gi, dual tanto blades)
 *   - Castle Guard Samurai (bronze armor, horned kabuto, 3D naginata polearm)
 *   - Final Boss: Rogue Clan Leader / Demon Warlord (glowing eyes, war cape, flaming greatsword)
 */

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(0.001, dt)));
}

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.25,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1.0,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function buildLimb(upperGeo, lowerGeo, upperMat, lowerMat, jointOffsetY, lowerOffsetY) {
  const hipOrShoulder = new THREE.Group();
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.position.y = jointOffsetY * 0.5;
  hipOrShoulder.add(upperMesh);

  const kneeOrElbow = new THREE.Group();
  kneeOrElbow.position.y = jointOffsetY;
  hipOrShoulder.add(kneeOrElbow);

  const lowerMesh = new THREE.Mesh(lowerGeo, lowerMat);
  lowerMesh.position.y = lowerOffsetY * 0.5;
  kneeOrElbow.add(lowerMesh);

  return { upper: hipOrShoulder, lower: kneeOrElbow, upperMesh, lowerMesh };
}

/**
 * Shared humanoid rig builder parameterized by character archetype.
 */
function buildHumanoidSkeleton(cfg) {
  const root = new THREE.Group();
  const facingPivot = new THREE.Group();
  root.add(facingPivot);

  // Body pivot sits at hip height (~0.95) so flips & rolls rotate cleanly around center of mass
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.96;
  facingPivot.add(bodyPivot);

  const materials = [];
  const track = (m) => {
    materials.push(m);
    return m;
  };

  const clothMat = track(makeMat(cfg.clothColor, { roughness: 0.72, metalness: 0.12, transparent: true }));
  const armorMat = track(makeMat(cfg.armorColor, { roughness: 0.34, metalness: 0.68, transparent: true }));
  const accentMat = track(makeMat(cfg.accentColor, { roughness: 0.42, metalness: 0.45, transparent: true }));
  const bladeMat = track(makeMat(0xe2e8f0, {
    roughness: 0.14,
    metalness: 0.92,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.15,
    transparent: true,
  }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: cfg.eyeColor, transparent: true }));

  // Pelvis & armored waist skirt / obi sash
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.42), clothMat);
  bodyPivot.add(pelvis);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.46), accentMat);
  sash.position.y = 0.06;
  bodyPivot.add(sash);

  // Left & Right Armored Hip Plates (kusazuri)
  const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.32), armorMat);
  frontSkirt.position.set(0.14, -0.14, 0);
  frontSkirt.rotation.z = 0.15;
  bodyPivot.add(frontSkirt);

  // Torso Pivot
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  bodyPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.48), armorMat);
  chest.position.y = 0.30;
  torso.add(chest);

  // Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.24, 0.18, 0.16);
  const pauldronR = new THREE.Mesh(pauldronGeo, armorMat);
  pauldronR.position.set(0, 0.52, 0.30);
  torso.add(pauldronR);
  const pauldronL = new THREE.Mesh(pauldronGeo, armorMat);
  pauldronL.position.set(0, 0.52, -0.30);
  torso.add(pauldronL);

  // Head Pivot
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.62;
  torso.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), clothMat);
  headMesh.position.y = 0.16;
  headGroup.add(headMesh);

  // Headband / Brow armor
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.34), armorMat);
  brow.position.set(0.08, 0.21, 0);
  headGroup.add(brow);

  // Eyes slit (glows subtly so character faces read dramatically in dark moonlight)
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.06), eyeMat);
  eyeL.position.set(0.17, 0.17, -0.06);
  headGroup.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.06), eyeMat);
  eyeR.position.set(0.17, 0.17, 0.06);
  headGroup.add(eyeR);

  // Optional Kabuto Samurai Helmet & Horns (Castle Guard & Boss)
  if (cfg.hasKabuto) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      armorMat
    );
    dome.position.y = 0.19;
    headGroup.add(dome);

    const neckGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.14, 12, 1, true), armorMat);
    neckGuard.position.set(-0.03, 0.11, 0);
    headGroup.add(neckGuard);

    const hornMat = track(makeMat(cfg.hornColor || 0xd4af37, { roughness: 0.25, metalness: 0.85, transparent: true }));
    const hornGeo = new THREE.ConeGeometry(0.04, cfg.hornLen || 0.28, 6);
    const hornL = new THREE.Mesh(hornGeo, hornMat);
    hornL.position.set(0.14, 0.36, -0.10);
    hornL.rotation.set(-0.35, 0, -0.25);
    headGroup.add(hornL);
    const hornR = new THREE.Mesh(hornGeo, hornMat);
    hornR.position.set(0.14, 0.36, 0.10);
    hornR.rotation.set(0.35, 0, -0.25);
    headGroup.add(hornR);
  }

  // Flowing Scarf (Ninja) or War Cape (Boss)
  const trailSegments = [];
  if (cfg.hasScarf) {
    let parent = torso;
    for (let i = 0; i < 3; i += 1) {
      const segPivot = new THREE.Group();
      segPivot.position.set(i === 0 ? -0.18 : -0.34, i === 0 ? 0.56 : 0, 0);
      const segMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.36 - i * 0.04, 0.05, 0.16 - i * 0.03),
        accentMat
      );
      segMesh.position.x = -0.17;
      segPivot.add(segMesh);
      parent.add(segPivot);
      trailSegments.push(segPivot);
      parent = segPivot;
    }
  } else if (cfg.hasCape) {
    let parent = torso;
    for (let i = 0; i < 3; i += 1) {
      const segPivot = new THREE.Group();
      segPivot.position.set(i === 0 ? -0.21 : 0, i === 0 ? 0.54 : -0.44, 0);
      const segMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.48, 0.56 + i * 0.08),
        clothMat
      );
      segMesh.position.y = -0.22;
      segPivot.add(segMesh);
      parent.add(segPivot);
      trailSegments.push(segPivot);
      parent = segPivot;
    }
  }

  // Back Scabbard for Shadow Ninja
  if (cfg.hasScabbard) {
    const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 1.05, 8), accentMat);
    scabbard.position.set(-0.22, 0.36, 0.04);
    scabbard.rotation.set(0.22, 0, 0.55);
    torso.add(scabbard);
  }

  // Arms (Right = near camera +Z, Left = far -Z)
  const upperArmGeo = new THREE.BoxGeometry(0.14, 0.36, 0.14);
  const foreArmGeo = new THREE.BoxGeometry(0.12, 0.34, 0.12);
  const rightArm = buildLimb(upperArmGeo, foreArmGeo, clothMat, armorMat, -0.34, -0.32);
  rightArm.upper.position.set(0, 0.52, 0.31);
  torso.add(rightArm.upper);

  const leftArm = buildLimb(upperArmGeo, foreArmGeo, clothMat, armorMat, -0.34, -0.32);
  leftArm.upper.position.set(0, 0.52, -0.31);
  torso.add(leftArm.upper);

  // Legs
  const thighGeo = new THREE.BoxGeometry(0.17, 0.46, 0.17);
  const shinGeo = new THREE.BoxGeometry(0.14, 0.46, 0.14);
  const rightLeg = buildLimb(thighGeo, shinGeo, clothMat, armorMat, -0.44, -0.46);
  rightLeg.upper.position.set(0, -0.06, 0.13);
  bodyPivot.add(rightLeg.upper);

  const leftLeg = buildLimb(thighGeo, shinGeo, clothMat, armorMat, -0.44, -0.46);
  leftLeg.upper.position.set(0, -0.06, -0.13);
  bodyPivot.add(leftLeg.upper);

  // Weapons & Flame Effects
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.04, -0.32, 0);
  rightArm.lower.add(weaponGroup);

  const flameMeshes = [];
  let weaponLight = null;
  let telegraphOrb = null;

  if (cfg.weapon === 'katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), accentMat);
    hilt.rotation.z = Math.PI * 0.5;
    hilt.position.x = -0.04;
    weaponGroup.add(hilt);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.12), makeMat(0xd4af37, { metalness: 0.9, roughness: 0.2 }));
    guard.position.x = 0.10;
    weaponGroup.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.055, 0.02), bladeMat);
    blade.position.set(0.68, 0.015, 0);
    blade.rotation.z = 0.04;
    weaponGroup.add(blade);
  } else if (cfg.weapon === 'dualTanto') {
    const daggerGeo = new THREE.BoxGeometry(0.56, 0.045, 0.02);
    const dR = new THREE.Mesh(daggerGeo, bladeMat);
    dR.position.set(0.28, 0, 0);
    weaponGroup.add(dR);

    const offHand = new THREE.Group();
    offHand.position.set(0.04, -0.32, 0);
    const dL = new THREE.Mesh(daggerGeo, bladeMat);
    dL.position.set(0.28, 0, 0);
    offHand.add(dL);
    leftArm.lower.add(offHand);
  } else if (cfg.weapon === 'naginata') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.0, 8), accentMat);
    pole.rotation.z = Math.PI * 0.5;
    pole.position.x = 0.35;
    weaponGroup.add(pole);

    const poleBlade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.025), bladeMat);
    poleBlade.position.set(1.58, 0.02, 0);
    poleBlade.rotation.z = 0.07;
    weaponGroup.add(poleBlade);
  } else if (cfg.weapon === 'greatsword') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.44, 8), accentMat);
    hilt.rotation.z = Math.PI * 0.5;
    hilt.position.x = -0.10;
    weaponGroup.add(hilt);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.16), makeMat(0xb45309, { metalness: 0.85, roughness: 0.25 }));
    guard.position.x = 0.12;
    weaponGroup.add(guard);

    const gsMat = cfg.flameSword
      ? makeMat(0x27272a, { roughness: 0.3, metalness: 0.8, emissive: 0xff4500, emissiveIntensity: 0.9 })
      : bladeMat;
    const gsBlade = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.17, 0.04), gsMat);
    gsBlade.position.set(1.02, 0.02, 0);
    weaponGroup.add(gsBlade);

    if (cfg.flameSword) {
      const fireColors = [0xff4500, 0xff8c00, 0xfde047];
      for (let i = 0; i < 7; i += 1) {
        const fMat = new THREE.MeshBasicMaterial({
          color: fireColors[i % fireColors.length],
          transparent: true,
          opacity: 0.85,
        });
        const fMesh = new THREE.Mesh(new THREE.ConeGeometry(0.13 + (i % 2) * 0.04, 0.38, 6), fMat);
        fMesh.position.set(0.38 + i * 0.24, 0.14, (i % 2 === 0 ? 1 : -1) * 0.03);
        weaponGroup.add(fMesh);
        flameMeshes.push(fMesh);
      }
      weaponLight = new THREE.PointLight(0xff5500, 2.2, 8.5);
      weaponLight.position.set(1.15, 0.2, 0.4);
      weaponGroup.add(weaponLight);
    }
  }

  // Telegraph flash orb on enemy/boss weapon tip during windup
  if (cfg.isEnemy) {
    const tMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.0,
    });
    telegraphOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), tMat);
    telegraphOrb.position.set(cfg.weapon === 'greatsword' ? 1.5 : 0.85, 0.1, 0.1);
    weaponGroup.add(telegraphOrb);
  }

  // Alert Indicator ("!") for patrolling enemies spotting the ninja
  let alertMarker = null;
  if (cfg.isEnemy && !cfg.isBoss) {
    alertMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    alertMarker.position.set(0, 2.45, 0);
    alertMarker.visible = false;
    root.add(alertMarker);
  }

  if (cfg.scale && cfg.scale !== 1) {
    facingPivot.scale.setScalar(cfg.scale);
  }

  return {
    root,
    facingPivot,
    bodyPivot,
    torso,
    headGroup,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    weaponGroup,
    trailSegments,
    flameMeshes,
    weaponLight,
    telegraphOrb,
    alertMarker,
    bladeMat,
    materials,
    currentYaw: cfg.initialFacing >= 0 ? 0 : Math.PI,
    clock: Math.random() * 10,
  };
}

export function createNinjaRig() {
  return buildHumanoidSkeleton({
    clothColor: 0x151922,
    armorColor: 0x2f3747,
    accentColor: 0x1e293b,
    eyeColor: 0xfef08a,
    weapon: 'katana',
    hasScarf: true,
    hasScabbard: true,
    initialFacing: 1,
    scale: 1.05,
  });
}

export function createEnemyRig(enemyType) {
  if (enemyType === 'castleGuard') {
    return buildHumanoidSkeleton({
      clothColor: 0x232120,
      armorColor: 0x857a6c,
      accentColor: 0x443b31,
      eyeColor: 0xfca5a5,
      weapon: 'naginata',
      hasKabuto: true,
      hornColor: 0xd4af37,
      hornLen: 0.24,
      isEnemy: true,
      initialFacing: -1,
      scale: 1.12,
    });
  }
  return buildHumanoidSkeleton({
    clothColor: 0x3b1b29,
    armorColor: 0x2a1c24,
    accentColor: 0x7f1d1d,
    eyeColor: 0xff6b6b,
    weapon: 'dualTanto',
    isEnemy: true,
    initialFacing: -1,
    scale: 1.0,
  });
}

export function createBossRig(flameSword = true) {
  return buildHumanoidSkeleton({
    clothColor: 0x1a1518,
    armorColor: 0x362f30,
    accentColor: 0x9a3412,
    eyeColor: 0xff2200,
    weapon: 'greatsword',
    flameSword,
    hasKabuto: true,
    hornColor: 0xe2e8f0,
    hornLen: 0.36,
    hasCape: true,
    isEnemy: true,
    isBoss: true,
    initialFacing: -1,
    scale: 1.38,
  });
}

function applyTintAndOpacity(rig, opacity, emissiveHex = 0x000000, emissiveStrength = 0.0) {
  for (let i = 0; i < rig.materials.length; i += 1) {
    const mat = rig.materials[i];
    mat.opacity = opacity;
    if (mat.emissive) {
      mat.emissive.setHex(emissiveHex);
      mat.emissiveIntensity = emissiveStrength;
    }
  }
}

/**
 * Animate the Shadow Ninja skeletal rig from Python engine state.
 */
export function updateNinjaRig(rig, state, dt) {
  rig.clock += dt;
  const t = state.animTime || 0;
  const anim = state.animState || 'idle';

  // Smooth 3D yaw turning
  const targetYaw = state.facing >= 0 ? 0 : Math.PI;
  rig.currentYaw = damp(rig.currentYaw, targetYaw, 18, dt);
  rig.facingPivot.rotation.y = rig.currentYaw;
  rig.root.position.set(state.x, state.y, 0.15);

  // Target joint pose defaults (neutral combat stance)
  let hipY = 0.96;
  let bodyPitch = 0;
  let torsoPitch = -0.08;
  let torsoYaw = 0;
  let rArmZ = 0.35;
  let rElbowZ = 0.45;
  let lArmZ = -0.25;
  let lElbowZ = 0.4;
  let rLegZ = 0.14;
  let rKneeZ = -0.18;
  let lLegZ = -0.14;
  let lKneeZ = -0.16;
  let weaponZ = -0.15;
  let snapRate = 18;

  if (anim === 'idle') {
    const breath = Math.sin(rig.clock * 3.1);
    hipY = 0.95 + breath * 0.025;
    torsoPitch = -0.10 + breath * 0.03;
    rArmZ = 0.25 + breath * 0.05;
    rElbowZ = 0.38;
    lArmZ = -0.22 - breath * 0.05;
    lElbowZ = 0.55;
    rLegZ = 0.22;
    rKneeZ = -0.26;
    lLegZ = -0.22;
    lKneeZ = -0.20;
    weaponZ = -0.28;
  } else if (anim === 'run') {
    const cycle = rig.clock * 14.5;
    const s = Math.sin(cycle);
    const c = Math.cos(cycle);
    hipY = 0.90 + Math.abs(c) * 0.09;
    torsoPitch = -0.40;
    torsoYaw = s * 0.18;
    rLegZ = s * 0.92;
    rKneeZ = s > 0 ? -0.35 : -1.15;
    lLegZ = -s * 0.92;
    lKneeZ = -s > 0 ? -0.35 : -1.15;
    // Shinobi trailing sword hand behind torso
    rArmZ = -0.88 + c * 0.18;
    rElbowZ = 0.25;
    lArmZ = 0.55 - s * 0.55;
    lElbowZ = 0.85;
    weaponZ = -0.65;
  } else if (anim === 'crouch_stealth') {
    // Low rooftop predator crouch (matches 0:00 of uploaded video)
    const breathe = Math.sin(rig.clock * 2.4);
    hipY = 0.54 + breathe * 0.02;
    torsoPitch = -0.62 + breathe * 0.03;
    rLegZ = 1.15;
    rKneeZ = -1.72;
    lLegZ = -0.35;
    lKneeZ = -1.35;
    rArmZ = 0.52;
    rElbowZ = 0.65;
    lArmZ = 0.95;
    lElbowZ = 0.35;
    weaponZ = -0.8;
  } else if (anim === 'jump') {
    hipY = 0.98;
    torsoPitch = -0.25;
    rLegZ = 0.78;
    rKneeZ = -1.15;
    lLegZ = -0.38;
    lKneeZ = -0.85;
    rArmZ = -0.55;
    rElbowZ = 0.45;
    lArmZ = 0.95;
    lElbowZ = 0.55;
    weaponZ = -0.4;
  } else if (anim === 'flip') {
    // Full 360-degree tucked ninja aerial somersault!
    hipY = 0.96;
    bodyPitch = -(t * Math.PI * 5.6);
    torsoPitch = -0.55;
    rLegZ = 1.25;
    rKneeZ = -1.85;
    lLegZ = 1.15;
    lKneeZ = -1.85;
    rArmZ = 0.65;
    rElbowZ = 1.2;
    lArmZ = 0.65;
    lElbowZ = 1.2;
    snapRate = 45;
  } else if (anim === 'dodge') {
    // Fast low forward tactical roll (evades boss fire wave)
    const p = Math.min(1, t / 0.36);
    hipY = 0.52;
    bodyPitch = -(p * Math.PI * 2.0);
    torsoPitch = -0.65;
    rLegZ = 1.2;
    rKneeZ = -1.8;
    lLegZ = 1.1;
    lKneeZ = -1.8;
    rArmZ = 0.9;
    rElbowZ = 1.1;
    lArmZ = 0.9;
    lElbowZ = 1.1;
    snapRate = 50;
  } else if (anim === 'slash_1') {
    const p = Math.min(1, t / 0.28);
    const swing = Math.sin(p * Math.PI);
    hipY = 0.88;
    torsoPitch = -0.32;
    torsoYaw = -0.5 + p * 1.15;
    rArmZ = -0.9 + p * 3.1;
    rElbowZ = 0.2 + (1 - swing) * 0.4;
    lArmZ = -0.5;
    lElbowZ = 0.7;
    rLegZ = 0.55;
    rKneeZ = -0.55;
    lLegZ = -0.55;
    lKneeZ = -0.25;
    weaponZ = 0.35 * swing;
    snapRate = 34;
  } else if (anim === 'slash_2') {
    const p = Math.min(1, t / 0.28);
    hipY = 0.86;
    torsoPitch = -0.36;
    torsoYaw = 0.75 - p * 1.5;
    rArmZ = 2.2 - p * 2.6;
    rElbowZ = 0.3;
    lArmZ = 0.4;
    lElbowZ = 0.7;
    rLegZ = 0.62;
    rKneeZ = -0.62;
    lLegZ = -0.52;
    lKneeZ = -0.25;
    weaponZ = -0.15;
    snapRate = 34;
  } else if (anim === 'slash_3' || anim === 'ambush_slash') {
    const p = Math.min(1, t / 0.34);
    hipY = anim === 'ambush_slash' ? 1.02 : 0.90;
    bodyPitch = anim === 'ambush_slash' ? -(p * Math.PI * 2.0) : -0.12;
    torsoPitch = -0.42;
    torsoYaw = -0.4 + p * 1.0;
    rArmZ = 2.65 - p * 3.0;
    rElbowZ = 0.15;
    lArmZ = 1.6 - p * 1.8;
    lElbowZ = 0.5;
    rLegZ = 0.7;
    rKneeZ = -0.7;
    lLegZ = -0.65;
    lKneeZ = -0.35;
    weaponZ = 0.25;
    snapRate = 38;
  } else if (anim === 'parry') {
    hipY = 0.86;
    torsoPitch = -0.16;
    torsoYaw = 0.32;
    rArmZ = 1.38;
    rElbowZ = 1.05;
    lArmZ = 1.15;
    lElbowZ = 1.15;
    rLegZ = 0.45;
    rKneeZ = -0.5;
    lLegZ = -0.55;
    lKneeZ = -0.3;
    weaponZ = 0.85;
    snapRate = 30;
  } else if (anim === 'throw') {
    const p = Math.min(1, t / 0.22);
    hipY = 0.92;
    torsoYaw = -0.3 + p * 0.9;
    rArmZ = -0.6;
    lArmZ = -0.4 + p * 2.1;
    lElbowZ = 0.2;
    rLegZ = 0.42;
    rKneeZ = -0.4;
    lLegZ = -0.42;
    lKneeZ = -0.2;
    snapRate = 32;
  } else if (anim === 'grapple') {
    hipY = 0.96;
    torsoPitch = -0.3;
    lArmZ = 2.35;
    lElbowZ = 0.15;
    rArmZ = -0.7;
    rLegZ = 0.85;
    rKneeZ = -1.2;
    lLegZ = -0.3;
    lKneeZ = -0.7;
    snapRate = 28;
  } else if (anim === 'hurt') {
    hipY = 0.92;
    torsoPitch = 0.38;
    rArmZ = -0.6;
    lArmZ = -0.6;
    rLegZ = -0.25;
    lLegZ = 0.25;
    snapRate = 26;
  }

  rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, hipY, snapRate, dt);
  if (anim === 'flip' || anim === 'dodge' || anim === 'ambush_slash') {
    rig.bodyPivot.rotation.z = bodyPitch;
  } else {
    rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, bodyPitch, snapRate, dt);
  }

  rig.torso.rotation.z = damp(rig.torso.rotation.z, torsoPitch, snapRate, dt);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoYaw, snapRate, dt);
  rig.rightArm.upper.rotation.z = damp(rig.rightArm.upper.rotation.z, rArmZ, snapRate, dt);
  rig.rightArm.lower.rotation.z = damp(rig.rightArm.lower.rotation.z, rElbowZ, snapRate, dt);
  rig.leftArm.upper.rotation.z = damp(rig.leftArm.upper.rotation.z, lArmZ, snapRate, dt);
  rig.leftArm.lower.rotation.z = damp(rig.leftArm.lower.rotation.z, lElbowZ, snapRate, dt);
  rig.rightLeg.upper.rotation.z = damp(rig.rightLeg.upper.rotation.z, rLegZ, snapRate, dt);
  rig.rightLeg.lower.rotation.z = damp(rig.rightLeg.lower.rotation.z, rKneeZ, snapRate, dt);
  rig.leftLeg.upper.rotation.z = damp(rig.leftLeg.upper.rotation.z, lLegZ, snapRate, dt);
  rig.leftLeg.lower.rotation.z = damp(rig.leftLeg.lower.rotation.z, lKneeZ, snapRate, dt);
  rig.weaponGroup.rotation.z = damp(rig.weaponGroup.rotation.z, weaponZ, snapRate, dt);

  // Flowing multi-segment scarf physics
  const speedFactor = Math.min(1, Math.abs(state.vx || 0) / 8.5 + (state.onGround ? 0 : 0.6));
  rig.trailSegments.forEach((seg, idx) => {
    const wave = Math.sin(rig.clock * (7 + speedFactor * 8) - idx * 1.1) * (0.12 + speedFactor * 0.14);
    const droop = -0.32 * (1 - speedFactor * 0.85) + wave;
    seg.rotation.z = damp(seg.rotation.z, droop, 14, dt);
  });

  // Stealth aura / hit flash / blade glow
  const opacity = state.isShadowHidden ? 0.42 : (state.invuln ? 0.72 : 1.0);
  const emissive = state.isShadowHidden ? 0x6b21a8 : (anim === 'hurt' ? 0xef4444 : 0x000000);
  const emissiveInt = state.isShadowHidden ? 0.45 : (anim === 'hurt' ? 0.6 : 0.0);
  applyTintAndOpacity(rig, opacity, emissive, emissiveInt);

  const isAttacking = anim.startsWith('slash_') || anim === 'ambush_slash';
  rig.bladeMat.emissive.setHex(anim === 'ambush_slash' ? 0xe879f9 : (state.parryActive ? 0xfde047 : 0x38bdf8));
  rig.bladeMat.emissiveIntensity = isAttacking ? 1.4 : (state.parryActive ? 1.1 : 0.2);
}

/**
 * Animate Rival Grunt Ninja or Castle Guard Samurai from Python AI state.
 */
export function updateEnemyRig(rig, enemy, dt) {
  rig.clock += dt;
  const t = enemy.animTime || 0;
  const ai = enemy.aiState || 'patrol';

  const targetYaw = enemy.dir >= 0 ? 0 : Math.PI;
  rig.currentYaw = damp(rig.currentYaw, targetYaw, 14, dt);
  rig.facingPivot.rotation.y = rig.currentYaw;
  rig.root.position.set(enemy.x, enemy.y, 0.02);

  if (rig.alertMarker) {
    rig.alertMarker.visible = enemy.alive && enemy.alerted && ai !== 'stagger';
    if (rig.alertMarker.visible) {
      rig.alertMarker.rotation.y += dt * 5;
      rig.alertMarker.position.y = 2.45 + Math.sin(rig.clock * 8) * 0.08;
    }
  }

  let hipY = 0.96;
  let bodyPitch = 0;
  let torsoPitch = -0.06;
  let rArmZ = 0.45;
  let rElbowZ = 0.45;
  let lArmZ = 0.25;
  let lElbowZ = 0.55;
  let rLegZ = 0.14;
  let rKneeZ = -0.16;
  let lLegZ = -0.14;
  let lKneeZ = -0.16;
  let weaponZ = -0.1;

  if (ai === 'dead') {
    const fall = Math.min(1, (enemy.deathTimer || 0) / 0.45);
    hipY = 0.96 - fall * 0.72;
    bodyPitch = fall * (Math.PI * 0.48);
    rArmZ = -0.4;
    lArmZ = 0.6;
    rLegZ = 0.2;
    lLegZ = -0.2;
  } else if (ai === 'stagger') {
    hipY = 0.92;
    torsoPitch = 0.42;
    rArmZ = -0.55;
    lArmZ = -0.45;
    rLegZ = -0.28;
    lLegZ = 0.35;
  } else if (ai === 'windup') {
    // High weapon raise telegraph before striking!
    hipY = 0.90;
    torsoPitch = 0.22;
    rArmZ = 2.45;
    rElbowZ = 0.35;
    lArmZ = 1.65;
    lElbowZ = 0.55;
    rLegZ = 0.45;
    rKneeZ = -0.45;
    lLegZ = -0.48;
    lKneeZ = -0.22;
    weaponZ = 0.25;
  } else if (ai === 'attack') {
    const p = Math.min(1, t / 0.26);
    hipY = 0.86;
    torsoPitch = -0.42;
    rArmZ = 2.2 - p * 2.5;
    rElbowZ = 0.2;
    lArmZ = 1.2 - p * 1.4;
    rLegZ = 0.65;
    rKneeZ = -0.55;
    lLegZ = -0.62;
    lKneeZ = -0.25;
    weaponZ = -0.15;
  } else {
    const isChase = ai === 'chase';
    const spd = isChase ? 10.5 : 5.6;
    const s = Math.sin(rig.clock * spd);
    hipY = 0.94 + Math.abs(Math.cos(rig.clock * spd)) * (isChase ? 0.06 : 0.03);
    torsoPitch = isChase ? -0.26 : -0.06;
    rLegZ = s * (isChase ? 0.72 : 0.42);
    rKneeZ = s > 0 ? -0.25 : -0.78;
    lLegZ = -s * (isChase ? 0.72 : 0.42);
    lKneeZ = -s > 0 ? -0.25 : -0.78;
    rArmZ = 0.55 - s * 0.28;
    lArmZ = 0.45 + s * 0.28;
  }

  const rate = ai === 'attack' || ai === 'windup' ? 28 : 16;
  rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, hipY, rate, dt);
  rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, bodyPitch, rate, dt);
  rig.torso.rotation.z = damp(rig.torso.rotation.z, torsoPitch, rate, dt);
  rig.rightArm.upper.rotation.z = damp(rig.rightArm.upper.rotation.z, rArmZ, rate, dt);
  rig.rightArm.lower.rotation.z = damp(rig.rightArm.lower.rotation.z, rElbowZ, rate, dt);
  rig.leftArm.upper.rotation.z = damp(rig.leftArm.upper.rotation.z, lArmZ, rate, dt);
  rig.leftArm.lower.rotation.z = damp(rig.leftArm.lower.rotation.z, lElbowZ, rate, dt);
  rig.rightLeg.upper.rotation.z = damp(rig.rightLeg.upper.rotation.z, rLegZ, rate, dt);
  rig.rightLeg.lower.rotation.z = damp(rig.rightLeg.lower.rotation.z, rKneeZ, rate, dt);
  rig.leftLeg.upper.rotation.z = damp(rig.leftLeg.upper.rotation.z, lLegZ, rate, dt);
  rig.leftLeg.lower.rotation.z = damp(rig.leftLeg.lower.rotation.z, lKneeZ, rate, dt);
  rig.weaponGroup.rotation.z = damp(rig.weaponGroup.rotation.z, weaponZ, rate, dt);

  if (rig.telegraphOrb) {
    const showTel = ai === 'windup';
    rig.telegraphOrb.material.opacity = showTel ? 0.75 + Math.sin(rig.clock * 32) * 0.25 : 0.0;
    rig.telegraphOrb.scale.setScalar(showTel ? 1.15 + Math.sin(rig.clock * 28) * 0.35 : 0.1);
    rig.telegraphOrb.rotation.z += dt * 10;
  }

  const fadeOut = ai === 'dead' ? Math.max(0, 1 - Math.max(0, (enemy.deathTimer || 0) - 0.55) / 0.65) : 1.0;
  rig.root.visible = fadeOut > 0.02;
  const emHex = enemy.hitFlash ? 0xff4444 : (enemy.staggered ? 0x38bdf8 : 0x000000);
  const emInt = enemy.hitFlash ? 0.9 : (enemy.staggered ? 0.55 : 0.0);
  applyTintAndOpacity(rig, fadeOut, emHex, emInt);
}

/**
 * Animate the Stage Boss (Outpost Commander / Rogue Clan Leader / Demon Warlord).
 */
export function updateBossRig(rig, boss, dt) {
  rig.clock += dt;
  const t = boss.animTime || 0;
  const ai = boss.aiState || 'idle';

  const targetYaw = boss.facing >= 0 ? 0 : Math.PI;
  rig.currentYaw = damp(rig.currentYaw, targetYaw, 10, dt);
  rig.facingPivot.rotation.y = rig.currentYaw;
  rig.root.position.set(boss.x, boss.y, 0.06);

  let hipY = 0.96;
  let bodyPitch = 0;
  let torsoPitch = -0.05;
  let torsoYaw = 0;
  let rArmZ = 0.35;
  let rElbowZ = 0.3;
  let lArmZ = 0.15;
  let lElbowZ = 0.4;
  let rLegZ = 0.15;
  let rKneeZ = -0.15;
  let lLegZ = -0.15;
  let lKneeZ = -0.15;
  let weaponZ = -0.2;

  if (ai === 'dead') {
    const fall = Math.min(1, (boss.deathTimer || 0) / 0.75);
    hipY = 0.96 - fall * 0.58;
    torsoPitch = -0.45 * fall;
    rLegZ = 0.95 * fall;
    rKneeZ = -1.55 * fall;
    lLegZ = -0.35 * fall;
    lKneeZ = -1.25 * fall;
    rArmZ = -0.45;
  } else if (ai === 'stagger') {
    hipY = 0.88;
    torsoPitch = 0.44;
    rArmZ = -0.65;
    lArmZ = -0.45;
    rLegZ = -0.3;
    lLegZ = 0.32;
  } else if (ai === 'windup_cleave') {
    hipY = 0.94;
    torsoPitch = 0.25;
    rArmZ = 2.6;
    rElbowZ = 0.3;
    lArmZ = 2.2;
    lElbowZ = 0.45;
    rLegZ = 0.45;
    rKneeZ = -0.45;
    lLegZ = -0.48;
    weaponZ = 0.35;
  } else if (ai === 'attack_cleave') {
    const p = Math.min(1, t / 0.32);
    hipY = 0.84;
    torsoPitch = -0.48;
    rArmZ = 2.5 - p * 2.9;
    lArmZ = 2.0 - p * 2.2;
    rLegZ = 0.68;
    rKneeZ = -0.62;
    lLegZ = -0.65;
    weaponZ = -0.25;
  } else if (ai === 'windup_firewave') {
    // Pulls flaming greatsword low & back charging fire!
    hipY = 0.84;
    torsoPitch = -0.25;
    torsoYaw = -0.75;
    rArmZ = -1.15;
    rElbowZ = 0.2;
    lArmZ = 0.85;
    rLegZ = 0.55;
    rKneeZ = -0.65;
    lLegZ = -0.55;
    weaponZ = -0.4;
  } else if (ai === 'attack_firewave') {
    // Sweeps flaming greatsword low across the tatami floor!
    const p = Math.min(1, t / 0.38);
    hipY = 0.84;
    torsoPitch = -0.38;
    torsoYaw = -0.75 + p * 1.65;
    rArmZ = -1.0 + p * 2.4;
    lArmZ = 0.4;
    rLegZ = 0.6;
    rKneeZ = -0.58;
    lLegZ = -0.58;
    weaponZ = -0.15;
  } else if (ai === 'stalk') {
    const s = Math.sin(rig.clock * 6.2);
    hipY = 0.95 + Math.abs(Math.cos(rig.clock * 6.2)) * 0.04;
    torsoPitch = -0.14;
    rLegZ = s * 0.55;
    rKneeZ = s > 0 ? -0.2 : -0.65;
    lLegZ = -s * 0.55;
    lKneeZ = -s > 0 ? -0.2 : -0.65;
    rArmZ = 0.22 - s * 0.16;
    lArmZ = -0.12 + s * 0.25;
  } else {
    const breathe = Math.sin(rig.clock * 2.4);
    hipY = 0.96 + breathe * 0.025;
    rArmZ = 0.3 + breathe * 0.06;
  }

  const rate = ai.startsWith('attack') || ai.startsWith('windup') ? 24 : 13;
  rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, hipY, rate, dt);
  rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, bodyPitch, rate, dt);
  rig.torso.rotation.z = damp(rig.torso.rotation.z, torsoPitch, rate, dt);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoYaw, rate, dt);
  rig.rightArm.upper.rotation.z = damp(rig.rightArm.upper.rotation.z, rArmZ, rate, dt);
  rig.rightArm.lower.rotation.z = damp(rig.rightArm.lower.rotation.z, rElbowZ, rate, dt);
  rig.leftArm.upper.rotation.z = damp(rig.leftArm.upper.rotation.z, lArmZ, rate, dt);
  rig.leftArm.lower.rotation.z = damp(rig.leftArm.lower.rotation.z, lElbowZ, rate, dt);
  rig.rightLeg.upper.rotation.z = damp(rig.rightLeg.upper.rotation.z, rLegZ, rate, dt);
  rig.rightLeg.lower.rotation.z = damp(rig.rightLeg.lower.rotation.z, rKneeZ, rate, dt);
  rig.leftLeg.upper.rotation.z = damp(rig.leftLeg.upper.rotation.z, lLegZ, rate, dt);
  rig.leftLeg.lower.rotation.z = damp(rig.leftLeg.lower.rotation.z, lKneeZ, rate, dt);
  rig.weaponGroup.rotation.z = damp(rig.weaponGroup.rotation.z, weaponZ, rate, dt);

  // Animate billowing tattered war cape
  rig.trailSegments.forEach((seg, idx) => {
    const sway = -0.22 - idx * 0.08 + Math.sin(rig.clock * 4.5 - idx * 1.0) * 0.14;
    seg.rotation.z = damp(seg.rotation.z, sway, 10, dt);
  });

  // Animate flickering 3D flames along the Rogue Clan Leader's Greatsword
  rig.flameMeshes.forEach((f, idx) => {
    const pulse = 0.8 + Math.sin(rig.clock * 22 + idx * 1.7) * 0.35;
    const surge = ai === 'windup_firewave' || ai === 'attack_firewave' ? 1.55 : 1.0;
    f.scale.set(1.0, pulse * surge, 1.0);
    f.rotation.z = Math.sin(rig.clock * 16 + idx) * 0.25;
  });
  if (rig.weaponLight) {
    rig.weaponLight.intensity = boss.alive ? (2.1 + Math.sin(rig.clock * 20) * 0.55) : 0;
  }

  if (rig.telegraphOrb) {
    const isWind = ai === 'windup_cleave' || ai === 'windup_firewave';
    rig.telegraphOrb.material.color.setHex(ai === 'windup_firewave' ? 0xff3d00 : 0xfde047);
    rig.telegraphOrb.material.opacity = isWind ? 0.85 : 0.0;
    rig.telegraphOrb.scale.setScalar(isWind ? 1.4 + Math.sin(rig.clock * 30) * 0.45 : 0.1);
  }

  const fadeOut = ai === 'dead' ? Math.max(0, 1 - Math.max(0, (boss.deathTimer || 0) - 0.9) / 0.9) : 1.0;
  rig.root.visible = fadeOut > 0.02;
  const emHex = boss.hitFlash ? 0xfb923c : (boss.staggered ? 0x38bdf8 : 0x000000);
  const emInt = boss.hitFlash ? 0.85 : (boss.staggered ? 0.55 : 0.0);
  applyTintAndOpacity(rig, fadeOut, emHex, emInt);
}
