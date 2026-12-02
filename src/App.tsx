import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { ControlDeck } from './components/ControlDeck';
import { DesktopStage } from './components/DesktopStage';
import type { MochiHandle } from './components/MochiCanvas';
import {
  buildSimulatedAssistantReply,
  createInitialState,
  registerMochiSlap,
  resolveApprovalDecision,
  resolveQuestionAnswer,
  tickCoucoudoro,
  triggerApprovalRequest,
  triggerQuestionRequest,
  type CoucouState,
} from './engine/coucouLogic';
import { soundEngine, type SoundName } from './engine/soundEngine';
import type { BotEmote, BotState, IslandMode, IslandView, OutfitId } from './engine/types';
import { resolveOutfit } from './engine/wardrobe';

const STATE_SOUNDS: Partial<Record<BotState, SoundName>> = {
  working: 'work',
  finished: 'finish',
  error: 'error',
  dizzy: 'dizzy',
  thinking: 'think',
  searching: 'search',
  approval: 'approval',
  question: 'question',
  ratelimit: 'rate',
  sleeping: 'sleep',
};

const EMOTE_SOUNDS: Partial<Record<BotEmote, SoundName>> = {
  love: 'love',
  surprised: 'pop',
  proud: 'proud',
  wink: 'wink',
  yawn: 'yawn',
};

