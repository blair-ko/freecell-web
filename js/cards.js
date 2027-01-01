/**
 * Classic Microsoft FreeCell Playing Card & King Mascot Renderer.
 * Authentic playing-card proportions: vertical top-left & bottom-right indices,
 * graceful casino-grade vector suits, and full-height balanced pip layouts (A-10).
 */

import { RANK_LABELS, SUIT_SYMBOLS } from './prng.js';

// Classic casino-grade vector suit shapes centered at (0, 0) in a 20x20 local box (-10..10)
const SUIT_PATHS = {
  spades:
    'M 0 -9.6 C 1.8 -6.6 8.2 -1.9 8.2 2.4 C 8.2 5.4 5.9 7.2 3.5 7.2 C 2.1 7.2 1.1 6.5 0.5 5.4 C 0.8 7.4 1.8 8.7 3.4 9.6 L -3.4 9.6 C -1.8 8.7 -0.8 7.4 -0.5 5.4 C -1.1 6.5 -2.1 7.2 -3.5 7.2 C -5.9 7.2 -8.2 5.4 -8.2 2.4 C -8.2 -1.9 -1.8 -6.6 0 -9.6 Z',
  hearts:
    'M 0 9.4 C -1.4 7.8 -8.8 3.1 -8.8 -2.4 C -8.8 -6.0 -6.1 -8.6 -3.2 -8.6 C -1.5 -8.6 -0.3 -7.5 0 -6.1 C 0.3 -7.5 1.5 -8.6 3.2 -8.6 C 6.1 -8.6 8.8 -6.0 8.8 -2.4 C 8.8 3.1 1.4 7.8 0 9.4 Z',
  diamonds:
    'M 0 -9.6 Q 3.2 -3.8 7.8 0 Q 3.2 3.8 0 9.6 Q -3.2 3.8 -7.8 0 Q -3.2 -3.8 0 -9.6 Z',
  clubs:
    'M 0 -9.2 C 2.6 -9.2 4.5 -7.3 4.5 -4.8 C 4.5 -3.3 3.7 -2.1 2.5 -1.3 C 3.2 -1.5 4.0 -1.7 4.8 -1.7 C 7.2 -1.7 9.0 0.1 9.0 2.5 C 9.0 4.9 7.1 6.8 4.7 6.8 C 3.0 6.8 1.6 5.9 0.7 4.6 C 1.0 7.0 1.9 8.5 3.4 9.5 L -3.4 9.5 C -1.9 8.5 -1.0 7.0 -0.7 4.6 C -1.6 5.9 -3.0 6.8 -4.7 6.8 C -7.1 6.8 -9.0 4.9 -9.0 2.5 C -9.0 0.1 -7.2 -1.7 -4.8 -1.7 C -4.0 -1.7 -3.2 -1.5 -2.5 -1.3 C -3.7 -2.1 -4.5 -3.3 -4.5 -4.8 C -4.5 -7.3 -2.6 -9.2 0 -9.2 Z',
};

// Classic full-height pip coordinates [x, y, inverted] in a 100x140 card viewBox.
// Vertical corner indices occupy x<=18 and x>=82, leaving x=24..76 and y=14..126 open.
const PIP_LAYOUTS = {
  1: [[50, 70, false]],
  2: [
    [50, 26, false],
    [50, 114, true],
  ],
  3: [
    [50, 26, false],
    [50, 70, false],
    [50, 114, true],
  ],
  4: [
    [34, 26, false],
    [66, 26, false],
    [34, 114, true],
    [66, 114, true],
  ],
  5: [
    [34, 26, false],
    [66, 26, false],
    [50, 70, false],
    [34, 114, true],
    [66, 114, true],
  ],
  6: [
    [34, 26, false],
    [66, 26, false],
    [34, 70, false],
    [66, 70, false],
    [34, 114, true],
    [66, 114, true],
  ],
  7: [
    [34, 24, false],
    [66, 24, false],
    [50, 47, false],
    [34, 70, false],
    [66, 70, false],
    [34, 116, true],
    [66, 116, true],
  ],
  8: [
    [34, 24, false],
    [66, 24, false],
    [50, 47, false],
    [34, 70, false],
    [66, 70, false],
    [50, 93, true],
    [34, 116, true],
    [66, 116, true],
  ],
  9: [
    [34, 21, false],
    [66, 21, false],
    [34, 53, false],
    [66, 53, false],
    [50, 70, false],
    [34, 87, true],
    [66, 87, true],
    [34, 119, true],
    [66, 119, true],
  ],
  10: [
    [34, 21, false],
    [66, 21, false],
    [50, 37, false],
    [34, 53, false],
    [66, 53, false],
    [34, 87, true],
    [66, 87, true],
    [50, 103, true],
    [34, 119, true],
    [66, 119, true],
  ],
};

