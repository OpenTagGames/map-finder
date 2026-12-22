"""python3 tools/plays.py <folder>: the match numbers and the pictures of pops, for the maps of the index that were played.
The folder holds sums a map, no matches and no players: per-map.tsv, map-plays.tsv, real-play.tsv, heat/<map>.json (pops in squares of
3 by 3 tiles), played-maps.jsonl (site_id, name, author, tiles) and totals.tsv (site_id, public matches since the beginning, from the site's list). They are made from the match files of TagPro Analytics.
docs/data/maps.json, more.json and tiles/ must be there (make.py, tiles.py). Writes plays.json and heat.bin.
Only public matches with one flag for each team or one neutral flag count, and only maps with 30 or more of them.
heat.bin, raw deflate, for each map with a picture: squares wide and high, where the first square starts (tiles left of and above the
map's first tile), 1 byte each, then one byte a square, 63 the most (so no letters turn up in it by chance). Needs no library."""
import csv, json, os, re, struct, sys, unicodedata, zlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA, LEAST = os.path.join(ROOT, 'docs', 'data'), 30
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from tiles import LETTERS
COLS = {'len': 'median_len_s', 'caps': 'caps_pg', 'hold': 'median_hold_s', 'returns': 'returns_pg', 'pops': 'pops_pg', 'apart': 'lead3'}
number = lambda s: int(float(s)) if float(s) == int(float(s)) else float(s)
plain = lambda s: re.sub(r'\W+', ' ', ''.join(c for c in unicodedata.normalize('NFKD', s.lower()) if not unicodedata.combining(c))).strip()


def table(path):
    with open(path, encoding='utf-8') as f: return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


def cut(tiles):
    """the map without empty edges, as bytes like in the .bin files (a portal is a portal, whichever way it works)"""
    wide = max(map(len, tiles)); rows = [r.ljust(wide) for r in tiles]
    ys = [y for y, r in enumerate(rows) if r.strip()]; xs = [x for r in rows if r.strip() for x in (len(r) - len(r.lstrip()), len(r.rstrip()) - 1)]
    x0, x1, y0, y1 = min(xs), max(xs), ys[0], ys[-1]
    return x0, y0, x1 - x0 + 1, y1 - y0 + 1, bytes(max(LETTERS.find(c), 0) or (0 if c == ' ' else 1) for r in rows[y0:y1 + 1] for c in r[x0:x1 + 1])


