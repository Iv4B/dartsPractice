import { rings, numbers, points, checkout, routes, checkoutTargets, scoringTargets } from './darts.mjs';
import { drawCheckoutChart, checkoutSeries, dateLabel } from './progress.js';
import { readHistory, protect, unlock, saveHistory } from './storage.js';

const byId = id => document.getElementById(id);
const show = (id, visible) => { byId(id).hidden = !visible; };
const write = (id, text) => { byId(id).textContent = text; };
const limit = scoringTargets.length;
const games = {
  random: {
    title: 'Random Checkout',
    rules: 'Finish the target on a double or the bull. Count every dart you throw, including misses, then log your total.',
    targetLabel: 'Checkout',
    target: session => session.randomTarget,
  },
  scoring: {
    title: 'Pressure Ten',
    rules: 'Throw ten three-dart visits. Meet the changing score targets and see how many you can hit.',
    targetLabel: 'Visit goal',
    metricLabel: '3-dart average',
    target: session => scoringTargets[session.rounds.length],
    score: (target, visit) => points(visit) >= target ? 'Goal hit' : 'Below goal',
    metric: rounds => rounds.length ? (points(rounds.flatMap(round => round.darts)) / rounds.length).toFixed(1) : '—',
  },
  finishing: {
    title: 'Checkout Ladder',
    rules: 'Start on 61 with up to three darts per visit. Finish on a double or the bull to climb. A miss or bust moves you down.',
    targetLabel: 'Checkout',
    metricLabel: 'Checkouts',
    target: session => checkoutTargets[session.rung],
    score: (target, visit) => checkout(target, visit).result,
    metric: rounds => rounds.filter(round => round.result === 'Checkout').length,
  },
};

function randomTarget(previous) {
  const available = checkoutTargets.filter(target => target !== previous);
  return available[Math.floor(Math.random() * available.length)];
}

function newSession() {
  return { id: crypto.randomUUID(), rounds: [], visit: [], rung: checkoutTargets.indexOf(61), randomTarget: randomTarget(), feedback: '' };
}

function newSessions() {
  return Object.fromEntries(Object.keys(games).map(game => [game, newSession()]));
}

let mode = 'random';
let ring = 'S';
let sessions = newSessions();
let stored;
let results = [];
let key;
let busy = false;

try {
  stored = readHistory();
  results = stored.results ?? [];
} catch {
  write('storage-status', 'Could not load browser history.');
}

const locked = () => Boolean(stored?.ciphertext && !key);
const session = () => sessions[mode];

function renderGame() {
  const game = games[mode];
  const active = session();
  const random = mode === 'random';
  const finished = !random && active.rounds.length === limit;
  const target = game.target(active);
  for (const tab of Object.keys(games)) {
    byId(tab).setAttribute('aria-pressed', String(mode === tab));
    byId(tab).disabled = busy;
  }
  write('game-title', game.title);
  write('rules', game.rules);
  write('progress', finished ? 'Session complete' : `Visit ${active.rounds.length + 1} of ${limit}`);
  write('target-label', game.targetLabel);
  write('target', finished ? '—' : target);
  show('progress', !random);
  show('metric-box', !random);
  if (!random) {
    write('metric-label', game.metricLabel);
    write('metric', game.metric(active.rounds));
  }
  show('random-entry', random);
  show('checkout-progress', random);
  write('feedback', active.feedback);
  write('visit', active.visit.length ? active.visit.join(' · ') + `  |  ${points(active.visit)} points` : 'No darts entered');
  show('hint', mode === 'finishing' && !finished);
  if (mode === 'finishing' && !finished) write('route', routes.get(target).join(' → '));
  const ended = mode === 'finishing' && checkout(target, active.visit).result !== 'Missed checkout';
  byId('entry').disabled = busy || locked() || finished || ended || active.visit.length === 3;
  byId('undo').disabled = busy || locked() || active.visit.length === 0;
  byId('save').disabled = busy || locked() || finished || (active.visit.length !== 3 && !ended);
  show('entry', !random && !finished);
  show('visit', !random && !finished);
  show('undo', !random && !finished);
  show('save', !random && !finished);
  show('restart', finished);
  byId('restart').disabled = busy || locked();
  for (const button of byId('rings').children) {
    button.setAttribute('aria-pressed', String(button.dataset.ring === ring));
  }
}

function renderProgress() {
  const visits = checkoutSeries(results, Number(byId('checkout-range').value));
  const recent = visits.slice(-30);
  const average = recent.reduce((total, visit) => total + visit.dartCount, 0) / recent.length;
  write('chart-summary', locked() ? 'Unlock your history to see checkout progress.'
    : recent.length ? `${average.toFixed(1)} darts on average over the last ${recent.length} ${recent.length === 1 ? 'checkout' : 'checkouts'}.`
      : 'Record a checkout in this range to see it here.');
  show('checkout-chart', recent.length > 0);
  show('chart-data', recent.length > 0);
  byId('chart-attempts').replaceChildren(...recent.map(visit => {
    const item = document.createElement('li');
    item.textContent = `${dateLabel.format(new Date(visit.date))} · ${visit.target} checkout · ${visit.dartCount} ${visit.dartCount === 1 ? 'dart' : 'darts'}`;
    return item;
  }));
  if (recent.length) drawCheckoutChart(byId('checkout-chart'), recent);
}

