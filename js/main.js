/**
 * Microsoft FreeCell Web Edition — Main Controller
 * Connects engine, card rendering, drag-and-drop, click-to-move, auto-foundation,
 * Level Map modal, Victory waterfall, and keyboard shortcuts.
 */

import {
  createInitialState,
  cloneState,
  validateMove,
  applyMove,
  findNextSafeAutoMove,
  findFoundationTarget,
  findBestHint,
  hasAnyLegalMove,
  getCardsRemaining,
  getMaxMovableCards,
  getMovingCards,
  isValidSequence,
  calculateWinMetrics,
} from './engine.js';
import { createCardElement, renderKingMascotSVG } from './cards.js?v=4';
import {
  recordLevelAttempt,
  recordLevelWin,
  resetStreakIfAbandoned,
  getAggregatedSummary,
  saveActiveSession,
  loadActiveSession,
  clearActiveSession,
  getSettings,
  saveSettings,
  clearAllProgress,
  formatTime,
} from './storage.js';
import { LevelMapUI } from './level-map.js';
import { VictoryCascade } from './victory.js';
import { sound } from './sound.js';

// ==================== STATE ====================
let state = null;
let undoStack = [];
let selectedSource = null; // { zone, index, cardIndex }
let lastCardTap = null; // { zone, index, cardIndex, time }
let hintHighlight = null; // { from, to }
let timerId = null;
let isAutoMoving = false;
let isAnimatingMove = false;
let moveAnimationToken = 0;
let toastTimeout = null;
let settings = getSettings();

// Pointer Drag state
let dragState = null;

// ==================== DOM REFERENCES ====================
const dom = {
  headerDealBadge: document.getElementById('headerDealBadge'),
  headerClearedCount: document.getElementById('headerClearedCount'),
  openLevelMapBtn: document.getElementById('openLevelMapBtn'),
  newRandomBtn: document.getElementById('newRandomBtn'),
  selectDealBtn: document.getElementById('selectDealBtn'),
  restartBtn: document.getElementById('restartBtn'),
  undoBtn: document.getElementById('undoBtn'),
  hintBtn: document.getElementById('hintBtn'),
  soundToggleBtn: document.getElementById('soundToggleBtn'),
  soundIcon: document.getElementById('soundIcon'),
  helpBtn: document.getElementById('helpBtn'),
  kingBox: document.getElementById('kingBox'),
  kingMascot: document.getElementById('kingMascot'),
  freeCellSlots: Array.from(document.querySelectorAll('.card-slot--freecell')),
  foundationSlots: Array.from(document.querySelectorAll('.card-slot--foundation')),
  cascadeCols: Array.from(document.querySelectorAll('.cascade-col')),
  statusCardsLeft: document.getElementById('statusCardsLeft'),
  statusMoves: document.getElementById('statusMoves'),
  statusTime: document.getElementById('statusTime'),
  statusScore: document.getElementById('statusScore'),
  statusMaxMove: document.getElementById('statusMaxMove'),
  toastBanner: document.getElementById('toastBanner'),
  dragLayer: document.getElementById('dragLayer'),
  victoryCanvas: document.getElementById('victoryCanvas'),

  // Dialogs
  levelMapDialog: document.getElementById('levelMapDialog'),
  selectDealDialog: document.getElementById('selectDealDialog'),
  selectDealForm: document.getElementById('selectDealForm'),
  dealNumberInput: document.getElementById('dealNumberInput'),
  selectDealCancelBtn: document.getElementById('selectDealCancelBtn'),
  winDialog: document.getElementById('winDialog'),
  winDealLabel: document.getElementById('winDealLabel'),
  winStars: document.getElementById('winStars'),
  winScore: document.getElementById('winScore'),
  winTime: document.getElementById('winTime'),
  winMoves: document.getElementById('winMoves'),
  winNextLevelBtn: document.getElementById('winNextLevelBtn'),
  winOpenMapBtn: document.getElementById('winOpenMapBtn'),
  helpDialog: document.getElementById('helpDialog'),
  resetProgressBtn: document.getElementById('resetProgressBtn'),
};

const victoryCascade = new VictoryCascade(dom.victoryCanvas);

