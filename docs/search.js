/* One search field: a number, a map name (also misspelt a little), a maker, or an idea in plain words. All in the browser. */
export const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/* letters to change, add, drop or swap to get from a to b; anything above `most` counts as most + 1 */
function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let two = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const now = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, now[j - 1] + 1, one[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      now.push(v); if (v < low) low = v;
    }
    if (low > most) return most + 1;
    two = one; one = now;
  }
  return one[b.length];
}
/* 0 the same, 1 starts with it, 2 has it, 3 and 4 close to it; -1 no */
export function close(name, q) {
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 2;
  const most = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0;
  if (!most) return -1;
  let d = apart(name, q, most);
  if (d > most) { const words = name.split(' '), n = q.split(' ').length; for (let i = 0; i + n <= words.length && d > most; i++) d = apart(words.slice(i, i + n).join(' '), q, most); }
  return d <= most ? 2 + d : -1;
}
const PIECE = { portals: 'portals?', spikes: 'spikes?', boosts: '(?:boost(?: ?pads?)?s?|speed ?pads?)', bombs: 'bombs?', gates: 'gates?', buttons: '(?:buttons?|switch(?:es)?)', powerups: 'power ?ups?', team_tiles: 'team ?tiles?', gravity: '(?:gravity(?: wells?)?|black ?holes?)' };
const SAY = { portals: 'portals', spikes: 'spikes', boosts: 'boosts', bombs: 'bombs', gates: 'gates', buttons: 'buttons', powerups: 'power-ups', team_tiles: 'team tiles', gravity: 'gravity wells' };
const LOTS = { portals: 6, spikes: 40, boosts: 16, bombs: 8, gates: 20, buttons: 4, powerups: 4, team_tiles: 40, gravity: 4 };
/* words, what they ask for: [pattern, chip, test(D, i)] */
const IDEAS = [
  ['boosts? (?:are )?behind (?:the |each |your )?(?:bases?|flags?|end ?zones?)', 'boosts behind the base', (D, i) => D.behind[i] > 0],
  ['long (?:lanes?|corridors?|tunnels?)', 'long lanes', (D, i) => D.flag_steps[i] >= 40 && D.narrowest[i] >= 1 && D.narrowest[i] <= 8],
  ['(?:long (?:way|route|walk|run)s?(?: home)?|far apart|long)', 'long way between the flags', (D, i) => D.flag_steps[i] >= 50],
  ['(?:tight|narrow)(?: lanes?)?', 'tight', (D, i) => D.narrowest[i] >= 1 && D.narrowest[i] <= 6],
  ['(?:wide open|wide|open)', 'wide open', (D, i) => D.narrowest[i] >= 12 && D.wall_shape[i] < 2.2],
  ['(?:small|tiny|little)', 'small', (D, i) => D.floor[i] >= 150 && D.floor[i] < 500],
  ['(?:medium|middle)(?: ?sized?)?', 'middle size', (D, i) => D.floor[i] >= 500 && D.floor[i] < 900],
  ['(?:large|big|huge)', 'large', (D, i) => D.floor[i] >= 900],
  ['(?:quick|fast|short)', 'quick', (D, i) => D.flag_steps[i] > 0 && D.flag_steps[i] <= 24 && D.floor[i] < 700],
  ['(?:neutral(?: ?flags?)?|one ?flag|nf)', 'neutral flag', (D, i) => D.nf[i] === 1],
  ['(?:two ?flags?|2 ?flags?|ctf|capture the flag)', 'two flags', (D, i) => D.nf[i] === 0],
  ['(?:asymmetric(?:al)?|not symmetric(?:al)?)', 'not symmetric', (D, i) => D.symmetry[i] === 0],
  ['(?:symmetric(?:al)?|mirrored)', 'symmetric', (D, i) => D.symmetry[i] > 0],
];
for (const [k, re] of Object.entries(PIECE)) IDEAS.push([`(?:no|without|zero) (?:any )?${re}`, `no ${SAY[k]}`, (D, i) => !D[k][i]], [`(?:many|lots of|full of|loads of) ${re}`, `many ${SAY[k]}`, (D, i) => D[k][i] >= LOTS[k]], [re, `with ${SAY[k]}`, (D, i) => D[k][i] > 0]);
/* the longer and the more exact wishes are read first */
IDEAS.sort((a, b) => rank(a[1]) - rank(b[1]));
function rank(chip) { return chip.startsWith('boosts behind') || chip === 'long lanes' ? 0 : chip.startsWith('no ') || chip.startsWith('many ') || chip === 'not symmetric' ? 1 : 2; }
const FILLER = new Set('a an the with and or of some that which has have is are me find show i want please in on for map maps flag flags but very like by'.split(' '));
/* lower case and single spaces; commas end a "by" or a "like" */
export const tidy = (q) => q.toLowerCase().replace(/[;,.!?]+/g, ' , ').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
/* what: { isName(plain name), maker(plain) -> name or '', map(plain) -> index or -1 } */
export function parse(q, what) {
  const out = { chips: [], tests: [], like: -1, maker: '', words: '', number: 0, plays: false };
  const all = plain(q);
  if (!all) return out;
  const num = /^\s*(?:map )?#?\s*(\d{1,6})\s*$/i.exec(q);
  if (num) { out.number = +num[1]; out.words = all; return out; }
  if (what.isName(all)) { out.words = all; return out; }   // the whole text is the name of a map
  let rest = ` ${tidy(q)} `;
  const take = (re, use) => { const m = re.exec(rest); if (!m || use(m) === false) return false; rest = rest.slice(0, m.index) + ' , ' + rest.slice(m.index + m[0].length); return true; };
  const until = '(.+?)(?= , | and | with | without | no | but |$)';
  take(new RegExp(` (?:(?:that |which )?plays? )?(?:like|similar to) ${until}`), (m) => { const i = what.map(plain(m[1])); if (i < 0) return false; out.like = i; out.chips.push({ label: 'like', map: i, text: m[0].trim() }); });
  take(new RegExp(` (?:made by|by|maker|author) ${until}`), (m) => { const who = what.maker(plain(m[1])); if (!who) return false; out.maker = who; out.chips.push({ label: `by ${who}`, text: m[0].trim() }); });
  take(/ (?:most played|popular|by plays)(?= )/, (m) => { out.plays = true; out.chips.push({ label: 'most played', text: m[0].trim() }); });
  for (const [re, chip, test] of IDEAS) take(new RegExp(` ${re}(?= )`), (m) => { out.tests.push(test); out.chips.push({ label: chip, text: m[0].trim() }); });
  const left = plain(rest).split(' ').filter((w) => w && !(out.chips.length && FILLER.has(w)));
  out.words = out.chips.length ? left.join(' ') : all;
  return out;
}
/* the field's text without the words of one chip */
export const without = (q, text) => ` ${tidy(q)} `.replace(` ${text} `, ' ').replace(/(?: (?:,|and|with|but))+ $/, ' ').replace(/^ (?:(?:,|and|with|but) )+/, ' ').trim();