function renderCourtArt(rank, suit, color) {
  const path = SUIT_PATHS[suit];
  const primary = color === 'red' ? '#c81414' : '#1b263b';
  const accent = '#d9a426';
  const robe = color === 'red' ? '#b81d24' : '#1e3a5f';
  const crownPaths = {
    11: '<path d="M22 35 L28 25 L36 31 L44 25 L50 35 Z" fill="#d9a426" stroke="#222" stroke-width="1.6"/>',
    12: '<path d="M20 35 L24 21 L31 29 L36 18 L41 29 L48 21 L52 35 Z" fill="#f0c43c" stroke="#222" stroke-width="1.6"/>',
    13: '<path d="M19 35 L22 19 L30 27 L36 16 L42 27 L50 19 L53 35 Z" fill="#f0c43c" stroke="#222" stroke-width="1.6"/><circle cx="36" cy="14" r="2.3" fill="#c81414" stroke="#222" stroke-width="1"/>',
  };
  const label = RANK_LABELS[rank];

  return `
    <div class="card-court" aria-hidden="true">
      <svg viewBox="0 0 72 96" class="court-svg">
        <rect x="3" y="3" width="66" height="90" rx="4" fill="#fbf7eb" stroke="${accent}" stroke-width="1.5"/>
        <rect x="6" y="6" width="60" height="84" rx="2.5" fill="none" stroke="${primary}" stroke-width="0.8" stroke-dasharray="2 2" opacity="0.45"/>
        ${crownPaths[rank]}
        <circle cx="36" cy="46" r="10" fill="#f6d6b8" stroke="#222" stroke-width="1.5"/>
        <circle cx="32.5" cy="44.5" r="1.3" fill="#222"/>
        <circle cx="39.5" cy="44.5" r="1.3" fill="#222"/>
        <path d="M33 50 Q36 52.5 39 50" fill="none" stroke="#222" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M18 84 C19 65 26 59 36 59 C46 59 53 65 54 84 Z" fill="${robe}" stroke="#222" stroke-width="1.6"/>
        <path d="M36 59 L36 84" stroke="${accent}" stroke-width="2.4"/>
        <g transform="translate(15 16) scale(0.58)" fill="${primary}"><path d="${path}"/></g>
        <g transform="translate(57 80) rotate(180) scale(0.58)" fill="${primary}"><path d="${path}"/></g>
        <text x="36" y="76" font-size="12" font-weight="900" fill="#fff8dc" text-anchor="middle">${label}</text>
      </svg>
    </div>
  `;
}

function renderPips(rank, suit) {
  const path = SUIT_PATHS[suit];
  const layout = PIP_LAYOUTS[rank] || [];
  // Bold, classic playing card pip sizing with clean breathing room on 9 & 10
  const scale = rank === 1 ? 2.35 : rank >= 9 ? 0.84 : rank >= 7 ? 0.88 : 0.96;

  const pipsSvg = layout
    .map(([x, y, inv]) => {
      const rot = inv ? ' rotate(180)' : '';
      return `<g transform="translate(${x} ${y})${rot} scale(${scale})"><path d="${path}"/></g>`;
    })
    .join('');

  return `
    <svg class="card-pips-svg" viewBox="0 0 100 140" aria-hidden="true">
      ${pipsSvg}
    </svg>
  `;
}

function renderCornerSuitSvg(suit) {
  return `<svg class="card-suit-svg" viewBox="-10 -10 20 20" aria-hidden="true"><path d="${SUIT_PATHS[suit]}"/></svg>`;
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
  const cornerSuit = renderCornerSuitSvg(card.suit);

  el.innerHTML = `
    <div class="card-corner card-corner--top">
      <span class="card-rank">${rankLabel}</span>
      ${cornerSuit}
    </div>
    ${centerHtml}
    <div class="card-corner card-corner--bottom" aria-hidden="true">
      <span class="card-rank">${rankLabel}</span>
      ${cornerSuit}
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
