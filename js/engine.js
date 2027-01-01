/**
 * Classic Microsoft FreeCell Game Engine
 * Handles game state, move validation, supermoves, auto-foundation, hints, undo, and scoring.
 */

import { generateMicrosoftDeal, SUITS } from './prng.js';

export function cloneCard(card) {
  return card ? { ...card } : null;
}

export function cloneState(state) {
  return {
    dealNumber: state.dealNumber,
    freeCells: state.freeCells.map(cloneCard),
    foundations: state.foundations.map((pile) => pile.map(cloneCard)),
    cascades: state.cascades.map((col) => col.map(cloneCard)),
    moves: state.moves,
    score: state.score,
    elapsedSeconds: state.elapsedSeconds,
    won: state.won,
  };
}

export function createInitialState(dealNumber) {
  const { cascades } = generateMicrosoftDeal(dealNumber);
  return {
    dealNumber,
    freeCells: [null, null, null, null],
    foundations: [[], [], [], []], // indexed 0..3 matching SUITS or assigned dynamically
    cascades,
    moves: 0,
    score: 0,
    elapsedSeconds: 0,
    won: false,
  };
}

/**
 * Can `topCard` be placed onto `bottomCard` in a cascade?
 * Classic FreeCell rule: alternating color, strictly descending rank by 1.
 */
export function canStackOnCascade(movingCard, targetCard) {
  if (!targetCard) return true;
  return movingCard.color !== targetCard.color && movingCard.rank === targetCard.rank - 1;
}

/**
 * Check if a slice of cards forms a valid alternating-color descending sequence.
 */
