/**
 * Authentic Microsoft FreeCell Deal Generator (LCG PRNG)
 * Matches classic Windows FreeCell deals (#1 - #32000 and beyond).
 */

export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
export const SUIT_SYMBOLS = {
  clubs: '♣',
  diamonds: '♦',
  hearts: '♥',
  spades: '♠',
};
export const SUIT_COLORS = {
  clubs: 'black',
  diamonds: 'red',
  hearts: 'red',
  spades: 'black',
};
export const RANK_LABELS = [
  '', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

/**
 * Generates the exact 8-column Microsoft FreeCell deal for a given deal number.
 * @param {number} dealNumber Positive integer (classic range 1..32000, supports up to 1,000,000)
 * @returns {{ cascades: Array<Array<{id: number, rank: number, suit: string, color: string}>> }}
 */
export function generateMicrosoftDeal(dealNumber) {
  const seedNum = Math.max(1, Math.floor(Number(dealNumber) || 1));

  // Build ordered deck: A♣, A♦, A♥, A♠, 2♣, 2♦, ..., K♠ (0..51)
  const deck = [];
  for (let i = 0; i < 52; i++) {
    const rank = Math.floor(i / 4) + 1;
    const suit = SUITS[i % 4];
    deck.push({
      id: i,
      rank,
      suit,
      color: SUIT_COLORS[suit],
    });
  }

  // Microsoft Visual C++ LCG using BigInt to avoid 32-bit float precision loss
  let state = BigInt(seedNum);
  const nextRand = () => {
    state = (state * 214013n + 2531011n) & 0x7fffffffn;
    return Number((state >> 16n) & 0x7fffn);
  };

  const cascades = Array.from({ length: 8 }, () => []);
  let remaining = 52;
  let col = 0;

  while (remaining > 0) {
    const idx = nextRand() % remaining;
    const card = deck[idx];
    // Swap chosen card with the last remaining card
    deck[idx] = deck[remaining - 1];
    remaining--;

    cascades[col].push(card);
    col = (col + 1) % 8;
  }

  return { cascades };
}
