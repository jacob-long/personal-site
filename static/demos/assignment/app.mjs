import { YEARS, createParticipants, freshSeed, seededRandom, assign, summarize, difference } from './engine.mjs?v=20261006-1';

const $ = id => document.getElementById(id);
const roster = createParticipants();
const rng = seededRandom(freshSeed());
const yearColors = ['#176d77', '#bb713c', '#4e6fa8', '#8a609c'];
const seriesColors = ['#176d77', '#a14c27', '#596eae', '#8a5791'];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const state = { total: 40, conditions: 2, trait: 'year', category: 0, current: null, setups: [], busy: false, stop: false, series: 0 };
let currentSummary, resizeFrame, pointLocations = new Map();
const formatN = n => n.toLocaleString('en-US');
const letter = i => String.fromCharCode(65 + i);
const people = () => roster.slice(0, state.total);
const activeKey = () => `${state.total}-${state.conditions}`;
const metricKey = () => `${state.trait}-${state.category}`;
const metricLabel = () => state.trait === 'year' ? `${YEARS[state.category]} students` : state.trait === 'minutes' ? 'Social-media minutes / day' : 'Initial AI trust / 10';
const unit = () => state.trait === 'year' ? 'percentage points' : state.trait === 'minutes' ? 'min/day' : 'points';
const statText = value => state.trait === 'year' ? `${value.toFixed(1)}%` : `${value.toFixed(1)}`;
const signed = value => `${value > .00001 ? '+' : value < -.00001 ? '−' : ''}${Math.abs(value).toFixed(1)}`;

function colorFor(person) {
  if (state.trait === 'year') return yearColors[person.year];
  const t = state.trait === 'minutes' ? person.minutes / 360 : person.trust / 10;
  const low = [170, 215, 209], high = [16, 64, 88];
  return `rgb(${low.map((v, i) => Math.round(v + (high[i] - v) * t)).join(',')})`;
}

function canvasContext(canvas) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function cloudPoints(indices, width, height) {
  if (!indices.length || !width || !height) return [];
  const columns = Math.max(1, Math.ceil(Math.sqrt(indices.length * width / height)));
  const rows = Math.ceil(indices.length / columns);
  const cell = Math.min((width - 8) / columns, (height - 8) / rows, 15);
  const actualWidth = columns * cell, actualHeight = rows * cell;
  return indices.map((id, i) => ({ id, x: (width - actualWidth) / 2 + (i % columns + .5) * cell, y: (height - actualHeight) / 2 + (Math.floor(i / columns) + .5) * cell, r: Math.min(4.6, cell * .35) }));
}

function drawCloud(canvas, indices, caption) {
  const { ctx, width, height } = canvasContext(canvas);
  const points = cloudPoints(indices, width, height);
  for (const p of points) {
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fillStyle = colorFor(roster[p.id]); ctx.fill();
  }
  canvas.setAttribute('aria-label', caption);
  return points;
}

function renderLegend() {
  if (state.trait === 'year') {
    $('legend').innerHTML = YEARS.map((year, i) => `<span><i style="background:${yearColors[i]}"></i>${year}</span>`).join('');
  } else {
    const labels = state.trait === 'minutes' ? ['0 min', '180 min', '360 min'] : ['0 · no trust', '5', '10 · complete trust'];
    $('legend').innerHTML = labels.map((label, i) => `<span><i style="background:${colorFor({ minutes: i * 180, trust: i * 5 })}"></i>${label}</span>`).join('');
  }
}