function render() {
  renderGame();
  show('unlock', locked());
  show('lock', Boolean(key));
  show('protect', Boolean(stored && !stored.ciphertext));
  byId('lock').disabled = busy;
  for (const field of document.querySelectorAll('form button, form input')) field.disabled = busy;
  for (const field of byId('random-entry').elements) field.disabled = busy || locked();
  byId('export').disabled = busy || locked() || !results.length;
  write('history-summary', locked() ? 'Unlock your history to record or view results.'
    : `${results.length} saved ${results.length === 1 ? 'visit' : 'visits'} in this browser.`);
  const items = results.slice(-8).reverse().map(round => {
    const item = document.createElement('li');
    item.textContent = round.mode === 'random'
      ? `Random Checkout · ${round.target} in ${round.dartCount} ${round.dartCount === 1 ? 'dart' : 'darts'}`
      : `${games[round.mode].title} · ${round.darts.join(' / ')} · ${round.points} pts · ${round.result} (target ${round.target})`;
    return item;
  });
  byId('history').replaceChildren(...items);
  if (mode === 'random') renderProgress();
}

function button(parent, label, action) {
  const element = document.createElement('button');
  element.textContent = label;
  element.addEventListener('click', action);
  byId(parent).append(element);
  return element;
}

function recordDart(dart) {
  if (byId('entry').disabled) return;
  session().visit.push(dart);
  ring = 'S';
  renderGame();
  if (byId('entry').disabled) byId('save').focus();
}

for (const [index, label] of ['Single', 'Double', 'Triple'].entries()) {
  const choice = rings[index];
  button('rings', label, () => { ring = choice; renderGame(); }).dataset.ring = choice;
}
for (const number of numbers) button('board', number, () => recordDart(ring + number));
for (const dart of ['25', 'Bull', 'Miss']) button('extras', dart, () => recordDart(dart));

for (const tab of Object.keys(games)) {
  byId(tab).addEventListener('click', () => {
    mode = tab;
    ring = 'S';
    byId('hint').open = false;
    render();
  });
}

byId('undo').addEventListener('click', () => {
  session().visit.pop();
  renderGame();
});
byId('restart').addEventListener('click', () => {
  sessions[mode] = newSession();
  renderGame();
});

async function persist(action, failure) {
  busy = true;
  render();
  try {
    await action();
    write('storage-status', '');
  } catch (error) {
    write('storage-status', error.message.startsWith('History changed') ? error.message : failure);
  } finally {
    busy = false;
    render();
  }
}

async function appendRound(round) {
  const nextResults = [...results, round];
  if (!stored) throw new Error('History unavailable');
  stored = await saveHistory(nextResults, key, stored);
  results = nextResults;
}

byId('checkout-range').addEventListener('change', renderProgress);
byId('checkout-range').value = String(Math.min(3, Math.floor((sessions.random.randomTarget - 1) / 40)));
window.addEventListener('resize', () => {
  if (mode === 'random') renderProgress();
});

byId('random-entry').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || locked()) return;
  const input = byId('dart-count');
  const dartCount = input.valueAsNumber;
  if (!Number.isSafeInteger(dartCount) || dartCount < 1) return;
  const active = session();
  const target = active.randomTarget;
  await persist(async () => {
    await appendRound({ mode: 'random', date: new Date().toISOString(), target, dartCount, result: 'Checkout' });
    active.feedback = `Finished ${target} in ${dartCount} ${dartCount === 1 ? 'dart' : 'darts'}.`;
    active.randomTarget = randomTarget(target);
    input.value = '';
  }, 'Could not save this checkout. Your dart count is still here.');
  input.focus();
});

byId('save').addEventListener('click', () => persist(async () => {
  const active = session();
  const game = games[mode];
  const target = game.target(active);
  const visit = active.visit.slice();
  const result = game.score(target, visit);
  const round = {
    sessionId: active.id, mode, visit: active.rounds.length + 1,
    date: new Date().toISOString(), target, darts: visit, points: points(visit), result,
  };
  await appendRound(round);
  active.rounds.push(round);
  active.feedback = `${result} · ${round.points} points`;
  active.visit = [];
  if (mode === 'finishing') {
    active.rung = Math.max(0, Math.min(checkoutTargets.length - 1, active.rung + (result === 'Checkout' ? 1 : -1)));
  }
  byId('hint').open = false;
}, 'Could not save this visit. Your dart entries are still here.'));

byId('setup').addEventListener('submit', event => {
  event.preventDefault();
  const password = byId('new-password').value;
  if (password !== byId('confirm-password').value) {
    write('storage-status', 'The passphrases differ.');
    return;
  }
  persist(async () => {
    const protectedHistory = await protect(results, password, stored);
    stored = protectedHistory.record;
    key = protectedHistory.key;
    event.target.reset();
  }, 'Could not protect this history.');
});

byId('unlock').addEventListener('submit', event => {
  event.preventDefault();
  const password = byId('password').value;
  persist(async () => {
    const unlocked = await unlock(stored, password);
    key = unlocked.key;
    results = unlocked.results;
    event.target.reset();
  }, 'Could not unlock history. Check your passphrase.');
});

byId('lock').addEventListener('click', () => {
  key = undefined;
  results = [];
  byId('dart-count').value = '';
  sessions = newSessions();
  render();
  byId('password').focus();
});

byId('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ version: 1, results }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'darts-practice-results.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

render();