const levelMapUI = new LevelMapUI(
  {
    summaryWon: document.getElementById('mapSummaryWon'),
    summaryAttempted: document.getElementById('mapSummaryAttempted'),
    summaryWinRate: document.getElementById('mapSummaryWinRate'),
    summaryStars: document.getElementById('mapSummaryStars'),
    summaryBestScore: document.getElementById('mapSummaryBestScore'),
    summaryFastest: document.getElementById('mapSummaryFastest'),
    viewToggleButtons: Array.from(document.querySelectorAll('[data-map-view]')),
    filterButtons: Array.from(document.querySelectorAll('[data-map-filter]')),
    customJumpForm: document.getElementById('mapCustomJumpForm'),
    customDealInput: document.getElementById('mapCustomDealInput'),
    chapterTabs: document.getElementById('mapChapterTabs'),
    chapterHeading: document.getElementById('mapChapterHeading'),
    mapCanvas: document.getElementById('mapCanvas'),
    customPlayedSection: document.getElementById('mapCustomPlayedSection'),
    customPlayedList: document.getElementById('mapCustomPlayedList'),
    detailTitle: document.getElementById('mapDetailTitle'),
    detailStatus: document.getElementById('mapDetailStatus'),
    detailStars: document.getElementById('mapDetailStars'),
    detailScore: document.getElementById('mapDetailScore'),
    detailTime: document.getElementById('mapDetailTime'),
    detailMoves: document.getElementById('mapDetailMoves'),
    detailAttempts: document.getElementById('mapDetailAttempts'),
    detailPlayBtn: document.getElementById('mapDetailPlayBtn'),
  },
  {
    onSelectDeal: (dealNum) => {
      dom.levelMapDialog.close();
      if (state && state.dealNumber === dealNum && !state.won) {
        return; // Continue current active game
      }
      startNewGame(dealNum);
    },
    onViewModeChange: (mode) => {
      settings = saveSettings({ mapViewMode: mode });
    },
  }
);

// ==================== SAFARI FALLBACK FOR <dialog closedby="any"> ====================
function installDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
    });
  }
}

// ==================== GAME LIFECYCLE ====================
function startNewGame(dealNumber, { countAttempt = true } = {}) {
  victoryCascade.stop();
  stopTimer();

  if (state && !state.won && state.moves > 0) {
    resetStreakIfAbandoned();
  }

  state = createInitialState(dealNumber);
  undoStack = [];
  selectedSource = null;
  hintHighlight = null;
  isAutoMoving = false;
  isAnimatingMove = false;
  moveAnimationToken += 1;
  dom.dragLayer.innerHTML = '';

  if (countAttempt) {
    recordLevelAttempt(dealNumber);
  }

  setKingLook('right');
  renderAll();
  persistSession();
  startTimer();

  const token = moveAnimationToken;
  setTimeout(() => {
    if (token === moveAnimationToken) {
      runAutoFoundationQueue(0);
    }
  }, 180);
}

function restartCurrentGame() {
  if (!state) return;
  startNewGame(state.dealNumber, { countAttempt: true });
  showToast(`已重新開始第 ${state.dealNumber} 關 (#${state.dealNumber})`);
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    if (!state || state.won) return;
    if (dom.levelMapDialog.open || dom.helpDialog.open || dom.selectDealDialog.open) return;
    state.elapsedSeconds += 1;
    dom.statusTime.textContent = formatTime(state.elapsedSeconds);
    if (state.elapsedSeconds % 5 === 0) {
      persistSession();
    }
  }, 1000);
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function persistSession() {
  if (!state || state.won) {
    clearActiveSession();
    return;
  }
  saveActiveSession({
    state,
    undoStack: undoStack.slice(-60),
  });
}

function setKingLook(look) {
  dom.kingMascot.innerHTML = renderKingMascotSVG(look);
}

function showToast(message, durationMs = 2400) {
  clearTimeout(toastTimeout);
  dom.toastBanner.textContent = message;
  dom.toastBanner.hidden = false;
  toastTimeout = setTimeout(() => {
    dom.toastBanner.hidden = true;
  }, durationMs);
}

// ==================== RENDERING ====================
function updateHeaderAndStatus() {
  const summary = getAggregatedSummary();
  dom.headerDealBadge.textContent = `第 ${state.dealNumber} 關 (#${state.dealNumber})`;
  dom.headerClearedCount.textContent = `${summary.wonCount} 關已破`;

  dom.statusCardsLeft.textContent = String(getCardsRemaining(state));
  dom.statusMoves.textContent = String(state.moves);
  dom.statusTime.textContent = formatTime(state.elapsedSeconds);
  dom.statusScore.textContent = String(state.score);
  dom.statusMaxMove.textContent = `最多可連移 ${getMaxMovableCards(state, false)} 張`;

  dom.undoBtn.disabled = undoStack.length === 0 || isAutoMoving || isAnimatingMove;
}

