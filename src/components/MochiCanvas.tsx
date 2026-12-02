import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { BOT_STATE_CONFIG, MochiBotEngine } from '../engine/mochiCanvas';
import type { BotEmote, BotState, ResolvedOutfitId } from '../engine/types';

export interface MochiHandle {
  squash: () => void;
  blink: () => void;
  greet: () => void;
  emote: (emote: BotEmote, durationMs?: number) => void;
  setMorphBox: (active: boolean) => void;
}

interface MochiCanvasProps {
  state: BotState;
  outfit?: ResolvedOutfitId;
  mini?: boolean;
  bodyColor?: string | null;
  pointerRef?: React.RefObject<{ x: number; y: number }>;
  morphBox?: boolean;
  className?: string;
  showGlow?: boolean;
}

export const MochiCanvas = React.forwardRef<MochiHandle, MochiCanvasProps>(function MochiCanvas(
  {
    state,
    outfit = 'none',
    mini = false,
    bodyColor = null,
    pointerRef,
    morphBox = false,
    className = '',
    showGlow = false,
  },
  ref
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<MochiBotEngine | null>(null);

  useImperativeHandle(ref, () => ({
    squash: () => engineRef.current?.squash(),
    blink: () => engineRef.current?.blink(),
    greet: () => engineRef.current?.greet(),
    emote: (em, dur) => engineRef.current?.emote(em, dur),
    setMorphBox: (active) => engineRef.current?.setMorphBox(active),
  }));

  // Mount engine once and run rAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bot = new MochiBotEngine(canvas, { mini, bodyColor });
    bot.outfit = outfit;
    bot.setState(state, true);
    engineRef.current = bot;

    let rafId = 0;
    const tick = () => {
      const wrap = wrapRef.current;
      if (wrap && pointerRef?.current) {
        const rect = wrap.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = pointerRef.current.x - cx;
          const dy = pointerRef.current.y - cy;
          bot.look.x = Math.tanh(dx / 240);
          bot.look.y = -Math.tanh(dy / 190);
        }
      }
      bot.update();
      bot.draw();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mini]);

  useEffect(() => {
    engineRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.outfit = outfit;
    }
  }, [outfit]);

  useEffect(() => {
    engineRef.current?.setBodyColor(bodyColor);
  }, [bodyColor]);

  useEffect(() => {
    engineRef.current?.setMorphBox(morphBox);
  }, [morphBox]);

  const cfg = BOT_STATE_CONFIG[state];

  return (
    <div ref={wrapRef} className={`relative select-none ${className}`}>
      {showGlow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[6%] rounded-full blur-[8px] transition-all duration-500"
          style={{
            background: `radial-gradient(circle, ${cfg.glow} 0%, transparent 65%)`,
            opacity: cfg.go,
          }}
        />
      )}
      <canvas
        ref={canvasRef}
        data-testid={mini ? 'mini-mochi-canvas' : 'main-mochi-canvas'}
        className="relative block h-full w-full"
      />
    </div>
  );
});
