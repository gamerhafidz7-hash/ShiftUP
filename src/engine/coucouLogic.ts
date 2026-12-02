import { DEMO_LOGIN_DIFF } from './diffEngine';
import type {
  AgentTask,
  ApprovalRequest,
  AskQuestion,
  AttachedContext,
  BotState,
  ChatMessage,
  CoucoudoroState,
  FileDiff,
  IntegrationSnapshot,
  IslandMode,
  IslandView,
  OutfitId,
} from './types';

export interface CoucouState {
  mode: IslandMode;
  view: IslandView;
  tasks: AgentTask[];
  focusId: string | null;
  stateOverride: BotState | null;
  outfit: OutfitId;
  pendingApproval: ApprovalRequest | null;
  pendingQuestion: AskQuestion | null;
  activeDiffId: number | null;
  diffs: Record<number, FileDiff>;
  attachedContext: AttachedContext | null;
  uploadedFileName: string;
  uploadProgress: number;
  noteTitle: string;
  noteSubtitle: string;
  chatMessages: ChatMessage[];
  coucoudoro: CoucoudoroState;
  slapTimestamps: number[];
  soundEnabled: boolean;
  volume: number;
  demoRunning: boolean;
  integrations: IntegrationSnapshot;
}

export const INITIAL_INTEGRATIONS: IntegrationSnapshot = {
  github: {
    login: 'louis-cfm',
    totalRepos: 34,
    totalStars: 127,
    mainCI: 'success',
    myPRs: [
      {
        id: 'my-app/auth#42',
        title: 'feat: OAuth2 PKCE flow',
        repo: 'my-app',
        number: 42,
        ci: 'success',
        review: 'approved',
      },
      {
        id: 'my-app/api#38',
        title: 'fix: rate limit headers',
        repo: 'my-app',
        number: 38,
        ci: 'pending',
        review: 'pending',
      },
    ],
    toReview: [
      {
        id: 'my-app/ui#21',
        title: 'refactor: design system tokens',
        repo: 'my-app',
        number: 21,
        ci: 'success',
        review: 'pending',
      },
    ],
  },
  stripe: {
    balanceCents: 124750,
    currency: 'EUR',
    payments: [
      {
        id: 'py_1',
        amountCents: 4900,
        currency: 'EUR',
        description: 'Pro plan — monthly',
        timeAgo: '1h ago',
        status: 'succeeded',
      },
      {
        id: 'py_2',
        amountCents: 9900,
        currency: 'EUR',
        description: 'Pro plan — annual',
        timeAgo: '2h ago',
        status: 'succeeded',
      },
      {
        id: 'py_3',
        amountCents: 2900,
        currency: 'EUR',
        description: 'Starter plan',
        timeAgo: '4h ago',
        status: 'succeeded',
      },
    ],
  },
  vercel: {
    deployments: [
      {
        id: 'dpl_1',
        projectName: 'my-app',
        url: 'my-app-abc123.vercel.app',
        state: 'READY',
        commitMessage: 'feat: auth refactor',
        branch: 'main',
        timeAgo: '30m ago',
      },
      {
        id: 'dpl_2',
        projectName: 'my-app',
        url: 'my-app-prev.vercel.app',
        state: 'READY',
        commitMessage: 'fix: mobile nav',
        branch: 'main',
        timeAgo: '1d ago',
      },
    ],
  },
  calcom: {
    bookings: [
      {
        id: 1001,
        title: 'Product demo call',
        when: 'Tomorrow · 10:00 – 11:00',
        attendeeName: 'Alice Martin',
        attendeeNotes: 'Interested in the Pro plan',
      },
      {
        id: 1002,
        title: 'Onboarding call',
        when: 'Tomorrow · 14:30 – 15:00',
        attendeeName: 'Bob Chen',
      },
    ],
  },
  n8n: {
    runs: [
      {
        id: 'n8n_1',
        workflow: 'Notify on new Stripe payment',
        detail: '3 payments processed',
        success: true,
        timeAgo: '5m ago',
      },
      {
        id: 'n8n_2',
        workflow: 'Morning AI Brief',
        detail: 'Digest emailed to 4 recipients',
        success: true,
        timeAgo: '3h ago',
      },
    ],
  },
  planUsage: {
    fiveHourPct: 42,
    fiveHourReset: 'Resets in 3h 48m',
    sevenDayPct: 37,
    sevenDayReset: 'Resets in 3d',
  },
};