function isSourceSelected(zone, index, cardIndex) {
  if (!selectedSource) return false;
  if (selectedSource.zone !== zone || selectedSource.index !== index) return false;
  if (zone === 'freecell') return true;
  return cardIndex >= selectedSource.cardIndex;
}

function renderAll() {
  updateHeaderAndStatus();

  // Render Free Cells
  dom.freeCellSlots.forEach((slot, i) => {
    slot.innerHTML = '';
    slot.classList.toggle(
      'is-hint-dest',
      Boolean(hintHighlight && hintHighlight.to.zone === 'freecell' && hintHighlight.to.index === i)
    );
    const card = state.freeCells[i];
    if (card) {
      const cardEl = createCardElement(card, {
        zone: 'freecell',
        index: i,
        cardIndex: 0,
        isMovable: true,
      });
      if (isSourceSelected('freecell', i, 0)) {
        cardEl.classList.add('is-selected');
      }
      if (
        hintHighlight &&
        hintHighlight.from.zone === 'freecell' &&
        hintHighlight.from.index === i
      ) {
        cardEl.classList.add('is-hint-source');
      }
      slot.appendChild(cardEl);
    }
  });

  // Render Foundations
  dom.foundationSlots.forEach((slot, i) => {
    slot.innerHTML = '';
    slot.classList.toggle(
      'is-hint-dest',
      Boolean(
        hintHighlight && hintHighlight.to.zone === 'foundation' && hintHighlight.to.index === i
      )
    );
    const pile = state.foundations[i];
    if (pile.length > 0) {
      const topCard = pile[pile.length - 1];
      const cardEl = createCardElement(topCard, {
        zone: 'foundation',
        index: i,
        cardIndex: pile.length - 1,
        isMovable: false,
      });
      slot.appendChild(cardEl);
    }
  });

  // Render 8 Cascades
  dom.cascadeCols.forEach((colEl, colIdx) => {
    const pile = state.cascades[colIdx];
    colEl.innerHTML = '';
    colEl.classList.toggle('is-empty', pile.length === 0);
    colEl.classList.toggle(
      'is-hint-dest',
      Boolean(hintHighlight && hintHighlight.to.zone === 'cascade' && hintHighlight.to.index === colIdx)
    );

    // Dynamically compress vertical overlap for tall cascades
    const baseOffset = window.innerWidth <= 560 ? 20 : window.innerWidth <= 860 ? 26 : 33;
    const offset =
      pile.length > 13
        ? Math.max(16, Math.floor((baseOffset * 10) / pile.length))
        : pile.length > 9
          ? Math.max(21, Math.floor(baseOffset * 0.78))
          : baseOffset;
    colEl.style.setProperty('--stack-offset', `${offset}px`);

    // Determine which tail cards are movable (valid descending alternating sequence & within max capacity)
    const maxMovable = getMaxMovableCards(state, false);
    pile.forEach((card, cardIdx) => {
      const tail = pile.slice(cardIdx);
      const movable = tail.length <= maxMovable && isValidSequence(tail);
      const cardEl = createCardElement(card, {
        zone: 'cascade',
        index: colIdx,
        cardIndex: cardIdx,
        isMovable: movable,
      });
      cardEl.style.setProperty('--card-index', String(cardIdx));
      if (isSourceSelected('cascade', colIdx, cardIdx)) {
        cardEl.classList.add('is-selected');
      }
      if (
        hintHighlight &&
        hintHighlight.from.zone === 'cascade' &&
        hintHighlight.from.index === colIdx &&
        cardIdx >= hintHighlight.from.cardIndex
      ) {
        cardEl.classList.add('is-hint-source');
      }
      colEl.appendChild(cardEl);
    });

    // Reserve height so clicks below the bottom card still hit this column
    if (pile.length > 0) {
      const colW = colEl.getBoundingClientRect().width || 110;
      const cardH = colW * 1.4;
      colEl.style.minBlockSize = `${Math.ceil(cardH + (pile.length - 1) * offset + 12)}px`;
    } else {
      colEl.style.minBlockSize = '';
    }
  });
}

