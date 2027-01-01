/**
 * Classic Windows Solitaire / FreeCell Bouncing Cards Victory Cascade Animation.
 */

import { RANK_LABELS, SUIT_SYMBOLS, SUIT_COLORS, SUITS } from './prng.js';

export class VictoryCascade {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rafId = null;
    this.running = false;
    this.cardsQueue = [];
    this.activeCard = null;
    this.lastSpawnTime = 0;
  }

  start() {
    this.stop();
    this.running = true;
    this.canvas.hidden = false;
    this.resize();

    // Build queue from Kings down to Aces across all 4 suits
    this.cardsQueue = [];
    for (let rank = 13; rank >= 1; rank--) {
      for (let s = 0; s < 4; s++) {
        this.cardsQueue.push({
          rank,
          suit: SUITS[s],
          color: SUIT_COLORS[SUITS[s]],
          foundationIndex: s,
        });
      }
    }

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.activeCard = null;
    this.spawnNext();

    const loop = () => {
      if (!this.running) return;
      this.step();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.canvas.hidden = true;
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  spawnNext() {
    if (this.cardsQueue.length === 0) {
      this.activeCard = null;
      return;
    }
    const next = this.cardsQueue.shift();
    const cardW = Math.min(92, Math.max(62, this.width * 0.08));
    const cardH = Math.round(cardW * 1.4);
    const startX =
      this.width * 0.55 + next.foundationIndex * (cardW + 10);
    const startY = 76;

    const dir = Math.random() < 0.5 ? -1 : 1;
    this.activeCard = {
      ...next,
      w: cardW,
      h: cardH,
      x: Math.min(startX, this.width - cardW - 12),
      y: startY,
      vx: dir * (3.2 + Math.random() * 4.5),
      vy: -(2 + Math.random() * 4),
      gravity: 0.55,
      bounce: 0.78,
    };
  }

  drawCard(c) {
    const { ctx } = this;
    const r = 6;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.roundRect(c.x, c.y, c.w, c.h, r);
    ctx.fill();
    ctx.stroke();

    const color = c.color === 'red' ? '#d40000' : '#111111';
    ctx.fillStyle = color;
    ctx.font = `bold ${Math.round(c.w * 0.22)}px "Segoe UI", sans-serif`;
    const label = RANK_LABELS[c.rank];
    const sym = SUIT_SYMBOLS[c.suit];

    ctx.fillText(label, c.x + 6, c.y + Math.round(c.w * 0.24));
    ctx.fillText(sym, c.x + 6, c.y + Math.round(c.w * 0.44));

    ctx.font = `${Math.round(c.w * 0.46)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, c.x + c.w / 2, c.y + c.h / 2 + 4);
    ctx.restore();
  }

  step() {
    if (!this.activeCard) return;
    const c = this.activeCard;
    c.x += c.vx;
    c.vy += c.gravity;
    c.y += c.vy;

    if (c.y + c.h >= this.height) {
      c.y = this.height - c.h;
      c.vy = -Math.abs(c.vy) * c.bounce;
      if (Math.abs(c.vy) < 1.8) {
        c.vy = -4;
      }
    }

    this.drawCard(c);

    if (c.x + c.w < -10 || c.x > this.width + 10) {
      this.spawnNext();
    }
  }
}
