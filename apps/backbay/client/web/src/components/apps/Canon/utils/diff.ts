'use client';

export type DiffLine = { type: 'same' | 'add' | 'remove'; value: string };

export function diffLines(previous: string, next: string): DiffLine[] {
  const prevLines = previous.split('\n');
  const nextLines = next.split('\n');
  const prevLen = prevLines.length;
  const nextLen = nextLines.length;

  const dp: number[][] = Array.from({ length: prevLen + 1 }, () =>
    Array.from({ length: nextLen + 1 }, () => 0)
  );

  for (let i = 1; i <= prevLen; i += 1) {
    for (let j = 1; j <= nextLen; j += 1) {
      if (prevLines[i - 1] === nextLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = prevLen;
  let j = nextLen;

  while (i > 0 && j > 0) {
    if (prevLines[i - 1] === nextLines[j - 1]) {
      diff.push({ type: 'same', value: prevLines[i - 1] });
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      diff.push({ type: 'remove', value: prevLines[i - 1] });
      i -= 1;
    } else {
      diff.push({ type: 'add', value: nextLines[j - 1] });
      j -= 1;
    }
  }

  while (i > 0) {
    diff.push({ type: 'remove', value: prevLines[i - 1] });
    i -= 1;
  }

  while (j > 0) {
    diff.push({ type: 'add', value: nextLines[j - 1] });
    j -= 1;
  }

  return diff.reverse();
}
