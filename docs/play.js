/* Packs a map into the address of Rolling flags: its tiles, wires and portals as JSON, raw deflate, base64url. No server has it. */
const PLAY = document.querySelector('meta[name="play-in"]')?.content, LETTERS = ' .#7913*@%pPxghjkomn()\u00b1[]RBYrbQG';
const SAME = { P: 'p', h: 'g', j: 'g', k: 'g', '\u00b1': '=', Q: '.' }, GATE = { h: 'red', j: 'blue', k: 'on' };
const LONGEST = 60000;   // letters in the address; longer ones do not open in every browser
export async function address(map, about) {
  if (!PLAY) return '';
  const key = ([x, y]) => `${x},${y}`, spot = ([x, y]) => ({ x, y }), fields = {}, switches = {}, portals = {};
  const letters = Array.from(map.cells, (c) => LETTERS[c]);
  letters.forEach((t, i) => { if (GATE[t]) fields[key([i % map.w, Math.floor(i / map.w)])] = { defaultState: GATE[t] }; });
  for (const { at, to } of map.wires) switches[key(at)] = { toggle: to.map((pos) => ({ pos: spot(pos) })) };
  for (const { from, to, both } of map.ways) { portals[key(from)] = { destination: spot(to) }; if (both) portals[key(to)] = { destination: spot(from) }; }
  const text = JSON.stringify({ ...about, width: map.w, height: map.h, tiles: letters.map((t) => SAME[t] ?? t).join(''), json: { fields, switches, portals } });
  const small = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let plain = ''; for (let i = 0; i < small.length; i += 8192) plain += String.fromCharCode(...small.subarray(i, i + 8192));
  const packed = btoa(plain).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return packed.length > LONGEST ? '' : `${PLAY}#map=${packed}`;
}
