import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Clock,
  FileCode2,
  FileText,
  GitPullRequest,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Terminal,
  Upload,
} from 'lucide-react';
import {
  formatCents,
  formatTimer,
  getFocusedTask,
  type CoucouState,
} from '../engine/coucouLogic';
import type { AgentTask, IslandView } from '../engine/types';
import { MochiCanvas } from './MochiCanvas';

interface IslandContentProps {
  state: CoucouState;
  pointerRef: React.RefObject<{ x: number; y: number }>;
  onFocusTask: (id: string) => void;
  onOpenDiff: (diffId: number) => void;
  onApprovalDecision: (decision: 'allow' | 'always' | 'deny') => void;
  onAnswerQuestion: (answer: string) => void;
  onRetryError: () => void;
  onDismissFinished: () => void;
  onNavigateView: (view: IslandView) => void;
  onSendChat: (prompt: string) => void;
  onFileChoice: (choice: 'ask' | 'mail') => void;
  onSendMail: (to: string, subject: string) => void;
  onCoucoudoroAction: (action: 'toggle' | 'reset' | 'skip') => void;
  onSimulateFileDrop: (fileName: string) => void;
  onCollapse: () => void;
}

function PillRowButton({
  task,
  pointerRef,
  onClick,
}: {
  task: AgentTask;
  pointerRef: React.RefObject<{ x: number; y: number }>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-[34px] min-w-0 items-center gap-1.5 rounded-full border px-1.5 pr-2.5 text-left transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
      style={{
        backgroundColor: `${task.color}20`,
        borderColor: `${task.color}52`,
      }}
    >
      <MochiCanvas
        state={task.state}
        mini
        bodyColor={task.color}
        pointerRef={pointerRef}
        className="h-6 w-6 shrink-0"
      />
      <span
        className="truncate text-[11.5px] font-medium"
        style={{ color: '#F1F3F7' }}
      >
        {task.name}
      </span>
    </button>
  );
}

