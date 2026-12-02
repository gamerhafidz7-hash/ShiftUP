import type { DiffHunk, DiffLine, FileDiff } from './types';

function splitLines(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n');
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }
  return parts;
}

function buildDiffLines(oldLines: string[], newLines: string[]): DiffLine[] {
  const m = oldLines.length;
  const n = newLines.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const matches: Array<[number, number]> = [];
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (oldLines[i - 1] === newLines[j - 1]) {
      matches.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  matches.reverse();

  const result: DiffLine[] = [];
  let prevOld = -1;
  let prevNew = -1;

  for (const [oi, ni] of matches) {
    for (let k = prevOld + 1; k < oi; k++) {
      result.push({ kind: 'removed', text: oldLines[k], origLine: k + 1, newLine: -1 });
    }
    for (let k = prevNew + 1; k < ni; k++) {
      result.push({ kind: 'added', text: newLines[k], origLine: -1, newLine: k + 1 });
    }
    result.push({ kind: 'context', text: oldLines[oi], origLine: oi + 1, newLine: ni + 1 });
    prevOld = oi;
    prevNew = ni;
  }

  for (let k = prevOld + 1; k < m; k++) {
    result.push({ kind: 'removed', text: oldLines[k], origLine: k + 1, newLine: -1 });
  }
  for (let k = prevNew + 1; k < n; k++) {
    result.push({ kind: 'added', text: newLines[k], origLine: -1, newLine: k + 1 });
  }

  return result;
}

function buildHunks(lines: DiffLine[], context: number): DiffHunk[] {
  if (lines.length === 0) return [];
  const changedIndices: number[] = [];
  lines.forEach((line, idx) => {
    if (line.kind !== 'context') changedIndices.push(idx);
  });
  if (changedIndices.length === 0) return [];

  const ranges = changedIndices.map<[number, number]>((idx) => [
    Math.max(0, idx - context),
    Math.min(lines.length - 1, idx + context),
  ]);

  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1] + 1) {
      last[1] = Math.max(last[1], r[1]);
    } else {
      merged.push([r[0], r[1]]);
    }
  }

  return merged.map(([start, end]) => {
    const hunkLines = lines.slice(start, end + 1);
    const origStart = hunkLines.find((l) => l.origLine > 0)?.origLine ?? 1;
    const newStart = hunkLines.find((l) => l.newLine > 0)?.newLine ?? 1;
    return { origStart, newStart, lines: hunkLines };
  });
}

export function computeLineDiff(oldCode: string, newCode: string, path: string, id = 1): FileDiff {
  const oldLines = splitLines(oldCode);
  const newLines = splitLines(newCode);
  const flat = buildDiffLines(oldLines, newLines);
  const hunks = buildHunks(flat, 3);
  const added = flat.filter((l) => l.kind === 'added').length;
  const removed = flat.filter((l) => l.kind === 'removed').length;
  const name = path.split('/').pop() ?? path;
  return { id, path, name, added, removed, hunks };
}

export const DEMO_OLD_LOGIN = `const handleSubmit = async (e) => {
  e.preventDefault()
  setLoading(true)
  const result = await signIn(email, password)
  router.push('/dashboard')
  setLoading(false)
}`;

export const DEMO_NEW_LOGIN = `const handleSubmit = useCallback(async (e: FormEvent) => {
  e.preventDefault()
  setLoading(true)
  try {
    const result = await signIn(email, password)
    if (result.error) throw new Error(result.error)
    router.push('/dashboard')
  } catch (err) {
    setError((err as Error).message)
  } finally {
    setLoading(false)
  }
}, [email, password, router])`;

export const DEMO_LOGIN_DIFF = computeLineDiff(
  DEMO_OLD_LOGIN,
  DEMO_NEW_LOGIN,
  'components/LoginForm.tsx',
  1
);
