import { useRef } from 'react';
import type { DragEvent, PointerEvent } from 'react';

/**
 * Shared desktop + touch drag/drop for Veyra's 8x8 boards.
 * The caller remains responsible for validating and committing the chess move.
 */
export function useBoardDrag<T extends string | number>(
  onMove: (from: T, to: T) => void,
  canStart: (from: T) => boolean
) {
  const dragFrom = useRef<T | null>(null);
  const touchFrom = useRef<T | null>(null);
  const suppressClick = useRef(false);

  const pieceProps = (square: T, enabled = true) => ({
    draggable: enabled && canStart(square),
    onDragStart: (event: DragEvent<HTMLElement>) => {
      if (!enabled || !canStart(square)) {
        event.preventDefault();
        return;
      }
      dragFrom.current = square;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(square));
    },
    onDragEnd: () => { dragFrom.current = null; },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch' && enabled && canStart(square)) {
        touchFrom.current = square;
      }
    }
  });

  const squareProps = (square: T) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (dragFrom.current !== null) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const from = dragFrom.current;
      dragFrom.current = null;
      if (from !== null && from !== square) onMove(from, square);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'touch' || touchFrom.current === null) return;
      const from = touchFrom.current;
      touchFrom.current = null;
      if (from !== square) {
        suppressClick.current = true;
        onMove(from, square);
      }
    },
    onPointerCancel: () => { touchFrom.current = null; }
  });

  const shouldIgnoreClick = () => {
    if (!suppressClick.current) return false;
    suppressClick.current = false;
    return true;
  };

  return { pieceProps, squareProps, shouldIgnoreClick };
}