export const IslandContent: React.FC<IslandContentProps> = ({
  state,
  pointerRef,
  onFocusTask,
  onOpenDiff,
  onApprovalDecision,
  onAnswerQuestion,
  onRetryError,
  onDismissFinished,
  onNavigateView,
  onSendChat,
  onFileChoice,
  onSendMail,
  onCoucoudoroAction,
  onSimulateFileDrop,
  onCollapse,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [mailTo, setMailTo] = useState('client@example.com');
  const [mailSubject, setMailSubject] = useState('Project brief attached');

  const focused = getFocusedTask(state);
  const otherTasks = state.tasks.filter((t) => t.id !== focused?.id);

  // ── 1. Overview (main split card: focused agent ticker + right pills) ───────
  if (state.view === 'overview' && focused && !focused.isIntegration) {
    const steps = focused.steps;
    const activeIdx = steps.length > 0 ? focused.stepIndex % steps.length : 0;
    const visibleSteps =
      steps.length > 0
        ? [-1, 0, 1].map((offset) => {
            const idx = (activeIdx + offset + steps.length) % steps.length;
            return { step: steps[idx], isCurrent: offset === 0, key: `${idx}-${offset}` };
          })
        : [];

    return (
      <div className="grid h-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-[1.02fr_0.98fr] sm:gap-2.5">
        {/* Left focused agent card (leaves left padding for main Mochi) */}
        <div className="relative flex min-w-0 flex-col justify-center overflow-hidden rounded-[20px] border border-white/[0.04] bg-[#141518] py-2.5 pl-[88px] pr-3 sm:py-3 sm:pl-[104px] sm:pr-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] text-[#8E939C] sm:mb-2">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: focused.color }}
            />
            <span className="truncate font-semibold text-[#F5F6F8]">{focused.name}</span>
            <span className="truncate">{focused.subtitle}</span>
          </div>

          <div className="space-y-1.5">
            {visibleSteps.map(({ step, isCurrent, key }) => {
              const isDiff = step.icon === 'diff' && step.diffId != null;
              return (
                <div
                  key={key}
                  className={`flex min-w-0 items-center gap-2 text-[12px] sm:text-[12.5px] ${
                    isCurrent ? 'font-medium text-[#F5F6F8]' : 'text-[#616670]'
                  }`}
                >
                  {step.icon === 'diff' ? (
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : step.icon === 'read' ? (
                    <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  ) : (
                    <Terminal className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  )}
                  {isDiff ? (
                    <button
                      type="button"
                      onClick={() => onOpenDiff(step.diffId!)}
                      className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11.5px] text-[#F5F6F8] transition hover:bg-white/[0.12] sm:text-[12px]"
                    >
                      <span className="truncate">{step.label}</span>
                      <span className="font-mono text-[11px] text-emerald-400">
                        +{step.added}
                      </span>
                      <span className="font-mono text-[11px] text-rose-400">
                        −{step.removed}
                      </span>
                    </button>
                  ) : (
                    <span className={`truncate ${isCurrent ? 'coucou-shimmer' : ''}`}>
                      {step.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right pills grid (hidden on extra-small inline view? No, show compact horizontal strip on mobile and 2-col grid on sm+) */}
        <div className="hidden min-w-0 flex-col justify-center rounded-[20px] border border-white/[0.04] bg-[#141518] p-2.5 sm:flex">
          <div className="grid grid-cols-2 gap-1.5">
            {otherTasks.slice(0, 6).map((t) => (
              <PillRowButton
                key={t.id}
                task={t}
                pointerRef={pointerRef}
                onClick={() => onFocusTask(t.id)}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── 2. Service Integration Views (GitHub, Stripe, Vercel, Coucoudoro) ───────
  if (state.view === 'integration' && focused) {
    const { github, stripe, vercel, calcom, n8n } = state.integrations;

    return (
      <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px]">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: focused.color }}
            />
            <span className="font-semibold text-[#F5F6F8]">{focused.name}</span>
            <span className="text-[#8E939C]">{focused.subtitle}</span>
          </div>
          <button
            type="button"
            onClick={() => onFocusTask('integration_claude')}
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#D6D9DF] hover:bg-white/[0.14]"
          >
            <ArrowLeft className="h-3 w-3" />
            Agents
          </button>
        </div>

        {focused.id === 'integration_github' && (
          <div className="coucou-scroll mt-2 flex-1 space-y-1.5 overflow-y-auto pr-1">
            <div className="flex items-center gap-3 text-[11px] text-[#9398A1]">
              <span>@{github.login}</span>
              <span>{github.totalRepos} repos</span>
              <span>★ {github.totalStars}</span>
              <span className="ml-auto inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> main CI passing
              </span>
            </div>
            {[...github.myPRs, ...github.toReview].map((pr) => (
              <div
                key={pr.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-2.5 py-1.5 text-[12px]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <GitPullRequest className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span className="truncate font-medium text-[#F1F2F4]">{pr.title}</span>
                  <span className="text-[11px] text-[#7D828C]">#{pr.number}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    pr.ci === 'success'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {pr.ci === 'success' ? 'CI passed' : 'Running'}
                </span>
              </div>
            ))}
          </div>
        )}

        {focused.id === 'integration_stripe' && (
          <div className="mt-2 flex-1 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <div className="text-[20px] font-bold tracking-tight text-white">
                {formatCents(stripe.balanceCents, stripe.currency)}
              </div>
              <span className="text-[11px] text-[#8E939C]">Available balance</span>
            </div>
            <div className="space-y-1">
              {stripe.payments.map((py) => (
                <div
                  key={py.id}
                  className="flex items-center justify-between rounded-xl bg-white/[0.05] px-2.5 py-1 text-[12px]"
                >
                  <span className="truncate text-[#D9DCE2]">{py.description}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#7D828C]">{py.timeAgo}</span>
                    <span className="font-semibold text-emerald-400">
                      +{formatCents(py.amountCents, py.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {focused.id === 'integration_vercel' && (
          <div className="mt-2 flex-1 space-y-1.5">
            {vercel.deployments.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-[#F5F6F8]">{d.commitMessage}</div>
                  <div className="text-[11px] text-[#8E939C]">
                    {d.url} · {d.branch} · {d.timeAgo}
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  {d.state}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-1.5 text-[11.5px] text-[#9398A1]">
              <span>Next booking: {calcom.bookings[0].title} ({calcom.bookings[0].when})</span>
              <span>n8n: {n8n.runs[0].detail}</span>
            </div>
          </div>
        )}

        {focused.id === 'integration_coucoudoro' && (
          <div className="mt-2 flex flex-1 items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-sky-400">
                {state.coucoudoro.phase === 'work' ? 'Deep Focus' : 'Short Break'} ·{' '}
                {state.coucoudoro.completedPomodoros} sessions today
              </div>
              <div
                data-testid="coucoudoro-clock"
                className="font-mono text-[32px] font-bold leading-tight tracking-tight text-white"
              >
                {formatTimer(state.coucoudoro.remainingSec)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCoucoudoroAction('toggle')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F6F8] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0B0C0E] hover:bg-white"
              >
                {state.coucoudoro.running ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Start
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onCoucoudoroAction('skip')}
                aria-label="Switch phase"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.09] text-white hover:bg-white/[0.16]"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onCoucoudoroAction('reset')}
                aria-label="Reset timer"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.09] text-white hover:bg-white/[0.16]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 3. Approval Request (Amber Wash) ────────────────────────────────────────
  if (state.view === 'approval' && state.pendingApproval) {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-2.5 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(245,165,36,0.42) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center gap-2 text-[12px] text-[#9A9FA8]">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: focused?.color ?? '#FF6B5B' }}
          />
          <strong className="font-semibold text-[#F5F6F8]">{focused?.name ?? 'my-app'}</strong>
          <span>Claude Code wants to run a {state.pendingApproval.tool} command</span>
        </div>
        <code className="self-start rounded-[10px] border border-white/[0.07] bg-white/[0.07] px-3 py-2 font-mono text-[12.5px] text-[#ECEEF2]">
          {state.pendingApproval.command}
        </code>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onApprovalDecision('deny')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12.5px] font-medium text-[#F1F2F4] hover:bg-white/[0.16]"
          >
            Deny{' '}
            <kbd className="rounded border border-current/40 px-1 text-[10px] opacity-70">N</kbd>
          </button>
          <button
            type="button"
            onClick={() => onApprovalDecision('always')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12.5px] font-medium text-[#F1F2F4] hover:bg-white/[0.16]"
          >
            Always allow
          </button>
          <button
            type="button"
            onClick={() => onApprovalDecision('allow')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F6F8] px-4 py-1.5 text-[12.5px] font-semibold text-[#0B0C0E] hover:bg-white"
          >
            Allow{' '}
            <kbd className="rounded border border-current/40 px-1 text-[10px] opacity-70">Y</kbd>
          </button>
        </div>
      </div>
    );
  }

  // ── 4. AskUserQuestion (Cyan Wash) ──────────────────────────────────────────
  if (state.view === 'question' && state.pendingQuestion) {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-2.5 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(34,211,238,0.38) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center gap-2 text-[12px] text-[#9A9FA8]">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: focused?.color ?? '#2DD4BF' }}
          />
          <strong className="font-semibold text-[#F5F6F8]">{focused?.name ?? 'Claude Code'}</strong>
          <span>asks a question · {state.pendingQuestion.header}</span>
        </div>
        <div className="text-[15px] font-semibold leading-snug text-[#F5F6F8]">
          {state.pendingQuestion.question}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.pendingQuestion.options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => onAnswerQuestion(opt.label)}
              title={opt.description}
              className="rounded-full bg-white/[0.1] px-3.5 py-1.5 text-[12.5px] font-medium text-[#F5F6F8] transition hover:bg-white/[0.18]"
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ── 5. Live Code Diff Viewer ────────────────────────────────────────────────
  if (state.view === 'diff') {
    const diff = state.activeDiffId ? state.diffs[state.activeDiffId] : Object.values(state.diffs)[0];
    return (
      <div className="relative flex h-full flex-col overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[96px] pr-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px]">
            <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono font-semibold text-[#F5F6F8]">{diff?.path}</span>
            <span className="font-mono text-emerald-400">+{diff?.added}</span>
            <span className="font-mono text-rose-400">−{diff?.removed}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('overview')}
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.09] px-2.5 py-0.5 text-[11px] font-medium text-[#E4E6EB] hover:bg-white/[0.16]"
          >
            <ArrowLeft className="h-3 w-3" /> Back
          </button>
        </div>
        <div className="coucou-scroll flex-1 overflow-auto rounded-xl border border-white/[0.06] bg-[#0B0C0F] p-2 font-mono text-[11px] leading-relaxed">
          {diff?.hunks.map((hunk, hi) => (
            <div key={hi}>
              {hunk.lines.map((line, li) => (
                <div
                  key={li}
                  className={`flex gap-2 whitespace-pre px-1.5 ${
                    line.kind === 'added'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : line.kind === 'removed'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'text-[#8D929D]'
                  }`}
                >
                  <span className="w-3 shrink-0 select-none opacity-70">
                    {line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}
                  </span>
                  <span>{line.text}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── 6. Plan Usage Card ──────────────────────────────────────────────────────
  if (state.view === 'plan') {
    const { planUsage } = state.integrations;
    return (
      <div className="relative flex h-full flex-col justify-center gap-3 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F5F6F8]">
            <Clock className="h-4 w-4 text-sky-400" />
            Claude Plan Usage
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('overview')}
            className="rounded-full bg-white/[0.09] px-2.5 py-0.5 text-[11px] text-[#D8DBE2] hover:bg-white/[0.15]"
          >
            Done
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/[0.05] p-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#9A9FA8]">5-hour window</span>
              <span className="font-mono font-semibold text-white">{planUsage.fiveHourPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-sky-400"
                style={{ width: `${planUsage.fiveHourPct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[10.5px] text-[#7A7F8A]">{planUsage.fiveHourReset}</div>
          </div>
          <div className="rounded-xl bg-white/[0.05] p-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#9A9FA8]">Weekly window</span>
              <span className="font-mono font-semibold text-white">{planUsage.sevenDayPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-400"
                style={{ width: `${planUsage.sevenDayPct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[10.5px] text-[#7A7F8A]">{planUsage.sevenDayReset}</div>
          </div>
        </div>
      </div>
    );
  }

  // ── 7. Chat / Searching / Result ────────────────────────────────────────────
  if (state.view === 'prompt' || state.view === 'searching' || state.view === 'result') {
    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = chatInput.trim();
      if (!trimmed) return;
      setChatInput('');
      onSendChat(trimmed);
    };

    const latestAssistant = [...state.chatMessages]
      .reverse()
      .find((m) => m.role === 'assistant');

    return (
      <div
        className="relative flex h-full flex-col justify-between gap-2 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[94px] pr-4 py-3"
        style={{
          backgroundImage:
            state.view === 'result'
              ? 'radial-gradient(120% 90% at 50% 130%, rgba(52,211,153,0.22) 0%, transparent 70%)'
              : 'radial-gradient(120% 90% at 50% 130%, rgba(99,102,241,0.26) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-semibold text-[#F5F6F8]">Claude Sonnet</span>
            {state.attachedContext && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[11px] text-[#F1F2F4]">
                <span className="h-2 w-2 rounded-full bg-gradient-to-tr from-[#FF6B5B] via-[#2DD4A7] to-[#A78BFA]" />
                {state.attachedContext.label}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('overview')}
            className="text-[11px] text-[#8E939C] hover:text-white"
          >
            Back
          </button>
        </div>

        <div className="coucou-scroll flex-1 overflow-y-auto text-[12.5px] leading-relaxed">
          {state.view === 'searching' ? (
            <div className="coucou-shimmer py-2 text-[13.5px] font-medium">
              {state.attachedContext
                ? `Reading ${state.attachedContext.label}…`
                : 'Thinking with workspace context…'}
            </div>
          ) : latestAssistant ? (
            <div className="whitespace-pre-line rounded-xl bg-white/[0.05] px-3 py-2 text-[#E8EAEF]">
              {latestAssistant.content}
            </div>
          ) : (
            <div className="text-[#8E939C]">
              Ask Claude about your active session, LoginForm.tsx diff, Stripe balance, or attached
              Safari page.
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-[14px] bg-white/[0.07] py-1.5 pl-3 pr-1.5"
        >
          <input
            type="text"
            aria-label="Ask Claude"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask Claude anything…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[#F5F6F8] placeholder-[#717680] outline-none"
          />
          <button
            type="submit"
            aria-label="Send message"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#F5F6F8] text-[#0B0C0E] hover:bg-white"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    );
  }

  // ── 8. File Drop / Upload / Choose / Mail ───────────────────────────────────
  if (state.view === 'upload') {
    return (
      <div className="relative flex h-full flex-col justify-center gap-2 overflow-hidden rounded-[20px] border border-dashed border-emerald-400/45 bg-[#121417] pl-[120px] pr-5">
        <div className="text-[15px] font-semibold text-[#F5F6F8]">Drop files onto Mochi</div>
        <div className="text-[12.5px] text-[#9398A1]">
          Drag a file from the Finder window below or pick a sample file:
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {['brief-client.pdf', 'design-specs.fig', 'meeting-notes.md'].map((fname) => (
            <button
              key={fname}
              type="button"
              onClick={() => onSimulateFileDrop(fname)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.09] px-3 py-1 text-[12px] text-[#E6E8ED] hover:bg-white/[0.16]"
            >
              <Upload className="h-3 w-3 text-emerald-400" />
              {fname}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (state.view === 'uploading') {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-3 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-6"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(52,211,153,0.36) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center justify-between text-[13px] text-[#C5C9D1]">
          <span>
            Swallowing <strong className="text-white">{state.uploadedFileName}</strong>
          </span>
          <span className="font-mono text-emerald-300">{Math.round(state.uploadProgress)}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1FA87A] to-[#34D399] transition-all duration-100"
            style={{ width: `${state.uploadProgress}%` }}
          />
        </div>
      </div>
    );
  }

  if (state.view === 'choose') {
    return (
      <div className="relative flex h-full flex-col justify-center gap-2 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5">
        <div className="text-[15px] font-semibold text-[#F5F6F8]">
          {state.uploadedFileName} is ready.
        </div>
        <div className="text-[12.5px] text-[#9398A1]">What would you like to do with it?</div>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => onFileChoice('ask')}
            className="rounded-full bg-[#F5F6F8] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0B0C0E] hover:bg-white"
          >
            Ask Claude about it
          </button>
          <button
            type="button"
            onClick={() => onFileChoice('mail')}
            className="rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12.5px] font-medium text-[#F1F2F4] hover:bg-white/[0.16]"
          >
            Send via Mail
          </button>
        </div>
      </div>
    );
  }

  if (state.view === 'mail') {
    return (
      <div className="relative flex h-full flex-col justify-center gap-2 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[100px] pr-5">
        <div className="text-[12px] text-[#9A9FA8]">
          <strong className="text-[#F5F6F8]">New email</strong> with {state.uploadedFileName}{' '}
          attached
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="email"
            aria-label="Recipient"
            value={mailTo}
            onChange={(e) => setMailTo(e.target.value)}
            className="rounded-lg bg-white/[0.07] px-2.5 py-1.5 text-[12px] text-white outline-none"
          />
          <input
            type="text"
            aria-label="Subject"
            value={mailSubject}
            onChange={(e) => setMailSubject(e.target.value)}
            className="rounded-lg bg-white/[0.07] px-2.5 py-1.5 text-[12px] text-white outline-none"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onSendMail(mailTo, mailSubject)}
            className="rounded-full bg-[#F5F6F8] px-3.5 py-1 text-[12px] font-semibold text-[#0B0C0E]"
          >
            Send
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('overview')}
            className="rounded-full bg-white/[0.09] px-3.5 py-1 text-[12px] text-[#E6E8ED]"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // ── 9. Finished / Error / Confused / Note / Empty ───────────────────────────
  if (state.view === 'finished') {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-2 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(52,211,153,0.45) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center gap-2 text-[12px] text-[#9A9FA8]">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: focused?.color ?? '#34D399' }}
          />
          <strong className="text-[#F5F6F8]">{focused?.name ?? 'my-app'}</strong>
          <span>Claude Code finished</span>
        </div>
        <div className="text-[15px] font-semibold text-[#F5F6F8]">
          {focused?.finalLine ?? 'All 23 tests pass. Auth refactor complete — 94% coverage.'}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onOpenDiff(1)}
            className="rounded-full bg-[#F5F6F8] px-3.5 py-1.5 text-[12px] font-semibold text-[#0B0C0E]"
          >
            Inspect diff
          </button>
          <button
            type="button"
            onClick={onDismissFinished}
            className="rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12px] text-[#F1F2F4]"
          >
            OK
          </button>
        </div>
      </div>
    );
  }

  if (state.view === 'error') {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-2 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(244,80,94,0.5) 0%, transparent 70%)',
        }}
      >
        <div className="flex items-center gap-2 text-[12px] text-[#9A9FA8]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#F29B38]" />
          <strong className="text-[#F5F6F8]">Morning AI Brief</strong>
          <span>n8n workflow</span>
        </div>
        <div className="text-[15px] font-semibold text-[#F5F6F8]">Workflow stopped.</div>
        <div className="text-[12.5px] text-[#FF8D97]">
          Gmail node timed out after 30 s. Retry or inspect the run.
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRetryError}
            className="rounded-full bg-[#F5F6F8] px-3.5 py-1.5 text-[12px] font-semibold text-[#0B0C0E]"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onCollapse}
            className="rounded-full bg-white/[0.09] px-3.5 py-1.5 text-[12px] text-[#F1F2F4]"
          >
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  if (state.view === 'confused') {
    return (
      <div
        className="relative flex h-full flex-col justify-center gap-1.5 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[108px] pr-5"
        style={{
          backgroundImage:
            'radial-gradient(120% 90% at 50% 130%, rgba(244,114,182,0.5) 0%, transparent 70%)',
        }}
      >
        <div className="text-[15px] font-semibold text-[#F5F6F8]">Whoa — too many pokes!</div>
        <div className="text-[12.5px] text-[#B7BAC2]">
          Give Mochi three seconds to catch his breath and get back to work.
        </div>
      </div>
    );
  }

  if (state.view === 'note') {
    return (
      <div className="relative flex h-full flex-col justify-center gap-1 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[104px] pr-5">
        <div className="text-[15px] font-semibold text-[#F5F6F8]">{state.noteTitle}</div>
        {state.noteSubtitle && (
          <div className="text-[12.5px] text-[#9398A1]">{state.noteSubtitle}</div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full items-center justify-between gap-4 overflow-hidden rounded-[20px] border border-white/[0.05] bg-[#141518] pl-[108px] pr-5">
      <div>
        <div className="text-[15px] font-semibold text-[#F5F6F8]">All quiet right now.</div>
        <div className="text-[12.5px] text-[#9398A1]">
          Drop a file onto the notch, attach Safari, or ask Claude anything.
        </div>
      </div>
      <button
        type="button"
        onClick={() => onNavigateView('prompt')}
        className="shrink-0 rounded-full bg-[#F5F6F8] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0B0C0E]"
      >
        Ask Claude
      </button>
    </div>
  );
};
