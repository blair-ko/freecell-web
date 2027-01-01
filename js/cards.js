/**
 * Classic Microsoft FreeCell Playing Card & King Mascot Renderer.
 * Uses precision vector SVG suit pips on a 100x140 coordinate grid so every rank (A-10)
 * has authentic, evenly spaced, non-overlapping pip geometry at every screen size.
 */

import { RANK_LABELS, SUIT_SYMBOLS } from './prng.js';

// Crisp vector suit shapes centered at (0, 0) in a 20x20 local coordinate box (-10..10)
const SUIT_PATHS = {
  spades:
    'M 0 -9.2 C 3.4 -4.6 8.4 -1.2 8.4 3.1 C 8.4 6.1 6.0 7.7 3.7 7.7 C 2.1 7.7 1.0 6.9 0.4 5.8 C 0.7 7.7 1.6 8.8 3.1 9.4 L -3.1 9.4 C -1.6 8.8 -0.7 7.7 -0.4 5.8 C -1.0 6.9 -2.1 7.7 -3.7 7.7 C -6.0 7.7 -8.4 6.1 -8.4 3.1 C -8.4 -1.2 -3.4 -4.6 0 -9.2 Z',
  hearts:
    'M 0 9.0 C -1.1 7.7 -8.6 2.8 -8.6 -2.6 C -8.6 -6.2 -5.9 -8.6 -3.1 -8.6 C -1.4 -8.6 -0.3 -7.6 0 -6.3 C 0.3 -7.6 1.4 -8.6 3.1 -8.6 C 5.9 -8.6 8.6 -6.2 8.6 -2.6 C 8.6 2.8 1.1 7.7 0 9.0 Z',
  diamonds:
    'M 0 -9.4 L 7.6 0 L 0 9.4 L -7.6 0 Z',
  clubs:
    'M 0 -9.1 C 2.8 -9.1 4.8 -7.1 4.8 -4.5 C 4.8 -3.1 4.1 -1.9 3.1 -1.1 C 3.7 -1.3 4.3 -1.4 4.9 -1.4 C 7.4 -1.4 9.2 0.4 9.2 2.8 C 9.2 5.3 7.3 7.1 4.8 7.1 C 2.9 7.1 1.4 6.1 0.6 4.7 C 0.8 7.0 1.7 8.4 3.2 9.2 L -3.2 9.2 C -1.7 8.4 -0.8 7.0 -0.6 4.7 C -1.4 6.1 -2.9 7.1 -4.8 7.1 C -7.3 7.1 -9.2 5.3 -9.2 2.8 C -9.2 0.4 -7.4 -1.4 -4.9 -1.4 C -4.3 -1.4 -3.7 -1.3 -3.1 -1.1 C -4.1 -1.9 -4.8 -3.1 -4.8 -4.5 C -4.8 -7.1 -2.8 -9.1 0 -9.1 Z',
};

// Exact non-overlapping pip coordinates [x, y, inverted] in a 100x140 card viewBox.
// Safe interior below horizontal top corner (y<=22) and above bottom corner (y>=118) is y=32..108,
// allowing generous horizontal spread (x=27, 50, 73) with zero crowding on 7, 8, 9, and 10.
const PIP_LAYOUTS = {
  1: [[50, 70, false]],
  2: [
    [50, 36, false],
    [50, 104, true],
  ],
  3: [
    [50, 34, false],
    [50, 70, false],
    [50, 106, true],
  ],
  4: [
    [29, 36, false],
    [71, 36, false],
    [29, 104, true],
    [71, 104, true],
  ],
  5: [
    [29, 36, false],
    [71, 36, false],
    [50, 70, false],
    [29, 104, true],
    [71, 104, true],
  ],
  6: [
    [29, 34, false],
    [71, 34, false],
    [29, 70, false],
    [71, 70, false],
    [29, 106, true],
    [71, 106, true],
  ],
  7: [
    [28, 33, false],
    [72, 33, false],
    [50, 51.5, false],
    [28, 70, false],
    [72, 70, false],
    [28, 107, true],
    [72, 107, true],
  ],
  8: [
    [28, 33, false],
    [72, 33, false],
    [50, 51.5, false],
    [28, 70, false],
    [72, 70, false],
    [50, 88.5, true],
    [28, 107, true],
    [72, 107, true],
  ],
  9: [
    [27, 32, false],
    [73, 32, false],
    [27, 57, false],
    [73, 57, false],
    [50, 70, false],
    [27, 83, true],
    [73, 83, true],
    [27, 108, true],
    [73, 108, true],
  ],
  10: [
    [27, 32, false],
    [73, 32, false],
    [50, 44.5, false],
    [27, 57, false],
    [73, 57, false],
    [27, 83, true],
    [73, 83, true],
    [50, 95.5, true],
    [27, 108, true],
    [73, 108, true],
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
        <g transform="translate(15 16) scale(0.55)" fill="${primary}"><path d="${path}"/></g>
        <g transform="translate(57 80) rotate(180) scale(0.55)" fill="${primary}"><path d="${path}"/></g>
        <text x="36" y="76" font-size="12" font-weight="900" fill="#fff8dc" text-anchor="middle">${label}</text>
      </svg>
    </div>
  `;
}

function renderPips(rank, suit) {
  const path = SUIT_PATHS[suit];
  const layout = PIP_LAYOUTS[rank] || [];
  // Scale pip size cleanly by density so 9 & 10 stay airy and Ace is bold
  const scale = rank === 1 ? 2.15 : rank >= 9 ? 0.68 : rank >= 7 ? 0.74 : 0.84;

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
