/**
 * Classic Microsoft FreeCell Playing Card & King Mascot Renderer.
 * Renders crisp, authentic classic playing cards with corner indices,
 * traditional pip layouts (A-10), and classic court emblems (J, Q, K).
 */

import { RANK_LABELS, SUIT_SYMBOLS } from './prng.js';

// Standard normalized pip positions (x%, y%, inverted?) for ranks 1..10
const PIP_LAYOUTS = {
  1: [[50, 50, false]],
  2: [
    [50, 22, false],
    [50, 78, true],
  ],
  3: [
    [50, 22, false],
    [50, 50, false],
    [50, 78, true],
  ],
  4: [
    [32, 22, false],
    [68, 22, false],
    [32, 78, true],
    [68, 78, true],
  ],
  5: [
    [32, 22, false],
    [68, 22, false],
    [50, 50, false],
    [32, 78, true],
    [68, 78, true],
  ],
  6: [
    [32, 22, false],
    [68, 22, false],
    [32, 50, false],
    [68, 50, false],
    [32, 78, true],
    [68, 78, true],
  ],
  7: [
    [32, 22, false],
    [68, 22, false],
    [50, 36, false],
    [32, 50, false],
    [68, 50, false],
    [32, 78, true],
    [68, 78, true],
  ],
  8: [
    [32, 22, false],
    [68, 22, false],
    [50, 36, false],
    [32, 50, false],
    [68, 50, false],
    [50, 64, true],
    [32, 78, true],
    [68, 78, true],
  ],
  9: [
    [32, 20, false],
    [68, 20, false],
    [32, 40, false],
    [68, 40, false],
    [50, 50, false],
    [32, 60, true],
    [68, 60, true],
    [32, 80, true],
    [68, 80, true],
  ],
  10: [
    [32, 20, false],
    [68, 20, false],
    [50, 31, false],
    [32, 41, false],
    [68, 41, false],
    [32, 59, true],
    [68, 59, true],
    [50, 69, true],
    [32, 80, true],
    [68, 80, true],
  ],
};

function renderCourtArt(rank, suit, color) {
  const symbol = SUIT_SYMBOLS[suit];
  const primary = color === 'red' ? '#c81414' : '#1b263b';
  const accent = '#d9a426';
  const robe = color === 'red' ? '#b81d24' : '#1e3a5f';
  const crownPaths = {
    11: '<path d="M22 34 L28 24 L36 30 L44 24 L50 34 Z" fill="#d9a426" stroke="#222" stroke-width="1.6"/>',
    12: '<path d="M20 34 L24 20 L31 28 L36 17 L41 28 L48 20 L52 34 Z" fill="#f0c43c" stroke="#222" stroke-width="1.6"/>',
    13: '<path d="M19 34 L22 18 L30 26 L36 15 L42 26 L50 18 L53 34 Z" fill="#f0c43c" stroke="#222" stroke-width="1.6"/><circle cx="36" cy="13" r="2.3" fill="#c81414" stroke="#222" stroke-width="1"/>',
  };
  const label = RANK_LABELS[rank];

  return `
    <div class="card-court" aria-hidden="true">
      <svg viewBox="0 0 72 96" class="court-svg">
        <rect x="4" y="4" width="64" height="88" rx="3" fill="#fbf7eb" stroke="${accent}" stroke-width="1.5"/>
        <rect x="7" y="7" width="58" height="82" rx="2" fill="none" stroke="${primary}" stroke-width="0.8" stroke-dasharray="2 2" opacity="0.5"/>
        ${crownPaths[rank]}
        <circle cx="36" cy="45" r="10" fill="#f6d6b8" stroke="#222" stroke-width="1.5"/>
        <circle cx="32.5" cy="43.5" r="1.3" fill="#222"/>
        <circle cx="39.5" cy="43.5" r="1.3" fill="#222"/>
        <path d="M33 49 Q36 51.5 39 49" fill="none" stroke="#222" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M18 82 C19 63 26 57 36 57 C46 57 53 63 54 82 Z" fill="${robe}" stroke="#222" stroke-width="1.6"/>
        <path d="M36 57 L36 82" stroke="${accent}" stroke-width="2.4"/>
        <text x="15" y="23" font-size="13" font-weight="700" fill="${primary}">${symbol}</text>
        <text x="57" y="84" font-size="13" font-weight="700" fill="${primary}" text-anchor="end">${symbol}</text>
        <text x="36" y="74" font-size="12" font-weight="900" fill="#fff8dc" text-anchor="middle">${label}</text>
      </svg>
    </div>
  `;
}

