import { PACKS, sheets, record, render } from './draw.js';
import { plain, close, parse, without } from './search.js';
const $ = (id) => document.getElementById(id), add = (to, tag, more = {}) => to.appendChild(Object.assign(document.createElement(tag), more));
const PIECES = { boosts: ['boosts', 8], bombs: ['bombs', 4], spikes: ['spikes', 10], powerups: ['power-ups', 4], gates: ['gates', 4], buttons: ['buttons', 4], portals: ['portals', 4], team_tiles: ['team tiles', 4], gravity: ['gravity wells', 3] }, KEYS = Object.keys(PIECES);
const PARTS = { size: ['Size', 25], walls: ['Shape of the walls', 20], variety: ['Kinds of pieces', 20], amount: ['Number of pieces', 15], basics: ['Flags and starts', 10], symmetry: ['Symmetry', 10] };
const WEIGHT = Object.values(PARTS).map((p) => p[1]), weight = [...WEIGHT], ramp = (v, lo, hi) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
const num = (v) => v.toLocaleString('en');

/* ---------- the facts: first the dozen maps of the first screen (front.json), then all of them ---------- */
let D, N = 0, whole = false, lower = [], part, far, mean, plainNames = null, plainMakers = null;
function take(data) {
  D = data; N = D.n.length;
  lower = D.name.map((s) => s.toLowerCase()); part = new Float32Array(N * 6); far = new Float32Array(N); mean = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let kinds = 0, many = 0; for (const k of KEYS) { const v = D[k][i]; if (v) kinds++; many += Math.min(v, PIECES[k][1]); }
    const s = ramp(D.floor[i], 150, 1100), w = ramp(D.wall_shape[i], 1.15, 3.2), v = ramp(kinds, 0, 5), a = ramp(many, 0, 24);
    part.set([s, w, v, a, D.basics[i] / 10, ramp(D.match[i], 0.6, 0.95) * ramp(20 * w + 20 * v + 15 * a, 0, 25)], i * 6);
    /* how far a map lies from the ones in real public games: 0 in their middle, 1 at their edge */
    const off = Object.entries(D.played[D.nf[i] ? 'nf' : 'ctf']).map(([k, [lo, mid, hi]]) => Math.abs(D[k][i] - mid) / Math.max(1e-9, D[k][i] > mid ? hi - mid : mid - lo));
    far[i] = Math.max(...off); mean[i] = off.reduce((x, y) => x + y, 0) / off.length;
  }
}
const score = (i) => { let t = 0, all = 0; for (let k = 0; k < 6; k++) { t += weight[k] * part[i * 6 + k]; all += weight[k]; } const s = all ? (100 * t) / all : 0; return D.floor[i] < 250 ? Math.min(s, 39) : s; };
const good = (i) => score(i) - 50 * mean[i] - 200 * (far[i] > 1);
const place = (i) => (D.place ? D.place[i] : i), maker = (i) => D.authors[D.author[i]];
const called = (i) => D.name[i] || `Map ${D.n[i]}`, page = (i) => D.source + D.n[i];

