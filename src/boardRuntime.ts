type BoardRuntimeMetrics = {
  observedBoards: number;
  boardSizes: number[];
  longTasks: number[];
  lastInputAt: number | null;
  dispose?: () => void;
};

declare global {
  interface Window { __veyraBoardRuntime?: BoardRuntimeMetrics & { dispose?: () => void } }
}

/**
 * Small, bounded runtime observer shared by every board surface.
 * Pointer capture keeps touch drags alive when a finger leaves the source piece.
 * ResizeObserver records real board dimensions without a global resize render loop.
 */
export function installBoardRuntime(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => undefined;
  const metrics: BoardRuntimeMetrics = { observedBoards: 0, boardSizes: [], longTasks: [], lastInputAt: null };
  const boards = new Set<Element>();
  const boardSelector = '.board, .analysis-board, .analysis-board-grid, .variant-board, .daily-puzzle-board, .training-puzzle-board, .endgame-board';
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(entries => {
    for (const entry of entries) {
      const width = Math.round(entry.contentRect.width);
      const board = entry.target as HTMLElement;
      board.style.setProperty('--veyra-board-size', width + 'px');
      board.dataset.veyraSizeBand = width < 280 ? 'compact' : width < 520 ? 'standard' : 'large';
      metrics.boardSizes.push(width);
      if (metrics.boardSizes.length > 12) metrics.boardSizes.shift();
    }
  }) : null;

  const scan = (root: ParentNode) => {
    if (root instanceof Element && root.matches(boardSelector) && !boards.has(root)) {
      boards.add(root);
      resize?.observe(root);
    }
    root.querySelectorAll?.(boardSelector).forEach(board => {
      if (boards.has(board)) return;
      boards.add(board);
      resize?.observe(board);
    });
    metrics.observedBoards = boards.size;
  };
  scan(document);
  const mutation = typeof MutationObserver !== 'undefined' ? new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => { if (node instanceof Element) scan(node); });
      record.removedNodes.forEach(node => {
        if (!(node instanceof Element)) return;
        for (const board of [...boards]) {
          if (board === node || node.contains(board)) {
            resize?.unobserve(board);
            boards.delete(board);
          }
        }
      });
    }
    metrics.observedBoards = boards.size;
  }) : null;
  mutation?.observe(document.documentElement, { childList: true, subtree: true });

  const captureTouch = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return;
    const target = event.target instanceof Element ? event.target.closest('.piece, .analysis-piece') : null;
    if (!target || !target.closest(boardSelector)) return;
    metrics.lastInputAt = performance.now();
    try {
      if (target instanceof HTMLElement && target.setPointerCapture) target.setPointerCapture(event.pointerId);
    } catch { /* Pointer capture can be unavailable in embedded browsers. */ }
  };
  document.addEventListener('pointerdown', captureTouch, { capture: true, passive: true });

  let longTaskObserver: PerformanceObserver | null = null;
  try {
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      longTaskObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          metrics.longTasks.push(Math.round(entry.duration));
          if (metrics.longTasks.length > 30) metrics.longTasks.shift();
        }
      });
      longTaskObserver.observe({ type: 'longtask', buffered: true });
    }
  } catch { /* Long Task API is optional, especially on mobile Safari. */ }

  const dispose = () => {
    mutation?.disconnect();
    resize?.disconnect();
    longTaskObserver?.disconnect();
    document.removeEventListener('pointerdown', captureTouch, true);
    boards.clear();
  };
  metrics.dispose = dispose;
  window.__veyraBoardRuntime = metrics;
  return dispose;
}
