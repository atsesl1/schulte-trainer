import { bestTime, elapsed, localDay, makeBoard, makeRound, pause, recentDays, resume, roundTimeDifference, selectNumber } from './training.mjs';

const byId = (id) => document.getElementById(id);
const historyKey = 'schulte.history.v1';
const screens = document.querySelectorAll('.screen');
const board = byId('board');
const progressLink = byId('progress-link');
const homeLink = byId('home-link');
const plural = new Intl.PluralRules('ru');
const secondsLabel = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' });
const weekdayLabel = new Intl.DateTimeFormat('ru', { weekday: 'short' });

let screen = 'home';
let round;
let timerId;
let feedbackId;
let feedbackCell;
let storageAvailable = true;
let history = [];

function storageUnavailable() {
  storageAvailable = false;
  byId('storage-notice').hidden = false;
}

function readHistory() {
  if (!storageAvailable) return;
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    if (!Array.isArray(saved)) throw new TypeError('Invalid history');
    history = saved.filter((entry) => (
      typeof entry?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.day)
      && !Number.isNaN(Date.parse(entry.day)) && Number.isFinite(entry.durationMs) && entry.durationMs >= 0
      && Number.isInteger(entry.errors) && entry.errors >= 0
    ));
  } catch {
    storageUnavailable();
  }
}

function saveResult(result) {
  readHistory();
  const previous = history[0];
  history.unshift(result);
  if (!storageAvailable) return previous;
  try {
    localStorage.setItem(historyKey, JSON.stringify(history));
  } catch {
    storageUnavailable();
  }
  return previous;
}

function roundCount(count) {
  const noun = { one: 'раунд', few: 'раунда', many: 'раундов', other: 'раунда' };
  return `${count} ${noun[plural.select(count)]}`;
}