// ==================== CARD FLIGHT ANIMATION ====================
function getSourceOriginElements(from) {
  if (from.zone === 'freecell') {
    const el = dom.freeCellSlots[from.index]?.querySelector('.playing-card');
    return el ? [el] : [];
  }
  if (from.zone === 'cascade') {
    const colEl = dom.cascadeCols[from.index];
    if (!colEl) return [];
    const allCards = Array.from(colEl.querySelectorAll('.playing-card'));
    return allCards.slice(from.cardIndex);
  }
  return [];
}

function getDestinationRect(to) {
  if (to.zone === 'freecell') {
    return dom.freeCellSlots[to.index]?.getBoundingClientRect() || null;
  }
  if (to.zone === 'foundation') {
    return dom.foundationSlots[to.index]?.getBoundingClientRect() || null;
  }
  if (to.zone === 'cascade') {
    const colEl = dom.cascadeCols[to.index];
    if (!colEl) return null;
    const cards = colEl.querySelectorAll('.playing-card');
    if (cards.length === 0) {
      return colEl.getBoundingClientRect();
    }
    const lastRect = cards[cards.length - 1].getBoundingClientRect();
    const rawOffset = parseFloat(colEl.style.getPropertyValue('--stack-offset')) || 28;
    return {
      left: lastRect.left,
      top: lastRect.top + rawOffset,
      width: lastRect.width,
      height: lastRect.height,
    };
  }
  return null;
}