export function createInitialTasks(): AgentTask[] {
  return [
    {
      id: 'integration_claude',
      name: 'my-app',
      subtitle: 'Claude Code',
      color: '#FF6B5B',
      category: 'workspace',
      isIntegration: false,
      state: 'working',
      stepIndex: 1,
      steps: [
        { id: 's1', label: 'Reading auth/middleware.ts', icon: 'read' },
        {
          id: 's2',
          label: 'LoginForm.tsx',
          icon: 'diff',
          diffId: DEMO_LOGIN_DIFF.id,
          added: DEMO_LOGIN_DIFF.added,
          removed: DEMO_LOGIN_DIFF.removed,
        },
        { id: 's3', label: 'Running npm test — 23 tests', icon: 'test' },
        { id: 's4', label: 'Verifying PKCE callback types', icon: 'cmd' },
      ],
    },
    {
      id: 'agent_codex',
      name: 'Codex',
      subtitle: 'Codex',
      color: '#2DD4BF',
      category: 'agent',
      isIntegration: false,
      state: 'thinking',
      stepIndex: 0,
      steps: [
        { id: 'c1', label: 'Reading src/api/routes.ts', icon: 'read' },
        { id: 'c2', label: 'Updating rate limit middleware', icon: 'cmd' },
        { id: 'c3', label: 'Running API contract checks', icon: 'test' },
      ],
    },
    {
      id: 'integration_github',
      name: 'GitHub',
      subtitle: 'Integration',
      color: '#F4505E',
      category: 'service',
      isIntegration: true,
      state: 'idle',
      stepIndex: 0,
      steps: [],
    },
    {
      id: 'integration_stripe',
      name: 'Stripe',
      subtitle: 'Integration',
      color: '#0570DE',
      category: 'service',
      isIntegration: true,
      state: 'idle',
      stepIndex: 0,
      steps: [],
    },
    {
      id: 'integration_vercel',
      name: 'Vercel',
      subtitle: 'Integration',
      color: '#7C5CFF',
      category: 'service',
      isIntegration: true,
      state: 'idle',
      stepIndex: 0,
      steps: [],
    },
    {
      id: 'integration_coucoudoro',
      name: 'Coucoudoro',
      subtitle: 'Focus Timer',
      color: '#0EA5E9',
      category: 'service',
      isIntegration: true,
      state: 'idle',
      stepIndex: 0,
      steps: [],
    },
  ];
}

export function createInitialState(): CoucouState {
  return {
    mode: 'expanded',
    view: 'overview',
    tasks: createInitialTasks(),
    focusId: 'integration_claude',
    stateOverride: null,
    outfit: 'auto',
    pendingApproval: null,
    pendingQuestion: null,
    activeDiffId: null,
    diffs: { [DEMO_LOGIN_DIFF.id]: DEMO_LOGIN_DIFF },
    attachedContext: null,
    uploadedFileName: 'brief-client.pdf',
    uploadProgress: 0,
    noteTitle: '',
    noteSubtitle: '',
    chatMessages: [],
    coucoudoro: {
      phase: 'work',
      running: false,
      remainingSec: 25 * 60,
      workMinutes: 25,
      restMinutes: 5,
      completedPomodoros: 2,
    },
    slapTimestamps: [],
    soundEnabled: true,
    volume: 0.65,
    demoRunning: false,
    integrations: INITIAL_INTEGRATIONS,
  };
}

export function getFocusedTask(state: CoucouState): AgentTask | null {
  if (!state.focusId) return state.tasks[0] ?? null;
  return state.tasks.find((t) => t.id === state.focusId) ?? state.tasks[0] ?? null;
}

export function getEffectiveBotState(state: CoucouState): BotState {
  if (state.stateOverride) return state.stateOverride;
  if (state.view === 'approval' && state.pendingApproval) return 'approval';
  if (state.view === 'question' && state.pendingQuestion) return 'question';
  if (state.view === 'searching') return 'searching';
  if (state.view === 'confused') return 'dizzy';
  const focused = getFocusedTask(state);
  return focused ? focused.state : 'idle';
}

export function triggerApprovalRequest(
  state: CoucouState,
  req: ApprovalRequest
): CoucouState {
  const tasks = state.tasks.map((t) =>
    t.id === req.pillId ? { ...t, state: 'approval' as BotState } : t
  );
  return {
    ...state,
    tasks,
    focusId: req.pillId,
    pendingApproval: req,
    mode: 'expanded',
    view: 'approval',
    stateOverride: null,
  };
}

