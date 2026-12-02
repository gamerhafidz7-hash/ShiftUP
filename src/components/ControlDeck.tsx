import React from 'react';
import { BOT_STATE_CONFIG } from '../engine/mochiCanvas';
import type { CoucouState } from '../engine/coucouLogic';
import type { BotEmote, BotState, IslandMode, OutfitId } from '../engine/types';
import { OUTFIT_OPTIONS } from '../engine/wardrobe';

interface ControlDeckProps {
  state: CoucouState;
  onSetStateOverride: (s: BotState | null) => void;
  onTriggerEmote: (em: BotEmote) => void;
  onSetOutfit: (outfit: OutfitId) => void;
  onSetMode: (mode: IslandMode) => void;
  onSimulateApproval: () => void;
  onSimulateQuestion: () => void;
  onSimulateDiff: () => void;
  onSimulateFinished: () => void;
  onSimulateError: () => void;
  onSimulateRateLimit: () => void;
  onToggleSound: () => void;
  onChangeVolume: (vol: number) => void;
}

const EMOTE_LIST: Array<{ id: BotEmote; label: string; color: string }> = [
  { id: 'love', label: 'Love', color: '#FF4D6D' },
  { id: 'surprised', label: 'Surprised', color: '#E2E8F0' },
  { id: 'proud', label: 'Proud', color: '#F7B32B' },
  { id: 'wink', label: 'Wink', color: '#A78BFA' },
  { id: 'yawn', label: 'Yawn', color: '#94A3B8' },
];

const STATE_KEYS = Object.keys(BOT_STATE_CONFIG) as BotState[];

export const ControlDeck: React.FC<ControlDeckProps> = ({
  state,
  onSetStateOverride,
  onTriggerEmote,
  onSetOutfit,
  onSetMode,
  onSimulateApproval,
  onSimulateQuestion,
  onSimulateDiff,
  onSimulateFinished,
  onSimulateError,
  onSimulateRateLimit,
  onToggleSound,
  onChangeVolume,
}) => {
  return (
    <section
      aria-label="Coucou simulator controls"
      className="mx-auto mt-5 grid w-full max-w-[1120px] grid-cols-1 gap-3.5 md:grid-cols-12"
    >
      {/* Simulate Agent Events */}
      <div className="rounded-[18px] border border-white/[0.08] bg-[#16181D] p-4 md:col-span-7">
        <h2 className="text-[13.5px] font-semibold text-[#F5F6F8]">Simulate Agent Events</h2>
        <p className="mb-3 mt-0.5 text-[12.5px] text-[#8E939C]">
          Trigger real Claude Code, Codex, and n8n notch cards.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Permission request', color: '#F5A524', onClick: onSimulateApproval },
            { label: 'AskUserQuestion', color: '#22D3EE', onClick: onSimulateQuestion },
            { label: 'Live code diff', color: '#34D399', onClick: onSimulateDiff },
            { label: 'Session finished', color: '#10B981', onClick: onSimulateFinished },
            { label: 'n8n workflow error', color: '#F4505E', onClick: onSimulateError },
            { label: 'Rate limit hit', color: '#FB923C', onClick: onSimulateRateLimit },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-[12.5px] text-[#E6E8ED] transition hover:bg-white/[0.1]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: btn.color }}
              />
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Wardrobe */}
      <div className="rounded-[18px] border border-white/[0.08] bg-[#16181D] p-4 md:col-span-5">
        <h2 className="text-[13.5px] font-semibold text-[#F5F6F8]">Mochi Wardrobe</h2>
        <p className="mb-3 mt-0.5 text-[12.5px] text-[#8E939C]">
          3D head-tracked outfits with spring physics.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {OUTFIT_OPTIONS.map((opt) => {
            const active = state.outfit === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSetOutfit(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
                  active
                    ? 'border-[#F5F6F8] bg-[#F5F6F8] font-semibold text-[#0B0C0E]'
                    : 'border-white/[0.1] bg-white/[0.03] text-[#D8DCE3] hover:bg-white/[0.1]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: opt.accent }}
                />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* States */}
      <div className="rounded-[18px] border border-white/[0.08] bg-[#16181D] p-4 md:col-span-7">
        <h2 className="text-[13.5px] font-semibold text-[#F5F6F8]">Mochi States</h2>
        <p className="mb-3 mt-0.5 text-[12.5px] text-[#8E939C]">
          Each state shifts Mochi&apos;s tint, eyes, badge, and sound.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={state.stateOverride === null}
            onClick={() => onSetStateOverride(null)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
              state.stateOverride === null
                ? 'border-[#F5F6F8] bg-[#F5F6F8] font-semibold text-[#0B0C0E]'
                : 'border-white/[0.1] bg-white/[0.03] text-[#D8DCE3] hover:bg-white/[0.1]'
            }`}
          >
            Auto
          </button>
          {STATE_KEYS.map((key) => {
            const cfg = BOT_STATE_CONFIG[key];
            const active = state.stateOverride === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => onSetStateOverride(key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
                  active
                    ? 'border-[#F5F6F8] bg-[#F5F6F8] font-semibold text-[#0B0C0E]'
                    : 'border-white/[0.1] bg-white/[0.03] text-[#D8DCE3] hover:bg-white/[0.1]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cfg.col }} />
                {cfg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Emotes + Island Mode & Sound */}
      <div className="flex flex-col justify-between gap-3 rounded-[18px] border border-white/[0.08] bg-[#16181D] p-4 md:col-span-5">
        <div>
          <h2 className="text-[13.5px] font-semibold text-[#F5F6F8]">Emotes &amp; Island Mode</h2>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {EMOTE_LIST.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => onTriggerEmote(em.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[12px] text-[#D8DCE3] hover:bg-white/[0.1]"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: em.color }} />
                {em.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
          <div className="inline-flex rounded-[10px] bg-white/[0.06] p-0.5 text-[11.5px]">
            {(['hidden', 'peek', 'compact', 'expanded'] as IslandMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetMode(m)}
                className={`rounded-[8px] px-2.5 py-1 capitalize transition ${
                  state.mode === m
                    ? 'bg-[#262932] font-semibold text-white shadow-sm'
                    : 'text-[#8E939C] hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-[12px] text-[#9A9FA8]">
            <input
              type="checkbox"
              checked={state.soundEnabled}
              onChange={onToggleSound}
              className="accent-sky-400"
            />
            <span>Sound</span>
            <input
              type="range"
              aria-label="Sound volume"
              min={0}
              max={1}
              step={0.05}
              value={state.volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-16 accent-sky-400"
            />
          </label>
        </div>
      </div>
    </section>
  );
};