function formatTime(ms, precise = false) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const clock = `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  return precise ? `${clock},${Math.floor(ms / 100) % 10}` : clock;
}

function renderComparison(currentMs, previous) {
  byId('previous-round').hidden = !previous;
  byId('previous-round-time').textContent = previous ? formatTime(previous.durationMs, true) : '';
  const comparison = byId('round-comparison');
  if (!previous) {
    comparison.textContent = 'Сравнение появится после следующего раунда.';
    return;
  }
  const difference = roundTimeDifference(currentMs, previous.durationMs);
  const seconds = secondsLabel.format(Math.abs(difference));
  comparison.textContent = difference === 0
    ? 'То же время'
    : `На ${seconds} с ${difference < 0 ? 'быстрее' : 'медленнее'}`;
}

function renderHome() {
  const today = localDay(new Date());
  byId('today-count').textContent = roundCount(history.filter((entry) => entry.day === today).length);
}

function renderProgress() {
  const best = bestTime(history);
  byId('best-time').textContent = best === null ? '—' : formatTime(best, true);
  const today = new Date();
  const datesWithTraining = new Set(history.map((entry) => entry.day));

  const week = recentDays(today).map((date) => {
    const day = localDay(date);
    const item = document.createElement('li');
    const trained = datesWithTraining.has(day);
    const label = `${dateLabel.format(date)}, ${trained ? 'есть тренировка' : 'без тренировки'}`;
    item.className = 'week-day';
    item.classList.toggle('did-train', trained);
    item.classList.toggle('is-today', day === localDay(today));
    item.title = label;
    item.innerHTML = '<span class="day-mark" aria-hidden="true"></span><span aria-hidden="true"></span><span class="visually-hidden"></span>';
    item.children[1].textContent = weekdayLabel.format(date);
    item.children[2].textContent = label;
    return item;
  });
  byId('week').replaceChildren(...week);

  const rows = document.createDocumentFragment();
  for (const entry of history) {
    const row = document.createElement('li');
    row.className = 'history-row';
    row.innerHTML = '<time></time><strong></strong><span></span>';
    row.children[0].dateTime = entry.day;
    row.children[0].textContent = dateLabel.format(new Date(`${entry.day}T12:00:00`));
    row.children[1].textContent = formatTime(entry.durationMs, true);
    row.children[2].textContent = `Ошибки · ${entry.errors}`;
    rows.append(row);
  }
  byId('history-list').replaceChildren(rows);
  byId('empty-history').hidden = history.length > 0;
}

function show(id, focus = true) {
  screen = id;
  if (id === 'home' || id === 'progress') readHistory();
  if (id === 'home') renderHome();
  if (id === 'progress') renderProgress();
  for (const section of screens) section.hidden = section.id !== id;
  homeLink.disabled = id === 'training';
  progressLink.hidden = id === 'training';
  progressLink.setAttribute('aria-pressed', String(id === 'progress'));
  if (focus) {
    byId(`${id}-title`).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function updateTimer() {
  const timer = byId('timer');
  const text = formatTime(elapsed(round, performance.now()));
  if (timer.textContent !== text) timer.textContent = text;
}

function clearFeedback() {
  clearTimeout(feedbackId);
  feedbackCell?.classList.remove('is-correct', 'is-error');
  feedbackCell = null;
}

function startRound() {
  clearFeedback();
  const cells = makeBoard().map((number, index) => {
    const cell = document.createElement('button');
    const label = document.createElement('span');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.number = number;
    if (index === 12) cell.classList.add('is-center');
    label.textContent = number;
    cell.append(label);
    return cell;
  });
  board.replaceChildren(...cells);
  byId('pause-card').hidden = true;
  board.hidden = false;
  byId('next').textContent = '1';
  byId('errors').textContent = '0';
  byId('timer').textContent = '0:00';
  show('training');
  round = makeRound(performance.now());
  timerId = setInterval(updateTimer, 200);
}

function pauseRound() {
  if (screen !== 'training' || round?.state !== 'running') return;
  pause(round, performance.now());
  clearInterval(timerId);
  clearFeedback();
  updateTimer();
  board.hidden = true;
  byId('pause-card').hidden = false;
}

function resumeRound() {
  if (round?.state !== 'paused') return;
  resume(round, performance.now());
  byId('pause-card').hidden = true;
  board.hidden = false;
  byId('training-title').focus({ preventScroll: true });
  timerId = setInterval(updateTimer, 200);
}

board.addEventListener('click', (event) => {
  const cell = event.target.closest('button[data-number]');
  if (!cell || !round) return;
  const outcome = selectNumber(round, Number(cell.dataset.number), performance.now());
  if (!outcome) return;
  clearFeedback();

  if (outcome === 'finished') {
    clearInterval(timerId);
    const result = { day: localDay(new Date()), durationMs: round.elapsedMs, errors: round.errors };
    const previous = saveResult(result);
    byId('result-time').textContent = formatTime(result.durationMs, true);
    byId('result-errors').textContent = result.errors;
    renderComparison(result.durationMs, previous);
    show('result');
    return;
  }

  if (outcome === 'wrong') byId('errors').textContent = round.errors;
  else byId('next').textContent = round.next;
  cell.classList.add(outcome === 'wrong' ? 'is-error' : 'is-correct');
  feedbackCell = cell;
  feedbackId = setTimeout(clearFeedback, 280);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseRound();
  else if (screen === 'training' && round?.state === 'paused') byId('pause-title').focus({ preventScroll: true });
  else if (screen === 'home' || screen === 'progress') show(screen, false);
});
window.addEventListener('pagehide', pauseRound);

byId('start').addEventListener('click', startRound);
byId('again').addEventListener('click', startRound);
byId('resume').addEventListener('click', resumeRound);
byId('exit').addEventListener('click', () => {
  clearInterval(timerId);
  clearFeedback();
  round = undefined;
  show('home');
});
byId('result-home').addEventListener('click', () => show('home'));
homeLink.addEventListener('click', () => show('home'));
progressLink.addEventListener('click', () => show(screen === 'progress' ? 'home' : 'progress'));

show('home', false);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('Offline setup failed:', error));
}
