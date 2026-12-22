/* A map at its true tiles, drawn with a texture pack. */
import { layer } from './lib/layer.js';
export const PACKS = { 'blue-slate': 'Blue slate', waffle: 'Waffle', midnight: 'Midnight', daylight: 'Daylight', 'plain-paper': 'Plain paper', 'high-contrast': 'High contrast', 'red-canyon': 'Red canyon', 'night-garden': 'Night garden', 'eight-bit-brick': 'Eight bit brick', 'moon-base': 'Moon base', 'snow-field': 'Snow field', savanna: 'Savanna' };
const SHEETS = ['tiles', 'speedpad', 'speedpadred', 'speedpadblue', 'portal', 'gravitywell'], loaded = new Map();
export function sheets(id) {
  if (!loaded.has(id)) {
    const all = Promise.all(SHEETS.map(async (f) => { const i = new Image(); i.src = `packs/${id}/${f}.png`; await i.decode(); return [f, i]; })).then(Object.fromEntries);
    loaded.set(id, all); all.catch(() => loaded.delete(id));
  }
  return loaded.get(id);
}
const LETTERS = ' .#7913*@%pPxghjkomn()\u00b1[]RBYrbQG';
/* one map of a .bin file, from byte p on */
export function record(b, p) {
  const two = () => { const v = b[p] | (b[p + 1] << 8); p += 2; return v; };
  const w = two(), h = two(), cells = b.subarray(p, p + w * h); p += w * h;
  const wires = Array.from({ length: two() }, () => { const at = [two(), two()]; return { at, to: Array.from({ length: two() }, () => [two(), two()]) }; });
  const ways = Array.from({ length: two() }, () => ({ from: [two(), two()], to: [two(), two()], both: two() === 1 }));
  return { w, h, cells, wires, ways, end: p };
}
const UNDER = { '#': '#', 7: '7', 9: '9', 1: '1', 3: '3', ' ': ' ', '*': '*', '(': '(', ')': ')', '[': '[', ']': ']', '\u00b1': 'y' };
const SPOT = { '@': [12, 1], '%': [12, 4], x: [13, 6], g: [12, 3], k: [13, 3], h: [14, 3], j: [15, 3], Y: [13, 1], R: [14, 1], B: [15, 1] };
const STRIP = { o: 'speedpad', m: 'speedpadred', n: 'speedpadblue', p: 'portal', P: 'portal' };
/* k: how large, 1 is 40 pixels a tile. bold: how many times larger than a tile the small pieces and the flags are drawn, for the small pictures on cards */
const BOLD = { R: 2.8, B: 2.8, Y: 2.8, o: 1.4, m: 1.4, n: 1.4, p: 1.4, P: 1.4, '%': 1.3, '@': 1.3, x: 1.3 };
export function render(r, s, k, bold = false) {
  const rows = Array.from({ length: r.h }, (_, y) => Array.from(r.cells.subarray(y * r.w, (y + 1) * r.w), (c) => LETTERS[c]));
  const c = layer({ rows: rows.map((row) => row.map((t) => UNDER[t] ?? '.').join('')) }, s, k), g = c.getContext('2d');
  const put = (t, x, y) => {
    const n = (bold && BOLD[t]) || 1, size = 40 * n, at = (v) => (v + 0.5) * 40 - size / 2;
    if (SPOT[t]) g.drawImage(s.tiles, SPOT[t][0] * 40, SPOT[t][1] * 40, 40, 40, at(x), at(y), size, size);
    else if (STRIP[t]) g.drawImage(s[STRIP[t]], t === 'P' ? s.portal.width - 40 : 0, 0, 40, 40, at(x), at(y), size, size);
    else if (t === 'G') g.drawImage(s.gravitywell, at(x), at(y), size, size);
  };
  const flags = [];
  rows.forEach((row, y) => row.forEach((t, x) => { if ('RBY'.includes(t)) flags.push([t, x, y]); else put(t, x, y); }));
  for (const f of flags) put(...f);
  return c;
}