function renderPips(rank, suit) {
  const symbol = SUIT_SYMBOLS[suit];
  const layout = PIP_LAYOUTS[rank] || [];
  const isAce = rank === 1;
  const pipsHtml = layout
    .map(([x, y, inv]) => {
      const cls = `card-pip${isAce ? ' card-pip--ace' : ''}${inv ? ' card-pip--inv' : ''}`;
      return `<span class="${cls}" style="left:${x}%;top:${y}%">${symbol}</span>`;
    })
    .join('');
  return `<div class="card-pips" aria-hidden="true">${pipsHtml}</div>`;
}

/**
 * Create a playing card DOM element.
 */
export function createCardElement(card, { zone, index, cardIndex, isMovable = true } = {}) {
  const el = document.createElement('div');
  const rankLabel = RANK_LABELS[card.rank];
  const suitSymbol = SUIT_SYMBOLS[card.suit];

  el.className = `playing-card playing-card--${card.color}`;
  if (isMovable) {
    el.classList.add('is-movable');
  }
  el.dataset.cardId = String(card.id);
  el.dataset.rank = String(card.rank);
  el.dataset.suit = card.suit;
  el.dataset.zone = zone;
  el.dataset.index = String(index);
  el.dataset.cardIndex = String(cardIndex ?? 0);
  el.setAttribute('aria-label', `${rankLabel} ${suitSymbol}`);

  const centerHtml =
    card.rank >= 11
      ? renderCourtArt(card.rank, card.suit, card.color)
      : renderPips(card.rank, card.suit);

  el.innerHTML = `
    <div class="card-corner card-corner--top">
      <span class="card-rank">${rankLabel}</span>
      <span class="card-suit">${suitSymbol}</span>
    </div>
    ${centerHtml}
    <div class="card-corner card-corner--bottom" aria-hidden="true">
      <span class="card-rank">${rankLabel}</span>
      <span class="card-suit">${suitSymbol}</span>
    </div>
  `;

  return el;
}

/**
 * Classic MS FreeCell King mascot SVG.
 * look: 'left' | 'right' | 'center' | 'happy' | 'deadlock'
 */
export function renderKingMascotSVG(look = 'right') {
  const eyeOffset = look === 'left' ? -2.2 : look === 'right' ? 2.2 : 0;
  const mouth =
    look === 'happy'
      ? '<path d="M19 30 Q24 35 29 30" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>'
      : look === 'deadlock'
        ? '<path d="M20 33 Q24 29 28 33" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>'
        : '<line x1="20" y1="31" x2="28" y2="31" stroke="#111" stroke-width="2" stroke-linecap="round"/>';

  return `
    <svg viewBox="0 0 48 48" class="king-svg" aria-hidden="true">
      <!-- Crown -->
      <path d="M10 19 L12 8 L18 14 L24 6 L30 14 L36 8 L38 19 Z" fill="#ffd43b" stroke="#111" stroke-width="2" stroke-linejoin="round"/>
      <rect x="10" y="18" width="28" height="4" fill="#e03131" stroke="#111" stroke-width="1.6"/>
      <!-- Face -->
      <rect x="13" y="22" width="22" height="15" rx="3" fill="#ffe0bd" stroke="#111" stroke-width="2"/>
      <!-- Beard / Hair -->
      <path d="M11 24 L13 24 L13 34 L11 32 Z" fill="#fff" stroke="#111" stroke-width="1.5"/>
      <path d="M35 24 L37 24 L37 32 L35 34 Z" fill="#fff" stroke="#111" stroke-width="1.5"/>
      <!-- Eyes -->
      <circle cx="${19.5 + eyeOffset}" cy="26.5" r="1.8" fill="#111"/>
      <circle cx="${28.5 + eyeOffset}" cy="26.5" r="1.8" fill="#111"/>
      <!-- Mouth -->
      ${mouth}
      <!-- Robe -->
      <path d="M12 37 L36 37 L40 46 L8 46 Z" fill="#1c7ed6" stroke="#111" stroke-width="2" stroke-linejoin="round"/>
      <rect x="21" y="37" width="6" height="9" fill="#ffd43b" stroke="#111" stroke-width="1.4"/>
    </svg>
  `;
}
