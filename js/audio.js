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
        this._sweep(ctx, now, 'sawtooth', 520, 140, 0.11, 0.12);
        break;
      case 'ambush':
        this._sweep(ctx, now, 'sawtooth', 780, 110, 0.22, 0.18);
        this._sweep(ctx, now + 0.03, 'triangle', 260, 65, 0.25, 0.2);
        break;
      case 'shuriken':
        this._sweep(ctx, now, 'triangle', 980, 420, 0.08, 0.09);
        break;
      case 'parry_stance':
        this._sweep(ctx, now, 'sine', 640, 880, 0.07, 0.08);
        break;
      case 'parry_clash':
        this._sweep(ctx, now, 'square', 1420, 620, 0.16, 0.16);
        this._sweep(ctx, now + 0.02, 'sine', 1960, 1120, 0.22, 0.14);
        break;
      case 'grapple':
        this._sweep(ctx, now, 'sawtooth', 240, 920, 0.16, 0.11);
        break;
      case 'jump':
        this._sweep(ctx, now, 'sine', 190, 380, 0.09, 0.08);
        break;
      case 'stealth_on':
        this._sweep(ctx, now, 'sine', 340, 140, 0.18, 0.12);
        break;
      case 'stealth_off':
        this._sweep(ctx, now, 'sine', 160, 320, 0.12, 0.09);
        break;
      case 'hit':
        this._sweep(ctx, now, 'square', 280, 95, 0.07, 0.1);
        break;
      case 'enemy_down':
        this._sweep(ctx, now, 'triangle', 260, 70, 0.2, 0.16);
        break;
      case 'player_hurt':
        this._sweep(ctx, now, 'sawtooth', 180, 70, 0.16, 0.16);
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