function renderGroups() {
  const element = $('groups');
  element.classList.toggle('many', state.conditions > 2);
  if (element.children.length !== state.conditions) {
    element.innerHTML = Array.from({ length: state.conditions }, (_, i) => `<section class="condition" aria-labelledby="condition-${i}"><div class="condition-title"><h3 id="condition-${i}">Condition ${letter(i)}</h3><span class="headcount"></span></div><canvas class="group-cloud" role="img"></canvas><div class="value"></div><span class="metric-label"></span><p class="delta"></p></section>`).join('');
  }
  [...element.children].forEach((card, i) => {
    const group = currentSummary.groups[i];
    card.querySelector('.headcount').textContent = state.current ? `n = ${formatN(group.n)}` : `${formatN(state.total / state.conditions)} places`;
    drawCloud(card.querySelector('canvas'), group.ids, state.current ? `${group.n} participants in condition ${letter(i)}. ${metricLabel()}: ${statText(group.mean)}.` : `Condition ${letter(i)} is awaiting assignment.`);
    card.querySelector('.value').textContent = state.current ? statText(group.mean) : '—';
    card.querySelector('.metric-label').textContent = metricLabel();
    card.querySelector('.delta').textContent = state.current ? `${signed(group.mean - currentSummary.mean)} ${state.trait === 'year' ? 'pp' : state.trait === 'minutes' ? 'min' : 'pts'} vs whole sample` : 'Not assigned yet';
  });
}

function renderBoard() {
  currentSummary = summarize(people(), state.current?.assignment, state.conditions, state.trait, state.category);
  $('per-condition').textContent = formatN(state.total / state.conditions);
  $('division').textContent = `${formatN(state.total)} ÷ ${state.conditions} = ${formatN(state.total / state.conditions)}`;
  $('cohort-title').textContent = `${formatN(state.total)} recruited participants`;
  $('cohort-value').textContent = statText(currentSummary.mean);
  $('cohort-label').textContent = metricLabel();
  $('cohort-context').textContent = state.current ? 'Whole sample · reference' : 'Before assignment';
  document.querySelector('.cohort').classList.toggle('is-reference', !!state.current);
  renderLegend();
  drawCloud($('pool'), people().map((_, i) => i), `${state.total} recruited participants. One dot per person. ${metricLabel()}: ${statText(currentSummary.mean)}.`);
  renderGroups();
  $('assignment-label').textContent = state.current ? `Assignment ${state.current.number} · same ${formatN(state.total)} participants` : 'No assignment yet';
  $('bridge-label').textContent = state.current ? 'Same people, now assigned to conditions' : 'Random assignment to equal-sized groups';
  $('assign').textContent = state.current ? 'Reassign participants' : 'Assign participants';
  renderRecords();
}

function setStatus(message) { $('status').textContent = message; }

function renderRecords() {
  if (!$('participant-details').open) return;
  const count = Math.min(state.total, 100);
  $('record-note').textContent = `Showing ${count === state.total ? 'all' : 'the first'} ${count} of ${formatN(state.total)} participants. Trust is a hypothetical 0–10 rating. All traits are unchanged by assignment.`;
  $('records').innerHTML = people().slice(0, count).map((p, i) => `<tr><td>${String(p.id).padStart(4, '0')}</td><td>${YEARS[p.year]}</td><td>${p.minutes.toFixed(1)}</td><td>${p.trust.toFixed(1)}</td><td>${state.current ? letter(state.current.assignment[i]) : 'Not assigned'}</td></tr>`).join('');
}

function gapFor(setup, record) {
  const key = metricKey();
  if (!(key in record.gaps)) record.gaps[key] = difference(setup.people, record.assignment, state.trait, state.category);
  return record.gaps[key];
}

function sharedBound() {
  const values = state.setups.flatMap(s => s.records.map(r => Math.abs(gapFor(s, r))));
  const minimum = state.trait === 'year' ? 10 : state.trait === 'minutes' ? 10 : .5;
  const largest = Math.max(minimum, ...values) * 1.12;
  const order = 10 ** Math.floor(Math.log10(largest));
  return Math.ceil(largest / order * 2) * order / 2;
}

