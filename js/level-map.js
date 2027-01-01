/**
 * Interactive Level Map (關卡圖) for Microsoft FreeCell.
 * Supports:
 * - Winding campaign path view with SVG connecting road
 * - Compact grid overview
 * - Chapter pagination (Levels 1-200 in 20-level chapters)
 * - Filtering (All / Won / Attempted / Unplayed)
 * - Custom Deal #1-#32000 quick jump & tracked custom deals strip
 * - Detailed level scorecard panel
 */

import { getAllRecords, getAggregatedSummary, formatTime } from './storage.js';

const CHAPTERS = [
  { id: 1, title: '第一章・新手啟程', start: 1, end: 20 },
  { id: 2, title: '第二章・穩健佈局', start: 21, end: 40 },
  { id: 3, title: '第三章・經典牌局', start: 41, end: 60 },
  { id: 4, title: '第四章・進階思維', start: 61, end: 80 },
  { id: 5, title: '第五章・大師之路', start: 81, end: 100 },
  { id: 6, title: '第六章・百戰精選', start: 101, end: 120 },
  { id: 7, title: '第七章・深謀遠慮', start: 121, end: 140 },
  { id: 8, title: '第八章・皇家挑戰', start: 141, end: 160 },
  { id: 9, title: '第九章・傳奇牌陣', start: 161, end: 180 },
  { id: 10, title: '第十章・巔峰對決', start: 181, end: 200 },
];

const NODES_PER_ROW = 5;

function renderStars(count) {
  let html = '';
  for (let i = 1; i <= 3; i++) {
    html += `<span class="star ${i <= count ? 'is-earned' : ''}" aria-hidden="true">★</span>`;
  }
  return html;
}

export class LevelMapUI {
  constructor(elements, { onSelectDeal, onViewModeChange }) {
    this.el = elements;
    this.onSelectDeal = onSelectDeal;
    this.onViewModeChange = onViewModeChange;

    this.currentDeal = 1;
    this.selectedDeal = 1;
    this.chapterIndex = 0;
    this.filter = 'all'; // 'all' | 'won' | 'attempted' | 'unplayed'
    this.viewMode = 'path'; // 'path' | 'grid'

    this.bindEvents();
  }