export function isValidSequence(cards) {
  if (!cards || cards.length === 0) return false;
  for (let i = 0; i < cards.length - 1; i++) {
    if (!canStackOnCascade(cards[i + 1], cards[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Classic FreeCell supermove capacity formula:
 * maxCards = (1 + emptyFreeCells) * (2 ^ emptyCascades)
 * When moving to an empty cascade, that destination cascade cannot be used as temporary storage.
 */
export function getMaxMovableCards(state, destIsEmptyCascade = false) {
  const emptyFree = state.freeCells.filter((c) => c === null).length;
  let emptyCascades = state.cascades.filter((c) => c.length === 0).length;
  if (destIsEmptyCascade && emptyCascades > 0) {
    emptyCascades -= 1;
  }
  return (1 + emptyFree) * Math.pow(2, emptyCascades);
}

/**
 * Can a single card be placed on foundation pile `fIndex`?
 */
export function canMoveToFoundation(state, card, fIndex) {
  const pile = state.foundations[fIndex];
  if (pile.length === 0) {
    return card.rank === 1;
  }
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

/**
 * Find the matching foundation index for a card if it can move to foundation now.
 * Returns -1 if not playable to foundation.
 */
export function findFoundationTarget(state, card) {
  if (card.rank === 1) {
    // Prefer matching suit slot if empty, otherwise first empty foundation
    const preferred = SUITS.indexOf(card.suit);
    if (preferred >= 0 && state.foundations[preferred].length === 0) {
      return preferred;
    }
    return state.foundations.findIndex((p) => p.length === 0);
  }
  return state.foundations.findIndex(
    (p) => p.length > 0 && p[p.length - 1].suit === card.suit && p[p.length - 1].rank === card.rank - 1
  );
}

/**
 * Check if a card is "safe" to auto-move to a foundation (standard MS FreeCell auto-home rule):
 * - Aces and 2s are always safe.
 * - Any card of rank >= 3 is safe when both opposite-color foundations have reached at least rank - 1.
 */
export function isSafeAutoFoundation(state, card) {
  if (card.rank <= 2) return true;

  const oppositeColor = card.color === 'red' ? 'black' : 'red';
  const oppSuits = SUITS.filter((s) =>
    oppositeColor === 'red' ? s === 'diamonds' || s === 'hearts' : s === 'clubs' || s === 'spades'
  );

  for (const suit of oppSuits) {
    const pile = state.foundations.find((p) => p.length > 0 && p[0].suit === suit);
    const topRank = pile ? pile[pile.length - 1].rank : 0;
    if (topRank < card.rank - 1) {
      return false;
    }
  }
  return true;
}

/**
 * Find the next single safe auto-foundation move, if any.
 * Returns { from: { zone, index, cardIndex }, to: { zone: 'foundation', index }, card } or null.
 */
export function findNextSafeAutoMove(state) {
  // Check free cells first
  for (let i = 0; i < 4; i++) {
    const card = state.freeCells[i];
    if (!card) continue;
    const fIdx = findFoundationTarget(state, card);
    if (fIdx !== -1 && isSafeAutoFoundation(state, card)) {
      return {
        from: { zone: 'freecell', index: i, cardIndex: 0 },
        to: { zone: 'foundation', index: fIdx },
        card,
      };
    }
  }

  // Check bottom of each cascade
  for (let col = 0; col < 8; col++) {
    const pile = state.cascades[col];
    if (pile.length === 0) continue;
    const card = pile[pile.length - 1];
    const fIdx = findFoundationTarget(state, card);
    if (fIdx !== -1 && isSafeAutoFoundation(state, card)) {
      return {
        from: { zone: 'cascade', index: col, cardIndex: pile.length - 1 },
        to: { zone: 'foundation', index: fIdx },
        card,
      };
    }
  }

  return null;
}

/**
 * Get cards being moved from a source descriptor.
 */
export function getMovingCards(state, from) {
  if (from.zone === 'freecell') {
    const card = state.freeCells[from.index];
    return card ? [card] : [];
  }
  if (from.zone === 'cascade') {
    const pile = state.cascades[from.index];
    if (from.cardIndex < 0 || from.cardIndex >= pile.length) return [];
    return pile.slice(from.cardIndex);
  }
  return [];
}

/**
 * Validate whether a move from `from` to `to` is legal.
 * Returns { valid: boolean, reason?: string, cards?: Array }
 */
export function validateMove(state, from, to) {
  if (!from || !to) return { valid: false };
  if (from.zone === to.zone && from.index === to.index) return { valid: false };

  const cards = getMovingCards(state, from);
  if (cards.length === 0) return { valid: false };

  // Must be a valid ordered sequence
  if (!isValidSequence(cards)) {
    return { valid: false, reason: '只能移動紅黑交替且點數遞減的牌組' };
  }

  if (to.zone === 'freecell') {
    if (cards.length > 1) {
      return { valid: false, reason: '暫存區每格只能放一張牌' };
    }
    if (state.freeCells[to.index] !== null) {
      return { valid: false, reason: '該暫存格已有牌' };
    }
    return { valid: true, cards };
  }

  if (to.zone === 'foundation') {
    if (cards.length > 1) {
      return { valid: false, reason: '回收區一次只能放一張牌' };
    }
    if (!canMoveToFoundation(state, cards[0], to.index)) {
      return { valid: false, reason: '回收區須依同花色由 A 到 K 排列' };
    }
    return { valid: true, cards };
  }

  if (to.zone === 'cascade') {
    const destPile = state.cascades[to.index];
    const destIsEmpty = destPile.length === 0;
    const maxMovable = getMaxMovableCards(state, destIsEmpty);

    if (cards.length > maxMovable) {
      return {
        valid: false,
        reason: `空位不足：目前最多只能一次移動 ${maxMovable} 張牌`,
      };
    }

    const destTop = destIsEmpty ? null : destPile[destPile.length - 1];
    if (!canStackOnCascade(cards[0], destTop)) {
      return { valid: false, reason: '必須接在異色且點數大 1 的牌下方' };
    }
    return { valid: true, cards };
  }

  return { valid: false };
}

/**
 * Execute a validated move on a cloned state, returning the new state.
 */
export function applyMove(state, from, to, { isAuto = false } = {}) {
  const next = cloneState(state);
  let movedCards = [];

  if (from.zone === 'freecell') {
    movedCards = [next.freeCells[from.index]];
    next.freeCells[from.index] = null;
  } else if (from.zone === 'cascade') {
    movedCards = next.cascades[from.index].splice(from.cardIndex);
  }

  if (to.zone === 'freecell') {
    next.freeCells[to.index] = movedCards[0];
  } else if (to.zone === 'foundation') {
    next.foundations[to.index].push(movedCards[0]);
    next.score += 15;
  } else if (to.zone === 'cascade') {
    next.cascades[to.index].push(...movedCards);
    if (from.zone === 'freecell') {
      next.score += 5;
    }
  }

  if (!isAuto) {
    next.moves += 1;
  }

  next.won = getCardsRemaining(next) === 0;
  return next;
}

export function getCardsRemaining(state) {
  const inFoundations = state.foundations.reduce((sum, p) => sum + p.length, 0);
  return 52 - inFoundations;
}

/**
 * Calculate final bonus score and 1-3 star rating upon winning.
 */
export function calculateWinMetrics(state) {
  const baseScore = state.score; // 52 * 15 = 780 + freecell-to-cascade bonuses
  // Time bonus: up to 500 points for finishing quickly (within 2-10 minutes)
  const timeBonus = Math.max(0, Math.round(500 - state.elapsedSeconds * 1.2));
  // Efficiency bonus: fewer moves = higher bonus (optimal ~55-75 moves)
  const moveBonus = Math.max(0, Math.round((130 - state.moves) * 6));
  const totalScore = baseScore + timeBonus + moveBonus;

  let stars = 1;
  if (state.moves <= 85 && state.elapsedSeconds <= 240) {
    stars = 3;
  } else if (state.moves <= 115 && state.elapsedSeconds <= 420) {
    stars = 2;
  }

  return { totalScore, timeBonus, moveBonus, stars };
}

/**
 * Find the best hint move for the player.
 * Prioritizes:
 * 1. Foundation moves
 * 2. Cascade-to-cascade moves that uncover a card or build a sequence (avoiding pointless empty-to-empty)
 * 3. FreeCell-to-cascade moves
 * 4. Cascade-to-empty-cascade moves (only if moving part of a column, not whole column)
 * 5. Moving a blocking card to a free cell
 */
export function findBestHint(state) {
  // 1. Any card to foundation
  for (let i = 0; i < 4; i++) {
    const c = state.freeCells[i];
    if (c) {
      const fIdx = findFoundationTarget(state, c);
      if (fIdx !== -1) {
        return {
          from: { zone: 'freecell', index: i, cardIndex: 0 },
          to: { zone: 'foundation', index: fIdx },
        };
      }
    }
  }
  for (let col = 0; col < 8; col++) {
    const pile = state.cascades[col];
    if (pile.length === 0) continue;
    const c = pile[pile.length - 1];
    const fIdx = findFoundationTarget(state, c);
    if (fIdx !== -1) {
      return {
        from: { zone: 'cascade', index: col, cardIndex: pile.length - 1 },
        to: { zone: 'foundation', index: fIdx },
      };
    }
  }

  // 2. FreeCell to non-empty cascade
  for (let i = 0; i < 4; i++) {
    const c = state.freeCells[i];
    if (!c) continue;
    for (let dest = 0; dest < 8; dest++) {
      if (state.cascades[dest].length === 0) continue;
      const from = { zone: 'freecell', index: i, cardIndex: 0 };
      const to = { zone: 'cascade', index: dest };
      if (validateMove(state, from, to).valid) {
        return { from, to };
      }
    }
  }

  // 3. Cascade sequence to non-empty cascade (prefer exposing new cards or breaking non-matching parent)
  for (let src = 0; src < 8; src++) {
    const pile = state.cascades[src];
    if (pile.length === 0) continue;

    // Find the highest valid sequence start in this column
    let seqStart = pile.length - 1;
    while (seqStart > 0 && canStackOnCascade(pile[seqStart], pile[seqStart - 1])) {
      seqStart--;
    }

    for (let idx = seqStart; idx < pile.length; idx++) {
      // Skip pointless split of an already well-stacked sequence unless it's the top of the sequence
      if (idx > seqStart) continue;

      for (let dest = 0; dest < 8; dest++) {
        if (src === dest) continue;
        if (state.cascades[dest].length === 0) continue;
        const from = { zone: 'cascade', index: src, cardIndex: idx };
        const to = { zone: 'cascade', index: dest };
        if (validateMove(state, from, to).valid) {
          return { from, to };
        }
      }
    }
  }

  // 4. Move non-root card/sequence to empty cascade
  const emptyCol = state.cascades.findIndex((p) => p.length === 0);
  if (emptyCol !== -1) {
    // Prefer moving from freecell (especially Kings) to empty cascade
    for (let i = 0; i < 4; i++) {
      const c = state.freeCells[i];
      if (c && c.rank === 13) {
        return {
          from: { zone: 'freecell', index: i, cardIndex: 0 },
          to: { zone: 'cascade', index: emptyCol },
        };
      }
    }
    for (let src = 0; src < 8; src++) {
      const pile = state.cascades[src];
      if (pile.length <= 1) continue;
      let seqStart = pile.length - 1;
      while (seqStart > 0 && canStackOnCascade(pile[seqStart], pile[seqStart - 1])) {
        seqStart--;
      }
      if (seqStart > 0) {
        const from = { zone: 'cascade', index: src, cardIndex: seqStart };
        const to = { zone: 'cascade', index: emptyCol };
        if (validateMove(state, from, to).valid) {
          return { from, to };
        }
      }
    }
  }

  // 5. Move bottom card of a cascade to an empty free cell
  const emptyFree = state.freeCells.findIndex((c) => c === null);
  if (emptyFree !== -1) {
    // Prefer moving a card that is blocking an Ace or playable card
    for (let src = 0; src < 8; src++) {
      const pile = state.cascades[src];
      if (pile.length >= 2) {
        const under = pile[pile.length - 2];
        if (findFoundationTarget(state, under) !== -1) {
          return {
            from: { zone: 'cascade', index: src, cardIndex: pile.length - 1 },
            to: { zone: 'freecell', index: emptyFree },
          };
        }
      }
    }
    for (let src = 0; src < 8; src++) {
      const pile = state.cascades[src];
      if (pile.length > 0) {
        return {
          from: { zone: 'cascade', index: src, cardIndex: pile.length - 1 },
          to: { zone: 'freecell', index: emptyFree },
        };
      }
    }
  }

  return null;
}

/**
 * Check if any legal move exists (for deadlock detection).
 */
export function hasAnyLegalMove(state) {
  if (state.won) return true;
  if (state.freeCells.some((c) => c === null)) return true;
  if (state.cascades.some((p) => p.length === 0)) return true;

  // Check if any card can go to foundation
  for (let i = 0; i < 4; i++) {
    if (state.freeCells[i] && findFoundationTarget(state, state.freeCells[i]) !== -1) {
      return true;
    }
  }
  for (let col = 0; col < 8; col++) {
    const pile = state.cascades[col];
    if (pile.length > 0 && findFoundationTarget(state, pile[pile.length - 1]) !== -1) {
      return true;
    }
  }

  // Check freecell -> cascade
  for (let i = 0; i < 4; i++) {
    const c = state.freeCells[i];
    if (!c) continue;
    for (let dest = 0; dest < 8; dest++) {
      const pile = state.cascades[dest];
      if (pile.length > 0 && canStackOnCascade(c, pile[pile.length - 1])) {
        return true;
      }
    }
  }

  // Check cascade -> cascade (single top card, since no empty cells/cascades)
  for (let src = 0; src < 8; src++) {
    const srcPile = state.cascades[src];
    if (srcPile.length === 0) continue;
    const c = srcPile[srcPile.length - 1];
    for (let dest = 0; dest < 8; dest++) {
      if (src === dest) continue;
      const destPile = state.cascades[dest];
      if (destPile.length > 0 && canStackOnCascade(c, destPile[destPile.length - 1])) {
        return true;
      }
    }
  }

  return false;
}
