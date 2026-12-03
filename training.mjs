export function makeBoard(random = Math.random) {
  const board = Array.from({ length: 25 }, (_, index) => index + 1);
  for (let index = board.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [board[index], board[other]] = [board[other], board[index]];
  }
  return board;
}

export function makeRound(now) {
  return { next: 1, errors: 0, elapsedMs: 0, since: now, state: 'running' };
}

export function elapsed(round, now) {
  return round.elapsedMs + (round.state === 'running' ? now - round.since : 0);
}

export function pause(round, now) {
  if (round.state !== 'running') return;
  round.elapsedMs = elapsed(round, now);
  round.state = 'paused';
}

export function resume(round, now) {
  if (round.state !== 'paused') return;
  round.since = now;
  round.state = 'running';
}

export function selectNumber(round, number, now) {
  if (round.state !== 'running') return;
  if (number !== round.next) {
    round.errors++;
    return 'wrong';
  }
  if (number === 25) {
    round.elapsedMs = elapsed(round, now);
    round.state = 'finished';
    return 'finished';
  }
  round.next++;
  return 'correct';
}

export function localDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function recentDays(today) {
  return Array.from({ length: 7 }, (_, index) => (
    new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index, 12)
  ));
}

export function bestTime(history) {
  let best = null;
  for (const { errors, durationMs } of history) {
    if (errors === 0 && (best === null || durationMs < best)) best = durationMs;
  }
  return best;
}

export function roundTimeDifference(currentMs, previousMs) {
  return (Math.floor(currentMs / 100) - Math.floor(previousMs / 100)) / 10;
}