export function resolveApprovalDecision(
  state: CoucouState,
  decision: 'allow' | 'always' | 'deny'
): CoucouState {
  const pending = state.pendingApproval;
  if (!pending) return state;
  const nextBotState: BotState = decision === 'deny' ? 'thinking' : 'working';
  const tasks = state.tasks.map((t) =>
    t.id === pending.pillId
      ? {
          ...t,
          state: nextBotState,
          finalLine:
            decision === 'deny'
              ? `Command "${pending.command}" denied by user.`
              : undefined,
        }
      : t
  );
  return {
    ...state,
    tasks,
    pendingApproval: null,
    view: 'overview',
    mode: 'expanded',
  };
}

export function triggerQuestionRequest(
  state: CoucouState,
  q: AskQuestion
): CoucouState {
  const tasks = state.tasks.map((t) =>
    t.id === q.pillId ? { ...t, state: 'question' as BotState } : t
  );
  return {
    ...state,
    tasks,
    focusId: q.pillId,
    pendingQuestion: q,
    mode: 'expanded',
    view: 'question',
    stateOverride: null,
  };
}

export function resolveQuestionAnswer(state: CoucouState, answer: string): CoucouState {
  const pending = state.pendingQuestion;
  if (!pending) return state;
  const tasks = state.tasks.map((t) =>
    t.id === pending.pillId
      ? {
          ...t,
          state: 'working' as BotState,
          steps: [
            ...t.steps,
            { id: `ans_${Date.now()}`, label: `Answered: ${answer}`, icon: 'cmd' as const },
          ],
          stepIndex: t.steps.length,
        }
      : t
  );
  return {
    ...state,
    tasks,
    pendingQuestion: null,
    view: 'overview',
    mode: 'expanded',
  };
}

export function registerMochiSlap(
  state: CoucouState,
  nowMs: number
): { nextState: CoucouState; becameDizzy: boolean } {
  const recent = state.slapTimestamps.filter((ts) => nowMs - ts < 1700);
  recent.push(nowMs);
  if (recent.length >= 3) {
    return {
      becameDizzy: true,
      nextState: {
        ...state,
        slapTimestamps: [],
        stateOverride: 'dizzy',
        mode: 'expanded',
        view: 'confused',
      },
    };
  }
  return {
    becameDizzy: false,
    nextState: {
      ...state,
      slapTimestamps: recent,
    },
  };
}

export function tickCoucoudoro(timer: CoucoudoroState): {
  next: CoucoudoroState;
  phaseChanged: boolean;
} {
  if (!timer.running) return { next: timer, phaseChanged: false };
  if (timer.remainingSec > 1) {
    return {
      next: { ...timer, remainingSec: timer.remainingSec - 1 },
      phaseChanged: false,
    };
  }
  // Transition phase
  if (timer.phase === 'work') {
    return {
      phaseChanged: true,
      next: {
        ...timer,
        phase: 'rest',
        remainingSec: timer.restMinutes * 60,
        completedPomodoros: timer.completedPomodoros + 1,
      },
    };
  }
  return {
    phaseChanged: true,
    next: {
      ...timer,
      phase: 'work',
      remainingSec: timer.workMinutes * 60,
    },
  };
}

export function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatCents(cents: number, currency = 'EUR'): string {
  const value = (cents / 100).toFixed(2);
  return currency === 'EUR' ? `€${value}` : `$${value}`;
}

export function buildSimulatedAssistantReply(
  prompt: string,
  ctx: AttachedContext | null
): string {
  const lower = prompt.toLowerCase();
  if (ctx?.type === 'window') {
    return `Reviewed ${ctx.label}. Top matches under €90/night:\n• Príncipe Real, calme — €79/night\n• Alfama, vue sur le Tage — €84/night\n• Graça, terrasse — €88/night`;
  }
  if (ctx?.type === 'file') {
    return `Summary of ${ctx.label}:\n• Deliverable: Landing page + 3 visual concepts\n• Deadline: Friday, Oct 3\n• Budget: €1,800 excl. tax`;
  }
  if (lower.includes('login') || lower.includes('diff') || lower.includes('change')) {
    return `In LoginForm.tsx (+10 -3), handleSubmit was wrapped in useCallback with try/catch/finally error handling and checks result.error before navigating to /dashboard.`;
  }
  if (lower.includes('stripe') || lower.includes('revenue') || lower.includes('sales')) {
    return `Your Stripe balance is €1,247.50. Latest 3 payments succeeded (€49 Pro monthly, €99 Pro annual, €29 Starter).`;
  }
  return `Got it — Mochi checked your active workspace (my-app · Claude Code, 23 tests passing, 2 open PRs). Let me know if you want to inspect LoginForm.tsx or run another check.`;
}