def index_tiles(total):
    i = 0
    for k in range((total + 63) // 64):
        with open(os.path.join(DATA, 'tiles', f'{k}.bin'), 'rb') as f: b = zlib.decompress(f.read(), -15)
        p = 0
        while p < len(b):
            w, h = struct.unpack_from('<HH', b, p); p += 4
            cells = b[p:p + w * h].replace(bytes([LETTERS.index('P')]), bytes([LETTERS.index('p')])); p += w * h
            n, = struct.unpack_from('<H', b, p); p += 2
            for _ in range(n): p += 6 + 4 * struct.unpack_from('<H', b, p + 4)[0]
            p += 2 + 10 * struct.unpack_from('<H', b, p)[0]
            yield i, w, h, cells; i += 1


def main(folder):
    path = lambda f: os.path.join(folder, f)
    with open(os.path.join(DATA, 'maps.json'), encoding='utf-8') as f: D = json.load(f)
    with open(os.path.join(DATA, 'more.json'), encoding='utf-8') as f: more = json.load(f)
    rows = {}
    for r in table(path('per-map.tsv')):
        if r['size'] == 'all' and r['lobby'] == 'public' and r['mode'] in ('ctf', 'nf') and int(r['matches']) >= LEAST:
            if int(r['matches']) > int(rows.get(r['#map_id'], {'matches': 0})['matches']): rows[r['#map_id']] = r
    every = {r['#map_id']: int(r['matches']) for r in table(path('map-plays.tsv'))}
    total = {r['site_id']: int(r['matches']) for r in table(path('totals.tsv'))}
    with open(path('played-maps.jsonl'), encoding='utf-8') as f: maps = {m['site_id']: m for m in map(json.loads, f)}
    flat = {k: cut(maps[k]['tiles']) for k in rows if k in maps}
    sizes = {}
    for k, (_, _, w, h, _) in flat.items(): sizes.setdefault((w, h), []).append(k)
    names = {}
    for k in rows: names.setdefault((plain(rows[k]['map']), plain(rows[k]['author'])), []).append(k)
    found = {k: [] for k in rows}
    for i, w, h, cells in index_tiles(len(D['n'])):
        me = plain(D['name'][i]), plain(more['authors'][more['author'][i]])
        for k in sizes.get((w, h), []):
            alike = 1.0 if cells == flat[k][4] else sum(a == b for a, b in zip(cells, flat[k][4])) / len(cells)
            if alike >= .97: found[k].append((alike, me[0] == plain(rows[k]['map']), me[1] == plain(rows[k]['author']), -i))
        for k in names.get(me, []) if me[0] and me[1] else []:
            if (w, h) != flat[k][2:4]: found[k].append((0.0, True, True, i))     # the same name and maker with other walls: the newest
    out, heat, taken = [], b'', {}
    for k in sorted(rows, key=lambda k: -int(rows[k]['matches'])):
        if not found[k]: continue
        alike = max(found[k])[0]; free = [abs(f[3]) for f in sorted(found[k], reverse=True) if f[0] == alike and abs(f[3]) not in taken]
        if not free: continue
        i = free[0]
        taken[i] = k; r = rows[k]
        one = {'map': i, 'mode': r['mode'], 'n': int(r['matches']), 'all': max(total.get(k, 0), int(r['matches'])) if k in total else 0, **{c: number(r[f]) for c, f in COLS.items()}, 'same': 2 if alike == 1 else 1 if alike else 0, 'heat': 0}
        if alike and os.path.exists(path(f'heat/{k}.json')):
            with open(path(f'heat/{k}.json')) as f: g = json.load(f)
            size = g['cell_tiles']; w, h = -(-g['w'] // size), -(-g['h'] // size); sums = [0] * (w * h)
            for team in ('red', 'blue'):
                for at, v in g[team].items():
                    x, y = map(int, at.split(','))
                    if 0 <= x < w and 0 <= y < h: sums[y * w + x] += v
            if max(sums):
                heat += bytes([w, h, flat[k][0], flat[k][1]]) + bytes(round(63 * v / max(sums)) for v in sums); one['heat'] = every[k]
        out.append(one)
    usual = {r['#mode']: {'n': int(r['matches']), **{c: number(r[f]) for c, f in COLS.items()}} for r in table(path('real-play.tsv')) if r['size'] == 'all' and r['lobby'] == 'public' and r['#mode'] in ('ctf', 'nf')}
    text = json.dumps({'source': 'https://tagpro.eu', 'least': LEAST, 'usual': usual, **{c: [o[c] for o in out] for c in out[0] if c != 'mode'}}, separators=(',', ':'))
    with open(os.path.join(DATA, 'plays.json'), 'w') as f: f.write(text + '\n')
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    with open(os.path.join(DATA, 'heat.bin'), 'wb') as f: f.write(z.compress(heat) + z.flush())
    print(len(rows), 'maps with', LEAST, 'or more;', len(out), 'in the index:', *(f"{sum(o['same'] == s for o in out)} {t}," for s, t in ((2, 'same tiles'), (1, 'nearly the same tiles'), (0, 'same name and maker only'))),
          sum(o['heat'] > 0 for o in out), 'pictures of pops;', sum(o['n'] for o in out), 'matches;', sum((o['mode'] == 'nf') != bool(D['nf'][o['map']]) for o in out), 'with another kind of flag than the index;', len(text), 'and', os.path.getsize(os.path.join(DATA, 'heat.bin')), 'bytes')
    print('not in the index:', ', '.join(f"{rows[k]['map']} ({rows[k]['matches']})" for k in rows if k not in taken.values()))


if __name__ == '__main__': main(sys.argv[1]) if len(sys.argv) == 2 else sys.exit(__doc__)