function drawDistribution(setup, row, bound) {
  const canvas = row.querySelector('.distribution');
  const { ctx, width, height } = canvasContext(canvas);
  const left = 29, right = width - 29, base = height - 27, top = 8;
  const x = value => left + (value + bound) / (bound * 2) * (right - left);
  ctx.font = '11px -apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const tick of [-bound, -bound / 2, 0, bound / 2, bound]) {
    ctx.beginPath(); ctx.moveTo(x(tick), top); ctx.lineTo(x(tick), base + 3);
    ctx.strokeStyle = tick === 0 ? '#73000a' : '#e0e5e0'; ctx.lineWidth = tick === 0 ? 1.3 : 1;
    ctx.setLineDash(tick === 0 ? [3, 3] : []); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = tick === 0 ? '#73000a' : '#59636a';
    const label = Math.round(tick * 10) / 10;
    ctx.fillText(label === 0 ? '0' : `${label > 0 ? '+' : '−'}${Math.abs(label)}`, x(tick), base + 7);
  }
  const binWidth = 12;
  const bins = new Map();
  setup.records.forEach(record => {
    const value = gapFor(setup, record);
    const bin = Math.round((x(value) - left) / binWidth);
    if (!bins.has(bin)) bins.set(bin, []);
    bins.get(bin).push({ value, record });
  });
  const maxBin = Math.max(1, ...[...bins.values()].map(b => b.length));
  const lanes = maxBin > 13 ? 3 : 1;
  const r = Math.min(4, (base - top - 6) / (Math.ceil(maxBin / lanes) * 2.3), binWidth / (lanes * 2.5));
  const points = [];
  bins.forEach((items, bin) => items.forEach((item, i) => {
    const px = left + bin * binWidth + ((i % lanes) - (lanes - 1) / 2) * r * 2.1;
    const py = base - 5 - Math.floor(i / lanes) * r * 2.3;
    ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI); ctx.fillStyle = setup.color; ctx.fill();
    if (state.current === item.record) { ctx.strokeStyle = '#242b30'; ctx.lineWidth = 1.4; ctx.stroke(); }
    points.push({ x: px, y: py, record: item.record });
  }));
  pointLocations.set(setup.key, points);
  canvas.setAttribute('aria-label', `${setup.records.length} random assignments of ${setup.total} people to ${setup.conditions} conditions. Each dot is an A minus B difference in ${unit()}. Use Inspect assignment below to inspect any dot.`);
}

function inspect(setup, record) {
  if (state.busy) return;
  state.total = setup.total; state.conditions = setup.conditions; state.current = record;
  $('total').value = state.total; $('conditions').value = state.conditions;
  renderBoard(); renderHistories(); updateDisabled();
  setStatus(`Restored assignment ${record.number}: the exact ${formatN(state.total)} participants and their original conditions.`);
}