export function App() {
  const [state, setState] = useState<CoucouState>(() => createInitialState());
  const mochiRef = useRef<MochiHandle | null>(null);
  const demoTimersRef = useRef<number[]>([]);

  const resolvedOutfit = useMemo(() => resolveOutfit(state.outfit), [state.outfit]);

  // Keep sound engine synced
  useEffect(() => {
    soundEngine.enabled = state.soundEnabled;
    soundEngine.volume = state.volume;
  }, [state.soundEnabled, state.volume]);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  // Rolling ticker steps for working agents
  useEffect(() => {
    const id = window.setInterval(() => {
      setState((prev) => {
        if (prev.mode !== 'expanded' || prev.view !== 'overview') return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            !t.isIntegration && t.state === 'working' && t.steps.length > 0
              ? { ...t, stepIndex: (t.stepIndex + 1) % t.steps.length }
              : t
          ),
        };
      });
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  // Coucoudoro 1-second timer
  useEffect(() => {
    if (!state.coucoudoro.running) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        const { next, phaseChanged } = tickCoucoudoro(prev.coucoudoro);
        if (phaseChanged) soundEngine.play('finish');
        return { ...prev, coucoudoro: next };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.coucoudoro.running]);

  const handleSetMode = useCallback((mode: IslandMode) => {
    setState((prev) => {
      if (prev.mode !== 'expanded' && mode === 'expanded') soundEngine.play('open');
      else if (prev.mode === 'expanded' && mode !== 'expanded') soundEngine.play('close');
      else if (mode === 'peek') soundEngine.play('peek');
      return { ...prev, mode };
    });
  }, []);

  const handleHoverIsland = useCallback(() => {
    setState((prev) => {
      if (prev.mode === 'hidden') {
        soundEngine.play('peek');
        window.setTimeout(() => mochiRef.current?.greet(), 100);
        return { ...prev, mode: 'peek' };
      }
      if (prev.mode === 'peek') {
        soundEngine.play('open');
        return { ...prev, mode: 'expanded' };
      }
      return prev;
    });
  }, []);

  const handleNavigateView = useCallback((view: IslandView) => {
    soundEngine.play('blip');
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view,
      stateOverride: view === 'overview' ? null : prev.stateOverride,
      focusId:
        view === 'overview' && prev.tasks.find((t) => t.id === prev.focusId)?.isIntegration
          ? 'integration_claude'
          : prev.focusId,
    }));
  }, []);

  const handleFocusTask = useCallback((id: string) => {
    soundEngine.play('blip');
    setState((prev) => {
      const target = prev.tasks.find((t) => t.id === id);
      if (!target) return prev;
      return {
        ...prev,
        focusId: id,
        mode: 'expanded',
        view: target.isIntegration ? 'integration' : 'overview',
        stateOverride: null,
      };
    });
  }, []);

  const handleOpenDiff = useCallback((diffId: number) => {
    soundEngine.play('blip');
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view: 'diff',
      activeDiffId: diffId,
    }));
  }, []);

  const handleSimulateApproval = useCallback(() => {
    soundEngine.play('approval');
    setState((prev) =>
      triggerApprovalRequest(prev, {
        id: `apr_${Date.now()}`,
        pillId: 'integration_claude',
        tool: 'Bash',
        command: 'npx prisma migrate deploy && npm test',
      })
    );
  }, []);

  const handleApprovalDecision = useCallback((decision: 'allow' | 'always' | 'deny') => {
    soundEngine.play(decision === 'deny' ? 'blip' : 'approve');
    if (decision !== 'deny') mochiRef.current?.emote('happy', 1000);
    setState((prev) => resolveApprovalDecision(prev, decision));
  }, []);

  const handleSimulateQuestion = useCallback(() => {
    soundEngine.play('question');
    setState((prev) =>
      triggerQuestionRequest(prev, {
        id: `q_${Date.now()}`,
        pillId: 'integration_claude',
        header: 'Reporter',
        question: 'Which test reporter format should Claude Code use?',
        options: [
          { label: 'Verbose', description: 'Full output for each test' },
          { label: 'Dot', description: 'Minimal one-dot-per-test' },
          { label: 'JSON', description: 'Machine-readable JSON report' },
        ],
      })
    );
  }, []);

  const handleAnswerQuestion = useCallback((answer: string) => {
    soundEngine.play('approve');
    mochiRef.current?.emote('happy', 1000);
    setState((prev) => resolveQuestionAnswer(prev, answer));
  }, []);

  const handleSimulateFinished = useCallback(() => {
    soundEngine.play('finish');
    setState((prev) => ({
      ...prev,
      focusId: 'integration_claude',
      stateOverride: null,
      mode: 'expanded',
      view: 'finished',
      tasks: prev.tasks.map((t) =>
        t.id === 'integration_claude'
          ? {
              ...t,
              state: 'finished',
              finalLine: 'All 23 tests pass. Auth refactor complete — 94% coverage.',
            }
          : t
      ),
    }));
  }, []);

  const handleDismissFinished = useCallback(() => {
    soundEngine.play('blip');
    setState((prev) => ({
      ...prev,
      view: 'overview',
      tasks: prev.tasks.map((t) =>
        t.id === 'integration_claude' ? { ...t, state: 'working', finalLine: undefined } : t
      ),
    }));
  }, []);

  const handleSimulateError = useCallback(() => {
    soundEngine.play('error');
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view: 'error',
      stateOverride: 'error',
    }));
  }, []);

  const handleRetryError = useCallback(() => {
    soundEngine.play('work');
    mochiRef.current?.emote('happy', 900);
    setState((prev) => ({
      ...prev,
      stateOverride: null,
      view: 'overview',
    }));
  }, []);

  const handleSimulateRateLimit = useCallback(() => {
    soundEngine.play('rate');
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view: 'plan',
      stateOverride: 'ratelimit',
    }));
  }, []);

  const handlePokeMochi = useCallback(() => {
    soundEngine.play('slap');
    mochiRef.current?.squash();
    setState((prev) => {
      const { nextState, becameDizzy } = registerMochiSlap(prev, Date.now());
      if (becameDizzy) {
        soundEngine.play('dizzy');
        window.setTimeout(() => {
          setState((cur) =>
            cur.view === 'confused'
              ? { ...cur, stateOverride: null, view: 'overview' }
              : cur
          );
        }, 3200);
      } else {
        soundEngine.play('annoyed');
        mochiRef.current?.emote('annoyed', 750);
      }
      return nextState;
    });
  }, []);

  const handleAttachSafari = useCallback(() => {
    soundEngine.play('attach');
    mochiRef.current?.emote('wink', 900);
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view: 'prompt',
      attachedContext: { type: 'window', label: 'Safari · escale.fr' },
    }));
  }, []);

  const handleSimulateFileDrop = useCallback((fileName: string) => {
    soundEngine.play('gulp');
    mochiRef.current?.squash();
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      view: 'uploading',
      uploadedFileName: fileName,
      uploadProgress: 12,
    }));

    const steps = [35, 64, 88, 100];
    steps.forEach((pct, idx) => {
      window.setTimeout(() => {
        if (pct < 100) {
          soundEngine.play('tick');
          setState((prev) =>
            prev.view === 'uploading' ? { ...prev, uploadProgress: pct } : prev
          );
        } else {
          soundEngine.play('approve');
          mochiRef.current?.emote('happy', 900);
          setState((prev) =>
            prev.view === 'uploading'
              ? { ...prev, uploadProgress: 100, view: 'choose' }
              : prev
          );
        }
      }, (idx + 1) * 240);
    });
  }, []);

  const handleFileChoice = useCallback((choice: 'ask' | 'mail') => {
    soundEngine.play('blip');
    setState((prev) =>
      choice === 'ask'
        ? {
            ...prev,
            view: 'prompt',
            attachedContext: { type: 'file', label: prev.uploadedFileName },
          }
        : { ...prev, view: 'mail' }
    );
  }, []);

  const handleSendMail = useCallback((to: string, subject: string) => {
    soundEngine.play('send');
    mochiRef.current?.emote('wink', 900);
    setState((prev) => ({
      ...prev,
      view: 'note',
      noteTitle: `Email queued to ${to || 'recipient'}`,
      noteSubtitle: `"${subject}" with ${prev.uploadedFileName} attached.`,
    }));
    window.setTimeout(() => {
      setState((cur) => (cur.view === 'note' ? { ...cur, view: 'overview' } : cur));
    }, 2400);
  }, []);

  const handleSendChat = useCallback((prompt: string) => {
    soundEngine.play('send');
    setState((prev) => ({
      ...prev,
      view: 'searching',
      chatMessages: [
        ...prev.chatMessages,
        { id: `u_${Date.now()}`, role: 'user', content: prompt },
      ],
    }));

    window.setTimeout(() => {
      soundEngine.play('finish');
      mochiRef.current?.emote('proud', 1400);
      setState((prev) => {
        const reply = buildSimulatedAssistantReply(prompt, prev.attachedContext);
        return {
          ...prev,
          view: 'result',
          chatMessages: [
            ...prev.chatMessages,
            { id: `a_${Date.now()}`, role: 'assistant', content: reply },
          ],
        };
      });
    }, 900);
  }, []);

  const handleCoucoudoroAction = useCallback((action: 'toggle' | 'reset' | 'skip') => {
    soundEngine.play('blip');
    setState((prev) => {
      const c = prev.coucoudoro;
      if (action === 'toggle') {
        return { ...prev, coucoudoro: { ...c, running: !c.running } };
      }
      if (action === 'reset') {
        return {
          ...prev,
          coucoudoro: {
            ...c,
            running: false,
            remainingSec: (c.phase === 'work' ? c.workMinutes : c.restMinutes) * 60,
          },
        };
      }
      const nextPhase = c.phase === 'work' ? 'rest' : 'work';
      return {
        ...prev,
        coucoudoro: {
          ...c,
          phase: nextPhase,
          remainingSec: (nextPhase === 'work' ? c.workMinutes : c.restMinutes) * 60,
        },
      };
    });
  }, []);

  const handleSetStateOverride = useCallback((override: BotState | null) => {
    if (override && STATE_SOUNDS[override]) {
      soundEngine.play(STATE_SOUNDS[override]!);
    } else {
      soundEngine.play('blip');
    }
    setState((prev) => ({
      ...prev,
      mode: 'expanded',
      stateOverride: override,
    }));
  }, []);

  const handleTriggerEmote = useCallback((em: BotEmote) => {
    if (EMOTE_SOUNDS[em]) soundEngine.play(EMOTE_SOUNDS[em]!);
    mochiRef.current?.emote(em, 1800);
    setState((prev) => (prev.mode === 'expanded' ? prev : { ...prev, mode: 'expanded' }));
  }, []);

  const handleSetOutfit = useCallback((outfit: OutfitId) => {
    soundEngine.play('pop');
    mochiRef.current?.blink();
    setState((prev) => ({ ...prev, outfit, mode: 'expanded' }));
  }, []);

  // Guided demo walkthrough (mirrors DemoEngine.swift)
  const handleToggleDemo = useCallback(() => {
    if (state.demoRunning) {
      clearDemoTimers();
      setState((prev) => ({
        ...prev,
        demoRunning: false,
        stateOverride: null,
        pendingApproval: null,
        pendingQuestion: null,
        view: 'overview',
      }));
      return;
    }

    clearDemoTimers();
    setState((prev) => ({
      ...prev,
      demoRunning: true,
      mode: 'expanded',
      view: 'overview',
      focusId: 'integration_claude',
      stateOverride: null,
    }));

    const schedule = (ms: number, fn: () => void) => {
      demoTimersRef.current.push(window.setTimeout(fn, ms));
    };

    schedule(300, () => {
      soundEngine.play('greet');
      mochiRef.current?.greet();
    });
    schedule(2200, () => handleOpenDiff(1));
    schedule(4800, () => handleSimulateApproval());
    schedule(7600, () => handleApprovalDecision('allow'));
    schedule(9200, () => handleSimulateQuestion());
    schedule(12000, () => handleAnswerQuestion('Verbose'));
    schedule(13600, () => handleFocusTask('integration_stripe'));
    schedule(16200, () => handleSimulateFinished());
    schedule(19000, () => {
      setState((prev) => ({ ...prev, demoRunning: false, view: 'overview' }));
    });
  }, [
    state.demoRunning,
    clearDemoTimers,
    handleOpenDiff,
    handleSimulateApproval,
    handleApprovalDecision,
    handleSimulateQuestion,
    handleAnswerQuestion,
    handleFocusTask,
    handleSimulateFinished,
  ]);

  // Keyboard shortcuts (Y / N for approval, Escape to collapse)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (state.mode === 'expanded' && state.view === 'approval' && state.pendingApproval) {
        if (e.key === 'y' || e.key === 'Y') handleApprovalDecision('allow');
        if (e.key === 'n' || e.key === 'N') handleApprovalDecision('deny');
      }
      if (e.key === 'Escape' && state.mode === 'expanded') {
        handleSetMode('compact');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.mode, state.view, state.pendingApproval, handleApprovalDecision, handleSetMode]);

  useEffect(() => () => clearDemoTimers(), [clearDemoTimers]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0D0E12] px-3 py-4 text-[#ECEDF0] sm:px-6 sm:py-5">
      {/* Top Header */}
      <header className="mx-auto mb-4 flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="/icon.png"
            alt="Coucou icon"
            className="h-10 w-10 rounded-[10px] shadow-md ring-1 ring-white/10"
          />
          <div>
            <h1 className="text-[20px] font-bold leading-tight tracking-tight text-white">
              Coucou
            </h1>
            <p className="text-[13px] text-[#8E939C]">
              Interactive web preview of Mochi in the macOS notch — poke Mochi, click pills, inspect
              diffs, or attach Safari.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleDemo}
          className="inline-flex items-center gap-2 rounded-full bg-[#F5F6F8] px-4 py-2 text-[13.5px] font-semibold text-[#0B0C0E] shadow-sm transition hover:bg-white active:scale-[0.98]"
        >
          {state.demoRunning ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop guided demo
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              Play guided demo
            </>
          )}
        </button>
      </header>

      {/* Main macOS Desktop & Dynamic Notch Stage */}
      <main>
        <DesktopStage
          state={state}
          resolvedOutfit={resolvedOutfit}
          mochiRef={mochiRef}
          onHoverIsland={handleHoverIsland}
          onSetMode={handleSetMode}
          onNavigateView={handleNavigateView}
          onPokeMochi={handlePokeMochi}
          onFocusTask={handleFocusTask}
          onOpenDiff={handleOpenDiff}
          onApprovalDecision={handleApprovalDecision}
          onAnswerQuestion={handleAnswerQuestion}
          onRetryError={handleRetryError}
          onDismissFinished={handleDismissFinished}
          onSendChat={handleSendChat}
          onFileChoice={handleFileChoice}
          onSendMail={handleSendMail}
          onCoucoudoroAction={handleCoucoudoroAction}
          onToggleSound={() => setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          onAttachSafari={handleAttachSafari}
          onSimulateFileDrop={handleSimulateFileDrop}
        />

        {/* Interactive Simulator & Wardrobe Control Deck */}
        <ControlDeck
          state={state}
          onSetStateOverride={handleSetStateOverride}
          onTriggerEmote={handleTriggerEmote}
          onSetOutfit={handleSetOutfit}
          onSetMode={handleSetMode}
          onSimulateApproval={handleSimulateApproval}
          onSimulateQuestion={handleSimulateQuestion}
          onSimulateDiff={() => handleOpenDiff(1)}
          onSimulateFinished={handleSimulateFinished}
          onSimulateError={handleSimulateError}
          onSimulateRateLimit={handleSimulateRateLimit}
          onToggleSound={() => setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          onChangeVolume={(volume) => setState((prev) => ({ ...prev, volume }))}
        />
      </main>
    </div>
  );
}

export default App;
