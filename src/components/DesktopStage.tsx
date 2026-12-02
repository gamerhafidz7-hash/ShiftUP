import React, { useRef } from 'react';
import {
  FileText,
  Home,
  MessageSquare,
  Plus,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { getEffectiveBotState, type CoucouState } from '../engine/coucouLogic';
import type { IslandMode, IslandView, ResolvedOutfitId } from '../engine/types';
import { IslandContent } from './IslandContent';
import { MochiCanvas, type MochiHandle } from './MochiCanvas';

interface DesktopStageProps {
  state: CoucouState;
  resolvedOutfit: ResolvedOutfitId;
  mochiRef: React.RefObject<MochiHandle | null>;
  onHoverIsland: () => void;
  onSetMode: (mode: IslandMode) => void;
  onNavigateView: (view: IslandView) => void;
  onPokeMochi: () => void;
  onFocusTask: (id: string) => void;
  onOpenDiff: (diffId: number) => void;
  onApprovalDecision: (decision: 'allow' | 'always' | 'deny') => void;
  onAnswerQuestion: (answer: string) => void;
  onRetryError: () => void;
  onDismissFinished: () => void;
  onSendChat: (prompt: string) => void;
  onFileChoice: (choice: 'ask' | 'mail') => void;
  onSendMail: (to: string, subject: string) => void;
  onCoucoudoroAction: (action: 'toggle' | 'reset' | 'skip') => void;
  onToggleSound: () => void;
  onAttachSafari: () => void;
  onSimulateFileDrop: (fileName: string) => void;
}

const VIEW_HEIGHTS: Record<IslandView, number> = {
  overview: 198,
  empty: 150,
  approval: 204,
  question: 196,
  error: 192,
  finished: 176,
  confused: 158,
  diff: 252,
  upload: 176,
  uploading: 154,
  choose: 170,
  mail: 198,
  prompt: 212,
  searching: 196,
  result: 224,
  note: 146,
  plan: 186,
  integration: 214,
};

const SAMPLE_FILES = [
  { name: 'brief-client.pdf', badge: 'PDF', color: '#E5484D' },
  { name: 'design-specs.fig', badge: 'FIG', color: '#A259FF' },
  { name: 'meeting-notes.md', badge: 'MD', color: '#6B7280' },
];

export const DesktopStage: React.FC<DesktopStageProps> = ({
  state,
  resolvedOutfit,
  mochiRef,
  onHoverIsland,
  onSetMode,
  onNavigateView,
  onPokeMochi,
  onFocusTask,
  onOpenDiff,
  onApprovalDecision,
  onAnswerQuestion,
  onRetryError,
  onDismissFinished,
  onSendChat,
  onFileChoice,
  onSendMail,
  onCoucoudoroAction,
  onToggleSound,
  onAttachSafari,
  onSimulateFileDrop,
}) => {
  const pointerRef = useRef({ x: 720, y: 360 });
  const effectiveBotState = getEffectiveBotState(state);
  const isExpanded = state.mode === 'expanded';
  const isSafariAttached = state.attachedContext?.type === 'window';

  const islandWidth =
    state.mode === 'hidden'
      ? 184
      : state.mode === 'peek'
        ? 250
        : state.mode === 'compact'
          ? 294
          : 672;

  const islandHeight = isExpanded ? VIEW_HEIGHTS[state.view] : 34;

  const activeAgentCount = state.tasks.filter((t) => !t.isIntegration).length;

  return (
    <div
      className="relative mx-auto w-full max-w-[1120px] rounded-[26px] bg-[#050507] p-2.5 shadow-[0_28px_60px_-24px_rgba(0,0,0,0.75)] ring-1 ring-white/10"
      onPointerMove={(e) => {
        pointerRef.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <div
        data-testid="desktop-stage"
        className="coucou-wallpaper relative min-h-[540px] w-full overflow-hidden rounded-[16px] select-none sm:min-h-[600px]"
      >
        {/* Subtle decorative desktop curves */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-48 top-10 h-[440px] w-[640px] rounded-full opacity-60 blur-[2px]"
          style={{
            background:
              'radial-gradient(closest-side, rgba(255,255,255,0.065), rgba(255,255,255,0) 72%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 top-48 h-[760px] w-[760px] rounded-full border border-white/[0.05]"
        />

        {/* macOS Menu Bar */}
        <div className="relative z-10 flex h-[34px] items-center justify-between bg-[#121216]/45 px-4 text-[12.5px] text-white/90 backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <span className="font-bold tracking-tight">Coucou</span>
            <span className="hidden text-white/75 sm:inline">Finder</span>
            <span className="hidden text-white/75 md:inline">File</span>
            <span className="hidden text-white/75 lg:inline">Edit</span>
          </div>
          <div className="flex items-center gap-3 text-white/85">
            <Wifi className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">100%</span>
            <span className="font-medium">Sat 22:18</span>
          </div>
        </div>

        {/* Coucou Dynamic Notch Island */}
        <div
          data-testid="coucou-island"
          data-mode={state.mode}
          data-view={state.view}
          onMouseEnter={() => {
            if (state.mode === 'hidden' || state.mode === 'peek') onHoverIsland();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (state.view !== 'upload') {
              onSetMode('expanded');
              onNavigateView('upload');
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const droppedName = e.dataTransfer.getData('text/plain') || 'brief-client.pdf';
            onSimulateFileDrop(droppedName);
          }}
          className={`coucou-island absolute left-1/2 top-0 z-30 -translate-x-1/2 bg-black ${
            isExpanded ? 'rounded-b-[28px]' : 'rounded-b-[14px]'
          } ${!isExpanded ? 'is-closing' : ''}`}
          style={{
            width: `min(${islandWidth}px, calc(100% - 16px))`,
            height: `${islandHeight}px`,
          }}
        >
          {/* Camera lens dot when folded */}
          {!isExpanded && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[11px] h-2 w-2 -translate-x-1/2 rounded-full bg-[#111318] shadow-[inset_0_0_0_1.5px_#1b1f27]"
            />
          )}

          {/* Folded / Peek / Compact strip */}
          {!isExpanded && (
            <div className="flex h-full w-full items-center justify-between px-3">
              <button
                type="button"
                aria-label="Expand Coucou notch"
                onClick={() => onSetMode('expanded')}
                className="flex items-center gap-1.5"
              >
                {state.mode !== 'hidden' && (
                  <MochiCanvas
                    ref={mochiRef}
                    state={effectiveBotState}
                    outfit={resolvedOutfit}
                    pointerRef={pointerRef}
                    className="h-7 w-7"
                  />
                )}
              </button>

              {state.mode === 'compact' && (
                <button
                  type="button"
                  aria-label="Open active sessions"
                  onClick={() => onSetMode('expanded')}
                  className="flex items-center gap-1"
                >
                  {state.tasks.slice(0, 3).map((t) => (
                    <span
                      key={t.id}
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                  ))}
                </button>
              )}
            </div>
          )}

          {/* Expanded Island Interior */}
          {isExpanded && (
            <div className="relative flex h-full w-full flex-col overflow-hidden rounded-b-[28px] px-2.5 pb-2.5 pt-0">
              {/* Top Island Header Bar */}
              <div className="flex h-[36px] shrink-0 items-center justify-between px-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Overview tab"
                    onClick={() => onNavigateView('overview')}
                    className={`grid h-[26px] w-[26px] place-items-center rounded-full transition ${
                      state.view === 'overview' || state.view === 'integration'
                        ? 'bg-[#1D1F24] text-white'
                        : 'text-[#8E939C] hover:text-white'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Chat with Claude tab"
                    onClick={() => onNavigateView('prompt')}
                    className={`grid h-[26px] w-[26px] place-items-center rounded-full transition ${
                      ['prompt', 'searching', 'result'].includes(state.view)
                        ? 'bg-[#1D1F24] text-white'
                        : 'text-[#8E939C] hover:text-white'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Drop file tab"
                    onClick={() => onNavigateView('upload')}
                    className={`grid h-[26px] w-[26px] place-items-center rounded-full transition ${
                      ['upload', 'uploading', 'choose', 'mail'].includes(state.view)
                        ? 'bg-[#1D1F24] text-white'
                        : 'text-[#8E939C] hover:text-white'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[#8E939C]">
                  <button
                    type="button"
                    onClick={() => onNavigateView('plan')}
                    className="hidden rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[10.5px] text-[#C8CCD4] transition hover:bg-white/[0.14] sm:inline-flex"
                  >
                    5h {state.integrations.planUsage.fiveHourPct}% · 7d{' '}
                    {state.integrations.planUsage.sevenDayPct}%
                  </button>
                  <span>{activeAgentCount} running</span>
                  <button
                    type="button"
                    aria-label={state.soundEnabled ? 'Mute sounds' : 'Enable sounds'}
                    onClick={onToggleSound}
                    className="grid h-6 w-6 place-items-center rounded-full text-[#8E939C] hover:bg-white/[0.08] hover:text-white"
                  >
                    {state.soundEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 opacity-60" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Collapse notch island"
                    onClick={() => onSetMode('compact')}
                    className="grid h-6 w-6 place-items-center rounded-full text-[#8E939C] hover:bg-white/[0.08] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Content area + Main Mochi overlay on left */}
              <div className="relative min-h-0 flex-1">
                <IslandContent
                  state={state}
                  pointerRef={pointerRef}
                  onFocusTask={onFocusTask}
                  onOpenDiff={onOpenDiff}
                  onApprovalDecision={onApprovalDecision}
                  onAnswerQuestion={onAnswerQuestion}
                  onRetryError={onRetryError}
                  onDismissFinished={onDismissFinished}
                  onNavigateView={onNavigateView}
                  onSendChat={onSendChat}
                  onFileChoice={onFileChoice}
                  onSendMail={onSendMail}
                  onCoucoudoroAction={onCoucoudoroAction}
                  onSimulateFileDrop={onSimulateFileDrop}
                  onCollapse={() => onSetMode('compact')}
                />

                {/* Main Interactive Mochi character inside the left card */}
                <button
                  type="button"
                  aria-label="Poke Mochi"
                  title="Click to poke Mochi (3x makes him dizzy!)"
                  onClick={onPokeMochi}
                  className="absolute left-1 top-1/2 z-20 h-[78px] w-[78px] -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-sky-400 sm:left-1.5 sm:h-[92px] sm:w-[92px]"
                >
                  <MochiCanvas
                    ref={mochiRef}
                    state={effectiveBotState}
                    outfit={resolvedOutfit}
                    pointerRef={pointerRef}
                    morphBox={state.view === 'upload'}
                    showGlow
                    className="h-full w-full"
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Simulated macOS Desktop Windows below the island */}
        <div className="relative z-10 grid min-w-0 grid-cols-1 gap-4 px-3 pb-5 pt-[224px] sm:gap-5 sm:px-6 sm:pb-6 sm:pt-[252px] lg:grid-cols-[1.55fr_0.9fr] lg:px-8 lg:pt-[264px]">
          {/* Safari Window (attachable context target) */}
          <div
            data-testid="safari-window"
            className="relative min-w-0 overflow-hidden rounded-[12px] bg-white text-[#1d1d1f] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.7)] ring-1 ring-white/15"
          >
            <div className="flex h-[36px] items-center justify-between gap-2 border-b border-[#E2E2E6] bg-[#F2F2F4] px-3">
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] sm:h-3 sm:w-3" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] sm:h-3 sm:w-3" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] sm:h-3 sm:w-3" />
              </div>
              <div className="min-w-0 truncate rounded-md bg-[#E4E4E8] px-3 py-1 text-[11px] text-[#4a4a52] sm:px-6 sm:text-[11.5px]">
                escale.fr/lisbonne
              </div>
              <button
                type="button"
                onClick={onAttachSafari}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#16171B] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#2c2e35]"
              >
                <Sparkles className="h-3 w-3 text-amber-300" />
                {isSafariAttached ? 'Attached' : 'Attach to Mochi'}
              </button>
            </div>
            <div className="p-3.5 sm:p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="text-[17px] font-extrabold tracking-tight text-[#E0523A] sm:text-[18px]">
                  escale
                </span>
                <span className="text-[11px] text-[#6b6b73] sm:text-[11.5px]">
                  Lisbon · Oct 26 – Nov 1 · 2 guests
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
                {[
                  {
                    name: 'Alfama, Tagus view',
                    price: '€84 / night',
                    bg: 'linear-gradient(135deg,#F6C3A4,#E0785A)',
                  },
                  {
                    name: 'Príncipe Real, quiet',
                    price: '€79 / night',
                    bg: 'linear-gradient(135deg,#BFD8F2,#5C8FD6)',
                  },
                  {
                    name: 'Graça, terrace',
                    price: '€88 / night',
                    bg: 'linear-gradient(135deg,#CDE8C9,#5FA873)',
                  },
                ].map((item) => (
                  <div key={item.name}>
                    <div
                      className="mb-1.5 h-[72px] rounded-[9px]"
                      style={{ background: item.bg }}
                    />
                    <div className="truncate text-[12px] font-semibold">{item.name}</div>
                    <div className="text-[11px] text-[#6b6b73]">{item.price}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Rainbow conic ring when attached to Mochi */}
            {isSafariAttached && (
              <div
                aria-hidden="true"
                className="coucou-attach-ring pointer-events-none absolute inset-0 rounded-[12px] p-[3px]"
              />
            )}
          </div>

          {/* Finder Downloads Window (draggable files) */}
          <div className="flex flex-col overflow-hidden rounded-[12px] bg-[#202125]/92 text-[#E9E9EC] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop-blur-md">
            <div className="flex h-[36px] items-center gap-2 border-b border-white/[0.07] px-3.5">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
              <span className="h-3 w-3 rounded-full bg-[#28C840]" />
              <span className="ml-2 text-[12px] font-semibold text-[#cfd0d4]">Downloads</span>
              <span className="ml-auto text-[10.5px] text-[#7D828C]">Drag or click</span>
            </div>
            <div className="flex flex-1 flex-col justify-center gap-1.5 p-2.5">
              {SAMPLE_FILES.map((file) => (
                <button
                  key={file.name}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', file.name);
                  }}
                  onClick={() => onSimulateFileDrop(file.name)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition hover:bg-white/[0.08]"
                >
                  <span
                    className="inline-flex h-6 w-7 items-center justify-center rounded text-[9px] font-bold text-white"
                    style={{ backgroundColor: file.color }}
                  >
                    {file.badge}
                  </span>
                  <FileText className="hidden h-3.5 w-3.5 text-white/40 sm:inline" />
                  <span className="truncate">{file.name}</span>
                  <span className="ml-auto text-[10.5px] text-emerald-400/90">Drop →</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