/* ---------- the tiles: files of 64 maps, asked only for the maps on screen; front.bin has the first screen ---------- */
const files = new Map(), tiles = new Map(), pictures = new Map();
function load(name) {
  if (!files.has(name)) {
    const get = fetch(`data/tiles/${name}.bin`).then(async (r) => { if (!r.ok) throw new Error(r.status); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); });
    files.set(name, get); get.catch(() => files.delete(name));
  }
  return files.get(name);
}
const front = load('front').then((b) => { for (let p = 0; p < b.length;) { const i = new DataView(b.buffer).getUint32(p, true), r = record(b, p + 4); tiles.set(i, r); p = r.end; } }).catch(() => {});
async function map(at) {
  await front;
  if (!tiles.has(at)) { const k = Math.floor(at / 64), b = await load(k); for (let p = 0, j = k * 64; p < b.length; j++) { const r = record(b, p); tiles.set(j, r); p = r.end; } }
  return tiles.get(at);
}
let pack = 'blue-slate';
try { const kept = localStorage.getItem('pack'); if (kept in PACKS) pack = kept; } catch { /* no storage */ }
/* a map is drawn once for each pack and kept as a picture; one at a time, so the page stays quick */
let line = Promise.resolve();
function picture(at) {
  const id = pack, key = `${at} ${id}`;
  if (!pictures.has(key)) {
    const made = Promise.all([map(at), sheets(id)]).then(([r, s]) => (line = line.catch(() => {}).then(async () => {
      const long = Math.max(r.w, r.h), big = render(r, s, long <= 90 ? 0.5 : long <= 200 ? 0.25 : 0.125, true), k = Math.min(1, 900 / Math.max(big.width, big.height));
      const small = Object.assign(document.createElement('canvas'), { width: Math.round(big.width * k), height: Math.round(big.height * k) }), g = small.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, small.width, small.height); big.width = 0;
      return URL.createObjectURL(await new Promise((done) => small.toBlob(done, 'image/webp', 0.9)));
    })));
    pictures.set(key, made); made.catch(() => pictures.delete(key));
  }
  return pictures.get(key);
}
async function show(img) {
  const at = +img.dataset.at, id = pack;
  try { const url = await picture(at); if (id === pack) { img.src = url; await img.decode(); img.dataset.done = id; } } catch { img.alt = 'The picture did not load.'; }
}
const near = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { near.unobserve(e.target); (e.target.tagName === 'IMG' ? show : playable)(e.target); } }, { rootMargin: '200px' });
/* the picture of a map: one click shows it large here, two clicks open its page on the map site */
function framed(to, i) {
  const b = add(to, 'button', { className: 'pic', title: 'Click to see it large. Double click for its page on Fortunate Maps.' }), img = add(b, 'img', { alt: `Picture of ${called(i)}` });
  img.dataset.at = place(i); near.observe(img);
  let wait = 0; const url = page(i), n = D.n[i];
  b.onclick = (e) => { clearTimeout(wait); if (e.detail === 0) view(n); else if (e.detail === 1) wait = setTimeout(() => view(n), 260); };
  b.ondblclick = () => { clearTimeout(wait); window.open(url, '_blank', 'noopener'); };
}
/* where a map opens in a map editor, when the page names one: <meta name="open-in-editor" content="address, the map's number comes after it"> */
const EDIT = document.querySelector('meta[name="open-in-editor"]')?.content;
/* the game opens with this map; its address is made when the picture is, so a click needs no wait */
async function playable(a) { try { const at = +a.dataset.at, { address } = await import('./play.js'), url = await address(await map(at), { name: a.dataset.name, maker: a.dataset.maker, number: +a.dataset.n }); if (url) { a.href = url; a.classList.remove('wait'); } else a.textContent = 'Too large to play'; } catch { a.remove(); } }
const link = (to, i) => { const a = add(to, 'a', { className: 'edit play wait', target: '_blank', rel: 'noopener', textContent: 'Play now' }); Object.assign(a.dataset, { at: place(i), n: D.n[i], name: called(i), maker: maker(i) ?? '' }); near.observe(a); if (EDIT) add(to, 'a', { className: 'edit', target: '_blank', rel: 'noopener', href: EDIT + D.n[i], textContent: 'Open in the editor' }); return site(to, i); };
const site = (to, i) => add(to, 'a', { href: page(i), target: '_blank', rel: 'noopener', textContent: 'Map site', title: 'This map on Fortunate Maps' });
function by(to, i) { const who = maker(i); if (!who) return; add(to, 'span', { textContent: 'by ' }); add(to, 'a', { href: `#by=${encodeURIComponent(who)}`, className: 'who', textContent: who }); }
/* ---------- words for the facts: the two or three that match what was picked ---------- */
const many = (v, one, more = `${one}s`) => `${v ? num(v) : 'No'} ${v === 1 ? one : more}`;
const ONE = { boosts: 'boost', bombs: 'bomb', spikes: 'spike', powerups: 'power-up', gates: 'gate tile', buttons: 'button', portals: 'portal', team_tiles: 'team tile', gravity: 'gravity well' };
const piece = (i, k) => many(D[k][i], ONE[k], k === 'gravity' ? 'gravity wells' : `${ONE[k]}s`);
const WORDS = {
  size: (i) => `${D.floor[i] < 500 ? 'Small' : D.floor[i] < 900 ? 'Middle size' : 'Large'}: ${num(D.floor[i])} tiles of floor`,
  narrow: (i) => (D.narrowest[i] >= 12 ? '12 tiles or more at the narrowest' : D.narrowest[i] ? `${many(D.narrowest[i], 'tile')} at the narrowest` : 'No open way between the flags'),
  way: (i) => (D.flag_steps[i] ? `${many(D.flag_steps[i], 'step')} from ${D.nf[i] ? 'the flag to an end zone' : 'flag to flag'}` : 'No way between the flags'),
};
/* ---------- how a map plays: sums over public matches, from TagPro Analytics (plays.json, loaded after the first view) ---------- */
let P = null, F = null;
const FIGURES = { len: ['Length of a match', (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`], caps: ['Captures a match', (v) => v.toFixed(1)], hold: ['A flag is held for', (v) => `${v.toFixed(1)} s`], returns: ['Returns a match', (v) => num(Math.round(v))], pops: ['Pops a match', (v) => num(Math.round(v))], apart: ['Ended three or more apart', (v) => `${Math.round(100 * v)}%`] };
const TONE = { len: ['shorter matches', 'longer matches', 0.06], caps: ['fewer captures', 'more captures', 0.12], hold: ['shorter flag runs', 'longer flag runs', 0.18], returns: ['fewer returns', 'more returns', 0.12], pops: ['fewer pops', 'more pops', 0.12] };
const played = (i) => (P && D.m_n[i] > 0 ? P.map.indexOf(i) : -1);
/* what is clearly different from the average of its kind; few matches must differ more */
function tone(j) {
  const usual = P.usual[D.nf[P.map[j]] ? 'nf' : 'ctf'], n = P.n[j], out = [];
  for (const [k, [less, more, step]] of Object.entries(TONE)) { const off = (P[k][j] / usual[k] - 1) / (step * (n < 100 ? 1.7 : 1)); if (Math.abs(off) >= 1) out.push([Math.abs(off), off < 0 ? less : more]); }
  const off = (P.apart[j] - usual.apart) / Math.max(0.06, 1.64 * Math.sqrt((usual.apart * (1 - usual.apart)) / n)); if (Math.abs(off) >= 1) out.push([Math.abs(off), off < 0 ? 'fewer one-sided matches' : 'more one-sided matches']);
  return out.sort((a, b) => b[0] - a[0]).map((o) => o[1]);
}
const listed = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]);
const plays = (j, most = 9) => { const t = tone(j).slice(0, most); return t.length ? `How it plays: ${listed(t)} than the average.` : 'How it plays: much like the average.'; };
const from = (n) => `${num(n)} public matches`;
/* the one line on a card */
const brief = (j) => { const t = tone(j).filter((w) => !w.endsWith('captures')).slice(0, 2); return `${P.caps[j].toFixed(1)} captures a match, ${t.length ? `${listed(t)} than average` : 'plays like the average'}, ${num(P.n[j])} matches`; };
const say = (i, k) => (WORDS[k] ? WORDS[k](i) : piece(i, k));
const TELLS = { 'Tight lanes': ['narrow', 'size'], 'Wide open': ['narrow', 'size'], 'Small and quick': ['size', 'way'], 'A long way home': ['way', 'size'], 'Boosts everywhere': ['boosts', 'way'], 'No boosts at all': ['boosts', 'bombs', 'size'], 'Portal maze': ['portals', 'narrow'], 'Spike garden': ['spikes', 'narrow'] };
function facts(i) {
  const picked = [...(TELLS[mood] ?? []), ...(F ? F.chosen().filter((k) => WORDS[k] || PIECES[k]) : []), ...asked.chips.flatMap((c) => Object.keys(PIECES).filter((k) => c.label.endsWith(PIECES[k][0])))];
  const most = ['boosts', 'portals', 'spikes'].sort((x, y) => D[y][i] - D[x][i])[0];
  return [...new Set([...picked, ...(picked.length ? ['way', 'size'] : ['size', 'way', most])])].slice(0, 3).map((k) => say(i, k));
}


/* ---------- what is asked: a mood button, the search field, or a maker's page ---------- */
const MOODS = {
  'Tight lanes': (i) => D.narrowest[i] >= 2 && D.narrowest[i] <= 6 && D.floor[i] > 400, 'Wide open': (i) => D.narrowest[i] >= 12 && D.wall_shape[i] < 2.2 && D.floor[i] > 400, 'Small and quick': (i) => D.floor[i] >= 250 && D.floor[i] < 460 && D.flag_steps[i] > 8,
  'A long way home': (i) => D.flag_steps[i] >= 55, 'Boosts everywhere': (i) => D.boosts[i] >= 16, 'No boosts at all': (i) => !D.boosts[i] && !D.bombs[i] && D.floor[i] > 500, 'Portal maze': (i) => D.portals[i] >= 6, 'Spike garden': (i) => D.spikes[i] >= 40, 'Surprise me': () => true,
};
let within = '', mood = '', leaf = 1, wanted = 1, list = [], seed = 1, asked = { chips: [], tests: [] }, who = '';
/* name in the address: [title, the fact, what "down" and "up" are called]. A map without the fact comes last either way */
const MOST = ['Most first', 'Fewest first'], LONG = ['Longest first', 'Shortest first'], SORTS = {
  best: ['Best fit'], plays: ['Most played', 'plays', MOST], name: ['Name', null, ['A to Z', 'Z to A']], new: ['Age', 'n', ['Newest first', 'Oldest first']],
  size: ['Size', 'floor', ['Largest first', 'Smallest first']], way: ['Way between the flags', 'flag_steps', LONG], narrow: ['Narrowest place', 'narrowest', ['Widest first', 'Tightest first']],
  boosts: ['Boosts', 'boosts', MOST], spikes: ['Spikes', 'spikes', MOST], portals: ['Portals', 'portals', MOST], gates: ['Gates', 'gates', MOST], bombs: ['Bombs', 'bombs', MOST], powerups: ['Power-ups', 'powerups', MOST],
  symmetry: ['Symmetry', 'match', ['Most alike first', 'Least alike first']], flag: ['Kind of flag', 'nf', ['Neutral flag first', 'Two flags first']],
  matches: ['Matches', 'm_n', MOST], captures: ['Captures a match', 'm_caps', MOST], length: ['Length of a match', 'm_len', LONG], hold: ['How long a flag is held', 'm_hold', LONG], returns: ['Returns a match', 'm_returns', MOST], pops: ['Pops a match', 'm_pops', MOST], apart: ['One-sided matches', 'm_apart', MOST],
};
const missing = { plays: 1, flag_steps: 1, narrowest: 1 };
let up = false;
function order(k) {
  if (k === 'best') return null;
  const way = up ? 1 : -1;
  if (k === 'name') return (i, j) => (lower[i] ? 0 : 1) - (lower[j] ? 0 : 1) || -way * lower[i].localeCompare(lower[j]);
  const v = D[SORTS[k][1]], none = (i) => !v || Number.isNaN(v[i]) || (missing[SORTS[k][1]] && !v[i]);
  return (i, j) => none(i) - none(j) || (none(i) ? 0 : way * (v[i] - v[j]));
}
/* the facts by which two maps play alike, and how far apart is one step in each */
const ALIKE = { floor: 220, flag_steps: 9, narrowest: 3, wall_shape: 0.5, boosts: 4, bombs: 3, spikes: 8, portals: 3, powerups: 2, gates: 8, width: 12, height: 9, behind: 3 };
const unlike = (i, j) => Object.entries(ALIKE).reduce((s, [k, step]) => s + ((D[k][i] - D[k][j]) / step) ** 2, 0) + (D.nf[i] === D.nf[j] ? 0 : 40) + (D.symmetry[i] === D.symmetry[j] ? 0 : 1);
const names = () => (plainNames ??= D.name.map(plain)), makers = () => (plainMakers ??= D.authors.map(plain));
/* of all maps of one name, the one most played, else the best */
function named(q) {
  let best = -1, value = -Infinity;
  for (const near of [0, 1, 4]) {
    for (let i = 0; i < N; i++) { const c = names()[i] ? close(names()[i], q) : -1; if (c < 0 || c > near) continue; const v = D.plays[i] * 1000 + good(i) - 500 * c; if (v > value) { value = v; best = i; } }
    if (best >= 0) break;
  }
  return best;
}
let exact = null;
const isName = (q) => (exact ??= new Set(names())).has(q);
function madeBy(q) { let best = '', value = 9; makers().forEach((m, k) => { const c = m ? close(m, q) : -1; if (c >= 0 && c < value) { value = c; best = D.authors[k]; } }); return best; }
/* every map that fits the field, the mood and the maker, with its rank; kept, so a slider only has to go through these */
let kept = { key: '' };
function base() {
  const q = $('q').value, key = JSON.stringify([q, within, mood, seed, who, weight]);
  if (kept.key === key) return kept;
  const asked = who ? { chips: [], tests: [], like: -1, maker: who, words: '', number: 0, plays: false } : within === 'name' || within === 'author' ? { chips: [], tests: [], like: -1, maker: '', words: plain(q), number: 0, plays: false } : parse(q, { isName: within === 'idea' ? () => false : isName, maker: madeBy, map: named });
  const f = MOODS[mood], w = asked.words, chance = (i) => { let x = Math.imul(i + 1, 2654435761) ^ seed; x = Math.imul(x ^ (x >>> 15), 2246822519); return ((x ^ (x >>> 13)) >>> 0) / 2 ** 32; };
  const plainly = !w && !asked.maker && !asked.number, like = asked.like, found = [];
  for (let i = 0; i < N; i++) {
    if (asked.number) { if (D.n[i] === asked.number) found.push([0, i]); continue; }
    if (asked.maker && maker(i) !== asked.maker) continue;
    let rank = 0;
    if (w) {
      const c = within !== 'author' && names()[i] ? close(names()[i], w) : -1, a = makers()[D.author[i]], m = within !== 'name' && a ? close(a, w) : -1;
      if (c < 0 && m < 0) continue;
      rank = -1000 * Math.min(c < 0 ? 9 : c, m < 0 ? 9 : m + 0.5) + 100 * Math.log10(1 + D.plays[i]);
    }
    /* copies and unfinished maps are left out, unless one was played */
    if (plainly && !(D.m_n[i] > 0) && (D.same_walls_as[i] || D.basics[i] < 10 || !D.narrowest[i])) continue;
    if (asked.tests.some((t) => !t(D, i)) || (f && !f(i)) || i === like) continue;
    if (like >= 0 && (D.same_walls_as[i] === D.n[like] || (D.same_walls_as[like] && D.same_walls_as[i] === D.same_walls_as[like]))) continue;
    found.push([mood === 'Surprise me' ? (far[i] > 1 ? -1 : chance(i)) : like >= 0 ? -unlike(i, like) : rank + good(i) + (f ? 200 * (far[i] > 1) : 0), i]);
  }
  found.sort((a, b) => b[0] - a[0]);
  kept = { key, asked, found: found.map(([, i]) => i), plainly };
  return kept;
}
/* versions of one map mostly share its name: the best one stands for all, unless a name or a maker was asked for */
function fitting() {
  const { found, plainly } = base(), had = new Set();
  return found.filter((i) => { if (!F.fits(i)) return false; if (!plainly || !lower[i] || D.m_n[i] > 0) return true; if (had.has(lower[i])) return false; had.add(lower[i]); return true; });
}
const maps = (n) => `${num(n)} ${n === 1 ? 'map' : 'maps'}`;
const tally = (n) => { $('tally').textContent = n ? `${maps(n)} ${n === 1 ? 'fits' : 'fit'}.` : 'No map fits.'; };
function find() {
  asked = base().asked; list = fitting(); tally(list.length);
  const by_ = order(asked.plays ? 'plays' : $('sort').value);
  if (by_ && mood !== 'Surprise me') list.sort(by_);
  const words = SORTS[$('sort').value][2]; $('way').hidden = !words; if (words) $('way').textContent = words[+up];
  $('numbers').setAttribute('aria-pressed', String(F.withNumbers()));
  leaf = Math.min(last(), wanted); wanted = 1; at = 0; write(); draw(0);
}
/* the whole search is in the address, so it can be sent as a link */
function write() {
  const to = new URLSearchParams();
  if (who) to.set('by', who); else if ($('q').value.trim()) { to.set('q', $('q').value.trim()); if (within) to.set('in', within); }
  if (mood) to.set('mood', mood); if (mood === 'Surprise me') to.set('seed', seed);
  F.write(to);
  if ($('sort').value !== 'best') to.set('sort', $('sort').value + (up ? '.up' : ''));
  if (weight.join() !== WEIGHT.join()) to.set('weights', weight.join('.'));
  if (leaf > 1) to.set('page', leaf);
  const hash = String(to); told = hash;
  if (hash !== location.hash.slice(1)) history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
}
let told = null;
const about = (i) => `${D.nf[i] ? 'Neutral flag' : 'Two flags'}, ${D.width[i]} by ${D.height[i]} tiles${D.plays[i] ? `, ${num(D.plays[i])} games in all` : ''}`;
function card(to, i) {
  const c = add(to, 'article', { className: 'card' });
  framed(c, i); const t = add(c, 'div', { className: 'text' });
  const top = add(t, 'p', { className: 'name' }); add(top, 'strong', { textContent: called(i), title: called(i) }); by(add(top, 'span', { className: 'maker' }), i);
  add(t, 'span', { className: 'kind', textContent: about(i) });
  const j = played(i);
  add(t, 'span', { className: j >= 0 ? 'fact numbers' : 'fact', textContent: j >= 0 ? brief(j) : facts(i).slice(0, 2).join(', ') });
  link(add(t, 'div', { className: 'go' }), i);
}
function chips() {
  const box = $('chips'); box.replaceChildren();
  for (const c of asked.chips) {
    const label = c.map === undefined ? c.label : `like ${called(c.map)}`, b = add(box, 'button', { textContent: `${label} ×` });
    b.setAttribute('aria-label', `Take away: ${label}`); b.onclick = () => { $('q').value = without($('q').value, c.text); find(); };
  }
  F?.chips(box);
  if (asked.words && asked.chips.length) { const b = add(box, 'button', { textContent: `named "${asked.words}" ×` }); b.onclick = () => { $('q').value = without($('q').value, asked.words); find(); }; }
}
function draw(from) {
  const single = mood === 'Surprise me';
  if (!from) { $('cards').replaceChildren(); $('one').replaceChildren(); chips(); }
  $('cards').hidden = single; $('one').hidden = !single;
  $('by').hidden = !who; if (who) $('whose').textContent = `Maps by ${who}`;
  if (single) { surprise(!from && !document.body.dataset.ready); return; }
  for (const i of list.slice((leaf - 1) * size(), leaf * size())) card($('cards'), i);
  count(); pages();
}
const count = () => { $('found').textContent = !whole ? `Reading ${num(N_ALL)} maps.` : list.length ? `${maps(list.length)} found.${asked.like >= 0 && $('sort').value === 'best' ? ' The closest first.' : ''}` : 'No map fits. Take one wish away.'; };
/* Surprise me: one big map at a time, through the shuffled list */
let at = 0;
function surprise(still) {
  const box = $('one'); box.replaceChildren(); count(); $('leafs').hidden = true;
  if (!list.length) return;
  const i = list[at % list.length], c = add(box, 'article', { className: 'card big' });
  framed(c, i);
  const under = add(c, 'div', { className: 'under' }), words = add(under, 'div'), keys = add(under, 'div', { className: 'keys' });
  add(words, 'h2', { textContent: called(i) }); by(add(words, 'p'), i); add(words, 'p', { textContent: `${about(i)}. ${WORDS.way(i)}.${played(i) >= 0 ? ` ${plays(played(i), 2)} From ${from(P.n[played(i)])}.` : ''}` }); link(add(words, 'p'), i);
  const another = add(keys, 'button', { className: 'main', textContent: 'Another map' });
  another.onclick = () => { at++; surprise(); $('one').querySelector('button.main').focus({ preventScroll: true }); };
  if (!still) box.scrollIntoView({ block: 'nearest' });
}

/* ---------- one map large: zoom, pan, wires from buttons to what they work ---------- */
const big = $('big'), canvas = $('field'), g = canvas.getContext('2d');
let shownMap = null, art = null, scale = 1, x = 0, y = 0, fit = 1, wires = true, pops = true;
/* where players pop: squares of 3 by 3 tiles, made smooth and drawn over the map from clear to yellow to red */
let heats = null;
const heat = (j) => (heats ??= fetch('data/heat.bin').then(async (r) => { if (!r.ok) throw new Error(r.status); const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), out = new Map(); let p = 0; P.heat.forEach((n, k) => { if (!n) return; const [w, h, left, top] = b.subarray(p, p + 4); p += 4; out.set(k, { w, h, left, top, v: b.subarray(p, p + w * h) }); p += w * h; }); return out; })).then((all) => all.get(j) ?? null);
function glow({ w, h, left, top, v }) {
  const E = 8, c = Object.assign(document.createElement('canvas'), { width: w * E, height: h * E }), to = c.getContext('2d'), d = to.createImageData(c.width, c.height), cell = (a, b) => (a < 0 || b < 0 || a >= w || b >= h ? 0 : v[b * w + a] / 63);
  const spread = (t) => [((1 - t) ** 3) / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6], all = new Float32Array(c.width * c.height); let top_ = 0;
  for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) {
    const u = (px + 0.5) / E - 0.5, q = (py + 0.5) / E - 0.5, a = Math.floor(u), b = Math.floor(q), sx = spread(u - a), sy = spread(q - b); let s = 0;
    for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += sy[n] * sx[m] * cell(a - 1 + m, b - 1 + n);
    all[py * c.width + px] = s; if (s > top_) top_ = s;
  }
  const high = Math.max(top_ * 0.7, [...all].filter((s) => s > top_ / 50).sort((a, b) => a - b).at(-Math.ceil(all.length / 60)) ?? top_);   // a single hot spot does not pale all others
  all.forEach((s, k) => { const z = Math.min(1, s / high) ** 0.8, a = Math.max(0, Math.min(1, (z - 0.12) / 0.6)); d.data.set([255, Math.round(215 - 185 * z ** 1.3), 30, Math.round(130 * a)], k * 4); });
  to.putImageData(d, 0, 0); return { picture: c, w, h, left, top };
}
function paint() {
  const d = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (!art) return;
  const t = scale * 40; g.imageSmoothingEnabled = true; g.drawImage(art.picture, x, y, shownMap.w * t, shownMap.h * t);
  if (pops && art.glow) { const o = art.glow; g.globalCompositeOperation = 'source-atop'; g.imageSmoothingQuality = 'high'; g.drawImage(o.picture, x - o.left * t, y - o.top * t, o.w * 3 * t, o.h * 3 * t); g.globalCompositeOperation = 'source-over'; }
  if (!wires) return;
  const spot = ([a, b]) => [x + (a + 0.5) * t, y + (b + 0.5) * t], thick = Math.max(2, t / 14);
  /* portals: a dot at each end that lets you in, an arrow where a way only leads out */
  for (const [width, colour] of [[thick * 2, '#0e1114'], [thick, '#6fe3ff']]) {
    g.lineWidth = width; g.strokeStyle = g.fillStyle = colour; g.lineCap = g.lineJoin = 'round';
    for (const { from: a, to: b, both } of shownMap.ways) {
      const [ax, ay] = spot(a), [bx, by_] = spot(b), turn = Math.atan2(by_ - ay, bx - ax), size = Math.max(9, t * 0.45), dot = Math.max(4, t / 7) + (width - thick) / 2;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by_); g.stroke(); g.beginPath(); g.arc(ax, ay, dot, 0, 7); g.fill();
      if (both) { g.beginPath(); g.arc(bx, by_, dot, 0, 7); g.fill(); }
      else { g.beginPath(); for (const s of [-0.5, 0.5]) { g.moveTo(bx, by_); g.lineTo(bx - size * Math.cos(turn + s), by_ - size * Math.sin(turn + s)); } g.stroke(); }
    }
  }
  g.lineCap = 'round';
  for (const [width, colour] of [[Math.max(4, t / 7), '#0e1114'], [Math.max(2, t / 14), '#ffe45c']]) {
    g.lineWidth = width; g.strokeStyle = g.fillStyle = colour;
    for (const w of shownMap.wires) for (const to of w.to) {
      g.beginPath(); g.moveTo(x + (w.at[0] + 0.5) * t, y + (w.at[1] + 0.5) * t); g.lineTo(x + (to[0] + 0.5) * t, y + (to[1] + 0.5) * t); g.stroke();
      g.beginPath(); g.arc(x + (to[0] + 0.5) * t, y + (to[1] + 0.5) * t, width, 0, 7); g.fill();
    }
  }
}
function whole_view() {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  fit = Math.min(W / (shownMap.w * 40), H / (shownMap.h * 40)) * 0.96; scale = fit; x = (W - shownMap.w * 40 * scale) / 2; y = (H - shownMap.h * 40 * scale) / 2; paint();
}
function zoom(by_, px = canvas.clientWidth / 2, py = canvas.clientHeight / 2) {
  if (!art) return;
  const next = Math.max(fit, Math.min(3, scale * by_)), f = next / scale; x = px - (px - x) * f; y = py - (py - y) * f; scale = next; paint();
}
let opened = 0;
async function view(n) {
  const i = D.n.indexOf(n); if (i < 0) return;
  const mine = ++opened; art = null; shownMap = null;
  if (!big.open) big.showModal();
  $('title').textContent = called(i); const w = $('words'); w.replaceChildren();
  by(add(w, 'p'), i);
  const have = KEYS.filter((k) => D[k][i]).map((k) => piece(i, k).toLowerCase());
  add(w, 'p', { textContent: `${about(i)}. ${WORDS.size(i)}. ${WORDS.narrow(i)}. ${WORDS.way(i)}. ${have.length ? `It has ${have.join(', ')}` : 'It has no pieces'}.${D.same_as[i] ? ` Same tiles as map ${D.same_as[i]}.` : D.same_walls_as[i] ? ` Same walls as map ${D.same_walls_as[i]}.` : ''}` });
  const j = played(i);
  if (j >= 0) {
    const usual = P.usual[D.nf[i] ? 'nf' : 'ctf'], table = add(w, 'dl');
    w.insertBefore(Object.assign(document.createElement('p'), { className: 'how', textContent: plays(j) }), table);
    for (const [k, [title, write_]] of Object.entries(FIGURES)) { const one = add(table, 'div'); add(one, 'dt', { textContent: title }); add(one, 'dd', { textContent: write_(P[k][j]) }); add(one, 'span', { textContent: `average ${write_(usual[k])}` }); add(one, 'span', { textContent: from(P.n[j]) }); }
    const credit = add(w, 'p', { className: 'credit', textContent: 'Match numbers: ' });
    add(credit, 'a', { href: P.source, target: '_blank', rel: 'noopener', textContent: 'TagPro Analytics' }); credit.append(`. The length and the flag time are the middle value, the rest is the average. The average is that of ${from(usual.n)} on maps with ${D.nf[i] ? 'a neutral flag' : 'two flags'}.${P.same[j] === 2 ? '' : P.same[j] ? ' The version that was played differs from this one by a few tiles.' : ' The version that was played has other walls; name and maker are the same.'}${P.heat[j] ? ` The colour on the map shows where players popped in ${num(P.heat[j])} public and private matches, red the most.` : ''}`);
  }
  const last = add(w, 'p'); link(last, i);
  if (whole) add(last, 'button', { textContent: 'Maps like this one' }).onclick = () => { big.close(); plainly_(); $('q').value = `like ${called(i)}`; find(); $('q').scrollIntoView(); };
  paint();
  try {
    const [r, s] = await Promise.all([map(place(i)), sheets(pack)]); if (mine !== opened) return;
    const k = Math.min(1, Math.sqrt(12e6 / (r.w * r.h * 1600)));
    shownMap = r; art = { picture: render(r, s, k) }; $('wires').hidden = !r.wires.some((q) => q.to.length) && !r.ways.length; $('pops').hidden = true; whole_view(); canvas.dataset.done = n;
    if (j >= 0 && P.heat[j]) heat(j).then((o) => { if (mine !== opened || !o || !art) return; art.glow = glow(o); $('pops').hidden = false; paint(); }).catch(() => { heats = null; });
  } catch { add(w, 'p', { textContent: 'The picture did not load.' }); }
}
const fingers = new Map();
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); };
canvas.onpointerup = canvas.onpointercancel = (e) => fingers.delete(e.pointerId);
canvas.onpointermove = (e) => {
  const was = fingers.get(e.pointerId); if (!was || !art) return;
  const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)?.[1];
  fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (other) zoom(Math.hypot(e.offsetX - other[0], e.offsetY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), (e.offsetX + other[0]) / 2, (e.offsetY + other[1]) / 2);
  else { x += e.offsetX - was[0]; y += e.offsetY - was[1]; paint(); }
};
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 400), e.offsetX, e.offsetY); }, { passive: false });
canvas.ondblclick = () => { const i = D.n.indexOf(+canvas.dataset.done); if (i >= 0) window.open(page(i), '_blank', 'noopener'); };
$('in').onclick = () => zoom(1.5); $('out').onclick = () => zoom(1 / 1.5); $('fit').onclick = () => art && whole_view(); $('close').onclick = () => big.close();
$('wires').onclick = () => { wires = !wires; $('wires').setAttribute('aria-pressed', String(wires)); paint(); };
$('pops').onclick = () => { pops = !pops; $('pops').setAttribute('aria-pressed', String(pops)); paint(); };
big.onclose = () => { opened++; art = null; };
addEventListener('resize', () => art && whole_view());

/* ---------- the page ---------- */
const HINT = { '': 'Name, maker, number or an idea', name: 'The name of a map', author: 'The name of a maker', idea: 'For example: small, with portals and no spikes' };
function search_by(k) {
  within = Object.hasOwn(HINT, k) ? k : ''; $('q').placeholder = HINT[within]; within === 'author' ? $('q').setAttribute('list', 'authors') : $('q').removeAttribute('list');
  for (const b of $('kinds').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.in === within)); complete();
}
/* the makers that fit what is typed, those with the most maps first */
let busy = null;
function complete() {
  if (within !== 'author' || !whole) return;
  if (!busy) { busy = new Uint32Array(D.authors.length); for (const a of D.author) busy[a]++; }
  const q = plain($('q').value), fit = []; makers().forEach((m, k) => { if (m && m.includes(q)) fit.push(k); });
  fit.sort((a, b) => makers()[b].startsWith(q) - makers()[a].startsWith(q) || busy[b] - busy[a]);
  $('authors').replaceChildren(...fit.slice(0, 30).map((k) => Object.assign(document.createElement('option'), { value: D.authors[k], label: maps(busy[k]) })));
}
for (const b of $('kinds').querySelectorAll('button')) { b.disabled = true; b.onclick = () => { who = ''; search_by(b.dataset.in); find(); $('q').focus(); }; }
$('numbers').onclick = () => { const on = !F.withNumbers(); F.setNumbers(on); if (mood === 'Surprise me') { mood = ''; pressed(); } find(); };
const pressed = () => { for (const o of [$('mood')]) o.value = mood; };
/* take the search out of the address; false when it is the one on screen already */
function route() {
  const hash = location.hash.slice(1); if (hash === told) return false;
  const from_ = new URLSearchParams(hash), m = from_.get('mood') ?? '', [k, turn] = (from_.get('sort') ?? 'best').split('.'), w = (from_.get('weights') ?? '').split('.').map(Number);
  who = from_.get('by') ?? ''; $('q').value = who ? '' : from_.get('q') ?? ''; mood = Object.hasOwn(MOODS, m) ? m : ''; seed = parseInt(from_.get('seed'), 10) || seed;
  $('sort').value = Object.hasOwn(SORTS, k) && !$('sort').querySelector(`[value=${k}]`)?.disabled ? k : 'best'; up = turn === 'up';
  WEIGHT.forEach((v, j) => { weight[j] = w.length === 6 && w[j] >= 0 && w[j] <= 50 ? w[j] : v; $('weights').querySelectorAll('input')[j].value = weight[j]; });
  wanted = Math.max(1, parseInt(from_.get('page'), 10) || 1); F.read(from_); search_by(who || !from_.get('q') ? '' : from_.get('in') ?? '');
  pressed(); if (big.open) big.close(); return true;
}
/* a new search from a link on the page: everything else is taken away */
function plainly_() { search_by(''); who = ''; mood = ''; F.clear(); pressed(); }
for (const m of Object.keys(MOODS)) add($('mood'), 'option', { value: m, textContent: m });
$('mood').onchange = () => { mood = $('mood').value; if (mood === 'Surprise me') seed = (Math.random() * 2 ** 31) | 0; find(); };
for (const [id, name] of Object.entries(PACKS)) add($('pack'), 'option', { value: id, textContent: name });
$('pack').value = pack;
$('pack').onchange = () => { pack = $('pack').value; try { localStorage.setItem('pack', pack); } catch { /* no storage */ } for (const img of document.querySelectorAll('.pic img')) { delete img.dataset.done; near.observe(img); } };
for (const [k, [name]] of Object.entries(SORTS)) add($('sort'), 'option', { value: k, textContent: k === 'best' ? 'Sort: best fit' : name });
let wait; $('q').oninput = () => { complete(); clearTimeout(wait); wait = setTimeout(() => { who = ''; find(); }, 250); };
$('sort').onchange = () => { up = false; find(); };
$('way').onclick = () => { up = !up; find(); };
$('clear').onclick = () => { F.clear(); find(); };
$('see').onclick = () => $('found').scrollIntoView({ block: 'start' });
for (const a of document.querySelectorAll('.try a')) a.onclick = (e) => { e.preventDefault(); if (!whole) return; plainly_(); $('q').value = a.dataset.q; find(); };
$('all').onclick = () => { history.pushState(null, '', location.pathname + location.search); told = null; route(); find(); };
addEventListener('hashchange', () => { if (whole && route()) { find(); scrollTo(0, 0); } });
addEventListener('popstate', () => { if (whole && route()) find(); });
/* numbered pages: any of them is one press away, and the address remembers it */
const size = () => (document.body.classList.contains('tiny') ? 180 : 60), last = () => Math.max(1, Math.ceil(list.length / size()));
function go(n, still) {
  leaf = Math.min(last(), Math.max(1, Math.round(n) || 1)); write(); draw(0);
  if (!still) scrollTo(0, 0);
}
function pages() {
  const all = last(), some = new Set([1, all, ...[-2, -1, 0, 1, 2].map((d) => leaf + d)].filter((n) => n >= 1 && n <= all));
  $('leafs').hidden = all < 2 || mood === 'Surprise me'; const box = $('leaves'); box.replaceChildren(); let was = 0;
  for (const n of [...some].sort((a, b) => a - b)) {
    if (n > was + 1) add(box, 'span', { textContent: '…' });
    const b = add(box, 'button', { textContent: num(n) }); b.setAttribute('aria-label', `Page ${n}`); if (n === leaf) b.setAttribute('aria-current', 'page'); b.onclick = () => go(n); was = n;
  }
  $('back').disabled = leaf === 1; $('on').disabled = leaf === all; $('leaf').max = all; $('leaf').placeholder = `1 to ${num(all)}`; $('leaf').value = '';
}
$('back').onclick = () => go(leaf - 1); $('on').onclick = () => go(leaf + 1);
$('jump').onsubmit = (e) => { e.preventDefault(); if ($('leaf').value) go(+$('leaf').value); $('leaf').blur(); };
addEventListener('keydown', (e) => { if (e.target.closest('input, select, textarea') || big.open || e.metaKey || e.ctrlKey || e.altKey || $('leafs').hidden) return; if (e.key === 'ArrowRight' && leaf < last()) go(leaf + 1); if (e.key === 'ArrowLeft' && leaf > 1) go(leaf - 1); });
/* small pictures: many maps in one view, the rest of a card after a press on it */
const tiny = (on) => { document.body.classList.toggle('tiny', on); $('tiny').setAttribute('aria-pressed', String(on)); };
try { tiny(localStorage.getItem('tiny') === '1'); } catch { /* no storage */ }
$('tiny').onclick = () => { const first = (leaf - 1) * size(); tiny(!document.body.classList.contains('tiny')); try { localStorage.setItem('tiny', document.body.classList.contains('tiny') ? '1' : ''); } catch { /* no storage */ } go(Math.floor(first / size()) + 1, true); };
Object.keys(PARTS).forEach((k, j) => { const l = add($('weights'), 'label', { textContent: PARTS[k][0] }), r = add(l, 'input', { type: 'range', min: 0, max: 50, value: weight[j], id: `w-${k}` }); r.disabled = true; r.onchange = () => { weight[j] = +r.value; find(); }; });

/* the first screen, then everything else behind it */
take(await (await fetch('data/front.json')).json());
const N_ALL = D.total;
$('count').textContent = `${num(N_ALL)} maps, drawn tile by tile. Search by name, author, number or an idea in plain words. Click a picture to see the map large, with wires and match numbers. Play now opens it in Rolling flags, against bots.`;
list = [...D.n.keys()];
if (location.hash.length > 1) { count(); $('leafs').hidden = true; } else draw(0);   // a search sent as a link shows its own maps, not the start ones first
document.body.dataset.first = '1';
try {
  const get = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(r.status); return r.json(); };
  const [all, more, filter, sums] = await Promise.all([get('data/maps.json'), get('data/more.json'), import('./filter.js'), get('data/plays.json').catch(() => null)]);
  for (let i = 1; i < all.n.length; i++) all.n[i] += all.n[i - 1];
  take({ ...all, ...more }); whole = true; P = sums; F = filter;
  /* the match numbers beside the other facts: nothing where there are none */
  for (const k of ['n', ...Object.keys(FIGURES)]) { D[`m_${k}`] = new Float64Array(N).fill(NaN); P?.map.forEach((i, j) => { D[`m_${k}`][i] = P[k][j]; }); }
  P?.map.forEach((i, j) => { D.plays[i] = P.all[j]; });   // counted for exactly this version, where the older count joined by name
  D.m_any = P?.map.length ?? 0; $('numbers').hidden = $('why').hidden = !D.m_any; $('numbers').textContent = `Maps with match numbers (${D.m_any})`;
  let turn = 0; F.build($('sliders'), D, { changed: find, moved: () => { cancelAnimationFrame(turn); turn = requestAnimationFrame(() => tally(fitting().length)); } });
  if (!P) for (const o of $('sort').options) o.disabled = !!SORTS[o.value][1]?.startsWith('m_');
  $('more').onclick = () => { const open = $('exact').hidden; $('exact').hidden = !open; $('more').setAttribute('aria-expanded', String(open)); };
  for (const b of document.querySelectorAll('#mood, #numbers, #more, #kinds button, #weights input, #q, #sort')) b.disabled = false;
  route(); find(); document.body.dataset.ready = '1';
} catch { $('found').textContent = 'The index did not load. Load the page again to search.'; }
