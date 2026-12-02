export type BotState =
  | 'idle'
  | 'working'
  | 'finished'
  | 'error'
  | 'dizzy'
  | 'thinking'
  | 'searching'
  | 'approval'
  | 'question'
  | 'ratelimit'
  | 'sleeping';

export type BotEmote = 'love' | 'surprised' | 'proud' | 'wink' | 'yawn' | 'happy' | 'annoyed';

export type OutfitId =
  | 'auto'
  | 'none'
  | 'beanie'
  | 'santaHat'
  | 'partyHat'
  | 'crown'
  | 'witchHat'
  | 'sunglasses'
  | 'roundGlasses'
  | 'scarf'
  | 'pumpkin'
  | 'bow'
  | 'bunnyEars';

export type ResolvedOutfitId = Exclude<OutfitId, 'auto'>;

export type IslandMode = 'hidden' | 'peek' | 'compact' | 'expanded';

export type IslandView =
  | 'overview'
  | 'empty'
  | 'approval'
  | 'question'
  | 'error'
  | 'finished'
  | 'confused'
  | 'diff'
  | 'upload'
  | 'uploading'
  | 'choose'
  | 'mail'
  | 'prompt'
  | 'searching'
  | 'result'
  | 'note'
  | 'plan'
  | 'integration';

export type PillCategory = 'workspace' | 'agent' | 'service';

export interface DiffLine {
  kind: 'context' | 'added' | 'removed';
  text: string;
  origLine: number;
  newLine: number;
}

export interface DiffHunk {
  origStart: number;
  newStart: number;
  lines: DiffLine[];
}

export interface FileDiff {
  id: number;
  path: string;
  name: string;
  added: number;
  removed: number;
  hunks: DiffHunk[];
}

export interface AgentStep {
  id: string;
  label: string;
  icon: 'read' | 'cmd' | 'diff' | 'test';
  diffId?: number;
  added?: number;
  removed?: number;
}

export interface AgentTask {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  category: PillCategory;
  isIntegration: boolean;
  state: BotState;
  steps: AgentStep[];
  stepIndex: number;
  finalLine?: string;
}

export interface ApprovalRequest {
  id: string;
  pillId: string;
  tool: string;
  command: string;
}

export interface QuestionOption {
  label: string;
  description: string;
}

export interface AskQuestion {
  id: string;
  pillId: string;
  header: string;
  question: string;
  options: QuestionOption[];
}

export interface AttachedContext {
  type: 'window' | 'file';
  label: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface CoucoudoroState {
  phase: 'work' | 'rest';
  running: boolean;
  remainingSec: number;
  workMinutes: number;
  restMinutes: number;
  completedPomodoros: number;
}

export interface GitHubPR {
  id: string;
  title: string;
  repo: string;
  number: number;
  ci: 'success' | 'pending' | 'failure';
  review: 'approved' | 'pending';
}

export interface StripePayment {
  id: string;
  amountCents: number;
  currency: string;
  description: string;
  timeAgo: string;
  status: 'succeeded';
}

export interface VercelDeployment {
  id: string;
  projectName: string;
  url: string;
  state: 'READY' | 'BUILDING' | 'ERROR';
  commitMessage: string;
  branch: string;
  timeAgo: string;
}

export interface CalcomBooking {
  id: number;
  title: string;
  when: string;
  attendeeName: string;
  attendeeNotes?: string;
}

export interface N8nRun {
  id: string;
  workflow: string;
  detail: string;
  success: boolean;
  timeAgo: string;
}

export interface IntegrationSnapshot {
  github: {
    login: string;
    totalRepos: number;
    totalStars: number;
    myPRs: GitHubPR[];
    toReview: GitHubPR[];
    mainCI: 'success' | 'pending' | 'failure';
  };
  stripe: {
    balanceCents: number;
    currency: string;
    payments: StripePayment[];
  };
  vercel: {
    deployments: VercelDeployment[];
  };
  calcom: {
    bookings: CalcomBooking[];
  };
  n8n: {
    runs: N8nRun[];
  };
  planUsage: {
    fiveHourPct: number;
    fiveHourReset: string;
    sevenDayPct: number;
    sevenDayReset: string;
  };
}