  bindEvents() {
    // View mode toggle
    this.el.viewToggleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.viewMode = btn.dataset.mapView;
        this.onViewModeChange?.(this.viewMode);
        this.render();
      });
    });

    // Filter buttons
    this.el.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filter = btn.dataset.mapFilter;
        this.render();
      });
    });

    // Custom deal jump form
    this.el.customJumpForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = Number(this.el.customDealInput.value);
      if (!Number.isFinite(raw) || raw < 1 || raw > 1000000) {
        this.el.customDealInput.focus();
        return;
      }
      const dealNum = Math.floor(raw);
      this.el.customDealInput.value = '';
      this.onSelectDeal(dealNum);
    });

    // Play selected button in detail panel
    this.el.detailPlayBtn.addEventListener('click', () => {
      this.onSelectDeal(this.selectedDeal);
    });
  }

  open(currentDealNumber, viewMode = 'path') {
    this.currentDeal = currentDealNumber;
    this.selectedDeal = currentDealNumber;
    this.viewMode = viewMode;

    // Auto-select the chapter containing the current deal if within 1..200
    const foundChapter = CHAPTERS.findIndex(
      (c) => currentDealNumber >= c.start && currentDealNumber <= c.end
    );
    if (foundChapter !== -1) {
      this.chapterIndex = foundChapter;
    }

    this.render();
  }

  render() {
    const records = getAllRecords();
    const summary = getAggregatedSummary();

    // Update summary counters
    this.el.summaryWon.textContent = String(summary.wonCount);
    this.el.summaryAttempted.textContent = String(summary.attemptedCount);
    this.el.summaryWinRate.textContent = `${summary.winRate}%`;
    this.el.summaryStars.textContent = String(summary.totalStars);
    this.el.summaryBestScore.textContent = summary.bestScore > 0 ? String(summary.bestScore) : '—';
    this.el.summaryFastest.textContent = formatTime(summary.fastestTime);

    // Sync view & filter active states
    this.el.viewToggleButtons.forEach((btn) => {
      const active = btn.dataset.mapView === this.viewMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    this.el.filterButtons.forEach((btn) => {
      const active = btn.dataset.mapFilter === this.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this.renderChapters(records);
    this.renderMapCanvas(records);
    this.renderCustomPlayedStrip(records);
    this.renderDetailPanel(records);
  }

  renderChapters(records) {
    this.el.chapterTabs.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      let wonInChapter = 0;
      for (let d = ch.start; d <= ch.end; d++) {
        if (records[String(d)]?.status === 'won') wonInChapter++;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chapter-tab${idx === this.chapterIndex ? ' is-active' : ''}`;
      btn.innerHTML = `
        <span class="chapter-tab-range">#${ch.start}–${ch.end}</span>
        <span class="chapter-tab-progress">${wonInChapter}/${ch.end - ch.start + 1}</span>
      `;
      btn.title = ch.title;
      btn.addEventListener('click', () => {
        this.chapterIndex = idx;
        this.render();
      });
      this.el.chapterTabs.appendChild(btn);
    });
  }

  renderMapCanvas(records) {
    const ch = CHAPTERS[this.chapterIndex];
    this.el.chapterHeading.textContent = `${ch.title}（第 ${ch.start} – ${ch.end} 關）`;

    const deals = [];
    for (let d = ch.start; d <= ch.end; d++) {
      const rec = records[String(d)] || null;
      const status = rec ? rec.status : 'unplayed';
      const matchesFilter =
        this.filter === 'all' ||
        (this.filter === 'won' && status === 'won') ||
        (this.filter === 'attempted' && status === 'attempted') ||
        (this.filter === 'unplayed' && status === 'unplayed');
      deals.push({ dealNumber: d, record: rec, status, matchesFilter });
    }

    const container = this.el.mapCanvas;
    container.innerHTML = '';
    container.className = `level-map-canvas level-map-canvas--${this.viewMode}`;

    if (this.viewMode === 'path') {
      this.renderPathView(container, deals);
    } else {
      this.renderGridView(container, deals);
    }
  }

  renderPathView(container, deals) {
    // Snake rows: row 0 left->right, row 1 right->left, etc.
    const rows = [];
    for (let i = 0; i < deals.length; i += NODES_PER_ROW) {
      rows.push(deals.slice(i, i + NODES_PER_ROW));
    }

    const pathBoard = document.createElement('div');
    pathBoard.className = 'map-path-board';

    // Build SVG connector overlay matching the 5-col snake coordinates
    const rowCount = rows.length;
    const svgWidth = 1000;
    const rowHeight = 128;
    const svgHeight = rowCount * rowHeight;
    const colPositions = [100, 300, 500, 700, 900];

    const points = [];
    rows.forEach((row, rIdx) => {
      const isReversed = rIdx % 2 === 1;
      row.forEach((item, cIdx) => {
        const visualCol = isReversed ? NODES_PER_ROW - 1 - cIdx : cIdx;
        points.push({
          x: colPositions[visualCol],
          y: rIdx * rowHeight + rowHeight / 2,
          won: item.status === 'won',
        });
      });
    });

    const segments = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const isTurn = p1.y !== p2.y;
      const bothCleared = p1.won && p2.won;
      const cls = `map-road-seg${bothCleared ? ' is-cleared' : ''}`;
      if (isTurn) {
        const curveX = p1.x > 500 ? p1.x + 76 : p1.x - 76;
        const midY = (p1.y + p2.y) / 2;
        segments.push(
          `<path class="${cls}" d="M ${p1.x} ${p1.y} Q ${curveX} ${midY} ${p2.x} ${p2.y}" />`
        );
      } else {
        segments.push(`<line class="${cls}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`);
      }
    }

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'map-road-svg');
    svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = segments.join('');
    pathBoard.appendChild(svg);

    rows.forEach((row, rIdx) => {
      const rowEl = document.createElement('div');
      rowEl.className = `map-path-row${rIdx % 2 === 1 ? ' is-reversed' : ''}`;
      row.forEach((item) => {
        rowEl.appendChild(this.createNodeButton(item, 'path'));
      });
      pathBoard.appendChild(rowEl);
    });

    container.appendChild(pathBoard);
  }

  renderGridView(container, deals) {
    const grid = document.createElement('div');
    grid.className = 'map-grid-board';
    const visible = deals.filter((d) => d.matchesFilter);

    if (visible.length === 0) {
      grid.innerHTML = `<p class="map-empty-msg">此章節中沒有符合篩選條件的關卡。</p>`;
    } else {
      visible.forEach((item) => {
        grid.appendChild(this.createNodeButton(item, 'grid'));
      });
    }
    container.appendChild(grid);
  }

  createNodeButton(item, mode) {
    const { dealNumber, record, status, matchesFilter } = item;
    const isCurrent = dealNumber === this.currentDeal;
    const isSelected = dealNumber === this.selectedDeal;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = [
      'map-node',
      `map-node--${mode}`,
      `is-${status}`,
      isCurrent ? 'is-current' : '',
      isSelected ? 'is-selected' : '',
      !matchesFilter ? 'is-dimmed' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const statusBadge =
      status === 'won'
        ? `<div class="node-stars">${renderStars(record.stars || 1)}</div>`
        : status === 'attempted'
          ? `<div class="node-tag node-tag--attempted">挑戰過 ${record.attempts} 次</div>`
          : `<div class="node-tag node-tag--unplayed">未遊玩</div>`;

    const metaLine =
      status === 'won'
        ? `<div class="node-meta">${record.bestScore}分 · ${formatTime(record.bestTime)}</div>`
        : isCurrent
          ? `<div class="node-meta node-meta--current">進行中</div>`
          : `<div class="node-meta">&nbsp;</div>`;

    btn.innerHTML = `
      ${isCurrent ? '<span class="node-current-dot" title="目前關卡">目前</span>' : ''}
      <span class="node-num">#${dealNumber}</span>
      ${statusBadge}
      ${metaLine}
    `;

    btn.setAttribute(
      'aria-label',
      `第 ${dealNumber} 關，${status === 'won' ? `已通關，最高 ${record.bestScore} 分` : status === 'attempted' ? '已挑戰未通關' : '未遊玩'}`
    );

    btn.addEventListener('click', () => {
      this.selectedDeal = dealNumber;
      this.render();
    });

    btn.addEventListener('dblclick', () => {
      this.onSelectDeal(dealNumber);
    });

    return btn;
  }

  renderCustomPlayedStrip(records) {
    const customDeals = Object.values(records)
      .filter((r) => r.dealNumber > 200)
      .sort((a, b) => a.dealNumber - b.dealNumber);

    if (customDeals.length === 0) {
      this.el.customPlayedSection.hidden = true;
      return;
    }

    this.el.customPlayedSection.hidden = false;
    this.el.customPlayedList.innerHTML = '';

    customDeals.forEach((rec) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `custom-deal-chip is-${rec.status}${rec.dealNumber === this.selectedDeal ? ' is-selected' : ''}`;
      chip.innerHTML = `
        <strong>#${rec.dealNumber}</strong>
        <span>${rec.status === 'won' ? `★${rec.stars} · ${rec.bestScore}分` : `未過(${rec.attempts}次)`}</span>
      `;
      chip.addEventListener('click', () => {
        this.selectedDeal = rec.dealNumber;
        this.render();
      });
      chip.addEventListener('dblclick', () => {
        this.onSelectDeal(rec.dealNumber);
      });
      this.el.customPlayedList.appendChild(chip);
    });
  }

  renderDetailPanel(records) {
    const dealNum = this.selectedDeal;
    const rec = records[String(dealNum)] || null;
    const isCurrent = dealNum === this.currentDeal;

    this.el.detailTitle.textContent = `第 ${dealNum} 關 (#${dealNum})`;

    if (!rec) {
      this.el.detailStatus.textContent = isCurrent ? '目前進行中' : '尚未遊玩';
      this.el.detailStatus.className = `detail-badge is-${isCurrent ? 'attempted' : 'unplayed'}`;
      this.el.detailStars.innerHTML = renderStars(0);
      this.el.detailScore.textContent = '—';
      this.el.detailTime.textContent = '--:--';
      this.el.detailMoves.textContent = '—';
      this.el.detailAttempts.textContent = '0 次';
      this.el.detailPlayBtn.textContent = isCurrent ? '繼續目前牌局' : `開始挑戰 #${dealNum}`;
      return;
    }

    const won = rec.status === 'won';
    this.el.detailStatus.textContent = won ? '已通關' : isCurrent ? '目前進行中' : '曾挑戰未通關';
    this.el.detailStatus.className = `detail-badge is-${rec.status}`;
    this.el.detailStars.innerHTML = renderStars(rec.stars || 0);
    this.el.detailScore.textContent = rec.bestScore !== null ? `${rec.bestScore} 分` : '—';
    this.el.detailTime.textContent = formatTime(rec.bestTime);
    this.el.detailMoves.textContent = rec.bestMoves !== null ? `${rec.bestMoves} 步` : '—';
    this.el.detailAttempts.textContent = `${rec.attempts} 次（勝 ${rec.wins} 次）`;
    this.el.detailPlayBtn.textContent = isCurrent
      ? '繼續目前牌局'
      : won
        ? `再次挑戰 #${dealNum}`
        : `重新挑戰 #${dealNum}`;
  }
}
