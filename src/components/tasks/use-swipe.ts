"use client";

import { useRef, useState, type PointerEvent } from "react";

const THRESHOLD = 80; // px para confirmar a ação
const LONG_PRESS_MS = 500;

/**
 * Gestos de toque numa linha: deslizar para a direita/esquerda e pressionar e segurar.
 * Só reage a toque (nunca ao mouse) e só "pega" o gesto quando o movimento é claramente horizontal,
 * para não atrapalhar a rolagem da lista.
 */
export function useSwipe({ onSwipeRight, onSwipeLeft, onLongPress }: { onSwipeRight: () => void; onSwipeLeft: () => void; onLongPress: () => void }) {
  const [dx, setDxState] = useState(0);
  // Ref para o soltar do dedo ler o deslocamento atual, sem depender de re-renderização.
  const dxRef = useRef(0);
  const setDx = (v: number) => {
    dxRef.current = v;
    setDxState(v);
  };
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiping = useRef(false);
  const suppressClick = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const reset = () => {
    clearTimer();
    start.current = null;
    swiping.current = false;
    setDx(0);
  };

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.pointerType !== "touch") return;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      suppressClick.current = false;
      clearTimer();
      timer.current = setTimeout(() => {
        if (!start.current || swiping.current) return;
        suppressClick.current = true;
        navigator.vibrate?.(10);
        onLongPress();
        start.current = null;
      }, LONG_PRESS_MS);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      const moveX = e.clientX - s.x;
      const moveY = e.clientY - s.y;
      if (!swiping.current) {
        if (Math.abs(moveY) > 10) return reset(); // rolagem vertical: desiste
        if (Math.abs(moveX) < 12) return;
        clearTimer();
        swiping.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ponteiro já liberado: segue sem captura */
        }
      }
      setDx(Math.max(-140, Math.min(140, moveX)));
    },
    onPointerUp() {
      clearTimer();
      if (swiping.current) {
        suppressClick.current = true;
        if (dxRef.current >= THRESHOLD) onSwipeRight();
        else if (dxRef.current <= -THRESHOLD) onSwipeLeft();
      }
      reset();
    },
    onPointerCancel: reset,
    /** Depois de um gesto, o toque não deve também abrir a tarefa. */
    onClickCapture(e: React.MouseEvent) {
      if (suppressClick.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick.current = false;
      }
    },
    onContextMenu(e: React.MouseEvent) {
      if (suppressClick.current) e.preventDefault();
    },
  };

  return { dx, armed: Math.abs(dx) >= THRESHOLD, handlers };
}
