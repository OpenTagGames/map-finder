/* "Choose exactly": two-sided sliders, the chips of what was chosen, and their place in the address. Loaded after the first view. */
const add = (to, tag, more = {}) => to.appendChild(Object.assign(document.createElement(tag), more)), num = (v) => v.toLocaleString('en');
const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, COUNT = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30, 40];
/* name in the address: [title, where the fact is, the steps of the slider, unit, how a step is written]. The first step means no lower end, the last one no upper end */
export const FIELDS = {
  size: ['Size', 'floor', [0, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1500, 2000, 3000], 'tiles of floor'],
  way: ['Way between the flags', 'flag_steps', [1, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 90], 'steps'],
  narrow: ['Narrowest place', 'narrowest', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'tiles'],
  boosts: ['Boosts', 'boosts', COUNT], spikes: ['Spikes', 'spikes', [...COUNT, 60, 100]], portals: ['Portals', 'portals', COUNT],
  gates: ['Gates', 'gates', [...COUNT, 60, 100], 'tiles'], bombs: ['Bombs', 'bombs', COUNT.slice(0, -2)], powerups: ['Power-ups', 'powerups', COUNT.slice(0, 9)],
  matches: ['Matches', 'm_n', [30, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 2500], ''],
  captures: ['Captures a match', 'm_caps', [3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8], ''],
  length: ['Length of a match', 'm_len', [180, 200, 220, 240, 260, 280, 300, 320, 340, 360], 'minutes', time],
};
const SYMMETRY = { none: 'Not symmetric', turn: 'Half turn', sides: 'Left and right', top: 'Top and bottom' }, FLAG = { two: 'Two flags', neutral: 'Neutral flag' };
const ranges = {}, symmetry = new Set(); let flag = '', numbers = false, D = null, tests = [], rows = [], changed = () => {}, moved = () => {};
const last = (k) => FIELDS[k][2].length - 1, open = (k) => !ranges[k] || (ranges[k][0] === 0 && ranges[k][1] === last(k));
/* "Boosts: 4 to 10", "Size: up to 500 tiles of floor", "Way between the flags: 40 steps or more" */
function words(k) {
  const [title, , steps, unit = '', write = num] = FIELDS[k], u = unit && ` ${unit}`;
  if (open(k)) return `${title}: any`;
  const [a, b] = ranges[k], lo = write(steps[a]), hi = write(steps[b]);
  return `${title}: ${b === last(k) ? `${lo}${u} or more` : a === b ? (steps[a] ? `${lo}${u}` : 'none') : a === 0 && steps[0] !== 0 ? `up to ${hi}${u}` : `${lo} to ${hi}${u}`}`;
}
function settle() {
  tests = [];
  for (const k of Object.keys(FIELDS)) if (!open(k)) {
    const v = D[FIELDS[k][1]], s = FIELDS[k][2], [a, b] = ranges[k], lo = a ? s[a] : -Infinity, hi = b === last(k) ? Infinity : s[b], zero = s[0] > 0;
    /* 0 means "no way between the flags" for some facts; a map without match numbers has NaN, which fits no range */
    tests.push((i) => v[i] >= lo && v[i] <= hi && !(zero && !v[i]));
  }
  if (symmetry.size) { const want = Object.keys(SYMMETRY).map((s) => symmetry.has(s)); tests.push((i) => want[D.symmetry[i]]); }
  if (flag) tests.push((i) => D.nf[i] === +(flag === 'neutral'));
  if (numbers) tests.push((i) => D.m_n[i] > 0);
}
export const fits = (i) => tests.every((t) => t(i));
export const withNumbers = () => numbers;
export function setNumbers(on) { numbers = on; settle(); show(); }
/* the facts that were chosen, so the cards can name them */
export const chosen = () => Object.keys(FIELDS).filter((k) => !open(k));
export function clear() { for (const k of Object.keys(ranges)) delete ranges[k]; symmetry.clear(); flag = ''; numbers = false; settle(); show(); }
export function chips(box) {
  const chip = (text, away) => { const b = add(box, 'button', { textContent: `${text} ×` }); b.setAttribute('aria-label', `Take away: ${text}`); b.onclick = () => { away(); settle(); show(); changed(); }; };
  for (const k of chosen()) chip(words(k), () => delete ranges[k]);
  if (symmetry.size) chip(`Symmetry: ${[...symmetry].map((s) => SYMMETRY[s].toLowerCase()).join(' or ')}`, () => symmetry.clear());
  if (flag) chip(FLAG[flag], () => { flag = ''; });
  if (numbers) chip('Maps with match numbers', () => { numbers = false; });
}
export function write(to) {
  for (const k of chosen()) { const [a, b] = ranges[k], s = FIELDS[k][2]; to.set(k, `${a ? s[a] : ''}-${b === last(k) ? '' : s[b]}`); }
  if (symmetry.size) to.set('symmetry', [...symmetry].join('.'));
  if (flag) to.set('flag', flag);
  if (numbers) to.set('numbers', '1');
}
export function read(from) {
  for (const k of Object.keys(ranges)) delete ranges[k];
  for (const k of Object.keys(FIELDS)) {
    const m = /^([\d.]*)-([\d.]*)$/.exec(from.get(k) ?? ''); if (!m) continue;
    const s = FIELDS[k][2], near = (v) => s.reduce((best, x, j) => (Math.abs(x - v) < Math.abs(s[best] - v) ? j : best), 0);
    const a = m[1] ? near(+m[1]) : 0, b = m[2] ? near(+m[2]) : last(k);
    ranges[k] = [Math.min(a, b), Math.max(a, b)];
  }
  symmetry.clear(); for (const s of (from.get('symmetry') ?? '').split('.')) if (Object.hasOwn(SYMMETRY, s)) symmetry.add(s);
  flag = Object.hasOwn(FLAG, from.get('flag') ?? '') ? from.get('flag') : ''; numbers = from.get('numbers') === '1';
  settle(); show();
  return chosen().length > 0 || symmetry.size > 0 || flag !== '' || numbers;
}
const show = () => { for (const r of rows) r(); };
function slider(to, k) {
  const box = add(to, 'div', { className: 'range' }), said = add(box, 'span'), track = add(box, 'div', { className: 'track' }), bar = add(track, 'i');
  const [low, high] = ['from', 'to'].map((end) => { const r = add(track, 'input', { type: 'range', min: 0, max: last(k), step: 1 }); r.setAttribute('aria-label', `${FIELDS[k][0]}, ${end}`); r.dataset.field = k; return r; });
  const see = () => {
    const [a, b] = ranges[k] ?? [0, last(k)]; low.value = a; high.value = b; said.textContent = words(k); box.classList.toggle('set', !open(k));
    const [, , s, unit = '', write = num] = FIELDS[k]; low.setAttribute('aria-valuetext', a ? `${write(s[a])} ${unit}` : 'no lower end'); high.setAttribute('aria-valuetext', b < last(k) ? `${write(s[b])} ${unit}` : 'no upper end');
    bar.style.left = `${(100 * a) / last(k)}%`; bar.style.right = `${100 - (100 * b) / last(k)}%`; low.style.zIndex = a > last(k) / 2 ? 2 : 1; high.style.zIndex = a > last(k) / 2 ? 1 : 2;
  };
  low.oninput = () => { const b = +high.value; ranges[k] = [Math.min(+low.value, b), b]; settle(); see(); moved(); };
  high.oninput = () => { const a = +low.value; ranges[k] = [a, Math.max(+high.value, a)]; settle(); see(); moved(); };
  low.onchange = high.onchange = () => changed();
  rows.push(see);
}
function pick(to, title, all, has, press) {
  const box = add(to, 'div', { className: Object.keys(all).length > 2 ? 'range wide' : 'range' }); add(box, 'span', { textContent: title }); const line = add(box, 'div', { className: 'picks' });
  for (const [k, name] of Object.entries(all)) { const b = add(line, 'button', { textContent: name, type: 'button' }); b.onclick = () => { press(k); settle(); show(); changed(); }; rows.push(() => b.setAttribute('aria-pressed', String(has(k)))); }
}
/* on.changed: draw the maps again; on.moved: only count, while a slider moves */
export function build(panel, facts, on) {
  D = facts; changed = on.changed; moved = on.moved; rows = []; settle();
  const all = Object.keys(FIELDS), first = add(panel, 'div', { className: 'ranges' });
  for (const k of all.filter((f) => !FIELDS[f][1].startsWith('m_'))) slider(first, k);
  pick(first, 'Flags', FLAG, (k) => flag === k, (k) => { flag = flag === k ? '' : k; });
  pick(first, 'Symmetry', SYMMETRY, (k) => symmetry.has(k), (k) => { if (!symmetry.delete(k)) symmetry.add(k); });
  if (D.m_any) {
    add(panel, 'h3', { textContent: 'How it was played' });
    const second = add(panel, 'div', { className: 'ranges' });
    pick(second, `${D.m_any} of all maps have match numbers`, { yes: 'Maps with match numbers' }, () => numbers, () => { numbers = !numbers; });
    for (const k of all.filter((f) => FIELDS[f][1].startsWith('m_'))) slider(second, k);
  }
  show();
}
