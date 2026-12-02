import test from 'node:test';
import assert from 'node:assert/strict';
import { easterDate, resolveOutfit, seasonalOutfit } from './wardrobe';
import { computeLineDiff, DEMO_LOGIN_DIFF } from './diffEngine';
import {
  createInitialState,
  formatCents,
  formatTimer,
  registerMochiSlap,
  resolveApprovalDecision,
  resolveQuestionAnswer,
  tickCoucoudoro,
  triggerApprovalRequest,
  triggerQuestionRequest,
} from './coucouLogic';

test('wardrobe seasonal resolution follows Coucou priority rules', () => {
  // Dec 31 & Jan 1 -> partyHat
  assert.equal(seasonalOutfit(new Date(2026, 11, 31)), 'partyHat');
  assert.equal(seasonalOutfit(new Date(2026, 0, 2)), 'partyHat');
  // Dec 15 -> santaHat
  assert.equal(seasonalOutfit(new Date(2026, 11, 15)), 'santaHat');
  // Oct 31 & Nov 1 -> witchHat
  assert.equal(seasonalOutfit(new Date(2026, 9, 31)), 'witchHat');
  assert.equal(seasonalOutfit(new Date(2026, 10, 1)), 'witchHat');
  // Easter 2026 is April 5 -> April 4 is within [-2, +1] -> bunnyEars
  assert.deepEqual(easterDate(2026), { month: 4, day: 5 });
  assert.equal(seasonalOutfit(new Date(2026, 3, 4)), 'bunnyEars');
  // Summer July 15 -> sunglasses
  assert.equal(seasonalOutfit(new Date(2026, 6, 15)), 'sunglasses');
  // March 10 -> none
  assert.equal(seasonalOutfit(new Date(2026, 2, 10)), 'none');
  // Explicit selection overrides auto
  assert.equal(resolveOutfit('crown', new Date(2026, 11, 25)), 'crown');
});

test('LCS diff engine accurately computes LoginForm additions and removals', () => {
  assert.equal(DEMO_LOGIN_DIFF.name, 'LoginForm.tsx');
  assert.equal(DEMO_LOGIN_DIFF.hunks.length, 1);
  assert.ok(DEMO_LOGIN_DIFF.added > 5);
  assert.ok(DEMO_LOGIN_DIFF.removed >= 2);

  const simple = computeLineDiff('a\nb\nc\n', 'a\nx\nc\nd\n', 'src/foo.ts', 9);
  assert.equal(simple.name, 'foo.ts');
  assert.equal(simple.added, 2);
  assert.equal(simple.removed, 1);
});

test('approval and question state transitions update focused task cleanly', () => {
  const s0 = createInitialState();
  const s1 = triggerApprovalRequest(s0, {
    id: 'apr_1',
    pillId: 'integration_claude',
    tool: 'Bash',
    command: 'npm test',
  });
  assert.equal(s1.view, 'approval');
  assert.equal(s1.pendingApproval?.command, 'npm test');
  assert.equal(s1.tasks[0].state, 'approval');

  const s2 = resolveApprovalDecision(s1, 'allow');
  assert.equal(s2.view, 'overview');
  assert.equal(s2.pendingApproval, null);
  assert.equal(s2.tasks[0].state, 'working');

  const s3 = triggerQuestionRequest(s2, {
    id: 'q_1',
    pillId: 'integration_claude',
    header: 'Reporter',
    question: 'Which test reporter format?',
    options: [
      { label: 'Verbose', description: 'Full output' },
      { label: 'Dot', description: 'Minimal' },
    ],
  });
  assert.equal(s3.view, 'question');
  const s4 = resolveQuestionAnswer(s3, 'Verbose');
  assert.equal(s4.view, 'overview');
  assert.equal(s4.pendingQuestion, null);
  assert.ok(s4.tasks[0].steps.some((st) => st.label.includes('Verbose')));
});

test('three rapid slaps trigger dizzy confused state', () => {
  const s0 = createInitialState();
  const r1 = registerMochiSlap(s0, 1000);
  assert.equal(r1.becameDizzy, false);
  const r2 = registerMochiSlap(r1.nextState, 1400);
  assert.equal(r2.becameDizzy, false);
  const r3 = registerMochiSlap(r2.nextState, 1800);
  assert.equal(r3.becameDizzy, true);
  assert.equal(r3.nextState.view, 'confused');
  assert.equal(r3.nextState.stateOverride, 'dizzy');
});

test('Coucoudoro timer ticks down and transitions work -> rest -> work', () => {
  const base = createInitialState().coucoudoro;
  const workEnd = tickCoucoudoro({ ...base, running: true, remainingSec: 1 });
  assert.equal(workEnd.phaseChanged, true);
  assert.equal(workEnd.next.phase, 'rest');
  assert.equal(workEnd.next.remainingSec, 5 * 60);
  assert.equal(workEnd.next.completedPomodoros, base.completedPomodoros + 1);

  assert.equal(formatTimer(125), '02:05');
  assert.equal(formatCents(124750, 'EUR'), '€1247.50');
});