function historyRow(setup) {
  let row = document.querySelector(`[data-setup="${setup.key}"]`);
  if (row) return row;
  row = document.createElement('section'); row.className = 'history'; row.dataset.setup = setup.key;
  row.style.setProperty('--series', setup.color);
  row.innerHTML = `<div class="history-head"><button class="history-select" aria-pressed="false"><i aria-hidden="true"></i><span></span></button><span class="summary"></span></div><canvas class="distribution" role="img"></canvas><div class="history-bottom"><span class="axis-label"></span><div class="inspect-control"><label for="inspect-${setup.key}">Inspect assignment</label><select id="inspect-${setup.key}" aria-label="Inspect an assignment of ${setup.total} participants to ${setup.conditions} conditions"></select><button class="text-button remove" aria-label="Remove comparison with ${setup.total} participants and ${setup.conditions} conditions">Remove</button></div></div>`;
  row.querySelector('.history-select').addEventListener('click', () => inspect(setup, setup.records.at(-1)));
  row.querySelector('select').addEventListener('change', event => inspect(setup, setup.records.find(r => r.number === Number(event.target.value))));
  row.querySelector('.remove').addEventListener('click', () => {
    if (state.busy) return;
    state.setups = state.setups.filter(s => s !== setup);
    if (setup.records.includes(state.current)) state.current = null;
    row.remove(); renderBoard(); renderHistories(); updateDisabled();
    setStatus('Comparison removed. The recruited participants are unchanged.');
  });
  row.querySelector('canvas').addEventListener('click', event => {
    if (state.busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const nearest = (pointLocations.get(setup.key) || []).reduce((best, point) => {
      const distance = Math.hypot(click.x - point.x, click.y - point.y);
      return !best || distance < best.distance ? { point, distance } : best;
    }, null);
    if (nearest && nearest.distance <= 22) inspect(setup, nearest.point.record);
  });
  return row;
}

function renderHistories() {
  const container = $('histories');
  container.querySelector('.empty')?.remove();
  for (const row of container.querySelectorAll('.history')) if (!state.setups.some(s => s.key === row.dataset.setup)) row.remove();
  if (!state.setups.length) {
    container.innerHTML = '<p class="empty">Assign the participants to add your first comparison.</p>';
    return;
  }
  const bound = sharedBound();
  state.setups.forEach((setup, index) => {
    const row = historyRow(setup);
    if (container.children[index] !== row) container.insertBefore(row, container.children[index] || null);
    row.querySelector('.history-select span').textContent = `${formatN(setup.total)} people · ${setup.conditions} conditions · ${formatN(setup.total / setup.conditions)} each`;
    row.querySelector('.history-select').setAttribute('aria-pressed', setup.key === activeKey());
    const average = setup.records.reduce((sum, record) => sum + Math.abs(gapFor(setup, record)), 0) / setup.records.length;
    row.querySelector('.summary').textContent = `${setup.records.length} assignment${setup.records.length === 1 ? '' : 's'} · average gap ${average.toFixed(1)} ${unit()}`;
    row.querySelector('.axis-label').textContent = `A − B · ${unit()} · ${metricLabel()}`;
    const select = row.querySelector('select');
    if (select.dataset.signature !== `${setup.records[0].number}-${setup.records.at(-1).number}-${metricKey()}`) {
      select.replaceChildren(...setup.records.map(record => new Option(`#${record.number}: ${signed(gapFor(setup, record))}`, record.number)));
      select.dataset.signature = `${setup.records[0].number}-${setup.records.at(-1).number}-${metricKey()}`;
    }
    select.value = setup.records.includes(state.current) ? state.current.number : setup.records.at(-1).number;
    drawDistribution(setup, row, bound);
  });
}

function updateDisabled() {
  for (const id of ['total', 'conditions', 'trait', 'category', 'assign', 'pace', 'reset', 'classroom']) $(id).disabled = state.busy;
  $('repeat10').disabled = state.busy || !state.current;
  $('repeat50').disabled = state.busy || !state.current;
  $('clear').disabled = state.busy || !state.setups.length;
  for (const el of $('histories').querySelectorAll('button, select')) el.disabled = state.busy;
}

function ensureSetup() {
  let setup = state.setups.find(s => s.key === activeKey());
  if (!setup) {
    if (state.setups.length >= 4) state.setups.pop();
    setup = { key: activeKey(), total: state.total, conditions: state.conditions, people: people(), records: [], next: 1, color: seriesColors[state.series++ % seriesColors.length] };
    state.setups.unshift(setup);
  }
  return setup;
}

async function animateAssignment(duration) {
  if (duration === 0 || reduceMotion.matches) return;
  const board = $('board');
  const boardRect = board.getBoundingClientRect();
  const poolRect = $('pool').getBoundingClientRect();
  const start = cloudPoints(people().map((_, i) => i), poolRect.width, poolRect.height);
  const destination = new Map();
  [...$('groups').children].forEach((card, group) => {
    const rect = card.querySelector('canvas').getBoundingClientRect();
    cloudPoints(currentSummary.groups[group].ids, rect.width, rect.height).forEach(p => destination.set(p.id, { ...p, x: p.x + rect.left - boardRect.left, y: p.y + rect.top - boardRect.top }));
  });
  const moving = start.map(p => ({ ...p, x: p.x + poolRect.left - boardRect.left, y: p.y + poolRect.top - boardRect.top, target: destination.get(p.id), color: colorFor(roster[p.id]) }));
  $('motion').style.height = `${boardRect.height}px`;
  board.classList.add('animating');
  const { ctx, width, height } = canvasContext($('motion'));
  await new Promise(resolve => {
    let started;
    const frame = time => {
      started ??= time;
      const t = Math.min(1, (time - started) / duration);
      ctx.clearRect(0, 0, width, height);
      for (const p of moving) {
        const delay = (p.id % 7) * .013;
        const progress = Math.min(1, Math.max(0, (t - delay) / (1 - delay)));
        const ease = progress < .5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
        const x = p.x + (p.target.x - p.x) * ease, y = p.y + (p.target.y - p.y) * ease;
        ctx.beginPath(); ctx.arc(x, y, p.r + (p.target.r - p.r) * ease, 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill();
      }
      if (t < 1) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });
  ctx.clearRect(0, 0, width, height);
  board.classList.remove('animating');
  $('motion').style.height = '0px';
}

async function performAssignment(repeating = false) {
  const setup = ensureSetup();
  const record = { number: setup.next++, assignment: assign(state.total, state.conditions, rng), gaps: {} };
  state.current = record;
  renderBoard();
  const pace = $('pace').value;
  const duration = pace === 'instant' ? 0 : pace === 'slow' ? (repeating ? 800 : 1400) : (repeating ? 230 : 850);
  await animateAssignment(duration);
  setup.records.push(record);
  if (setup.records.length > 200) setup.records.shift();
  renderHistories(); updateDisabled();
}

async function run(count) {
  if (state.busy) return;
  state.busy = true; state.stop = false; updateDisabled();
  $('stop').hidden = count === 1;
  let completed = 0;
  try {
    for (let i = 0; i < count; i++) {
      setStatus(count === 1 ? 'Assigning these participants without using their traits…' : `Assignment ${i + 1} of ${count}. Same ${formatN(state.total)} participants; another allocation.`);
      await performAssignment(count > 1); completed++;
      if (state.stop) break;
      // Let the page and Stop button respond even in Instant mode.
      if (count > 1) await new Promise(resolve => setTimeout(resolve, $('pace').value === 'slow' ? 180 : 30));
    }
    setStatus(`${count > 1 ? `${completed} new assignments completed. ` : ''}${formatN(state.total)} people, ${state.conditions} conditions, ${formatN(state.total / state.conditions)} in each. Traits are unchanged.`);
  } finally {
    state.busy = false; $('stop').hidden = true;
    // A window resize during an animation must not leave stale canvas sizes.
    renderBoard(); renderHistories(); updateDisabled();
  }
}

function setupChanged() {
  state.total = Number($('total').value); state.conditions = Number($('conditions').value); state.current = null;
  renderBoard(); renderHistories(); updateDisabled();
  setStatus(`${formatN(state.total)} recruited participants. Assign them to ${state.conditions} conditions of ${formatN(state.total / state.conditions)}.`);
}

function traitChanged() {
  state.trait = $('trait').value; state.category = Number($('category').value);
  $('category-field').hidden = state.trait !== 'year';
  renderBoard(); renderHistories();
  setStatus(state.current ? `Inspecting ${metricLabel().toLowerCase()} for the same assignment. No people or conditions changed.` : 'Only the displayed trait changed. The recruited participants are the same.');
}

$('total').addEventListener('change', setupChanged); $('conditions').addEventListener('change', setupChanged);
$('trait').addEventListener('change', traitChanged); $('category').addEventListener('change', traitChanged);
$('assign').addEventListener('click', () => run(1)); $('repeat10').addEventListener('click', () => run(10)); $('repeat50').addEventListener('click', () => run(50));
$('stop').addEventListener('click', () => { state.stop = true; setStatus('Stopping after the current assignment finishes.'); });
$('clear').addEventListener('click', () => {
  state.setups = []; state.current = null; renderBoard(); renderHistories(); updateDisabled(); setStatus('Comparisons cleared. Same recruited participants; the random stream continues.');
});
$('reset').addEventListener('click', () => {
  Object.assign(state, { total: 40, conditions: 2, trait: 'year', category: 0, current: null, setups: [], series: 0 });
  $('total').value = 40; $('conditions').value = 2; $('trait').value = 'year'; $('category').value = 0; $('category-field').hidden = false;
  renderBoard(); renderHistories(); updateDisabled(); setStatus('Back to 40 participants and two conditions. New assignments will use fresh randomness.');
});
$('participant-details').addEventListener('toggle', renderRecords);
$('classroom').addEventListener('click', () => {
  const on = document.body.classList.toggle('classroom'); $('classroom').setAttribute('aria-pressed', on); renderBoard(); renderHistories();
});
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => { if (!state.busy) { renderBoard(); renderHistories(); } });
}).observe(document.querySelector('.workspace'));

renderBoard(); renderHistories(); updateDisabled();
