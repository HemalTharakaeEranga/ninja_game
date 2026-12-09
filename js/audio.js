// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Zero-dependency Web Audio synthesizer for feudal shinobi combat & stealth SFX.
 */

export class ShinobiAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  play(sound) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (sound) {
      case 'slash':
        this._sweep(ctx, now, 'sawtooth', 540, 145, 0.11, 0.12);
        break;
      case 'ambush':
        this._sweep(ctx, now, 'sawtooth', 820, 110, 0.22, 0.18);
        this._sweep(ctx, now + 0.03, 'triangle', 280, 62, 0.26, 0.2);
        break;
      case 'shuriken':
        this._sweep(ctx, now, 'triangle', 1020, 420, 0.08, 0.09);
        break;
      case 'dodge':
        this._sweep(ctx, now, 'sine', 420, 175, 0.13, 0.1);
        break;
      case 'fire_wave':
        this._sweep(ctx, now, 'sawtooth', 190, 52, 0.36, 0.2);
        this._sweep(ctx, now + 0.04, 'triangle', 340, 95, 0.28, 0.14);
        break;
      case 'parry_stance':
        this._sweep(ctx, now, 'sine', 640, 880, 0.07, 0.08);
        break;
      case 'parry_clash':
        this._sweep(ctx, now, 'square', 1480, 620, 0.17, 0.16);
        this._sweep(ctx, now + 0.02, 'sine', 2080, 1160, 0.24, 0.14);
        break;
      case 'grapple':
        this._sweep(ctx, now, 'sawtooth', 240, 940, 0.16, 0.11);
        break;
      case 'jump':
        this._sweep(ctx, now, 'sine', 190, 390, 0.09, 0.08);
        break;
      case 'stealth_on':
        this._sweep(ctx, now, 'sine', 340, 140, 0.18, 0.12);
        break;
      case 'stealth_off':
        this._sweep(ctx, now, 'sine', 160, 320, 0.12, 0.09);
        break;
      case 'hit':
        this._sweep(ctx, now, 'square', 290, 92, 0.08, 0.11);
        break;
      case 'enemy_down':
        this._sweep(ctx, now, 'triangle', 260, 68, 0.22, 0.16);
        break;
      case 'player_hurt':
        this._sweep(ctx, now, 'sawtooth', 180, 68, 0.16, 0.16);
        break;
      case 'boss_defeated':
        this._sweep(ctx, now, 'triangle', 220, 440, 0.35, 0.18);
        this._sweep(ctx, now + 0.18, 'sine', 440, 660, 0.45, 0.18);
        break;
      default:
        break;
    }
  }

  _sweep(ctx, startTime, type, freqStart, freqEnd, duration, gainPeak) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}