async function animateCardFlight(from, to, cards, { duration = 220 } = {}) {
  const token = moveAnimationToken;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || duration <= 0) {
    return token === moveAnimationToken;
  }

  const originEls = getSourceOriginElements(from);
  const toRect = getDestinationRect(to);
  if (originEls.length === 0 || !toRect) {
    return token === moveAnimationToken;
  }

  const fromRect = originEls[0].getBoundingClientRect();
  if (fromRect.width === 0 || toRect.width === 0) {
    return token === moveAnimationToken;
  }

  // Build floating flying stack
  const stackEl = document.createElement('div');
  stackEl.className = 'flying-stack';
  stackEl.style.inlineSize = `${fromRect.width}px`;
  const stackStep = window.innerWidth <= 560 ? 20 : 26;

  cards.forEach((card, i) => {
    const cEl = createCardElement(card, { zone: 'fly', index: 0, cardIndex: i, isMovable: false });
    cEl.style.top = `${i * stackStep}px`;
    stackEl.appendChild(cEl);
  });

  // Hide source cards so they visibly lift off the pile
  originEls.forEach((el) => {
    el.style.visibility = 'hidden';
  });

  dom.dragLayer.appendChild(stackEl);

  const dx = toRect.left - fromRect.left;
  const dy = toRect.top - fromRect.top;
  const dist = Math.hypot(dx, dy);
  const arcLift = Math.min(28, dist * 0.09);
  const midX = fromRect.left + dx * 0.5;
  const midY = fromRect.top + dy * 0.5 - arcLift;

  try {
    const anim = stackEl.animate(
      [
        {
          transform: `translate3d(${fromRect.left}px, ${fromRect.top}px, 0) scale(1)`,
          filter: 'drop-shadow(0 6px 12px rgba(0, 0, 0, 0.32))',
        },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(1.055)`,
          filter: 'drop-shadow(0 18px 26px rgba(0, 0, 0, 0.44))',
          offset: 0.45,
        },
        {
          transform: `translate3d(${toRect.left}px, ${toRect.top}px, 0) scale(1)`,
          filter: 'drop-shadow(0 4px 8px rgba(0, 0, 0, 0.28))',
        },
      ],
      {
        duration,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );
    await anim.finished;
  } catch {
    // Animation cancelled or unsupported
  } finally {
    stackEl.remove();
  }

  return token === moveAnimationToken;
}

// ==================== MOVE EXECUTION ====================
function performPlayerMove(from, to, { animate = true } = {}) {
  if (isAnimatingMove || isAutoMoving) return false;

  const check = validateMove(state, from, to);
  if (!check.valid) {
    if (check.reason) {
      showToast(check.reason, 1800);
    }
    sound.playError();
    return false;
  }

  const finalizeMove = () => {
    undoStack.push(cloneState(state));
    state = applyMove(state, from, to, { isAuto: false });
    selectedSource = null;
    hintHighlight = null;

    if (to.zone === 'foundation') {
      sound.playFoundation();
    } else {
      sound.playCardMove();
    }

    renderAll();
    persistSession();

    if (state.won) {
      handleVictory();
      return;
    }

    runAutoFoundationQueue(0);
  };

  if (!animate) {
    finalizeMove();
    return true;
  }

  isAnimatingMove = true;
  selectedSource = null;
  hintHighlight = null;
  updateHeaderAndStatus();

  animateCardFlight(from, to, check.cards, { duration: 190 }).then((stillValid) => {
    isAnimatingMove = false;
    if (!stillValid || !state || state.won) return;
    finalizeMove();
  });

  return true;
}

function runAutoFoundationQueue(chainDepth = 0) {
  if (!settings.autoMoveEnabled || isAutoMoving || isAnimatingMove || !state || state.won) return;

  const nextAuto = findNextSafeAutoMove(state);
  if (!nextAuto) {
    checkDeadlock();
    return;
  }

  isAutoMoving = true;
  updateHeaderAndStatus();

  const duration = chainDepth === 0 ? 235 : Math.max(130, 200 - chainDepth * 10);

  animateCardFlight(nextAuto.from, nextAuto.to, [nextAuto.card], { duration }).then(
    (stillValid) => {
      if (!stillValid || !state || state.won) {
        isAutoMoving = false;
        return;
      }

      isAutoMoving = false;
      state = applyMove(state, nextAuto.from, nextAuto.to, { isAuto: true });
      sound.playFoundation();
      renderAll();
      persistSession();

      if (state.won) {
        handleVictory();
      } else {
        runAutoFoundationQueue(chainDepth + 1);
      }
    }
  );
}

function checkDeadlock() {
  if (!state || state.won) return;
  if (!hasAnyLegalMove(state)) {
    setKingLook('deadlock');
    showToast('無路可走！請按「復原」或「重玩本局」', 4000);
  }
}

function handleVictory() {
  stopTimer();
  clearActiveSession();
  setKingLook('happy');
  sound.playWin();

  const metrics = calculateWinMetrics(state);
  state.score = metrics.totalScore;
  recordLevelWin(state.dealNumber, {
    score: metrics.totalScore,
    elapsedSeconds: state.elapsedSeconds,
    moves: state.moves,
    stars: metrics.stars,
  });

  renderAll();
  victoryCascade.start();

  dom.winDealLabel.textContent = `第 ${state.dealNumber} 關 (#${state.dealNumber}) 通關成功！`;
  dom.winStars.innerHTML = [1, 2, 3]
    .map((n) => `<span class="star ${n <= metrics.stars ? 'is-earned' : ''}">★</span>`)
    .join('');
  dom.winScore.textContent = `${metrics.totalScore} 分`;
  dom.winTime.textContent = formatTime(state.elapsedSeconds);
  dom.winMoves.textContent = `${state.moves} 步`;

  setTimeout(() => {
    if (!dom.winDialog.open) {
      dom.winDialog.showModal();
    }
  }, 550);
}

function undoLastMove() {
  if (undoStack.length === 0 || isAutoMoving || isAnimatingMove) return;
  victoryCascade.stop();
  moveAnimationToken += 1;
  dom.dragLayer.innerHTML = '';
  state = undoStack.pop();
  selectedSource = null;
  hintHighlight = null;
  setKingLook('right');
  sound.playCardMove();
  renderAll();
  persistSession();
}

function triggerHint() {
  if (!state || state.won || isAutoMoving || isAnimatingMove) return;
  selectedSource = null;
  const hint = findBestHint(state);
  if (!hint) {
    setKingLook('deadlock');
    showToast('目前找不到可行的移動步驟，建議復原或重玩', 2600);
    sound.playError();
    return;
  }
  hintHighlight = hint;
  renderAll();
}

// ==================== CLICK & DOUBLE-CLICK INTERACTIONS ====================
function handleDoubleClickCard(from) {
  if (isAutoMoving || isAnimatingMove || !state || state.won) return;
  const cards = getMovingCards(state, from);
  if (cards.length !== 1) return;

  // Cascade bottom card: prioritize moving to the first empty Free Cell (classic MS FreeCell)
  if (from.zone === 'cascade') {
    const emptyFree = state.freeCells.findIndex((c) => c === null);
    if (emptyFree !== -1) {
      performPlayerMove(from, { zone: 'freecell', index: emptyFree }, { animate: true });
      return;
    }

    // If all Free Cells are full, fall back to Foundation if playable
    const fIdx = findFoundationTarget(state, cards[0]);
    if (fIdx !== -1) {
      performPlayerMove(from, { zone: 'foundation', index: fIdx }, { animate: true });
      return;
    }

    showToast('上方暫存區已滿', 1600);
    sound.playError();
    renderAll();
    return;
  }

  // Free Cell card: send to Foundation if playable, otherwise to a valid cascade
  if (from.zone === 'freecell') {
    const fIdx = findFoundationTarget(state, cards[0]);
    if (fIdx !== -1) {
      performPlayerMove(from, { zone: 'foundation', index: fIdx }, { animate: true });
      return;
    }

    for (let col = 0; col < 8; col++) {
      if (state.cascades[col].length > 0 && validateMove(state, from, { zone: 'cascade', index: col }).valid) {
        performPlayerMove(from, { zone: 'cascade', index: col }, { animate: true });
        return;
      }
    }
    const emptyCol = state.cascades.findIndex((p) => p.length === 0);
    if (emptyCol !== -1) {
      performPlayerMove(from, { zone: 'cascade', index: emptyCol }, { animate: true });
      return;
    }
  }
}

function handleTapTarget(zone, index, cardIndex) {
  if (isAutoMoving || isAnimatingMove || !state || state.won) return;
  hintHighlight = null;

  const now = performance.now();
  const isSameCardDoubleTap =
    zone !== 'foundation' &&
    cardIndex >= 0 &&
    lastCardTap &&
    lastCardTap.zone === zone &&
    lastCardTap.index === index &&
    lastCardTap.cardIndex === cardIndex &&
    now - lastCardTap.time < 360;

  if (isSameCardDoubleTap) {
    lastCardTap = null;
    selectedSource = null;
    handleDoubleClickCard({ zone, index, cardIndex });
    return;
  }

  // If something is already selected, try moving to this target
  if (selectedSource) {
    if (
      selectedSource.zone === zone &&
      selectedSource.index === index &&
      (zone === 'freecell' || selectedSource.cardIndex === cardIndex)
    ) {
      // Clicking the same selected card (slowly) deselects it
      selectedSource = null;
      lastCardTap = null;
      renderAll();
      return;
    }

    const moved = performPlayerMove(selectedSource, { zone, index }, { animate: true });
    lastCardTap = null;
    if (moved) return;

    // If move failed and user clicked another valid movable card, switch selection
    selectedSource = null;
  }

  // Otherwise try selecting the clicked card
  if (zone === 'freecell' && state.freeCells[index]) {
    selectedSource = { zone: 'freecell', index, cardIndex: 0 };
    lastCardTap = { zone: 'freecell', index, cardIndex: 0, time: now };
    renderAll();
    return;
  }

  if (zone === 'cascade') {
    const pile = state.cascades[index];
    if (pile.length === 0 || cardIndex === undefined || cardIndex < 0) {
      lastCardTap = null;
      renderAll();
      return;
    }
    const tail = pile.slice(cardIndex);
    if (!isValidSequence(tail)) {
      lastCardTap = null;
      showToast('只能選取紅黑交替且遞減的牌組', 1600);
      sound.playError();
      renderAll();
      return;
    }
    const maxMovable = getMaxMovableCards(state, false);
    if (tail.length > maxMovable) {
      lastCardTap = null;
      showToast(`空位不足：目前最多只能一次移動 ${maxMovable} 張牌`, 1800);
      sound.playError();
      renderAll();
      return;
    }
    selectedSource = { zone: 'cascade', index, cardIndex };
    lastCardTap = { zone: 'cascade', index, cardIndex, time: now };
    renderAll();
  }
}

// ==================== POINTER DRAG & DROP ====================
function findDropTargetAt(clientX, clientY) {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const slot = el.closest('[data-zone]');
    if (!slot) continue;
    // If we hit a card inside a slot/cascade, walk up to the container zone
    const container =
      slot.classList.contains('playing-card')
        ? slot.parentElement?.closest('[data-zone]')
        : slot;
    if (container) {
      return {
        zone: container.dataset.zone,
        index: Number(container.dataset.index),
        element: container,
      };
    }
  }
  return null;
}

function clearDropHighlights() {
  document.querySelectorAll('.is-drop-target').forEach((el) => {
    el.classList.remove('is-drop-target');
  });
}

function onBoardPointerDown(e) {
  if (e.button !== 0 || isAutoMoving || isAnimatingMove || !state || state.won) return;
  const cardEl = e.target.closest('.playing-card');
  if (!cardEl) return;

  const zone = cardEl.dataset.zone;
  const index = Number(cardEl.dataset.index);
  const cardIndex = Number(cardEl.dataset.cardIndex);

  if (zone === 'foundation') return;

  const from = { zone, index, cardIndex };
  const cards = getMovingCards(state, from);
  if (cards.length === 0 || !isValidSequence(cards)) return;

  const maxMovable = getMaxMovableCards(state, false);
  if (cards.length > maxMovable) return;

  const rect = cardEl.getBoundingClientRect();
  dragState = {
    pointerId: e.pointerId,
    from,
    cards,
    startX: e.clientX,
    startY: e.clientY,
    offsetX: e.clientX - rect.left,
    offsetY: e.clientY - rect.top,
    cardWidth: rect.width,
    started: false,
    ghostEl: null,
    originEls: [],
  };
}

function startDragVisual() {
  const { from, cards, cardWidth } = dragState;
  dragState.started = true;
  selectedSource = null;
  hintHighlight = null;

  // Dim origin cards
  if (from.zone === 'freecell') {
    const el = dom.freeCellSlots[from.index].querySelector('.playing-card');
    if (el) {
      el.classList.add('is-dragging-origin');
      dragState.originEls.push(el);
    }
  } else if (from.zone === 'cascade') {
    const colEl = dom.cascadeCols[from.index];
    const allCards = Array.from(colEl.querySelectorAll('.playing-card'));
    allCards.slice(from.cardIndex).forEach((el) => {
      el.classList.add('is-dragging-origin');
      dragState.originEls.push(el);
    });
  }

  // Build floating ghost stack
  const stackEl = document.createElement('div');
  stackEl.className = 'drag-stack';
  stackEl.style.inlineSize = `${cardWidth}px`;
  const stackStep = window.innerWidth <= 560 ? 20 : 26;
  cards.forEach((card, i) => {
    const cEl = createCardElement(card, { zone: 'drag', index: 0, cardIndex: i, isMovable: true });
    cEl.style.top = `${i * stackStep}px`;
    stackEl.appendChild(cEl);
  });

  dom.dragLayer.innerHTML = '';
  dom.dragLayer.appendChild(stackEl);
  dragState.ghostEl = stackEl;
}

function onWindowPointerMove(e) {
  // Update classic King eyes to look left or right following pointer
  if (state && !state.won) {
    const kingRect = dom.kingBox.getBoundingClientRect();
    const kingCenterX = kingRect.left + kingRect.width / 2;
    const desired = e.clientX < kingCenterX - 18 ? 'left' : e.clientX > kingCenterX + 18 ? 'right' : 'center';
    if (dom.kingMascot.dataset.look !== desired) {
      dom.kingMascot.dataset.look = desired;
      setKingLook(desired);
    }
  }

  if (!dragState || e.pointerId !== dragState.pointerId) return;

  const dx = e.clientX - dragState.startX;
  const dy = e.clientY - dragState.startY;
  if (!dragState.started && Math.hypot(dx, dy) > 6) {
    startDragVisual();
  }

  if (dragState.started && dragState.ghostEl) {
    const x = e.clientX - dragState.offsetX;
    const y = e.clientY - dragState.offsetY;
    dragState.ghostEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    clearDropHighlights();
    const target = findDropTargetAt(e.clientX, e.clientY);
    if (target && validateMove(state, dragState.from, { zone: target.zone, index: target.index }).valid) {
      target.element.classList.add('is-drop-target');
    }
  }
}

function onWindowPointerUp(e) {
  if (!dragState || e.pointerId !== dragState.pointerId) return;

  const wasDrag = dragState.started;
  const from = dragState.from;

  clearDropHighlights();
  if (dragState.ghostEl) {
    dom.dragLayer.innerHTML = '';
  }
  dragState.originEls.forEach((el) => el.classList.remove('is-dragging-origin'));
  dragState = null;

  if (wasDrag) {
    const target = findDropTargetAt(e.clientX, e.clientY);
    if (target) {
      performPlayerMove(from, { zone: target.zone, index: target.index }, { animate: false });
    }
  }
}

// ==================== EVENT WIRING ====================
function bindUIEvents() {
  const board = document.getElementById('boardContainer');

  board.addEventListener('pointerdown', onBoardPointerDown);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);

  // Click / Double-click to select, move, or quick-send to Free Cell
  board.addEventListener('click', (e) => {
    const cardEl = e.target.closest('.playing-card');
    if (cardEl) {
      handleTapTarget(
        cardEl.dataset.zone,
        Number(cardEl.dataset.index),
        Number(cardEl.dataset.cardIndex)
      );
      return;
    }
    const slotEl = e.target.closest('[data-zone]');
    if (slotEl) {
      handleTapTarget(slotEl.dataset.zone, Number(slotEl.dataset.index), -1);
    }
  });

  // Open Level Map
  const openMap = () => {
    levelMapUI.open(state.dealNumber, settings.mapViewMode);
    dom.levelMapDialog.showModal();
  };
  dom.openLevelMapBtn.addEventListener('click', openMap);
  dom.kingBox.addEventListener('click', openMap);
  dom.kingBox.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMap();
    }
  });

  // Random New Deal
  dom.newRandomBtn.addEventListener('click', () => {
    const randomDeal = Math.floor(Math.random() * 32000) + 1;
    startNewGame(randomDeal);
    showToast(`已開啟隨機經典局號 #${randomDeal}`);
  });

  // Select Deal Modal
  dom.selectDealBtn.addEventListener('click', () => {
    dom.dealNumberInput.value = String(state.dealNumber);
    dom.selectDealDialog.showModal();
    dom.dealNumberInput.select();
  });
  dom.selectDealCancelBtn.addEventListener('click', () => dom.selectDealDialog.close());
  dom.selectDealForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const num = Math.floor(Number(dom.dealNumberInput.value));
    if (!Number.isFinite(num) || num < 1 || num > 1000000) return;
    dom.selectDealDialog.close();
    startNewGame(num);
  });

  // Restart / Undo / Hint
  dom.restartBtn.addEventListener('click', restartCurrentGame);
  dom.undoBtn.addEventListener('click', undoLastMove);
  dom.hintBtn.addEventListener('click', triggerHint);

  // Sound toggle
  const SOUND_ON_SVG = `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
  const SOUND_OFF_SVG = `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>`;
  const syncSoundUI = () => {
    sound.setEnabled(settings.soundEnabled);
    dom.soundIcon.innerHTML = settings.soundEnabled ? SOUND_ON_SVG : SOUND_OFF_SVG;
    dom.soundToggleBtn.setAttribute('aria-pressed', String(settings.soundEnabled));
  };
  syncSoundUI();
  dom.soundToggleBtn.addEventListener('click', () => {
    settings = saveSettings({ soundEnabled: !settings.soundEnabled });
    syncSoundUI();
  });

  // Help modal
  dom.helpBtn.addEventListener('click', () => dom.helpDialog.showModal());

  // Reset all progress
  dom.resetProgressBtn.addEventListener('click', () => {
    if (window.confirm('確定要清除所有關卡圖通關紀錄與成績嗎？此操作無法復原。')) {
      clearAllProgress();
      dom.helpDialog.close();
      startNewGame(1);
      showToast('已清除所有關卡紀錄');
    }
  });

  // Victory dialog actions
  dom.winNextLevelBtn.addEventListener('click', () => {
    dom.winDialog.close();
    startNewGame(state.dealNumber + 1);
  });
  dom.winOpenMapBtn.addEventListener('click', () => {
    dom.winDialog.close();
    openMap();
  });
  dom.winDialog.addEventListener('close', () => {
    victoryCascade.stop();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const anyModalOpen =
      dom.levelMapDialog.open ||
      dom.selectDealDialog.open ||
      dom.winDialog.open ||
      dom.helpDialog.open;
    if (anyModalOpen) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoLastMove();
    } else if (e.key.toLowerCase() === 'h') {
      e.preventDefault();
      triggerHint();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      openMap();
    } else if (e.key === 'F2') {
      e.preventDefault();
      const randomDeal = Math.floor(Math.random() * 32000) + 1;
      startNewGame(randomDeal);
    } else if (e.key === 'F3') {
      e.preventDefault();
      dom.dealNumberInput.value = String(state.dealNumber);
      dom.selectDealDialog.showModal();
      dom.dealNumberInput.select();
    }
  });

  // Resize handler for cascade min-heights & victory canvas
  window.addEventListener('resize', () => {
    if (state) renderAll();
    if (victoryCascade.running) victoryCascade.resize();
  });
}

// ==================== BOOT ====================
function init() {
  installDialogLightDismissFallback();
  bindUIEvents();

  // Restore saved in-progress game if present, otherwise start Deal #1
  const saved = loadActiveSession();
  if (saved && saved.state && Array.isArray(saved.state.cascades) && !saved.state.won) {
    state = saved.state;
    undoStack = Array.isArray(saved.undoStack) ? saved.undoStack : [];
    setKingLook('right');
    renderAll();
    startTimer();
  } else {
    startNewGame(1, { countAttempt: true });
  }
}

init();
